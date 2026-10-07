'use strict';
(() => {
  const $ = id => document.getElementById(id);
  let unity, state, spoken = -1, recognition, transcript = '', stopping = false, voiceAllowed = false, micRun = 0, pendingMic = false;
  let reportKey = '', speaking = false;
  const send = (action, value = '') => unity?.SendMessage('Prototype', 'OnBrowserCommand', JSON.stringify({action, value: String(value)}));
  const text = (id, value) => { $(id).textContent = value || ''; };
  function node(tag, value, className) { const n = document.createElement(tag); if (value != null) n.textContent = value; if (className) n.className = className; return n; }
  function notice(message) { text('notice', message); $('notice').hidden = !message; }
  function stopAudio() { window.speechSynthesis?.cancel(); speaking = false; }
  function cancelMic() { micRun++; pendingMic = false; stopping = false; if (recognition) { recognition.onend = null; recognition.abort(); recognition = null; } }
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
    root.append(node('p', '연습한 표현: ' + (r.practicedExpressions?.join(' · ') || '다음에는 please, Could I have…를 사용해 보세요.'), 'muted'));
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
    $('explore').hidden = s.screen !== 'explore'; $('conversation').hidden = s.screen !== 'talk'; $('reports').hidden = s.screen !== 'reports';
    $('controls').hidden = s.screen !== 'explore'; $('interact').hidden = s.screen !== 'explore' || !s.nearby;
    $('reports-button').disabled = s.screen === 'talk';
    text('nearby', s.nearby); text('talk-button', s.nearby === 'Home' ? 'E · 학습 기록 보기' : 'E · 대화 시작');
    text('view-label', s.firstPerson ? '1인칭' : '3인칭');
    $('difficulty').value = s.difficulty; $('api').checked = s.useApi;
    if (old?.screen === 'talk' && s.screen !== 'talk') { cancelMic(); stopAudio(); }
    if (s.notice !== old?.notice) notice(s.notice);
    if (s.screen === 'reports') renderReports(s);
    if (s.screen !== 'talk') return;
    text('location', s.location.toUpperCase()); text('npc', s.npc); text('provider', s.provider);
    const ready = s.phase === 'Ready', listening = s.phase === 'Listening';
    const labels = {NpcSpeaking:'NPC가 말하고 있어요',Ready:'지금 말할 수 있어요',Listening:'듣고 있어요',Processing:'답변을 준비하고 있어요',Finished:'대화 완료'};
    text('phase', labels[s.phase]); $('phase').className = 'status' + (ready || listening ? ' ready' : '');
    text('speech-label', listening ? 'LISTENING TO YOU' : ready ? 'YOUR TURN' : 'ONE MOMENT');
    const latest = [...s.turns].reverse().find(t => t.role === 'assistant'); text('npc-text', latest?.text);
    text('transcript', s.partial || '마음속 문장을 천천히 꺼내 보세요.');
    $('mode').value = s.inputMode; $('mode').disabled = listening || s.phase === 'Processing';
    $('speak').disabled = !(ready || listening); text('speak', listening ? 'Space · 발화 마치기' : 'Space · 발화 시작');
    $('speak').hidden = s.inputMode === 'text'; $('utterance').disabled = !ready; $('text-form').querySelector('button').disabled = !ready;
    text('input-note', s.inputMode === 'mock' ? '샘플 발화는 마이크를 사용하지 않습니다. Space를 다시 누르면 현재 문장을 제출합니다.' : s.inputMode === 'voice' ? 'Space를 눌러 시작하고, 다시 눌러 최종 문장을 제출하세요. 실제 인식에는 네트워크가 필요할 수 있습니다.' : '영어 문장을 입력하고 보내기를 누르세요.');
    $('skip-voice').hidden = s.phase !== 'NpcSpeaking';
    $('hint-card').hidden = s.difficulty === 'Immersion' || s.stage === 'complete';
    const hints = s.hint || {}; $('hint-words').replaceChildren(...(hints.words || []).map(w => node('span', w)));
    text('hint-sentence', hints.sentence); text('hint-meaning', hints.meaning);
    npcVoice(s);
  }
  function startMic() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { notice('이 브라우저는 음성 인식을 지원하지 않아요. 텍스트 또는 Mock 입력을 선택해 주세요.'); send('mode', 'text'); return; }
    if (!voiceAllowed) { $('voice-consent').showModal(); return; }
    if (state?.phase !== 'Ready' || pendingMic) return;
    stopAudio(); cancelMic(); const token = ++micRun; transcript = ''; stopping = false; pendingMic = true;
    recognition = new SpeechRecognition(); recognition.lang = 'en-US'; recognition.interimResults = true; recognition.continuous = true;
    send('listen');
    recognition.onresult = event => {
      if (token !== micRun) return;
      transcript = Array.from(event.results).map(r => r[0].transcript).join(' ').trim(); send('partial', transcript);
    };
    recognition.onerror = event => {
      if (token !== micRun) return;
      cancelMic(); send('cancel', '마이크 인식 실패 (' + event.error + '). 권한을 확인하거나 텍스트 입력을 사용해 주세요.');
    };
    recognition.onend = () => {
      if (token !== micRun) return;
      if (stopping) { pendingMic = false; recognition = null; send('submit', transcript); stopping = false; }
      else { pendingMic = false; recognition = null; notice('마이크 인식이 끝났어요. Space로 현재 문장을 제출하거나 대화를 마칠 수 있어요.'); }
    };
    try { recognition.start(); } catch { cancelMic(); send('cancel', '마이크를 시작하지 못했어요. 텍스트 입력을 사용해 주세요.'); }
  }
  function speechToggle() {
    if (!state || state.screen !== 'talk') return;
    if (state.inputMode === 'mock') { send('mock'); return; }
    if (state.inputMode !== 'voice') return;
    if (state.phase === 'Listening') {
      stopping = true;
      if (recognition) {
        const token = micRun; recognition.stop();
        setTimeout(() => { if (token === micRun && stopping) { const value = transcript; cancelMic(); send('submit', value); } }, 1800);
      } else { send('submit', transcript); stopping = false; }
    } else if (state.phase === 'Ready') startMic();
  }
  $('consent-yes').onclick = () => { voiceAllowed = true; $('voice-consent').close(); startMic(); };
  $('consent-cancel').onclick = () => { $('voice-consent').close(); send('mode', 'text'); };
  document.querySelectorAll('[data-travel]').forEach(b => b.onclick = () => { send('travel', b.dataset.travel); $('unity-canvas').focus(); });
  $('talk-button').onclick = () => send('talk'); $('reports-button').onclick = () => send('reports');
  $('close-reports').onclick = () => { send('close'); $('unity-canvas').focus(); }; $('brand').onclick = event => { event.preventDefault(); send('close'); };
  $('difficulty').onchange = event => send('difficulty', event.target.value);
  $('api').onchange = event => send('api', event.target.checked);
  $('mode').onchange = event => { cancelMic(); send('mode', event.target.value); };
  $('speak').onclick = speechToggle;
  $('end').onclick = () => { cancelMic(); stopAudio(); send('end'); };
  $('skip-voice').onclick = () => { stopAudio(); send('npc-done', state.speechId); };
  $('text-form').onsubmit = event => { event.preventDefault(); const value = $('utterance').value.trim(); if (value && state?.phase === 'Ready') { send('text', value); $('utterance').value = ''; } };
  document.addEventListener('focusin', event => send('focus', ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)));
  document.addEventListener('keydown', event => {
    if (event.code === 'Space' && !event.repeat && state?.screen === 'talk' && !['INPUT','TEXTAREA','SELECT','BUTTON'].includes(event.target.tagName)) {
      event.preventDefault(); event.stopImmediatePropagation(); speechToggle();
    }
  }, true);
  $('unity-canvas').oncontextmenu = event => event.preventDefault();
  window.addEventListener('blur', () => { if (state?.phase === 'Listening') { cancelMic(); send('cancel', '화면을 벗어나 마이크 입력을 취소했어요.'); } });
  window.languageTown = {receive, attach(instance) { unity = instance; if (state) receive(state); }};
  fetch('/api/health').then(r => r.json()).then(data => { text('api-status', data.llmConfigured ? 'AI 제공자 설정됨 · 연결을 켜서 사용하세요' : '기본: 로컬 시나리오 연습 · 외부 AI 미설정'); }).catch(() => {});
})();
