const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../unity/Assets/WebGLTemplates/LanguageTown/town.js'), 'utf8');

function fixture(options = {}) {
  const nodes = new Map(), sent = [], recorders = [], timers = new Map();
  let nextTimer = 1;
  const storage = new Map(options.storage || []);
  class Element {
    constructor(tagName = 'DIV') { this.tagName = tagName; this.children = []; this._textContent = ''; this.value = ''; this.hidden = false; }
    get classList() { const set = (this._classes ||= new Set()); return {add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c)}; }
    get textContent() { return this._textContent + this.children.map(child => child.textContent).join(''); }
    set textContent(value) { this._textContent = value; this.children = []; }
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this._textContent = ''; this.children = items; }
    setAttribute(name, value) { (this.attributes ||= {})[name] = value; }
    focus() {}
    querySelector() { return this.button ||= new Element('BUTTON'); }
    showModal() { this.open = true; }
    close() { this.open = false; }
  }
  const get = id => { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); };
  class Recorder {
    constructor() { this.state = 'inactive'; this.mimeType = 'audio/webm'; recorders.push(this); }
    static isTypeSupported() { return true; }
    start() { this.state = 'recording'; }
    emit() { this.ondataavailable?.({data:new Blob(['audio'], {type:this.mimeType})}); }
    stop() { this.state = 'inactive'; this.emit(); this.onstop?.(); }
  }
  const window = {MediaRecorder: Recorder, Translator: options.Translator, addEventListener() {},
    localStorage:{getItem:key => storage.get(key) ?? null, setItem:(key,value) => storage.set(key,value)}};
  const navigator = {mediaDevices:{getUserMedia: options.getUserMedia || (async () => ({getTracks:() => [{stop(){}}]}))}};
  const document = {getElementById: get, createElement: tag => new Element(tag), querySelectorAll: () => [], addEventListener() {}};
  const fetch = async (url, init) => {
    if (url === '/api/health') return {json:async () => ({sttAvailable:true,
      translationAvailable:options.localTranslationReady ?? !!(options.localTranslation || options.translate),
      llmConfigured:!!options.llmConfigured})};
    if (url === '/api/transcribe') return {ok:true,json:async () => ({text:options.transcript || 'a latte'})};
    if (url === '/api/translate' && (options.localTranslation || options.translate)) {
      const translated = options.translate ? await options.translate(JSON.parse(init.body)) : options.localTranslation;
      return {ok:true,json:async () => ({text:translated,provider:'nllb'})};
    }
    throw new Error('offline');
  };
  const setTimeout = callback => { const id = nextTimer++; timers.set(id, callback); return id; };
  const clearTimeout = id => { timers.delete(id); };
  vm.runInNewContext(source, {window, navigator, document, setTimeout, clearTimeout, fetch, URL, Blob});
  window.languageTown.attach({SendMessage: (_object, _method, json) => sent.push(JSON.parse(json))});
  const receive = overrides => window.languageTown.receive({screen:'talk',phase:'Ready',location:'Cafe',npc:'Mia',provider:'local',difficulty:'Beginner',
    inputMode:'voice',stage:'order',partial:'',nearby:'Cafe',hint:{words:[],sentence:'',meaning:''},turns:[],archive:{reports:[]},report:{id:''},speechId:1,...overrides});
  return {get, sent, recorders, receive, storage, runTimers() { const queued = [...timers.values()]; timers.clear(); queued.forEach(callback => callback()); }};
}

const flush = () => new Promise(resolve => setImmediate(resolve));

test('empty serialized report object renders archive, not a fabricated report', () => {
  const f = fixture();
  f.receive({screen:'reports',archive:{reports:[{id:'saved',location:'Cafe',success:true,endedAt:'2026-10-07T08:00:00Z',difficulty:'Beginner',userTurns:5}]}});
  assert.equal(f.get('report-content').children[0].className, 'report-list');
  f.get('report-content').children[0].children[0].onclick();
  assert.deepEqual(f.sent.at(-1), {action:'report',value:'saved'});
});

