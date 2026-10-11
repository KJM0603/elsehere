const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../unity/Assets/WebGLTemplates/LanguageTown/town.js'), 'utf8');

function fixture(options = {}) {
  const nodes = new Map(), sent = [], recorders = [];
  const storage = new Map(options.storage || []);
  class Element {
    constructor(tagName = 'DIV') { this.tagName = tagName; this.children = []; this.textContent = ''; this.value = ''; this.hidden = false; }
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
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
    if (url === '/api/health') return {json:async () => ({sttAvailable:true,translationAvailable:!!(options.localTranslation || options.translate),llmConfigured:false})};
    if (url === '/api/transcribe') return {ok:true,json:async () => ({text:options.transcript || 'a latte'})};
    if (url === '/api/translate' && (options.localTranslation || options.translate)) {
      const translated = options.translate ? await options.translate(JSON.parse(init.body)) : options.localTranslation;
      return {ok:true,json:async () => ({text:translated,provider:'nllb'})};
    }
    throw new Error('offline');
  };
  vm.runInNewContext(source, {window, navigator, document, setTimeout() {}, clearTimeout() {}, fetch, URL, Blob});
  window.languageTown.attach({SendMessage: (_object, _method, json) => sent.push(JSON.parse(json))});
  const receive = overrides => window.languageTown.receive({screen:'talk',phase:'Ready',location:'Cafe',npc:'Mia',provider:'local',difficulty:'Beginner',
    inputMode:'voice',stage:'order',partial:'',nearby:'Cafe',hint:{words:[],sentence:'',meaning:''},turns:[],archive:{reports:[]},report:{id:''},speechId:1,...overrides});
  return {get, sent, recorders, receive, storage};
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

test('NPC dialogue shows its original English and a Korean translation through the local service', async () => {
  const requests = [];
  const f = fixture({localTranslation:'윌로 카페에 오신 것을 환영합니다!',
    translate:async payload => { requests.push(payload); return '윌로 카페에 오신 것을 환영합니다!'; }});
  await flush();
  const turns = [{role:'assistant',text:'Welcome to Willow Cafe!'}];
  f.receive({phase:'NpcSpeaking',turns});
  assert.equal(f.get('npc-text').textContent, 'Welcome to Willow Cafe!');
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
  f.receive({phase:'NpcSpeaking',speechId:2,turns:[{role:'assistant',text:'Second line.'}]});
  assert.equal(pending.length, 2);
  pending[1].resolve('두 번째 문장'); await flush(); await flush();
  assert.equal(f.get('npc-translation').textContent, '한국어 · 두 번째 문장');
  pending[0].resolve('첫 번째 문장'); await flush(); await flush();
  assert.equal(f.get('npc-translation').textContent, '한국어 · 두 번째 문장');
  f.receive({screen:'explore'});
  assert.equal(f.get('npc-translation').textContent, '');
});
