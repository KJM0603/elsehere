'use strict';
(() => {
  const $ = id => document.getElementById(id);
  let unity, state, spoken = -1, recorder, micStream, audioChunks = [], transcript = '', stopping = false, voiceAllowed = false, micRun = 0, pendingMic = false, transcribeBusy = false;
  let reportKey = '', speaking = false, menuOpen = false, remoteTranslationReady = false, localTranslationReady = false, sttAvailable = null;
  let translationRevision = 0, translationTimer, translationBusy = false, queuedTranslation, translatedSnapshot, textPending = false;
  let npcTranslationRevision = 0, npcTranslationKey = '', npcTranslationBusy = false, npcSourceText = '', npcSourceLanguage = 'en';
  let wordMeaningRevision = 0, wordMeaningTimer;
  let hintTurnKey = '', hintWordTimer, hintWordRevision = 0, hintSourceKey = '', shownHintWords = '', sentenceHintShown = false;
  let submittedTranslation = null;
  let placeKey = '', fadeTimer, titleTimer;
  const SPACE_TITLES = {Town:'Main Street', Cafe:'Willow Cafe', Restaurant:'Olive Kitchen', Airport:'Departures', Home:'My Home'};
  const DECOR_NAMES = {bed:'침대', sofa:'소파', armchair:'안락의자', table:'탁자', chair:'의자', lamp:'스탠드', plant:'식물', bookshelf:'책장', rug:'러그', tv:'텔레비전'};
  const wordMeanings = new Map();
  const DAILY_HINT_LIMIT = 5, HINT_STORAGE_KEY = 'language-town-daily-npc-hints-v1';
  const translators = {}, translatorFailed = new Set();
  const send = (action, value = '') => unity?.SendMessage('Prototype', 'OnBrowserCommand', JSON.stringify({action, value: String(value)}));
  const text = (id, value) => { $(id).textContent = value || ''; };
  function node(tag, value, className) { const n = document.createElement(tag); if (value != null) n.textContent = value; if (className) n.className = className; return n; }
  function notice(message) { text('notice', message); $('notice').hidden = !message; }
  const sourceLanguageOf = value => /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(value) ? 'ko' : 'en';
  function localDay() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  function storedHintUsage() {
    try {
      const saved = JSON.parse(window.localStorage?.getItem(HINT_STORAGE_KEY));
      if (saved?.day === localDay() && Number.isInteger(saved.used) && saved.used >= 0) return saved;
    } catch { /* Private browsing may block storage; keep the current tab's count. */ }
    return null;
  }
  let hintUsage = storedHintUsage() || {day:localDay(), used:0};
  function hintsRemaining() {
    const day = localDay();
    if (hintUsage.day !== day) hintUsage = {day, used:0};
    const stored = storedHintUsage();
    if (stored && stored.used > hintUsage.used) hintUsage.used = stored.used;
    return Math.max(0, DAILY_HINT_LIMIT - hintUsage.used);
  }
  function spendHint() {
    if (hintsRemaining() < 1) return false;
    hintUsage.used++;
    try { window.localStorage?.setItem(HINT_STORAGE_KEY, JSON.stringify(hintUsage)); }
    catch { /* Still enforce the allowance in this tab. */ }
    return true;
  }
  function refreshNpcHintButton() {
    const remaining = hintsRemaining();
    const button = $('reveal-npc-translation');
    text('reveal-npc-translation', remaining ? `번역 힌트 보기 · 오늘 ${remaining}회 남음` : '오늘 번역 힌트 소진');
    button.disabled = npcTranslationBusy || remaining === 0;
  }
  function cancelTranslation() { translationRevision++; clearTimeout(translationTimer); queuedTranslation = null; translatedSnapshot = null; }
  function translatorFor(language) {
    if (!window.Translator?.create || translatorFailed.has(language)) return Promise.reject(new Error('browser_translator_unavailable'));
    if (!translators[language]) {
      translators[language] = window.Translator.create({
        sourceLanguage: language, targetLanguage: language === 'ko' ? 'en' : 'ko'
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
  async function translateWord(word, language) {
    // A hover should never trigger a potentially billable LLM request.
    if (localTranslationReady) return translateText(word, language);
    const translator = await translatorFor(language);
    return translator.translate(word);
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
  function clearWordMeaning() {
    wordMeaningRevision++; clearTimeout(wordMeaningTimer);
    $('word-meaning').className = 'word-guide';
    text('word-meaning', state?.screen === 'talk' ? '단어에 올리면 뜻 보기 · 무료' : '');
  }
  function showWordMeaning(word, language) {
    clearWordMeaning();
    $('word-meaning').className = '';
    const revision = wordMeaningRevision;
    const normalized = word.toLocaleLowerCase();
    const key = `${language}:${npcTranslationKey}:${normalized}`;
    const contextMeaning = normalized === 'excuse' && /\bexcuse me\b/i.test(npcSourceText) ? '실례합니다' :
      normalized === 'get' && /\bwhat can i get for you\b/i.test(npcSourceText) ? '드리다' :
      normalized === 'get' && /\bhow to get there\b/i.test(npcSourceText) ? '가다' : null;
    if (contextMeaning) { text('word-meaning', `${word} · ${contextMeaning}`); return; }
    if (wordMeanings.has(key)) { text('word-meaning', `${word} · ${wordMeanings.get(key)}`); return; }
    wordMeaningTimer = setTimeout(() => {
      if (revision !== wordMeaningRevision) return;
      text('word-meaning', `${word} · 뜻 찾는 중…`);
      void translateWord(word, language).then(meaning => {
        wordMeanings.set(key, meaning);
        if (wordMeanings.size > 200) wordMeanings.delete(wordMeanings.keys().next().value);
        if (revision === wordMeaningRevision && state?.screen === 'talk') text('word-meaning', `${word} · ${meaning}`);
      }).catch(() => {
        if (revision === wordMeaningRevision && state?.screen === 'talk') text('word-meaning', `${word} · 뜻을 찾을 수 없어요.`);
      });
    }, 180);
  }
  function renderNpcWords(value, language) {
    const parts = value.split(/([\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*)/u);
    $('npc-text').replaceChildren(...parts.filter(Boolean).map(part => {
      const piece = node('span', part);
      if (/^[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*$/u.test(part)) {
        piece.className = 'npc-word'; piece.tabIndex = 0;
        piece.setAttribute('role', 'button'); piece.setAttribute('aria-label', `${part} 뜻 보기`);
        piece.onmouseenter = piece.onfocus = () => showWordMeaning(part, language);
        piece.onmouseleave = piece.onblur = clearWordMeaning;
      }
      return piece;
    }));
  }
  function renderNpcTranslation(s, latest) {
    const key = latest?.text ? `${s.location}:${s.speechId}:${latest.text}` : '';
    if (key === npcTranslationKey) return;
    npcTranslationKey = key; npcTranslationRevision++; npcTranslationBusy = false;
    clearWordMeaning(); text('npc-translation', '');
    const button = $('reveal-npc-translation'); button.hidden = !key;
    if (!key) { $('npc-text').replaceChildren(); return; }
    npcSourceText = latest.text; npcSourceLanguage = sourceLanguageOf(latest.text);
    $('npc-translation').lang = npcSourceLanguage === 'en' ? 'ko' : 'en';
    renderNpcWords(latest.text, npcSourceLanguage);
    refreshNpcHintButton();
  }
  async function revealNpcTranslation() {
    if (state?.screen !== 'talk' || !npcTranslationKey || npcTranslationBusy || $('reveal-npc-translation').hidden) return;
    if (hintsRemaining() < 1) { refreshNpcHintButton(); return; }
    const revision = npcTranslationRevision;
    const target = npcSourceLanguage === 'en' ? '한국어' : 'English';
    npcTranslationBusy = true; $('reveal-npc-translation').disabled = true;
    text('npc-translation', `${target} · 번역 중…`);
    try {
      const result = await translateText(npcSourceText, npcSourceLanguage);
      if (revision !== npcTranslationRevision || state?.screen !== 'talk') return;
      if (!spendHint()) { text('npc-translation', '오늘 번역 힌트를 모두 사용했어요. 내일 다시 사용할 수 있어요.'); refreshNpcHintButton(); return; }
      text('npc-translation', `${target} · ${result}`);
      $('reveal-npc-translation').hidden = true;
    } catch {
      if (revision === npcTranslationRevision && state?.screen === 'talk')
        text('npc-translation', '번역 힌트를 사용할 수 없어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      if (revision === npcTranslationRevision) {
        npcTranslationBusy = false; refreshNpcHintButton();
      }
    }
  }
  const wordsOf = value => (value || '').match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || [];
  const normalizedWords = value => wordsOf(value).map(word => word.toLocaleLowerCase().replace('’', "'"));
  function nextHintWords(hint, partial) {
    const spoken = normalizedWords(partial);
    const example = wordsOf(hint.sentence);
    const exampleNormalized = example.map(word => word.toLocaleLowerCase().replace('’', "'"));
    if (spoken.length >= 2 && example.length) {
      for (let length = Math.min(5, spoken.length, example.length); length > 0; length--) {
        const tail = spoken.slice(-length);
        for (let index = 0; index <= example.length - length; index++) {
          if (tail.every((word, offset) => word === exampleNormalized[index + offset]))
            return example.slice(index + length, index + length + 2);
        }
      }
    }
    const spokenText = ` ${spoken.join(' ')} `;
    return (hint.words || []).filter(word => !spokenText.includes(` ${normalizedWords(word).join(' ')} `)).slice(0, 2);
  }
  function showHintWords(words) {
    const visible = words.filter(Boolean).slice(0, 2);
    const key = visible.join('\u001f');
    if (key === shownHintWords) return;
    shownHintWords = key;
    $('hint-words').replaceChildren(...visible.map(word => node('span', word)));
  }
  function cancelHintWordUpdate() { hintWordRevision++; clearTimeout(hintWordTimer); }
  function renderSpeakingHints(s) {
    const hint = s.hint || {};
    const turnKey = `${s.location}:${s.speechId}`;
    if (turnKey !== hintTurnKey) {
      cancelHintWordUpdate(); hintTurnKey = turnKey; hintSourceKey = ''; shownHintWords = '\u0000'; sentenceHintShown = false;
      text('hint-sentence', ''); text('hint-meaning', '');
      showHintWords((hint.words || []).slice(0, 2));
    }
    const sentenceButton = $('reveal-sentence-hint');
    sentenceButton.hidden = sentenceHintShown || !hint.sentence;
    if (s.phase !== 'Listening' || !s.partial?.trim()) {
      cancelHintWordUpdate(); hintSourceKey = '';
      if (s.phase === 'Ready' && !s.partial) showHintWords((hint.words || []).slice(0, 2));
      return;
    }
    const sourceKey = `${s.partial}\u001f${hint.sentence || ''}\u001f${(hint.words || []).join('\u001f')}`;
    if (sourceKey === hintSourceKey) return;
    hintSourceKey = sourceKey; cancelHintWordUpdate();
    const revision = hintWordRevision, speechId = s.speechId;
    hintWordTimer = setTimeout(() => {
      if (revision !== hintWordRevision || state?.screen !== 'talk' || state.phase !== 'Listening' || state.speechId !== speechId) return;
      showHintWords(nextHintWords(state.hint || {}, state.partial));
    }, s.inputMode === 'mock' ? 180 : 750);
  }
  function revealSentenceHint() {
    if (state?.screen !== 'talk' || sentenceHintShown || !state.hint?.sentence) return;
    sentenceHintShown = true;
    text('hint-sentence', state.hint.sentence);
    text('hint-meaning', state.hint.meaning);
    $('reveal-sentence-hint').hidden = true;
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
    const nextTime = r.location === 'Street' ? '다음에는 across the square, on your left처럼 명확히 길을 알려 주세요.' :
      r.location === 'Taxi' ? '다음에는 To the airport, please처럼 목적지를 또렷하게 말해 보세요.' : '다음에는 please, Could I have…를 사용해 보세요.';
    root.append(node('p', '연습한 표현: ' + (r.practicedExpressions?.join(' · ') || nextTime), 'muted'));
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
  // A short fade marks every move between separate spaces, including the taxi ride.
  function renderSpace(s, old) {
    const key = s.screen === 'ride' ? 'ride' : s.space || 'Town';
    if (old && key !== placeKey) {
      const fade = $('fade'); fade.classList?.add('on'); clearTimeout(fadeTimer);
      fadeTimer = setTimeout(() => fade.classList?.remove('on'), 90);
      if (key !== 'ride' && SPACE_TITLES[key]) {
        text('space-title', SPACE_TITLES[key]); $('space-title').hidden = false; clearTimeout(titleTimer);
        titleTimer = setTimeout(() => { $('space-title').hidden = true; }, 1800);
      }
    }
    placeKey = key;
  }
  function renderLook(s) {
    const roaming = s.screen === 'explore' || s.screen === 'decorate';
    $('crosshair').hidden = !roaming;
    $('look-label').hidden = !roaming || !s.lookEn;
    text('look-en', s.lookEn); text('look-ko', s.lookKo);
  }
  function renderStudio(s) {
    $('decor-button').hidden = s.screen !== 'explore' || s.space !== 'Home';
    $('decor-panel').hidden = s.screen !== 'decorate';
    $('avatar-panel').hidden = s.screen !== 'avatar';
    $('ride-banner').hidden = s.screen !== 'ride';
    text('ride-text', s.rideDestination ? `목적지 · ${s.rideDestination}` : '');
    text('decor-status', s.holding ? `${DECOR_NAMES[s.holding] || s.holding} 옮기는 중 · 클릭해서 놓기 · R 돌리기` :
      '가구를 고르거나, 놓인 가구를 가운데 점으로 가리키고 클릭하세요.');
    document.querySelectorAll('[data-wall]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.wall === s.wall)));
    document.querySelectorAll('[data-floor]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.floor === s.floor)));
    document.querySelectorAll('[data-avatar]').forEach(b => {
      const [part, value] = b.dataset.avatar.split(':');
      b.setAttribute('aria-pressed', String(String(s.avatar?.[part] || '').toUpperCase() === value.toUpperCase()));
    });
  }
  function receive(s) {
    const old = state; state = s;
    renderSpace(s, old); renderLook(s); renderStudio(s);
    renderMenu(); $('conversation').hidden = s.screen !== 'talk'; $('reports').hidden = s.screen !== 'reports';
    $('invitation').hidden = s.screen !== 'invite';
    $('controls').hidden = s.screen !== 'explore' && s.screen !== 'decorate';
    $('interact').hidden = s.screen !== 'explore' || !s.actionLabel;
    $('reports-button').disabled = s.screen !== 'explore' && s.screen !== 'reports';
    $('avatar-button').hidden = s.screen !== 'explore';
    text('nearby', s.nearby); text('talk-button', s.actionLabel || 'E · 대화하기');
    text('view-label', s.firstPerson ? '1인칭' : '3인칭');
    $('difficulty').value = s.difficulty; $('api').checked = s.useApi;
    $('invitations').checked = s.streetInvitationsEnabled !== false;
    if (s.screen === 'invite') {
      text('invitation-npc', s.invitationNpc || 'NPC'); text('invitation-reason', s.invitationReason);
      if (old?.screen !== 'invite') $('invite-accept').focus();
    }
    if (old?.screen === 'talk' && s.screen !== 'talk') {
      cancelMic(); stopAudio(); submittedTranslation = null; text('translation', '');
      npcTranslationRevision++; npcTranslationKey = ''; npcTranslationBusy = false;
      clearWordMeaning(); text('npc-translation', ''); $('reveal-npc-translation').hidden = true;
      cancelHintWordUpdate(); hintTurnKey = ''; hintSourceKey = ''; sentenceHintShown = false;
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
    const latest = [...s.turns].reverse().find(t => t.role === 'assistant');
    renderNpcTranslation(s, latest);
    text('transcript', (submittedTranslation && s.partial === submittedTranslation.target ? submittedTranslation.source : s.partial) || '마음속 문장을 천천히 꺼내 보세요.');
    $('mode').value = s.inputMode; $('mode').disabled = listening || s.phase === 'Processing';
    $('speak').disabled = !(ready || listening); text('speak', listening ? 'Space · 발화 마치기' : 'Space · 발화 시작');
    $('speak').hidden = s.inputMode === 'text'; $('utterance').disabled = !ready; $('text-form').querySelector('button').disabled = !ready;
    text('input-note', s.inputMode === 'mock' ? '샘플 발화는 마이크를 사용하지 않습니다. Space를 다시 누르면 현재 문장을 제출합니다.' : s.inputMode === 'voice' ? 'Space로 녹음을 시작·종료하세요. 한국어와 영어를 자동 인식하며 한국어는 영어로 바꿔 NPC에게 전달합니다.' : '영어·한국어를 구분해 번역합니다. 한국어 입력은 영어로 바꿔 NPC에게 전달합니다.');
    $('skip-voice').hidden = s.phase !== 'NpcSpeaking';
    $('hint-card').hidden = s.difficulty === 'Immersion' || s.stage === 'complete';
    renderSpeakingHints(s);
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
  $('talk-button').onclick = () => { send('talk'); $('unity-canvas').focus(); }; $('reports-button').onclick = () => send('reports');
  // Panel clicks hand keyboard focus back to the 3D view so R, X, Esc and WASD keep working.
  const command = (action, value) => () => { send(action, value); $('unity-canvas').focus(); };
  $('avatar-button').onclick = command('avatar-start'); $('avatar-done').onclick = command('avatar-done');
  $('decor-button').onclick = command('decor-start'); $('decor-done').onclick = command('decor-end');
  $('decor-rotate').onclick = command('decor-rotate'); $('decor-delete').onclick = command('decor-delete'); $('decor-cancel').onclick = command('decor-cancel');
  document.querySelectorAll('[data-decor]').forEach(b => b.onclick = command('decor-add', b.dataset.decor));
  document.querySelectorAll('[data-wall]').forEach(b => b.onclick = command('decor-wall', b.dataset.wall));
  document.querySelectorAll('[data-floor]').forEach(b => b.onclick = command('decor-floor', b.dataset.floor));
  document.querySelectorAll('[data-avatar]').forEach(b => b.onclick = () => send('avatar-set', b.dataset.avatar));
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
  $('reveal-npc-translation').onclick = revealNpcTranslation;
  $('reveal-sentence-hint').onclick = revealSentenceHint;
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
    localTranslationReady = !!data.translationAvailable;
    remoteTranslationReady = localTranslationReady || !!data.llmConfigured; sttAvailable = !!data.sttAvailable;
    text('api-status', (sttAvailable ? '실제 음성 인식 준비됨' : '음성 인식 모델 미설정') + ' · ' + (data.translationAvailable ? '실제 양방향 번역 준비됨' : '번역 모델 미설정') + ' · ' + (data.llmConfigured ? 'AI 대화 연결 가능 (체크 후 사용)' : 'NPC 대화·힌트는 규칙 기반'));
  }).catch(() => {});
})();