test('street report suggests direction phrases rather than ordering phrases', () => {
  const f = fixture();
  f.receive({screen:'reports',report:{id:'street',location:'Street',success:true,userTurns:1,durationSeconds:8,
    averageLatencyMs:1,difficulty:'Beginner',feedback:'Goal completed.',practicedExpressions:[],turns:[]}});
  const content = f.get('report-content').children.map(child => child.textContent).join(' ');
  assert.match(content, /across the square/);
  assert.doesNotMatch(content, /Could I have/);
});

test('street invitation asks before starting, allows decline, and can be disabled persistently', () => {
  const f = fixture();
  f.receive({screen:'invite',invitationNpc:'Alex',invitationReason:'Willow Cafe로 가는 길을 찾고 있어요.',streetInvitationsEnabled:true});
  assert.equal(f.get('invitation').hidden, false);
  assert.equal(f.get('conversation').hidden, true);
  assert.equal(f.get('reports-button').disabled, true);
  assert.equal(f.get('invitation-reason').textContent, 'Willow Cafe로 가는 길을 찾고 있어요.');
  f.get('invite-decline').onclick();
  assert.deepEqual(f.sent.at(-1), {action:'invite-decline',value:''});
  f.receive({screen:'explore',streetInvitationsEnabled:true});
  f.get('invitations').checked = false;
  f.get('invitations').onchange({target:f.get('invitations')});
  assert.deepEqual(f.sent.at(-1), {action:'invitations',value:'false'});
  assert.equal(f.storage.get('language-town-street-invitations'), 'false');
  f.receive({screen:'invite',invitationNpc:'Alex',streetInvitationsEnabled:true});
  f.get('invite-accept').onclick();
  assert.deepEqual(f.sent.at(-1), {action:'invite-accept',value:''});
});

test('saved invitation opt-out is applied when Unity attaches', () => {
  const f = fixture({storage:[['language-town-street-invitations','false']]});
  assert.deepEqual(f.sent.at(-1), {action:'invitations',value:'false'});
});

test('microphone needs consent and live transcript never submits by itself', async () => {
  const f = fixture(); f.receive(); f.get('speak').onclick();
  assert.equal(f.get('voice-consent').open, true);
  assert.equal(f.recorders.length, 0);
  f.get('consent-yes').onclick();
  await flush();
  assert.deepEqual(f.sent.at(-1), {action:'listen',value:''});
  f.receive({phase:'Listening'});
  f.recorders[0].emit(); await flush();
  assert.deepEqual(f.sent.at(-1), {action:'partial',value:'a latte'});
  assert.equal(f.sent.filter(c => c.action === 'submit').length, 0);
  f.get('speak').onclick();
  await flush();
  assert.deepEqual(f.sent.at(-1), {action:'submit',value:'a latte'});
});

test('microphone permission error recovers without submitting', async () => {
  const f = fixture({getUserMedia:async () => { throw new Error('not-allowed'); }});
  f.receive(); f.get('speak').onclick(); f.get('consent-yes').onclick(); await flush();
  assert.equal(f.sent.at(-1).action, 'cancel');
  assert.equal(f.sent.filter(c => c.action === 'submit').length, 0);
});

test('processing locks input and immersion removes hint panel', () => {
  const f = fixture(); f.receive({phase:'Processing',difficulty:'Immersion'});
  assert.equal(f.get('utterance').disabled, true);
  assert.equal(f.get('speak').disabled, true);
  assert.equal(f.get('hint-card').hidden, true);
});

