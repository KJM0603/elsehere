'use strict';
(() => {
  const $ = id => document.getElementById(id);
  let unity, state, spoken = -1, recorder, micStream, audioChunks = [], transcript = '', stopping = false, voiceAllowed = false, micRun = 0, pendingMic = false, transcribeBusy = false;
  let reportKey = '', speaking = false, menuOpen = false, remoteTranslationReady = false, sttAvailable = null;
  let translationRevision = 0, translationTimer, translationBusy = false, queuedTranslation, translatedSnapshot, textPending = false;
  let npcTranslationRevision = 0, npcTranslationKey = '';
  let submittedTranslation = null;
  const translators = {}, translatorFailed = new Set();
  const send = (action, value = '') => unity?.SendMessage('Prototype', 'OnBrowserCommand', JSON.stringify({action, value: String(value)}));
  const text = (id, value) => { $(id).textContent = value || ''; };
  function node(tag, value, className) { const n = document.createElement(tag); if (value != null) n.textContent = value; if (className) n.className = className; return n; }
  function notice(message) { text('notice', message); $('notice').hidden = !message; }
  const sourceLanguageOf = value => /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(value) ? 'ko' : 'en';
  function cancelTranslation() { translationRevision++; clearTimeout(translationTimer); queuedTranslation = null; translatedSnapshot = null; }
  function translatorFor(language) {
    if (!window.Translator?.create || translatorFailed.has(language)) return Promise.reject(new Error('browser_translator_unavailable'));
    if (!translators[language]) {
      translators[language] = window.Translator.create({
        sourceLanguage: language, targetLanguage: language === 'ko' ? 'en' : 'ko',
        monitor(m) { m.addEventListener('downloadprogress', e => { if (state?.screen === 'talk') text('translation', '번역 언어팩 준비 중 · ' + Math.round(e.loaded * 100) + '%'); }); }
      }).catch(error => { translatorFailed.add(language); delete translators[language]; throw error; });
    }
    return translators[language];
  }
  function primeTranslator(language) { if (!remoteTranslationReady) void translatorFor(language).catch(() => {}); }
  async function translateText(value, language) {
    const source = value.trim();
    if (!source) return '';
    if (translatedSnapshot?.source === source && translatedSnapshot.language === language) return translatedSnapshot.result;
    if (remoteTranslationReady) try {
      const payload = {location: state?.location || 'Cafe', difficulty: state?.difficulty || 'Beginner',
        stage: state?.stage || '', summary: state?.summary || '', partial: source, sourceLanguage: language, fallback: '', turns: []};
      const response = await fetch('/api/translate', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)});
      if (!response.ok) throw new Error('translation_unavailable');
      const data = await response.json();
      if (!['llm', 'nllb'].includes(data.provider) || !data.text) throw new Error('translation_unavailable');
      translatedSnapshot = {source, language, result:data.text};
      return data.text;
    } catch { /* A supported browser can still translate when the local server fails. */ }
    const translator = await translatorFor(language);
    const result = await translator.translate(source);
    translatedSnapshot = {source, language, result};
    return result;
  }
  function queueTranslation(value) {
    const language = sourceLanguageOf(value);
    const revision = ++translationRevision;
    clearTimeout(translationTimer);
    if (!value.trim()) { text('translation', ''); return; }
    text('translation', '번역 중…');
    translationTimer = setTimeout(() => { queuedTranslation = {value, language, revision}; void processTranslations(); }, 450);
  }
  async function processTranslations() {
    if (translationBusy) return;
    translationBusy = true;
    while (queuedTranslation) {
      const job = queuedTranslation; queuedTranslation = null;
      try {
        const result = await translateText(job.value, job.language);
        if (job.revision === translationRevision && state?.screen === 'talk') text('translation', result);
      } catch {
        if (job.revision === translationRevision && state?.screen === 'talk')
          text('translation', '번역 사용 불가 · 로컬 번역 모델 설정을 확인해 주세요.');
      }
    }
    translationBusy = false;
  }
  function renderNpcTranslation(s, latest) {
    const key = latest?.text ? `${s.location}:${s.speechId}:${latest.text}` : '';
    if (key === npcTranslationKey) return;
    npcTranslationKey = key;
    const revision = ++npcTranslationRevision;
    if (!key) { text('npc-translation', ''); return; }
    const language = sourceLanguageOf(latest.text);
    const target = language === 'en' ? '한국어' : 'English';
    $('npc-translation').lang = language === 'en' ? 'ko' : 'en';
    text('npc-translation', `${target} · 번역 중…`);
    void translateText(latest.text, language).then(result => {
      if (revision === npcTranslationRevision && state?.screen === 'talk')
        text('npc-translation', `${target} · ${result}`);
    }).catch(() => {
      if (revision === npcTranslationRevision && state?.screen === 'talk')
        text('npc-translation', 'NPC 번역 사용 불가 · 로컬 번역 모델을 확인해 주세요.');
    });
  }
  function renderMenu() {
    const visible = state?.screen === 'explore' && menuOpen;
    $('explore').hidden = !visible;
    $('menu-button').hidden = state?.screen !== 'explore';
    $('menu-button').textContent = visible ? '목록 닫기' : '장소 선택';
    $('menu-button').setAttribute('aria-expanded', String(visible));
  }
  function stopAudio() { window.speechSynthesis?.cancel(); speaking = false; }
  function cancelMic() {
    micRun++; pendingMic = false; stopping = false; cancelTranslation();
    if (recorder) { recorder.onstop = null; recorder.ondataavailable = null; if (recorder.state !== 'inactive') recorder.stop(); recorder = null; }
    micStream?.getTracks().forEach(track => track.stop()); micStream = null; audioChunks = [];
  }
  function npcVoice(s) {
    if (s.phase !== 'NpcSpeaking' || s.screen !== 'talk') { if (speaking) stopAudio(); return; }
    if (spoken === s.speechId) return;
    spoken = s.speechId; const token = spoken; stopAudio();
    const last = s.turns[s.turns.length - 1];
    const finish = () => { if (token === spoken) { speaking = false; send('npc-done', token); } };
    if (!window.speechSynthesis || !last) { setTimeout(finish, 500); return; }
    const speech = new SpeechSynthesisUtterance(last.text); speech.lang = 'en-US';
    speech.rate = s.difficulty === 'Beginner' ? .88 : 1;
    speech.onend = finish; speech.onerror = finish; speaking = true;
    window.speechSynthesis.speak(speech);
  }
  function renderReports(s) {
    const reports = s.archive?.reports || [];
    // JsonUtility can emit an empty nested object for a null reference.
    const selected = s.report?.id ? s.report : null;
    const key = (selected?.id || 'list') + ':' + reports.map(r => r.id).join(',');
    if (key === reportKey) return; reportKey = key;
    const root = $('report-content'); root.replaceChildren();
    if (!selected) {
      if (!reports.length) { root.append(node('p', '아직 기록이 없어요. 첫 대화를 시작하면 이곳에 담아둘게요.', 'muted')); return; }
      const list = node('div', null, 'report-list');
      reports.forEach(r => { const button = node('button'); const title = node('span', r.location + ' · ' + (r.success ? '미션 완료' : '연습 기록'));
        title.append(node('small', new Date(r.endedAt).toLocaleString('ko-KR') + ' · ' + r.difficulty + ' · ' + r.userTurns + ' turns'));
        button.append(title, node('span', '기록 보기 ↗')); button.onclick = () => send('report', r.id); list.append(button); });
      root.append(list); return;
    }
    const r = selected; root.append(node('h2', r.location + ' / ' + (r.success ? '잘 마쳤어요!' : '한 걸음 연습했어요.')));
    const metrics = node('div', null, 'metrics');
    [[r.userTurns, '내가 말한 횟수'], [Math.round(r.durationSeconds) + 's', '학습 시간'], [Math.round(r.averageLatencyMs) + 'ms', '평균 응답 처리 시간'], [r.difficulty, '도움의 정도']].forEach(([value, label]) => {
      const metric = node('div', null, 'metric'); metric.append(node('b', value), node('span', label)); metrics.append(metric);
    }); root.append(metrics, node('p', r.feedback, 'feedback'));
    root.append(node('p', '연습한 표현: ' + (r.practicedExpressions?.join(' · ') || (r.location === 'Street' ? '다음에는 across the square, on your left처럼 명확히 길을 알려 주세요.' : '다음에는 please, Could I have…를 사용해 보세요.')), 'muted'));
    root.append(node('p', '발음 점수는 평가하지 않았습니다. 로컬 응답 시간은 실제 AI 성능 지표가 아닙니다. 기록은 이 브라우저에 최대 20개 저장됩니다.', 'muted'));
    const exportButton = node('button', '리포트 JSON 내려받기 ↓'); exportButton.onclick = () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], {type: 'application/json'}));
      const a = node('a'); a.href = url; a.download = 'language-town-' + r.id + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    }; root.append(exportButton);
    const history = node('div', null, 'transcript-list');
    r.turns.forEach(t => { const turn = node('div', null, 'turn ' + (t.role === 'user' ? 'user' : 'npc'));
      turn.append(node('b', t.role === 'user' ? 'YOU' : r.npc), node('p', t.text), node('small', t.source + (t.latencyMs > 0 ? ' · ' + Math.round(t.latencyMs) + ' ms' : ''))); history.append(turn); });
    root.append(history);
  }
  function receive(s) {
    const old = state; state = s;
    renderMenu(); $('conversation').hidden = s.screen !== 'talk'; $('reports').hidden = s.screen !== 'reports';
    $('invitation').hidden = s.screen !== 'invite';
    $('controls').hidden = s.screen !== 'explore'; $('interact').hidden = s.screen !== 'explore' || !s.nearby;
    $('reports-button').disabled = s.screen === 'talk' || s.screen === 'invite';
    text('nearby', s.nearby); text('talk-button', s.nearby === 'Home' ? 'E · 학습 기록 보기' : 'E · 대화 시작');
    text('view-label', s.firstPerson ? '1인칭' : '3인칭');
    $('difficulty').value = s.difficulty; $('api').checked = s.useApi;
    $('invitations').checked = s.streetInvitationsEnabled !== false;
    if (s.screen === 'invite') {
      text('invitation-npc', s.invitationNpc || 'NPC'); text('invitation-reason', s.invitationReason);
      if (old?.screen !== 'invite') $('invite-accept').focus();
    }
    if (old?.screen === 'talk' && s.screen !== 'talk') {
      cancelMic(); stopAudio(); submittedTranslation = null; text('translation', '');
      npcTranslationRevision++; npcTranslationKey = ''; text('npc-translation', '');
    }
    if (s.notice !== old?.notice) notice(s.notice);
    if (s.screen === 'reports') renderReports(s);
    if (s.screen !== 'talk') return;
    if (old?.screen !== 'talk') { cancelTranslation(); submittedTranslation = null; text('translation', ''); }
    if (s.phase === 'Listening' && !s.partial) submittedTranslation = null;
    if (s.phase === 'Listening' && s.partial && s.partial !== old?.partial) queueTranslation(s.partial);
    if (s.phase === 'Ready' && !s.partial && old?.partial) { cancelTranslation(); text('translation', ''); }
    text('location', s.location.toUpperCase()); text('npc', s.npc); text('provider', s.provider);
    const ready = s.phase === 'Ready', listening = s.phase === 'Listening';
    const labels = {NpcSpeaking:'NPC가 말하고 있어요',Ready:'지금 말할 수 있어요',Listening:'듣고 있어요',Processing:'답변을 준비하고 있어요',Finished:'대화 완료'};
    text('phase', labels[s.phase]); $('phase').className = 'status' + (ready || listening ? ' ready' : '');
    text('speech-label', listening ? 'LISTENING TO YOU' : ready ? 'YOUR TURN' : 'ONE MOMENT');
    const latest = [...s.turns].reverse().find(t => t.role === 'assistant'); text('npc-text', latest?.text);
    renderNpcTranslation(s, latest);
    text('transcript', (submittedTranslation && s.partial === submittedTranslation.target ? submittedTranslation.source : s.partial) || '마음속 문장을 천천히 꺼내 보세요.');
    $('mode').value = s.inputMode; $('mode').disabled = listening || s.phase === 'Processing';
    $('speak').disabled = !(ready || listening); text('speak', listening ? 'Space · 발화 마치기' : 'Space · 발화 시작');
    $('speak').hidden = s.inputMode === 'text'; $('utterance').disabled = !ready; $('text-form').querySelector('button').disabled = !ready;
    text('input-note', s.inputMode === 'mock' ? '샘플 발화는 마이크를 사용하지 않습니다. Space를 다시 누르면 현재 문장을 제출합니다.' : s.inputMode === 'voice' ? 'Space로 녹음을 시작·종료하세요. 한국어와 영어를 자동 인식하며 한국어는 영어로 바꿔 NPC에게 전달합니다.' : '영어·한국어를 구분해 번역합니다. 한국어 입력은 영어로 바꿔 NPC에게 전달합니다.');
    $('skip-voice').hidden = s.phase !== 'NpcSpeaking';
    $('hint-card').hidden = s.difficulty === 'Immersion' || s.stage === 'complete';
    const hints = s.hint || {}; $('hint-words').replaceChildren(...(hints.words || []).map(w => node('span', w)));
    text('hint-sentence', hints.sentence); text('hint-meaning', hints.meaning);
    npcVoice(s);
  }
  async function transcribeAudio(blob) {
    const response = await fetch('/api/transcribe', {method:'POST', headers:{'Content-Type':blob.type || 'audio/webm'}, body:blob});
    if (!response.ok) throw new Error('stt_unavailable');
    return response.json();
  }
  async function updatePartial(token) {
    if (transcribeBusy || stopping || token !== micRun || !audioChunks.length) return;
    transcribeBusy = true;
    const blob = new Blob([...audioChunks], {type:recorder?.mimeType || 'audio/webm'});
    try {
      const result = await transcribeAudio(blob);
      if (token === micRun && !stopping && state?.screen === 'talk' && result.text) {
        transcript = result.text; send('partial', transcript);
      }
    } catch {
      if (token === micRun) { cancelMic(); send('cancel', '로컬 다국어 STT를 사용할 수 없습니다. 서버와 모델 설정을 확인해 주세요.'); }
    } finally { transcribeBusy = false; }
  }
  async function finishRecording(token, mimeType) {
    if (token !== micRun || state?.screen !== 'talk') return;
    micStream?.getTracks().forEach(track => track.stop()); micStream = null;
    const blob = new Blob(audioChunks, {type:mimeType || 'audio/webm'});
    try {
      const result = await transcribeAudio(blob);
      if (token !== micRun || state?.screen !== 'talk') return;
      transcript = result.text || ''; send('partial', transcript);
      await finishUtterance(transcript, token);
    } catch {
      if (token === micRun) send('cancel', '음성 인식에 실패했습니다. 다시 말하거나 텍스트 입력을 사용해 주세요.');
    } finally { if (token === micRun) { pendingMic = false; recorder = null; audioChunks = []; stopping = false; } }
  }
  async function startMic() {
    if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) { notice('이 브라우저는 마이크 녹음을 지원하지 않아요.'); send('mode', 'text'); return; }
    if (sttAvailable === false) { notice('로컬 다국어 STT가 준비되지 않았어요. 실행 문서에서 모델 설치를 확인해 주세요.'); return; }
    if (!voiceAllowed) { $('voice-consent').showModal(); return; }
    if (state?.phase !== 'Ready' || pendingMic) return;
    stopAudio(); cancelMic(); const token = ++micRun; transcript = ''; stopping = false; pendingMic = true;
    text('translation', ''); primeTranslator('en'); primeTranslator('ko');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (token !== micRun || state?.screen !== 'talk') { stream.getTracks().forEach(track => track.stop()); return; }
      micStream = stream; audioChunks = [];
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find(type => window.MediaRecorder.isTypeSupported(type));
      recorder = new window.MediaRecorder(stream, mimeType ? {mimeType} : undefined);
      recorder.ondataavailable = event => {
        if (token !== micRun || !event.data?.size) return;
        audioChunks.push(event.data);
        if (!stopping) void updatePartial(token);
      };
      recorder.onstop = () => { if (token === micRun && stopping) void finishRecording(token, recorder.mimeType); };
      recorder.start(1500); send('listen');
    } catch {
      if (token === micRun) { cancelMic(); send('cancel', '마이크를 시작하지 못했습니다. 권한과 로컬 STT 서버를 확인해 주세요.'); }
    }
  }
  async function finishUtterance(value, token) {
    const source = value.trim();
    if (token !== micRun || state?.screen !== 'talk') return;
    if (!source || sourceLanguageOf(source) === 'en') { send('submit', source); return; }
    text('translation', '영어로 번역 중…');
    try {
      const translated = await translateText(source, 'ko');
      if (token !== micRun || state?.screen !== 'talk') return;
      submittedTranslation = {source, target:translated}; text('translation', translated); send('submit', translated);
    } catch {
      if (token === micRun) send('cancel', '한국어 발화를 영어로 번역하지 못했습니다. 로컬 번역 모델 설정을 확인해 주세요.');
    }
  }
  function speechToggle() {
    if (!state || state.screen !== 'talk') return;
    if (state.inputMode === 'mock') { primeTranslator('en'); send('mock'); return; }
    if (state.inputMode !== 'voice') return;
    if (state.phase === 'Listening') {
      if (pendingMic && recorder?.state === 'recording' && !stopping) { stopping = true; recorder.stop(); }
    } else if (state.phase === 'Ready') void startMic();
  }
  $('consent-yes').onclick = () => { voiceAllowed = true; $('voice-consent').close(); startMic(); };
  $('consent-cancel').onclick = () => { $('voice-consent').close(); send('mode', 'text'); };
  document.querySelectorAll('[data-travel]').forEach(b => b.onclick = () => { menuOpen = false; renderMenu(); send('travel', b.dataset.travel); $('unity-canvas').focus(); });
  $('menu-button').onclick = () => { menuOpen = !menuOpen; renderMenu(); if (!menuOpen) $('unity-canvas').focus(); };
  $('talk-button').onclick = () => send('talk'); $('reports-button').onclick = () => send('reports');
  $('close-reports').onclick = () => { send('close'); $('unity-canvas').focus(); }; $('brand').onclick = event => { event.preventDefault(); menuOpen = true; send('close'); renderMenu(); };
  $('difficulty').onchange = event => send('difficulty', event.target.value);
  $('api').onchange = event => send('api', event.target.checked);
  $('invitations').onchange = event => {
    const enabled = event.target.checked;
    try { window.localStorage?.setItem('language-town-street-invitations', String(enabled)); } catch { /* Storage can be unavailable. */ }
    send('invitations', enabled);
  };
  $('invite-accept').onclick = () => send('invite-accept');
  $('invite-decline').onclick = () => { send('invite-decline'); $('unity-canvas').focus(); };
  $('mode').onchange = event => { cancelMic(); send('mode', event.target.value); };
  $('speak').onclick = speechToggle;
  $('end').onclick = () => { cancelMic(); stopAudio(); send('end'); };
  $('skip-voice').onclick = () => { stopAudio(); send('npc-done', state.speechId); };
  $('text-form').onsubmit = async event => {
    event.preventDefault(); const value = $('utterance').value.trim();
    if (!value || state?.phase !== 'Ready' || textPending) return;
    const language = sourceLanguageOf(value);
    if (language === 'en') { primeTranslator('en'); queueTranslation(value); send('text', value); $('utterance').value = ''; return; }
    textPending = true; $('text-form').querySelector('button').disabled = true; text('translation', '영어로 번역 중…'); primeTranslator('ko');
    try {
      const translated = await translateText(value, 'ko');
      if (state?.screen === 'talk' && state.phase === 'Ready') { submittedTranslation = {source:value, target:translated}; text('translation', translated); send('text', translated); $('utterance').value = ''; }
    } catch { notice('한국어 입력을 번역하지 못했습니다. 로컬 번역 모델 설정을 확인해 주세요.'); }
    finally { textPending = false; if (state?.phase === 'Ready') $('text-form').querySelector('button').disabled = false; }
  };
  document.addEventListener('focusin', event => send('focus', ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && state?.screen === 'invite') {
      event.preventDefault(); send('invite-decline'); $('unity-canvas').focus(); return;
    }
    if (event.code === 'Space' && !event.repeat && state?.screen === 'talk' && !['INPUT','TEXTAREA','SELECT','BUTTON'].includes(event.target.tagName)) {
      event.preventDefault(); event.stopImmediatePropagation(); speechToggle();
    }
  }, true);
  $('unity-canvas').oncontextmenu = event => event.preventDefault();
  window.addEventListener('blur', () => { if (state?.phase === 'Listening') { cancelMic(); send('cancel', '화면을 벗어나 마이크 입력을 취소했어요.'); } });
  window.languageTown = {receive, attach(instance) {
    unity = instance;
    try { if (window.localStorage?.getItem('language-town-street-invitations') === 'false') send('invitations', false); }
    catch { /* Keep the default when storage is unavailable. */ }
    if (state) receive(state);
  }};
  fetch('/api/health').then(r => r.json()).then(data => {
    remoteTranslationReady = !!data.translationAvailable || !!data.llmConfigured; sttAvailable = !!data.sttAvailable;
    text('api-status', (sttAvailable ? '실제 음성 인식 준비됨' : '음성 인식 모델 미설정') + ' · ' + (data.translationAvailable ? '실제 양방향 번역 준비됨' : '번역 모델 미설정') + ' · ' + (data.llmConfigured ? 'AI 대화 연결 가능 (체크 후 사용)' : 'NPC 대화·힌트는 규칙 기반'));
  }).catch(() => {});
})();
