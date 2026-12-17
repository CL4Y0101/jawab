'use strict';
/* Test perilaku auto-answer di content.js tanpa dependency.
   Scope: finishCapture, loadBtnPos, initScissors, dan listener chrome.storage.onChanged
   diekstrak apa adanya dari content.js (dicari lewat nama, bukan nomor baris) lalu dijalankan di vm.
   Di-mock: openPanel, startAsk, bg, paintSync, ensureHost, el, DOM host/shadow, window metrics.
   Tidak diuji: render panel (openPanel/buildImageBody) dan alur drag/overlay capture. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8');

/* ponytail: penghitung kurung naif (tidak melewati string/komentar). Cukup untuk fungsi target; ganti ke parser kalau mulai salah potong. */
function extract(marker, open, close) {
  const start = src.indexOf(marker);
  assert.ok(start >= 0, 'tidak ketemu di content.js: ' + marker);
  let i = src.indexOf(open, start), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === open) depth++;
    else if (src[i] === close && --depth === 0) return src.slice(start, i + 1);
  }
  throw new Error('kurung tidak seimbang: ' + marker);
}

const code = `
let host = null, shadow = null, cutBtn = null, draft = null;
let currentAction = 'explain', captureAutoAnswer = false, answering = false;
${extract('async function loadBtnPos(', '{', '}')}
${extract('function initScissors(', '{', '}')}
${extract('async function finishCapture(', '{', '}')}
${extract('chrome.storage.onChanged.addListener(', '(', ')')};
globalThis.api = {
  finishCapture, loadBtnPos, initScissors,
  get draft() { return draft; },
  get auto() { return captureAutoAnswer; },
  set auto(v) { captureAutoAnswer = v; },
  reset() { draft = null; cutBtn = null; host = { style: { display: '', setProperty() {} } }; shadow = { appendChild() {} }; }
};`;

const calls = [];
let bgImpl = async () => ({ ok: false });
let storageListener = null;
const fakeEl = () => ({ style: {}, setAttribute() {}, addEventListener() {} });
const win = { scrollX: 0, scrollY: 0, innerWidth: 1000, innerHeight: 800, devicePixelRatio: 1 };
const ctx = vm.createContext({
  window: win,
  location: { href: 'https://contoh.test/soal' },
  document: { title: 'Soal' },
  chrome: { storage: { onChanged: { addListener: (fn) => { storageListener = fn; } } } },
  bg: (msg) => { calls.push(['bg', msg]); return bgImpl(msg); },
  paintSync: async () => {},
  ensureHost() {},
  el: fakeEl,
  saveBtnPos() {},
  enterCaptureMode() {},
  openPanel: (mode) => calls.push(['openPanel', mode]),
  startAsk: (opts) => calls.push(['startAsk', opts, ctx.api.draft && ctx.api.draft.imageId])
});
vm.runInContext(code, ctx, { filename: 'content.js (extract)' });
const api = ctx.api;
const rect = { left: 10, top: 10, bottom: 60, w: 50, h: 50 };
const names = () => calls.map((c) => c[0] === 'bg' ? 'bg:' + c[1].type : c[0]);
const okCapture = async () => ({ ok: true, id: 'snip1', blobId: 'blob1', thumb: 'data:x' });

async function run(auto, impl) {
  calls.length = 0; api.reset(); api.auto = auto;
  bgImpl = async (msg) => msg.type === 'ui-pref-get'
    ? { ok: true, captureAutoAnswer: auto }
    : impl(msg);
  Object.assign(win, { scrollX: 0, scrollY: 0 });
  await api.finishCapture(rect);
}

async function main() {
  await run(false, okCapture);
  assert.deepEqual(names(), ['bg:capture-region', 'openPanel', 'bg:ui-pref-get'], 'default false: tidak ada startAsk');
  assert.equal(api.draft.imageId, 'blob1');

  await run(true, okCapture);
  assert.deepEqual(names(), ['bg:capture-region', 'openPanel', 'bg:ui-pref-get', 'startAsk'], 'true: tepat satu startAsk sesudah openPanel');
  assert.deepEqual({ ...calls[3][1] }, { question: '', action: 'answer' });
  assert.equal(calls[3][2], 'blob1', 'imageId = blobId saat startAsk');
  assert.equal(api.draft.snippetId, 'snip1');

  await run(true, async () => ({ ok: false, error: 'gagal' }));
  assert.deepEqual(names(), ['bg:capture-region', 'openPanel'], 'capture gagal: tanpa startAsk');
  assert.equal(api.draft.error, 'gagal');

  await run(true, async () => { throw new Error('putus'); });
  assert.deepEqual(names(), ['bg:capture-region', 'openPanel'], 'bg throw: tanpa startAsk');

  await run(true, async (msg) => { if (msg.type === 'capture-region') { win.scrollY = 99; return okCapture(); } return {}; });
  assert.deepEqual(names(), ['bg:capture-region', 'bg:delete-draft', 'openPanel'], 'metrik berubah: hapus draft, tanpa AI');
  assert.equal(calls[1][1].id, 'snip1');
  assert.equal(api.draft.imageId, null);

  for (const [val, want] of [[true, true], ['true', false], [1, false], [undefined, false]]) {
    bgImpl = async () => ({ ok: true, captureAutoAnswer: val });
    assert.equal((await api.loadBtnPos()).autoAnswer, want, 'loadBtnPos captureAutoAnswer=' + String(val));
  }
  bgImpl = async () => ({ ok: false, captureAutoAnswer: true });
  assert.equal((await api.loadBtnPos()).autoAnswer, false, 'respons ok:false');
  bgImpl = async () => { throw new Error('x'); };
  assert.equal((await api.loadBtnPos()).autoAnswer, false, 'bg throw');

  api.reset(); api.auto = false;
  bgImpl = async () => ({ ok: true, captureAutoAnswer: true, cutOpacity: 0.6, panelAlpha: 0.85 });
  api.initScissors();
  await new Promise((r) => setImmediate(r));
  assert.equal(api.auto, true, 'initScissors memasang preferensi dari storage');

  assert.equal(typeof storageListener, 'function', 'listener onChanged terdaftar');
  api.auto = false;
  storageListener({ jawabCaptureAutoAnswer: { newValue: true } }, 'sync');
  assert.equal(api.auto, false, 'area selain local diabaikan');
  storageListener({ jawabCaptureAutoAnswer: { newValue: true } }, 'local');
  assert.equal(api.auto, true, 'onChanged true');
  storageListener({ jawabCaptureAutoAnswer: { newValue: 'true' } }, 'local');
  assert.equal(api.auto, false, 'onChanged non-boolean jadi false');
  storageListener({ jawabCutOpacity: { newValue: 0.5 } }, 'local');
  assert.equal(api.auto, false, 'perubahan key lain tidak menyentuh preferensi');

  console.log('content-tests: semua lulus');
}

main().catch((e) => { console.error(e); process.exit(1); });