test('speaking changes only next-word hints after a stable partial, while the sentence remains on request', () => {
  const f = fixture();
  const hint = {words:['latte','coffee','recommend'],sentence:"I'd like a latte, please.",meaning:'라테 한 잔 주세요.'};
  f.receive({hint});
  assert.equal(f.get('hint-words').textContent, 'lattecoffee');
  assert.equal(f.get('hint-sentence').textContent, '');
  assert.equal(f.get('reveal-sentence-hint').hidden, false);
  f.receive({phase:'Listening',partial:"I'd like a",hint});
  assert.equal(f.get('hint-words').textContent, 'lattecoffee');
  f.runTimers();
  assert.equal(f.get('hint-words').textContent, 'latteplease');
  f.get('reveal-sentence-hint').onclick();
  assert.equal(f.get('hint-sentence').textContent, "I'd like a latte, please.");
  assert.equal(f.get('hint-meaning').textContent, '라테 한 잔 주세요.');
  assert.equal(f.storage.size, 0, 'sentence guidance does not consume NPC translation hints');
  f.receive({phase:'Listening',partial:"I'd like a latte",hint:{...hint,sentence:'Could I have a hot latte, please?'}});
  f.runTimers();
  assert.equal(f.get('hint-sentence').textContent, "I'd like a latte, please.", 'an opened sentence never changes mid-turn');
  f.receive({speechId:2,phase:'Ready',partial:'',hint:{words:['hot','iced'],sentence:'Hot, please.',meaning:'따뜻하게 주세요.'}});
  assert.equal(f.get('hint-sentence').textContent, '');
  assert.equal(f.get('hint-words').textContent, 'hoticed');
  assert.equal(f.get('reveal-sentence-hint').hidden, false);
});

test('a corrected partial replaces pending word guidance and stopping speech cancels it', () => {
  const f = fixture();
  const hint = {words:['latte','coffee'],sentence:"I'd like a latte, please.",meaning:''};
  f.receive({hint});
  f.receive({phase:'Listening',partial:"I'd like a",hint});
  f.receive({phase:'Listening',partial:'Could I have',hint:{...hint,sentence:'Could I have a hot latte, please?'}});
  f.runTimers();
  assert.equal(f.get('hint-words').textContent, 'ahot');
  f.receive({phase:'Listening',partial:'Could I have a hot',hint});
  f.receive({phase:'Processing',partial:'Could I have a hot',hint});
  f.runTimers();
  assert.equal(f.get('hint-words').textContent, 'ahot');
});

test('text input submits once only in Ready state', () => {
  const f = fixture(); f.receive(); f.get('utterance').value = 'Hot, please';
  f.get('text-form').onsubmit({preventDefault() {}});
  assert.deepEqual(f.sent.at(-1), {action:'text',value:'Hot, please'});
  f.receive({phase:'Processing'}); f.get('utterance').value = 'duplicate';
  const count = f.sent.length; f.get('text-form').onsubmit({preventDefault() {}});
  assert.equal(f.sent.length, count);
});

test('place list stays hidden over the town until opened', () => {
  const f = fixture(); f.receive({screen:'explore'});
  assert.equal(f.get('explore').hidden, true);
  f.get('menu-button').onclick();
  assert.equal(f.get('explore').hidden, false);
  assert.equal(f.get('menu-button').attributes['aria-expanded'], 'true');
  f.get('menu-button').onclick();
  assert.equal(f.get('explore').hidden, true);
});

test('mixed Korean and English speech translates automatically before NPC submission', async () => {
  const f = fixture({transcript:'라테 한 잔 주세요 I would like a latte', Translator: {create: async () => ({translate: async () => "I'd like a latte"})}});
  f.receive();
  f.get('speak').onclick(); f.get('consent-yes').onclick();
  await flush();
  f.receive({phase:'Listening'});
  f.recorders[0].emit(); await flush();
  f.get('speak').onclick();
  await flush(); await flush();
  assert.deepEqual(f.sent.at(-1), {action:'submit',value:"I'd like a latte"});
  assert.equal(f.get('translation').textContent, "I'd like a latte");
});

test('local translation handles Korean microphone input when browser Translator is absent', async () => {
  const f = fixture({transcript:'라테 한 잔 주세요.', localTranslation:'Give me a latte.'});
  f.receive(); await flush();
  f.get('speak').onclick(); f.get('consent-yes').onclick(); await flush();
  f.receive({phase:'Listening'});
  f.get('speak').onclick(); await flush(); await flush();
  assert.deepEqual(f.sent.at(-1), {action:'submit',value:'Give me a latte.'});
});

