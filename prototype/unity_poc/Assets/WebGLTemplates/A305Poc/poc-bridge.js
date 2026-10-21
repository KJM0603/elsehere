// A305 Unity WebGL PoC — 페이지 쪽 처리.
// NPC 대답 SSE(fetch 스트림), 음성 조각 순서 재생(Web Audio), 녹음 → 16kHz WAV → STT.
// Unity → 여기: A305_SendToBrowser(jslib) → receive(json)
// 여기 → Unity: SendMessage("WebBridge", "OnBrowserMessage", json)
(() => {
  const SPEECH_RMS = 0.01;      // 이보다 크면 말소리로 본다 (웹 프로토타입 무음 자르기 기준 0.008과 비슷하게)
  const TONE_SECONDS = 1.5;     // 마이크 없이 시험하는 소리 길이. 뒤는 무음이라 무음 자동 종료를 확인할 수 있다
  const $ = id => document.getElementById(id);
  const results = {};
  let unity = null;
  let audioContext = null;
  let recording = null;

  function log(text) {
    const line = `${(performance.now() / 1000).toFixed(2)}s ${text}`;
    console.log("[A305]", line);
    $("log").textContent = line + "\n" + $("log").textContent;
  }

  function toUnity(message) {
    if (unity) unity.SendMessage("WebBridge", "OnBrowserMessage", JSON.stringify(message));
    else log("Unity가 아직 없어 못 보냄: " + message.type);
  }

  function showResults() {
    $("results").textContent = Object.keys(results).sort().map(k => `${k}\n${results[k]}`).join("\n\n");
  }

  // 브라우저는 사용자 입력이 있어야 소리를 낸다. 화면 어디든 누르면 AudioContext를 만들거나 깨운다.
  function ensureAudioContext() {
    audioContext ??= new AudioContext();
    if (audioContext.state === "suspended") audioContext.resume();
    return audioContext;
  }
  document.addEventListener("pointerdown", ensureAudioContext);

  const handlers = {
    ready: c => showLoad(c.text),
    report: c => { results[c.name] = c.text; showResults(); },
    stream: streamReply,
    record_start: startRecording,
    record_stop: () => stopRecording("manual"),
  };

  function receive(json) {
    const command = JSON.parse(json);
    const handler = handlers[command.cmd];
    if (handler) handler(command);
    else log("모르는 명령: " + command.cmd);
  }

  function showLoad(unityVersion) {
    const kb = bytes => `${(bytes / 1024).toFixed(0)}KB`;
    const files = performance.getEntriesByType("resource")
      .filter(e => e.name.includes("/Build/"))
      .map(e => `${e.name.split("/").pop()}: 전송 ${kb(e.transferSize)}, 풀린 크기 ${kb(e.decodedBodySize)}, ${Math.round(e.duration)}ms`);
    $("load").textContent = `Unity ${unityVersion}\n페이지 시작 → Unity Start: ${Math.round(performance.now())}ms\n` + files.join("\n");
  }

  // ---- NPC 대답 스트림 ----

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
            continue;
          }
          if (line.startsWith(":")) continue;
          const colon = line.indexOf(":");
          const field = colon < 0 ? line : line.slice(0, colon);
          let value = colon < 0 ? "" : line.slice(colon + 1);
          if (value.startsWith(" ")) value = value.slice(1);
          if (field === "event") name = value;
          else if (field === "data") data.push(value);
        }
      },
    };
  }

  async function streamReply(c) {
    const speech = c.playAudio ? createSpeechQueue(c.requestId) : null;
    let chunks = 0;
    let code = "";
    try {
      const response = await fetch(c.url, {method: "POST", headers: {"Content-Type": "application/json"}, body: c.body});
      if (!response.ok) throw new Error("HTTP " + response.status);
      const parser = createSseParser((name, data) => {
        toUnity({type: "sse", requestId: c.requestId, sseEvent: name, data});
        if (name === "audio" && speech) speech.add(JSON.parse(data));
      });
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const {value, done} = await reader.read();
        if (done) break;
        chunks++;
        parser.feed(value);
      }
    } catch (e) {
      code = String(e.message || e);
      log("스트림 실패: " + code);
    }
    toUnity({type: "stream_end", requestId: c.requestId, bytes: chunks, code});
  }

  // 조각이 도착하는 순서와 상관없이 seq 순서대로, 앞 조각이 끝나는 시각에 이어 붙여 재생한다.
  function createSpeechQueue(requestId) {
    const ctx = ensureAudioContext();
    const ready = new Map();
    let nextSeq = 0;
    let endsAt = 0;

    function playReady() {
      while (ready.has(nextSeq)) {
        const seq = nextSeq;
        const item = ready.get(seq);
        ready.delete(seq);
        nextSeq++;
        if (!item.buffer) continue;   // tts: false 이거나 받기 실패 → 자막만
        const startAt = Math.max(ctx.currentTime, endsAt);
        const source = ctx.createBufferSource();
        source.buffer = item.buffer;
        source.connect(ctx.destination);
        source.onended = () => toUnity({type: "audio_end", requestId, seq});
        source.start(startAt);
        endsAt = startAt + item.buffer.duration;
        const waitMs = performance.now() - item.receivedAt + (startAt - ctx.currentTime) * 1000;
        toUnity({type: "audio_play", requestId, seq, waitMs, ms: item.buffer.duration * 1000, sampleRate: item.buffer.sampleRate});
      }
    }

    return {
      async add(audio) {
        const receivedAt = performance.now();
        let buffer = null;
        if (audio.tts && audio.audio_id) {
          try {
            const response = await fetch("/v1/audio/" + audio.audio_id);
            buffer = await ctx.decodeAudioData(await response.arrayBuffer());
          } catch (e) {
            log(`음성 ${audio.seq} 받기 실패: ${e.message || e}`);
          }
        }
        ready.set(audio.seq, {buffer, receivedAt});
        playReady();
      },
    };
  }

  // ---- 녹음 ----

  function makeToneStream() {
    const ctx = ensureAudioContext();
    const oscillator = ctx.createOscillator();
    oscillator.frequency.value = 440;
    const gain = ctx.createGain();
    gain.gain.value = 0.3;
    gain.gain.setValueAtTime(0, ctx.currentTime + TONE_SECONDS);
    const destination = ctx.createMediaStreamDestination();
    oscillator.connect(gain).connect(destination);
    oscillator.start();
    return {stream: destination.stream, stopSource: () => oscillator.stop()};
  }

  function micErrorCode(error) {
    if (error.name === "NotAllowedError") return "permission_denied";
    if (error.name === "NotFoundError") return "no_device";
    return error.name || "mic_error";
  }

  async function startRecording(c) {
    if (recording) return;
    let input;
    try {
      input = c.source === "tone"
        ? makeToneStream()
        : {stream: await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}}), stopSource: null};
    } catch (e) {
      toUnity({type: "error", code: micErrorCode(e), message: String(e.message || e)});
      return;
    }

    const ctx = ensureAudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    const sourceNode = ctx.createMediaStreamSource(input.stream);
    sourceNode.connect(analyser);

    const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find(t => MediaRecorder.isTypeSupported(t)) || "";
    const mediaRecorder = new MediaRecorder(input.stream, mimeType ? {mimeType} : undefined);
    const chunks = [];
    const now = performance.now();
    recording = {mediaRecorder, input, sourceNode, reason: "", heardSpeech: false, startedAt: now, lastSoundAt: now, timer: 0};
    const current = recording;

    mediaRecorder.ondataavailable = e => e.data.size && chunks.push(e.data);
    mediaRecorder.onstop = () => finishRecording(current, chunks, mediaRecorder.mimeType, c.url);
    mediaRecorder.start();
    toUnity({type: "record_started"});

    // 무음이 silenceMs 넘게 이어지거나 maxMs가 지나면 스스로 멈춘다 (VAD 단순화 결정: 버튼 + 무음 3초 + 최대 15초)
    const samples = new Float32Array(analyser.fftSize);
    current.timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let energy = 0;
      for (const v of samples) energy += v * v;
      const t = performance.now();
      if (Math.sqrt(energy / samples.length) > SPEECH_RMS) {
        current.heardSpeech = true;
        current.lastSoundAt = t;
      }
      if (t - current.startedAt >= c.maxMs) stopRecording("max");
      else if (t - current.lastSoundAt >= c.silenceMs) stopRecording("silence");
    }, 50);
  }

  function stopRecording(reason) {
    if (!recording || recording.mediaRecorder.state !== "recording") return;
    recording.reason = reason;
    clearInterval(recording.timer);
    recording.mediaRecorder.stop();
    toUnity({type: "record_stopped", reason, ms: performance.now() - recording.startedAt});
  }

  async function finishRecording(state, chunks, mimeType, url) {
    state.input.stream.getTracks().forEach(t => t.stop());
    state.input.stopSource?.();
    state.sourceNode.disconnect();
    recording = null;
    const ms = performance.now() - state.startedAt;

    if (!state.heardSpeech) {
      toUnity({type: "error", code: "no_speech", message: "말소리가 없어 STT에 보내지 않음"});
      return;
    }

    const wav = await toWav16k(new Blob(chunks, {type: (mimeType || "audio/webm").split(";")[0]}));
    const sampleRate = new DataView(await wav.blob.slice(24, 28).arrayBuffer()).getUint32(0, true);
    const form = new FormData();
    form.append("file", wav.blob, "utterance.wav");
    const uploadStart = performance.now();
    let text = "";
    try {
      const response = await fetch(url, {method: "POST", body: form});
      text = (await response.json()).text;
    } catch (e) {
      text = "STT 실패: " + (e.message || e);
    }
    toUnity({type: "stt_result", reason: state.reason, ms, bytes: wav.blob.size, sampleRate, audioMs: wav.ms,
             uploadMs: performance.now() - uploadStart, text});
  }

  // 웹 프로토타입(mvp_web)의 toWav16k와 같은 변환: 16kHz 모노로 다시 샘플링 → 앞뒤 무음 자르기 → 16비트 WAV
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
    const peak = Math.max(0, ...rms);
    const threshold = Math.max(0.008, peak * 0.08);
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
    return {blob: new Blob([out], {type: "audio/wav"}), ms: Math.round(x.length / 16)};
  }

  // ---- 비교용 HTML 입력창 ----

  document.addEventListener("DOMContentLoaded", () => {
    const input = $("html-input");
    input.addEventListener("input", e => {
      const codepoints = [...input.value].map(ch => "U+" + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")).join(" ");
      $("compare").textContent = `조합 중 ${e.isComposing ? "예" : "아니오"} · 길이 ${input.value.length} · ${codepoints}`;
    });
  });

  window.A305Bridge = {
    receive,
    results,
    attach(instance) {
      unity = instance;
      log("Unity 연결됨");
    },
  };
})();
