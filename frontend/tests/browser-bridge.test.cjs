const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../unity/Assets/WebGLTemplates/LanguageTown/town.js'), 'utf8');

function fixture() {
  const nodes = new Map(), sent = [], recognizers = [];
  class Element {
    constructor(tagName = 'DIV') { this.tagName = tagName; this.children = []; this.textContent = ''; this.value = ''; this.hidden = false; }
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    querySelector() { return this.button ||= new Element('BUTTON'); }
    showModal() { this.open = true; }
    close() { this.open = false; }
  }
  const get = id => { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); };
  class Recognition {
    constructor() { recognizers.push(this); }
    start() {}
    stop() { this.onend?.(); }
    abort() {}
  }
  const window = {SpeechRecognition: Recognition, addEventListener() {}};
  const document = {getElementById: get, createElement: tag => new Element(tag), querySelectorAll: () => [], addEventListener() {}};
  vm.runInNewContext(source, {window, document, setTimeout() {}, fetch: () => Promise.reject(new Error('offline')), URL, Blob});
  window.languageTown.attach({SendMessage: (_object, _method, json) => sent.push(JSON.parse(json))});
  const receive = overrides => window.languageTown.receive({screen:'talk',phase:'Ready',location:'Cafe',npc:'Mia',provider:'local',difficulty:'Beginner',
    inputMode:'voice',stage:'order',partial:'',nearby:'Cafe',hint:{words:[],sentence:'',meaning:''},turns:[],archive:{reports:[]},report:{id:''},speechId:1,...overrides});
  return {get, sent, recognizers, receive};
}

test('empty serialized report object renders archive, not a fabricated report', () => {
  const f = fixture();
  f.receive({screen:'reports',archive:{reports:[{id:'saved',location:'Cafe',success:true,endedAt:'2026-10-07T08:00:00Z',difficulty:'Beginner',userTurns:5}]}});
  assert.equal(f.get('report-content').children[0].className, 'report-list');
  f.get('report-content').children[0].children[0].onclick();
  assert.deepEqual(f.sent.at(-1), {action:'report',value:'saved'});
});

test('microphone needs consent and interim transcript never submits by itself', () => {
  const f = fixture(); f.receive(); f.get('speak').onclick();
  assert.equal(f.get('voice-consent').open, true);
  assert.equal(f.recognizers.length, 0);
  f.get('consent-yes').onclick();
  assert.deepEqual(f.sent.at(-1), {action:'listen',value:''});
  f.receive({phase:'Listening'});
  f.recognizers[0].onresult({results:[[{transcript:'a latte'}]]});
  assert.deepEqual(f.sent.at(-1), {action:'partial',value:'a latte'});
  f.recognizers[0].onend();
  assert.equal(f.sent.filter(c => c.action === 'submit').length, 0);
  f.get('speak').onclick();
  assert.deepEqual(f.sent.at(-1), {action:'submit',value:'a latte'});
});

test('permission error cancels listening and stale recognition events are ignored', () => {
  const f = fixture(); f.receive(); f.get('speak').onclick(); f.get('consent-yes').onclick();
  const staleResult = f.recognizers[0].onresult;
  f.recognizers[0].onerror({error:'not-allowed'});
  assert.equal(f.sent.at(-1).action, 'cancel');
  const count = f.sent.length;
  staleResult({results:[[{transcript:'late result'}]]});
  assert.equal(f.sent.length, count);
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