test('ready local translation does not download a browser language pack', async () => {
  let creates = 0;
  const f = fixture({localTranslation:'Give me a latte.', Translator:{create:async () => { creates++; return {translate:async () => 'wrong'}; }}});
  f.receive({inputMode:'text'}); await flush();
  f.get('utterance').value = '라테 한 잔 주세요.';
  await f.get('text-form').onsubmit({preventDefault() {}});
  assert.equal(creates, 0);
  assert.deepEqual(f.sent.at(-1), {action:'text',value:'Give me a latte.'});
  f.receive({inputMode:'text', phase:'Processing', partial:'Give me a latte.'});
  assert.equal(f.get('transcript').textContent, '라테 한 잔 주세요.');
  assert.equal(f.get('translation').textContent, 'Give me a latte.');
});

test('NPC dialogue keeps its original English and reveals Korean only when the hint is requested', async () => {
  const requests = [];
  const f = fixture({localTranslation:'윌로 카페에 오신 것을 환영합니다!',
    translate:async payload => { requests.push(payload); return '윌로 카페에 오신 것을 환영합니다!'; }});
  await flush();
  const turns = [{role:'assistant',text:'Welcome to Willow Cafe!'}];
  f.receive({phase:'NpcSpeaking',turns});
  assert.equal(f.get('npc-text').textContent, 'Welcome to Willow Cafe!');
  assert.equal(f.get('npc-translation').textContent, '');
  assert.equal(requests.length, 0);
  f.get('reveal-npc-translation').onclick();
  assert.match(f.get('npc-translation').textContent, /번역 중/);
  await flush();
  assert.equal(f.get('npc-translation').textContent, '한국어 · 윌로 카페에 오신 것을 환영합니다!');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].sourceLanguage, 'en');
  f.receive({phase:'Ready',turns});
  assert.equal(requests.length, 1);
  assert.equal(f.get('npc-translation').textContent, '한국어 · 윌로 카페에 오신 것을 환영합니다!');
});

test('a late NPC translation cannot overwrite the next line or remain after dialogue closes', async () => {
  const pending = [];
  const f = fixture({translate:payload => new Promise(resolve => pending.push({payload,resolve}))});
  await flush();
  f.receive({phase:'NpcSpeaking',speechId:1,turns:[{role:'assistant',text:'First line.'}]});
  f.get('reveal-npc-translation').onclick();
  f.receive({phase:'NpcSpeaking',speechId:2,turns:[{role:'assistant',text:'Second line.'}]});
  f.get('reveal-npc-translation').onclick();
  assert.equal(pending.length, 2);
  pending[1].resolve('두 번째 문장'); await flush(); await flush();
  assert.equal(f.get('npc-translation').textContent, '한국어 · 두 번째 문장');
  pending[0].resolve('첫 번째 문장'); await flush(); await flush();
  assert.equal(f.get('npc-translation').textContent, '한국어 · 두 번째 문장');
  f.receive({screen:'explore'});
  assert.equal(f.get('npc-translation').textContent, '');
});

test('hovering or focusing an NPC word shows its meaning without revealing the whole sentence', async () => {
  const f = fixture({translate:async payload => payload.partial === 'Welcome' ? '환영합니다' : '다른 뜻'});
  await flush();
  f.receive({phase:'NpcSpeaking',turns:[{role:'assistant',text:'Welcome to Willow Cafe!'}]});
  const word = f.get('npc-text').children.find(child => child.textContent === 'Welcome');
  assert.ok(word);
  word.onmouseenter(); f.runTimers(); await flush(); await flush();
  assert.equal(f.get('word-meaning').textContent, 'Welcome · 환영합니다');
  assert.equal(f.get('npc-translation').textContent, '');
  assert.equal(f.storage.has('language-town-daily-npc-hints-v1'), false);
  word.onmouseleave();
  assert.equal(f.get('word-meaning').textContent, '단어에 올리면 뜻 보기 · 무료');
});

