/* Jawab - halaman pengaturan */

const DEFAULTS = {
  provider: 'custom',
  openaiKey: '',
  openaiModel: 'gpt-4o-mini',
  anthropicKey: '',
  anthropicModel: 'claude-3-5-sonnet-20241022',
  geminiKey: '',
  geminiModel: 'gemini-2.0-flash',
  customUrl: 'http://100.77.241.10:20128/v1',
  customKey: '',
  customModel: 'joko/muse',
  systemPrompt: 'Kamu adalah asisten yang menjawab dengan ringkas, langsung ke inti, dan jelas dalam Bahasa Indonesia. Jika diberi teks yang diseleksi beserta pertanyaan, jawab berdasarkan teks tersebut.'
};

/* Field yang tampil per provider: [id, label, placeholder, tipe] */
const FIELDS = {
  custom: [
    ['customUrl', 'Base URL', 'http://100.77.241.10:20128/v1', 'text', 'Tanpa /chat/completions di belakangnya.'],
    ['customKey', 'API key (opsional)', 'kunci akses endpoint', 'password', ''],
    ['customModel', 'Model', 'joko/muse', 'text', '']
  ],
  gemini: [
    ['geminiKey', 'API key', 'AIza...', 'password', 'Dapatkan gratis di Google AI Studio.'],
    ['geminiModel', 'Model', 'gemini-2.0-flash', 'text', '']
  ],
  openai: [
    ['openaiKey', 'API key', 'sk-...', 'password', 'Dari platform.openai.com.'],
    ['openaiModel', 'Model', 'gpt-4o-mini', 'text', '']
  ],
  anthropic: [
    ['anthropicKey', 'API key', 'sk-ant-...', 'password', 'Dari console.anthropic.com.'],
    ['anthropicModel', 'Model', 'claude-3-5-sonnet-20241022', 'text', '']
  ]
};

let provider = DEFAULTS.provider;
const values = {};

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderFields() {
  const box = document.getElementById('fieldsBox');
  box.innerHTML = FIELDS[provider].map(([id, label, ph, type, hint]) =>
    `<label for="${id}">${esc(label)}</label>` +
    `<input type="${type}" id="${id}" placeholder="${esc(ph)}" value="${esc(values[id] || '')}">` +
    (hint ? `<div class="hint">${esc(hint)}</div>` : '')
  ).join('');
}

function markSelected() {
  document.querySelectorAll('.prov').forEach(el =>
    el.classList.toggle('sel', el.dataset.p === provider));
}

function collect() {
  const cfg = { provider, systemPrompt: document.getElementById('systemPrompt').value.trim() };
  FIELDS[provider].forEach(([id]) => {
    const el = document.getElementById(id);
    if (el) { cfg[id] = el.value.trim(); values[id] = cfg[id]; }
  });
  /* bawa juga nilai provider lain yang pernah diisi */
  Object.keys(values).forEach(k => { if (!(k in cfg)) cfg[k] = values[k]; });
  return cfg;
}

function originOf(url) {
  try { return new URL(url).origin + '/*'; } catch (e) { return null; }
}

function setStatus(text, cls) {
  const st = document.getElementById('status');
  st.textContent = text;
  st.className = 'status ' + (cls || '');
}

async function load() {
  const s = await chrome.storage.local.get(Object.keys(DEFAULTS));
  const cfg = Object.assign({}, DEFAULTS, s);
  provider = cfg.provider;
  Object.keys(DEFAULTS).forEach(k => { values[k] = cfg[k] || ''; });
  document.getElementById('systemPrompt').value = cfg.systemPrompt;
  markSelected();
  renderFields();
}

document.querySelectorAll('.prov').forEach(el =>
  el.addEventListener('click', () => {
    collect(); /* simpan dulu yang sedang diketik */
    provider = el.dataset.p;
    markSelected();
    renderFields();
    setStatus('', '');
  }));

document.getElementById('save').addEventListener('click', async () => {
  const cfg = collect();
  await chrome.storage.local.set(cfg);
  if (cfg.provider === 'custom' && cfg.customUrl) {
    const pattern = originOf(cfg.customUrl);
    if (pattern) {
      try {
        const granted = await chrome.permissions.request({ origins: [pattern] });
        if (!granted) {
          setStatus('Tersimpan, tapi izin ke ' + pattern + ' ditolak. Request akan gagal.', 'err');
          return;
        }
      } catch (e) { /* lanjut */ }
    }
  }
  setStatus('Tersimpan.', 'ok');
  setTimeout(() => setStatus('', ''), 2500);
});

document.getElementById('test').addEventListener('click', async () => {
  const btn = document.getElementById('test');
  const box = document.getElementById('testResult');
  btn.disabled = true;
  box.className = '';
  box.style.display = 'block';
  box.style.background = 'var(--accent-soft)';
  box.style.color = 'var(--muted)';
  box.textContent = 'Menghubungi provider...';
  try {
    await chrome.storage.local.set(collect());
    const res = await chrome.runtime.sendMessage({ type: 'test' });
    if (res && res.ok) {
      box.className = 'ok';
      box.textContent = 'Koneksi berhasil. Respons provider: "' + res.text + '"';
    } else {
      box.className = 'err';
      box.textContent = 'Gagal: ' + ((res && res.error) || 'tidak ada respons dari background.');
    }
  } catch (e) {
    box.className = 'err';
    box.textContent = 'Gagal: ' + (e.message || String(e));
  }
  btn.disabled = false;
});

load();
