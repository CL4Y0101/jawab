'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const elements = new Map();
class Element {
  constructor(id) {
    this.id = id;
    this.value = '';
    this.checked = false;
    this.disabled = false;
    this.textContent = '';
    this.style = {};
    this.dataset = {};
    this.listeners = {};
    this.classes = new Set();
    this.classList = { toggle: (name, on) => on ? this.classes.add(name) : this.classes.delete(name) };
  }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  setAttribute(name, value) { this[name] = value; }
  click() { return this.listeners.click && this.listeners.click({ target: this }); }
  set innerHTML(html) {
    this.html = html;
    if (this.id !== 'fieldsBox') return;
    for (const id of [...elements.keys()]) if (id.startsWith('f-') || id === 'httpAck' || id === 'httpWarn') elements.delete(id);
    for (const match of html.matchAll(/\bid="([^"]+)"/g)) elements.set(match[1], new Element(match[1]));
  }
}
const get = (id) => {
  if (!elements.has(id)) elements.set(id, new Element(id));
  return elements.get(id);
};
for (const p of ['custom', 'gemini', 'openai', 'anthropic']) get('provider-' + p).dataset.p = p;
const saved = { provider: 'openai', openaiKey: 'openai-saved', openaiModel: 'saved-model', geminiKey: 'gemini-saved', geminiModel: 'gemini-model' };
let failSet = false;
const chrome = {
  storage: { local: {
    get: async (keys) => Object.fromEntries(keys.filter((k) => k in saved).map((k) => [k, saved[k]])),
    set: async (patch) => { if (failSet) throw new Error('storage unavailable'); Object.assign(saved, patch); }
  } },
  permissions: { contains: async () => true, request: async () => true },
  runtime: { getManifest: () => ({ version: 'test' }) }
};
const context = vm.createContext({
  document: {
    getElementById: get,
    querySelectorAll: (selector) => selector === '.prov' ? ['custom', 'gemini', 'openai', 'anthropic'].map((p) => get('provider-' + p)) : [],
    createElement: () => new Element('canvas')
  }, chrome, URL, JAWAB_DEFAULTS: {
    provider: 'custom', customUrl: '', customKey: '', customModel: '',
    openaiKey: '', openaiModel: 'default-openai', anthropicKey: '', anthropicModel: 'default-anthropic',
    geminiKey: '', geminiModel: 'default-gemini', systemPrompt: 'default prompt'
  }, JAWAB_MODEL_HINTS: { custom: 'custom', openai: 'openai', anthropic: 'anthropic', gemini: 'gemini' }
});
vm.runInContext(fs.readFileSync(path.join(root, 'options.js'), 'utf8'), context, { filename: 'options.js' });

async function main() {
  await new Promise(setImmediate);
  assert.equal(get('captureAutoAnswer').checked, false, 'checkbox defaults false');
  assert.equal(get('f-openaiKey').value, 'openai-saved');
  get('f-openaiKey').value = 'openai-unsaved';
  await get('provider-gemini').click();
  assert.equal(get('f-geminiKey').value, 'gemini-saved', 'loads saved config for other provider');
  get('f-geminiKey').value = 'gemini-unsaved';
  await get('provider-openai').click();
  assert.equal(get('f-openaiKey').value, 'openai-unsaved', 'switch back restores unsaved input');
  await get('provider-gemini').click();
  assert.equal(get('f-geminiKey').value, 'gemini-unsaved', 'switch back restores second unsaved input');
  await get('provider-openai').click();
  get('captureAutoAnswer').checked = true;
  assert.equal(saved.jawabCaptureAutoAnswer, undefined, 'checkbox does not save immediately');
  await get('save').click();
  assert.equal(saved.openaiKey, 'openai-unsaved');
  assert.equal(saved.geminiKey, 'gemini-saved', 'saving active provider preserves saved other provider');
  assert.equal(saved.jawabCaptureAutoAnswer, true, 'main Save persists checkbox');
  assert.equal(get('status').textContent, 'Tersimpan.');

  get('captureAutoAnswer').checked = false;
  get('f-openaiKey').value = 'must-not-save';
  failSet = true;
  await get('save').click();
  assert.equal(saved.openaiKey, 'openai-unsaved', 'failed storage write keeps old data');
  assert.equal(saved.jawabCaptureAutoAnswer, true, 'failed storage write keeps checkbox');
  assert.match(get('status').textContent, /storage unavailable/);
  assert.equal(get('status').className, 'status err', 'failure never shows success');
  failSet = false;
  get('f-openaiKey').value = '';
  await get('save').click();
  assert.match(get('status').textContent, /wajib diisi/);
  assert.equal(saved.openaiKey, 'openai-unsaved', 'invalid form never saves');
  console.log('PASS options-tests');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