test('word hover never invokes a billable LLM translation when the local model is unavailable', async () => {
  let remoteCalls = 0;
  const f = fixture({localTranslationReady:false,llmConfigured:true,
    translate:async () => { remoteCalls++; return 'remote'; },
    Translator:{create:async () => ({translate:async () => '환영합니다'})}});
  await flush(); f.receive({phase:'NpcSpeaking',turns:[{role:'assistant',text:'Welcome!'}]});
  f.get('npc-text').children.find(child => child.textContent === 'Welcome').onfocus();
  f.runTimers(); await flush(); await flush();
  assert.equal(f.get('word-meaning').textContent, 'Welcome · 환영합니다');
  assert.equal(remoteCalls, 0);
});

test('common NPC phrases use contextual word meanings instead of misleading isolated translations', async () => {
  let remoteCalls = 0;
  const f = fixture({translate:async () => { remoteCalls++; return '변명'; }});
  await flush(); f.receive({phase:'NpcSpeaking',turns:[{role:'assistant',text:'Excuse me! Could you tell me how to get there?'}]});
  f.get('npc-text').children.find(child => child.textContent === 'Excuse').onmouseenter();
  assert.equal(f.get('word-meaning').textContent, 'Excuse · 실례합니다');
  assert.equal(remoteCalls, 0);
});

test('NPC sentence hints use a five-per-day allowance, persist, and stop before translating when exhausted', async () => {
  const requests = [];
  const f = fixture({translate:async payload => { requests.push(payload.partial); return '한국어 뜻'; }});
  await flush();
  for (let i = 1; i <= 5; i++) {
    f.receive({phase:'NpcSpeaking',speechId:i,turns:[{role:'assistant',text:`Line ${i}.`}]});
    assert.match(f.get('reveal-npc-translation').textContent, new RegExp(`오늘 ${6 - i}회 남음`));
    f.get('reveal-npc-translation').onclick(); await flush(); await flush();
    assert.equal(f.get('npc-translation').textContent, '한국어 · 한국어 뜻');
    assert.equal(JSON.parse(f.storage.get('language-town-daily-npc-hints-v1')).used, i);
    f.get('reveal-npc-translation').onclick(); await flush();
    assert.equal(JSON.parse(f.storage.get('language-town-daily-npc-hints-v1')).used, i);
  }
  f.receive({phase:'NpcSpeaking',speechId:6,turns:[{role:'assistant',text:'Line 6.'}]});
  assert.equal(f.get('reveal-npc-translation').disabled, true);
  assert.equal(f.get('reveal-npc-translation').textContent, '오늘 번역 힌트 소진');
  f.get('reveal-npc-translation').onclick(); await flush();
  assert.equal(requests.length, 5);
  const reopened = fixture({storage:f.storage,localTranslation:'다시 번역'});
  await flush(); reopened.receive({phase:'NpcSpeaking',turns:[{role:'assistant',text:'Another line.'}]});
  assert.equal(reopened.get('reveal-npc-translation').disabled, true);
});

test('yesterday’s hint use resets and a failed translation does not spend a hint', async () => {
  const f = fixture({storage:[['language-town-daily-npc-hints-v1',JSON.stringify({day:'2000-01-01',used:5})]],
    translate:async () => { throw new Error('offline'); }});
  await flush(); f.receive({phase:'NpcSpeaking',turns:[{role:'assistant',text:'Hello.'}]});
  assert.match(f.get('reveal-npc-translation').textContent, /오늘 5회 남음/);
  f.get('reveal-npc-translation').onclick(); await flush(); await flush();
  assert.match(f.get('npc-translation').textContent, /사용할 수 없어요/);
  assert.match(f.get('reveal-npc-translation').textContent, /오늘 5회 남음/);
});

