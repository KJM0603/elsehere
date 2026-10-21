// Maple Town 프로토타입 — 페이지 쪽: 안내 표시, HTML 대화창, 녹음 → STT, NPC 대답 스트림, 음성 순서 재생.
// PoC 결과대로 3D·카메라·이동은 Unity, 글 입력·음성은 여기서 맡는다 (Unity 입력창에는 한글을 칠 수 없음).
// Unity → 여기: A305_SendToBrowser(jslib) → receive(json)
// 여기 → Unity: SendMessage("WebBridge", "OnBrowserMessage", json)  type: dialogue_closed, npc_speaking
// 서버(tools/dev_server.py): GET /game/npcs, /v1/* → AI 워커 중계
(() => {
  const REC_MAX_MS = 15000;      // VAD 단순화 결정: 버튼 + 무음 3초 + 최대 15초
  const REC_SILENCE_MS = 3000;
  const SPEECH_RMS = 0.01;
  const HISTORY_MAX = 30;        // 워커 history 상한은 40줄
  const $ = id => document.getElementById(id);

  let unity = null;
  let canvas = null;
  let npcs = null;
  let audioContext = null;
  let recording = null;
  let toastTimer = 0;
  const talk = {npcId: "", history: [], busy: false, abort: null, speech: null};

  function toUnity(message) {
    if (unity) unity.SendMessage("WebBridge", "OnBrowserMessage", JSON.stringify(message));
  }

  function ensureAudioContext() {
    audioContext ??= new AudioContext();
    if (audioContext.state === "suspended") audioContext.resume();
    return audioContext;
  }
  document.addEventListener("pointerdown", ensureAudioContext);

  async function loadNpcs() {
    npcs ??= await fetch("/game/npcs").then(r => r.json());
    return npcs;
  }

  const npcLabel = id => npcs?.[id] ? `${npcs[id].npc.name}(${npcs[id].title_ko})` : id;

  // ---- Unity가 보낸 명령 ----

  const handlers = {
    ready: () => loadNpcs(),
    talk_hint: c => {
      $("hint").innerHTML = c.npcId ? `<kbd>F</kbd>${npcLabel(c.npcId)}와 대화하기` : "";
      $("hint").classList.toggle("show", !!c.npcId);
    },
    npc_called: c => showToast(`${npcLabel(c.npcId)}이(가) 말을 걸어요 · <kbd>F</kbd>대답하기, 그냥 지나가도 돼요`),
    dialogue_open: c => openDialog(c.npcId, c.text),
    dialogue_close: () => closeDialog(),
    // 둘러보기 상태: free(마우스만 움직여 둘러보기) · locked(클릭으로 잠가 끝없이 돌리기) · off(Esc 멈춤·대화 중)
    look_mode: c => {
      document.body.classList.toggle("looking", c.text !== "off");
      if (c.text === "off") $("tip").classList.remove("show");
    },
    // 조준점에 걸린 NPC: 이름과 '클릭하면 말 걸기'(가까움) / '걸어가서 말 걸기'(멂)
    aim: c => {
      $("aim").classList.toggle("on", !!c.npcId);
      $("tip").innerHTML = c.npcId ? `<b>${npcLabel(c.npcId)}</b><small>클릭하면 ${c.text === "near" ? "말 걸기" : "걸어가서 말 걸기"}</small>` : "";
      $("tip").classList.toggle("show", !!c.npcId);
    },
  };

  function receive(json) {
    const command = JSON.parse(json);
    handlers[command.cmd]?.(command);
  }

  function showToast(html) {
    $("toast").innerHTML = html;
    $("toast").classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $("toast").classList.remove("show"), 5000);
  }

  // ---- 대화창 ----

  async function openDialog(npcId, trigger) {
    const data = (await loadNpcs())[npcId];
    if (document.pointerLockElement) document.exitPointerLock();   // 대화창을 마우스로 쓸 수 있게
    $("tip").classList.remove("show");
    talk.npcId = npcId;
    talk.history = [];
    $("toast").classList.remove("show");
    $("avatar").textContent = data.npc.name[0];
    $("name").textContent = data.npc.name;
    $("title").textContent = data.title_ko;
    $("log").innerHTML = "";
    $("text").value = "";
    $("dialog").classList.add("show");
    $("text").focus();
    if (trigger === "npc_called") addLine("note", `${data.npc.name}이(가) 먼저 말을 걸었어요`);
    reply("", data.greeting_instruction);
  }

  function closeDialog() {
    if (!talk.npcId) return;
    const npcId = talk.npcId;
    talk.abort?.abort();
    talk.speech?.stop();
    stopRecording("closed");
    talk.npcId = "";
    talk.busy = false;
    $("dialog").classList.remove("show");
    setStatus("");
    toUnity({type: "dialogue_closed", npcId});
    canvas?.focus();
  }

  function addLine(kind, text) {
    const line = document.createElement("div");
    line.className = "line " + kind;
    line.textContent = text;
    $("log").appendChild(line);
    $("log").scrollTop = $("log").scrollHeight;
    return line;
  }

  function remember(who, text) {
    talk.history.push({who, text});
    if (talk.history.length > HISTORY_MAX) talk.history.splice(0, talk.history.length - HISTORY_MAX);
  }

  function setStatus(text) {
    $("status").textContent = text;
  }

  function updateButtons() {
    $("send").disabled = talk.busy;
    $("mic").disabled = talk.busy && !recording;
  }

  function send() {
    const text = $("text").value.trim();
    if (!text || talk.busy || !talk.npcId) return;
    $("text").value = "";
    addLine("me", text);
    reply(text, npcs[talk.npcId].talk_instruction);
  }

  // NPC 대답: SSE delta는 말풍선에 붙이고, audio는 순서대로 재생한다
  async function reply(text, instruction) {
    const npcId = talk.npcId;
    const data = npcs[npcId];
    const body = {npc: data.npc, history: talk.history.slice(), text, instruction, tts: true};
    if (text) remember("me", text);

    talk.busy = true;
    talk.abort = new AbortController();
    talk.speech?.stop();
    talk.speech = createSpeechQueue(npcId);
    updateButtons();
    setStatus(`${data.npc.name}이(가) 대답하는 중…`);
    const line = addLine("npc", "…");
    let said = "";
    let failed = "";

    try {
      const response = await fetch("/v1/npc/reply", {method: "POST", headers: {"Content-Type": "application/json"},
                                                      body: JSON.stringify(body), signal: talk.abort.signal});
      if (!response.ok) throw new Error(((await response.json().catch(() => ({}))).error?.code) || "HTTP " + response.status);
      const parser = createSseParser((name, raw) => {
        const event = JSON.parse(raw);
        if (name === "delta") { said += event.text; line.textContent = said; $("log").scrollTop = $("log").scrollHeight; }
        else if (name === "audio") talk.speech.add(event);
        else if (name === "done") said = event.text || said;
        else if (name === "error") failed = event.code;
      });
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const {value, done} = await reader.read();
        if (done) break;
        parser.feed(value);
      }
    } catch (e) {
      if (e.name === "AbortError") return;
      failed = e.message || String(e);
    }

    if (npcId !== talk.npcId) return;
    line.textContent = said || "…";
    if (said) remember("npc", said);
    if (failed) addLine("note", `대답이 끊겼어요 (${failed}). 다시 말해 보세요.`);
    talk.busy = false;
    talk.speech.finish();
    updateButtons();
    setStatus("");
    $("text").focus();
  }

  function createSseParser(onEvent) {
    let buffer = "";
    let name = "";
    let data = [];
    return {
      feed(text) {
        buffer += text;
        const lines = buffer.split("\n");
        buffer = lines.pop();
        for (let line of lines) {
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (line === "") {
            if (data.length) onEvent(name || "message", data.join("\n"));
            name = "";
            data = [];
          } else if (!line.startsWith(":")) {
            const colon = line.indexOf(":");
            const field = colon < 0 ? line : line.slice(0, colon);
            let value = colon < 0 ? "" : line.slice(colon + 1);
            if (value.startsWith(" ")) value = value.slice(1);
            if (field === "event") name = value;
            else if (field === "data") data.push(value);
          }
        }
      },
    };
  }

  // 음성 조각을 seq 순서대로 이어 붙여 재생하고, 말하기 시작·끝을 Unity에 알린다 (NPC 들썩임)
  function createSpeechQueue(npcId) {
    const ctx = ensureAudioContext();
    const ready = new Map();
    const sources = [];
    let nextSeq = 0;
    let endsAt = 0;
    let finished = false;
    let speaking = false;
    let stopped = false;

    function setSpeaking(on) {
      if (speaking === on) return;
      speaking = on;
      toUnity({type: "npc_speaking", npcId, active: on});
    }

    function checkEnd() {
      if (finished && ready.size === 0 && ctx.currentTime >= endsAt - 0.05) setSpeaking(false);
    }

    function playReady() {
      while (!stopped && ready.has(nextSeq)) {
        const buffer = ready.get(nextSeq);
        ready.delete(nextSeq);
        nextSeq++;
        if (!buffer) continue;   // tts: false → 자막만
        const startAt = Math.max(ctx.currentTime, endsAt);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.onended = checkEnd;
        source.start(startAt);
        sources.push(source);
        endsAt = startAt + buffer.duration;
        setTimeout(() => !stopped && setSpeaking(true), Math.max(0, (startAt - ctx.currentTime) * 1000));
      }
      checkEnd();
    }

    return {
      async add(audio) {
        let buffer = null;
        if (audio.tts && audio.audio_id) {
          try {
            const response = await fetch("/v1/audio/" + audio.audio_id);
            if (response.ok) buffer = await ctx.decodeAudioData(await response.arrayBuffer());
          } catch (e) {
            console.warn("[A305] 음성 조각 받기 실패", audio.seq, e);
          }
        }
        ready.set(audio.seq, buffer);
        playReady();
      },
      finish() {
        finished = true;
        checkEnd();
      },
      stop() {
        stopped = true;
        sources.forEach(s => { try { s.stop(); } catch (e) { /* 이미 끝남 */ } });
        setSpeaking(false);
      },
    };
  }

  // ---- 녹음 → STT (PoC poc-bridge.js와 같은 변환) ----

  async function toggleRecording() {
    if (recording) { stopRecording("manual"); return; }
    if (talk.busy) return;
    talk.speech?.stop();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}});
    } catch (e) {
      setStatus(e.name === "NotAllowedError" ? "마이크가 막혀 있어요. 주소창의 마이크 권한을 허용하거나 글로 쳐 주세요."
                                             : `마이크를 쓸 수 없어요 (${e.name}). 글로 쳐 주세요.`);
      return;
    }

    const ctx = ensureAudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    const sourceNode = ctx.createMediaStreamSource(stream);
    sourceNode.connect(analyser);
    const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find(t => MediaRecorder.isTypeSupported(t)) || "";
    const mediaRecorder = new MediaRecorder(stream, mimeType ? {mimeType} : undefined);
    const chunks = [];
    const now = performance.now();
    const state = {mediaRecorder, stream, sourceNode, heardSpeech: false, startedAt: now, lastSoundAt: now, timer: 0, reason: ""};
    recording = state;

    mediaRecorder.ondataavailable = e => e.data.size && chunks.push(e.data);
    mediaRecorder.onstop = () => finishRecording(state, chunks, mediaRecorder.mimeType);
    mediaRecorder.start();
    $("mic").classList.add("on");
    updateButtons();
    setStatus("듣는 중… 말을 마치고 3초 조용하면 자동으로 멈춰요 (🎤로 바로 멈춤)");

    const samples = new Float32Array(analyser.fftSize);
    state.timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let energy = 0;
      for (const v of samples) energy += v * v;
      const t = performance.now();
      if (Math.sqrt(energy / samples.length) > SPEECH_RMS) { state.heardSpeech = true; state.lastSoundAt = t; }
      if (t - state.startedAt >= REC_MAX_MS) stopRecording("max");
      else if (t - state.lastSoundAt >= REC_SILENCE_MS) stopRecording("silence");
    }, 50);
  }

  function stopRecording(reason) {
    if (!recording || recording.mediaRecorder.state !== "recording") return;
    recording.reason = reason;
    clearInterval(recording.timer);
    recording.mediaRecorder.stop();
  }

  async function finishRecording(state, chunks, mimeType) {
    state.stream.getTracks().forEach(t => t.stop());
    state.sourceNode.disconnect();
    recording = null;
    $("mic").classList.remove("on");
    updateButtons();
    if (state.reason === "closed") return;
    if (!state.heardSpeech) { setStatus("말소리가 들리지 않았어요. 🎤를 누르고 다시 말해 주세요."); return; }

    setStatus("알아듣는 중…");
    try {
      const wav = await toWav16k(new Blob(chunks, {type: (mimeType || "audio/webm").split(";")[0]}));
      const form = new FormData();
      form.append("file", wav, "utterance.wav");
      const response = await fetch("/v1/stt", {method: "POST", body: form});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.code || "HTTP " + response.status);
      if (!result.text) { setStatus("잘 못 알아들었어요. 다시 말해 주세요."); return; }
      // 전사 확인·수정(REQ-12): 입력칸에 넣고, 확인 후 Enter로 보낸다
      $("text").value = result.text;
      $("text").focus();
      setStatus("들은 문장이 맞으면 Enter, 틀리면 고쳐서 보내세요.");
    } catch (e) {
      setStatus(`음성 인식 실패 (${e.message || e}). 다시 말하거나 글로 쳐 주세요.`);
    }
  }

  async function toWav16k(blob) {
    const decodeContext = new AudioContext();
    let decoded;
    try { decoded = await decodeContext.decodeAudioData(await blob.arrayBuffer()); } finally { decodeContext.close(); }
    const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * 16000)), 16000);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    let x = (await offline.startRendering()).getChannelData(0);

    const W = 320;
    const rms = [];
    for (let i = 0; i + W <= x.length; i += W) {
      let e = 0;
      for (let j = i; j < i + W; j++) e += x[j] * x[j];
      rms.push(Math.sqrt(e / W));
    }
    const threshold = Math.max(0.008, Math.max(0, ...rms) * 0.08);
    const first = rms.findIndex(v => v > threshold);
    const last = rms.length - 1 - [...rms].reverse().findIndex(v => v > threshold);
    if (first >= 0) x = x.subarray(Math.max(0, first * W - 3200), Math.min(x.length, (last + 1) * W + 3200));

    const out = new DataView(new ArrayBuffer(44 + x.length * 2));
    const writeText = (offset, t) => [...t].forEach((ch, i) => out.setUint8(offset + i, ch.charCodeAt(0)));
    writeText(0, "RIFF"); out.setUint32(4, 36 + x.length * 2, true); writeText(8, "WAVE"); writeText(12, "fmt ");
    out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
    out.setUint32(24, 16000, true); out.setUint32(28, 32000, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
    writeText(36, "data"); out.setUint32(40, x.length * 2, true);
    for (let i = 0; i < x.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 0x7fff, true);
    return new Blob([out], {type: "audio/wav"});
  }

  // ---- 입력 ----

  // 실제 마우스 잠금 상태를 Unity에 알린다 (Esc로 풀린 것도 여기로 들어온다)
  document.addEventListener("pointerlockchange", () => toUnity({type: "pointer_lock", active: !!canvas && document.pointerLockElement === canvas}));
  // 우클릭 메뉴는 쓰지 않는다 (메뉴가 뜬 사이 키에서 손을 떼면 keyup을 놓쳐 계속 걷는 문제, 웹 프로토타입과 같음)
  document.addEventListener("contextmenu", e => { if (e.target.tagName !== "INPUT") e.preventDefault(); });

  document.addEventListener("DOMContentLoaded", () => {
    $("send").addEventListener("click", send);
    $("mic").addEventListener("click", toggleRecording);
    $("end").addEventListener("click", closeDialog);
    $("text").addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.isComposing) send();
      else if (e.key === "Escape") closeDialog();
    });
  });

  window.A305Bridge = {receive};
  window.A305Game = {
    attach(instance, unityCanvas) {
      unity = instance;
      canvas = unityCanvas;
      canvas.addEventListener("pointerdown", () => canvas.focus());
      // 커서가 캔버스 안에 있을 때만 마우스로 둘러보고 화면 끝 회전을 한다 (대화창 위나 창 밖에서는 멈춤)
      let inside = false;
      const setInside = value => { if (inside !== value) { inside = value; toUnity({type: "pointer_inside", active: value}); } };
      canvas.addEventListener("pointermove", () => setInside(true));
      canvas.addEventListener("pointerleave", () => setInside(false));
      canvas.focus();
    },
    // 자동 확인용: 대화 상태를 읽고, 걸어가지 않고 NPC 앞으로 옮겨 대화를 연다
    state: () => ({npcId: talk.npcId, busy: talk.busy, history: talk.history.slice()}),
    debugTalk: npcId => toUnity({type: "debug_talk", npcId}),
  };
})();
