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

const FIELDS = ['openaiKey', 'openaiModel', 'anthropicKey', 'anthropicModel',
  'geminiKey', 'geminiModel', 'customUrl', 'customKey', 'customModel', 'systemPrompt'];

function markSelected() {
  const p = document.querySelector('input[name=provider]:checked').value;
  document.querySelectorAll('.prov').forEach(el =>
    el.classList.toggle('sel', el.dataset.p === p));
}

async function load() {
  const s = await chrome.storage.local.get(Object.keys(DEFAULTS));
  const cfg = Object.assign({}, DEFAULTS, s);
  document.querySelector(`input[name=provider][value="${cfg.provider}"]`).checked = true;
  FIELDS.forEach(f => { document.getElementById(f).value = cfg[f] || ''; });
  markSelected();
}

function originOf(url) {
  try {
    const u = new URL(url);
    return u.origin + '/*';
  } catch (e) { return null; }
}

document.querySelectorAll('input[name=provider]').forEach(r =>
  r.addEventListener('change', markSelected));
document.querySelectorAll('.prov').forEach(el =>
  el.addEventListener('click', (e) => {
    if (e.target.tagName === 'INPUT' && e.target.type !== 'radio') return;
    el.querySelector('input[type=radio]').checked = true;
    markSelected();
  }));

document.getElementById('save').addEventListener('click', async () => {
  const cfg = { provider: document.querySelector('input[name=provider]:checked').value };
  FIELDS.forEach(f => { cfg[f] = document.getElementById(f).value.trim(); });
  await chrome.storage.local.set(cfg);

  /* Untuk endpoint custom, minta izin host ke origin-nya agar fetch lolos. */
  if (cfg.provider === 'custom' && cfg.customUrl) {
    const pattern = originOf(cfg.customUrl);
    if (pattern) {
      try {
        const granted = await chrome.permissions.request({ origins: [pattern] });
        if (!granted) {
          document.getElementById('status').textContent =
            'Tersimpan, tapi izin akses ke ' + pattern + ' ditolak browser. Request ke endpoint custom akan gagal.';
          document.getElementById('status').style.color = '#b45309';
          return;
        }
      } catch (e) { /* abaikan, lanjut */ }
    }
  }
  const st = document.getElementById('status');
  st.textContent = 'Tersimpan.';
  st.style.color = '#15803d';
  setTimeout(() => { st.textContent = ''; }, 2500);
});

load();