test('exploring shows the nearest action and the English and Korean name under the centre dot', () => {
  const f = fixture();
  f.receive({screen:'explore',space:'Town',nearby:'Willow Cafe',actionLabel:'E · 들어가기',lookEn:'door',lookKo:'문'});
  assert.equal(f.get('interact').hidden, false);
  assert.equal(f.get('talk-button').textContent, 'E · 들어가기');
  assert.equal(f.get('crosshair').hidden, false);
  assert.equal(f.get('look-label').hidden, false);
  assert.equal(f.get('look-en').textContent + ' ' + f.get('look-ko').textContent, 'door 문');
  f.receive({screen:'explore',space:'Town',nearby:'',actionLabel:'',lookEn:'',lookKo:''});
  assert.equal(f.get('interact').hidden, true);
  assert.equal(f.get('look-label').hidden, true);
  f.get('talk-button').onclick();
  assert.deepEqual(f.sent.at(-1), {action:'talk',value:''});
});

test('moving to a separate space fades the view and names the new place', () => {
  const f = fixture();
  f.receive({screen:'explore',space:'Town',actionLabel:''});
  assert.equal(f.get('fade').classList.contains('on'), false);
  f.receive({screen:'explore',space:'Cafe',actionLabel:''});
  assert.equal(f.get('fade').classList.contains('on'), true);
  assert.equal(f.get('space-title').textContent, 'Willow Cafe');
  assert.equal(f.get('space-title').hidden, false);
  f.runTimers();
  assert.equal(f.get('fade').classList.contains('on'), false);
  assert.equal(f.get('space-title').hidden, true);
});

test('a taxi ride hides walking controls and shows the destination', () => {
  const f = fixture();
  f.receive({screen:'ride',space:'Town',rideDestination:'Olive Kitchen',actionLabel:''});
  assert.equal(f.get('ride-banner').hidden, false);
  assert.match(f.get('ride-text').textContent, /Olive Kitchen/);
  assert.equal(f.get('crosshair').hidden, true);
  assert.equal(f.get('controls').hidden, true);
  assert.equal(f.get('reports-button').disabled, true);
});

test('home offers decorating and the decorate panel reports the held furniture', () => {
  const f = fixture();
  f.receive({screen:'explore',space:'Home',actionLabel:''});
  assert.equal(f.get('decor-button').hidden, false);
  f.get('decor-button').onclick();
  assert.deepEqual(f.sent.at(-1), {action:'decor-start',value:''});
  f.receive({screen:'decorate',space:'Home',holding:'sofa',wall:'E7D9C6',floor:'B98F6A'});
  assert.equal(f.get('decor-panel').hidden, false);
  assert.equal(f.get('crosshair').hidden, false);
  assert.match(f.get('decor-status').textContent, /소파/);
  f.get('decor-rotate').onclick();
  assert.deepEqual(f.sent.at(-1), {action:'decor-rotate',value:''});
  f.get('decor-done').onclick();
  assert.deepEqual(f.sent.at(-1), {action:'decor-end',value:''});
  f.receive({screen:'explore',space:'Cafe',actionLabel:''});
  assert.equal(f.get('decor-button').hidden, true);
});

test('character styling opens from the top bar and closes with done', () => {
  const f = fixture();
  f.receive({screen:'explore',space:'Town',actionLabel:''});
  f.get('avatar-button').onclick();
  assert.deepEqual(f.sent.at(-1), {action:'avatar-start',value:''});
  f.receive({screen:'avatar',space:'Town',avatar:{skin:'E3B994',hair:'504239',top:'D1885D',bottom:'596B70',hat:'cap'}});
  assert.equal(f.get('avatar-panel').hidden, false);
  assert.equal(f.get('avatar-button').hidden, true);
  f.get('avatar-done').onclick();
  assert.deepEqual(f.sent.at(-1), {action:'avatar-done',value:''});
});

test('taxi report suggests destination phrases', () => {
  const f = fixture();
  f.receive({screen:'reports',report:{id:'taxi',location:'Taxi',success:false,userTurns:1,durationSeconds:8,
    averageLatencyMs:1,difficulty:'Beginner',feedback:'Session ended.',practicedExpressions:[],turns:[]}});
  const content = f.get('report-content').children.map(child => child.textContent).join(' ');
  assert.match(content, /To the airport, please/);
});
