/* Jawab - options.js v0.3.0
   Alur Simpan/Tes: validasi -> (custom: peringatan HTTP + izin origin via user gesture)
   -> simpan / panggil API. Error permission tidak pernah ditelan.
*/
(function () {
  'use strict';

  const PROVIDER_FIELDS = {
    custom: ['customUrl', 'customKey', 'customModel'],
    openai: ['openaiKey', 'openaiModel'],
    anthropic: ['anthropicKey', 'anthropicModel'],
    gemini: ['geminiKey', 'geminiModel']
  };
  const state = { provider: 'custom', ackedHttpHosts: [], configs: {}, httpAck: false, ready: false };

  const $ = (id) => document.getElementById(id);
  const val = (id) => { const e = $(id); return e ? e.value : ''; };

  /* ---------- render ---------- */

  function fieldRow(id, label, type, hint) {
    return '<label for="' + id + '">' + label + '</label>' +
      '<input type="' + (type || 'text') + '" id="' + id + '" value="" autocomplete="off" spellcheck="false">' +
      (hint ? '<div class="hint">' + hint + '</div>' : '');
  }

  function renderFields() {
    const box = $('fieldsBox');
    const H = JAWAB_MODEL_HINTS;
    let html = '';
    if (state.provider === 'custom') {
      html += fieldRow('f-customUrl', 'Base URL endpoint', 'text',
        'cth: https://api.contoh.com/v1, tanpa /chat/completions di akhir. Key boleh kosong bila endpoint tidak butuh.');
      html += '<div class="httpwarn" id="httpWarn"><b>HTTP tidak terenkripsi.</b> Key dan isi request bisa disadap di jaringan. ' +
        'Hanya untuk endpoint lokal/pribadi.<br><label style="margin-top:6px;font-weight:400">' +
        '<input type="checkbox" id="httpAck" style="width:auto"> Saya paham risikonya, lanjutkan dengan HTTP.</label></div>';
      html += fieldRow('f-customKey', 'API key (opsional)', 'password', 'Dikosongkan bila endpoint tidak memakai key.');
      html += fieldRow('f-customModel', 'Model ID', 'text', H.custom + '. ID model custom tidak disamakan dengan katalog provider resmi.');
    } else if (state.provider === 'openai') {
      html += fieldRow('f-openaiKey', 'API key OpenAI', 'password', 'Dari platform.openai.com.');
      html += fieldRow('f-openaiModel', 'Model', 'text', H.openai + '.');
    } else if (state.provider === 'anthropic') {
      html += fieldRow('f-anthropicKey', 'API key Anthropic', 'password', 'Dari console.anthropic.com.');
      html += fieldRow('f-anthropicModel', 'Model', 'text', H.anthropic + '.');
    } else if (state.provider === 'gemini') {
      html += fieldRow('f-geminiKey', 'API key Gemini', 'password', 'Gratis dari Google AI Studio.');
      html += fieldRow('f-geminiModel', 'Model', 'text', H.gemini + '.');
    }
    box.innerHTML = html;
    const urlInput = $('f-customUrl');
    if (urlInput) urlInput.addEventListener('input', updateHttpWarn);
  }

  function updateHttpWarn() {
    const warn = $('httpWarn');
    if (!warn) return;
    const v = val('f-customUrl').trim();
    let isHttp = false;
    try { isHttp = new URL(v).protocol === 'http:'; } catch (e) {}
    warn.classList.toggle('show', isHttp);
  }

  function renderProviderCards() {
    document.querySelectorAll('.prov').forEach((card) => {
      const sel = card.dataset.p === state.provider;
      card.classList.toggle('sel', sel);
      card.setAttribute('aria-pressed', sel ? 'true' : 'false');
    });
  }

  function stashCurrentProvider() {
    const cfg = state.configs[state.provider] || {};
    for (const key of PROVIDER_FIELDS[state.provider]) {
      const input = $('f-' + key);
      if (input) cfg[key] = input.value;
    }
    if ($('httpAck')) state.httpAck = $('httpAck').checked;
    state.configs[state.provider] = cfg;
  }

  function selectProvider(p) {
    if (!state.ready || !Object.hasOwn(PROVIDER_FIELDS, p) || p === state.provider) return;
    stashCurrentProvider();
    state.provider = p;
    renderProviderCards();
    fillForm();
  }

  /* ---------- load / fill ---------- */

  async function load() {
    const keys = Object.keys(JAWAB_DEFAULTS).concat(['jawabAckedHttp', 'jawabCutOpacity', 'jawabPanelOpacity', 'jawabCaptureAutoAnswer']);
    const v = await chrome.storage.local.get(keys);
    state.provider = Object.hasOwn(PROVIDER_FIELDS, v.provider) ? v.provider : JAWAB_DEFAULTS.provider;
    state.ackedHttpHosts = Array.isArray(v.jawabAckedHttp) ? v.jawabAckedHttp : [];
    for (const provider of Object.keys(PROVIDER_FIELDS)) {
      const cfg = {};
      for (const key of PROVIDER_FIELDS[provider]) {
        cfg[key] = typeof v[key] === 'string' ? v[key] : (JAWAB_DEFAULTS[key] || '');
      }
      state.configs[provider] = cfg;
    }
    renderProviderCards();
    fillForm();
    $('systemPrompt').value = (typeof v.systemPrompt === 'string') ? v.systemPrompt : JAWAB_DEFAULTS.systemPrompt;
    $('captureAutoAnswer').checked = v.jawabCaptureAutoAnswer === true;
    const opRaw = Number(v.jawabCutOpacity);
    const opPct = isFinite(opRaw) ? Math.min(100, Math.max(20, Math.round(opRaw * 100))) : 60;
    $('cutOpacity').value = String(opPct);
    $('cutOpacityVal').textContent = String(opPct);
    const paRaw = Number(v.jawabPanelOpacity);
    const paPct = isFinite(paRaw) ? Math.min(100, Math.max(50, Math.round(paRaw * 100))) : 85;
    $('panelOpacity').value = String(paPct);
    $('panelOpacityVal').textContent = String(paPct);
    $('footer').textContent = 'Jawab v' + chrome.runtime.getManifest().version +
      '. Seleksi teks/kode atau potret area, simpan ke Library, proses dengan AI saat diminta.';
    const logo = $('logo');
    logo.addEventListener('error', () => { logo.style.display = 'none'; });
    state.ready = true;
    setLoading(false);
  }

  function fillForm() {
    renderFields();
    const cfg = state.configs[state.provider];
    for (const key of PROVIDER_FIELDS[state.provider]) {
      const input = $('f-' + key);
      if (input) input.value = cfg[key];
    }
    if ($('httpAck')) $('httpAck').checked = state.httpAck;
    updateHttpWarn();
  }

  function currentFormCfg() {
    stashCurrentProvider();
    const cfg = {
      provider: state.provider,
      systemPrompt: val('systemPrompt'),
      jawabCaptureAutoAnswer: $('captureAutoAnswer').checked
    };
    for (const key of PROVIDER_FIELDS[state.provider]) {
      const value = state.configs[state.provider][key];
      cfg[key] = key.endsWith('Key') ? value : value.trim();
    }
    return cfg;
  }

  /* ---------- validasi ---------- */

  function validate(cfg) {
    const errors = [];
    if (cfg.provider === 'custom') {
      if (!cfg.customUrl) errors.push('Base URL endpoint custom wajib diisi.');
      else {
        let u;
        try { u = new URL(cfg.customUrl); }
        catch (e) { errors.push('Base URL tidak valid.'); }
        if (u && u.protocol !== 'http:' && u.protocol !== 'https:') {
          errors.push('Base URL harus http:// atau https://.');
        }
      }
      if (!cfg.customModel) errors.push('Model ID custom wajib diisi.');
    } else if (cfg.provider === 'openai') {
      if (!cfg.openaiKey) errors.push('API key OpenAI wajib diisi.');
      if (!cfg.openaiModel) errors.push('Model OpenAI wajib diisi.');
    } else if (cfg.provider === 'anthropic') {
      if (!cfg.anthropicKey) errors.push('API key Anthropic wajib diisi.');
      if (!cfg.anthropicModel) errors.push('Model Anthropic wajib diisi.');
    } else if (cfg.provider === 'gemini') {
      if (!cfg.geminiKey) errors.push('API key Gemini wajib diisi.');
      if (!cfg.geminiModel) errors.push('Model Gemini wajib diisi.');
    }
    return errors;
  }

  function checkHttpAck(cfg) {
    if (cfg.provider !== 'custom') return null;
    let u;
    try { u = new URL(cfg.customUrl); } catch (e) { return null; }
    if (u.protocol !== 'http:') return null;
    if (state.ackedHttpHosts.indexOf(u.host) !== -1) return null;
    const box = $('httpAck');
    if (!box || !box.checked) {
      return 'Endpoint memakai HTTP tanpa enkripsi. Centang persetujuan pada peringatan di atas untuk lanjut.';
    }
    return null;
  }

  /* Izin origin custom: dipanggil LANGSUNG dari user gesture, sebelum await lain. */
  async function ensureCustomPermission(url) {
    const u = new URL(url);
    const pattern = u.origin + '/*';
    let has = false;
    try { has = await chrome.permissions.contains({ origins: [pattern] }); }
    catch (e) { throw new Error('Gagal memeriksa izin origin: ' + e.message); }
    if (has) return;
    let granted = false;
    try {
      granted = await chrome.permissions.request({ origins: [pattern] });
    } catch (e) {
      throw new Error('Gagal meminta izin akses ke ' + u.origin + ': ' + e.message);
    }
    if (!granted) {
      throw new Error('Izin akses ke ' + u.origin + ' DITOLAK. Extension tidak bisa menjangkau endpoint tanpanya.');
    }
  }

  function setStatus(msg, ok) {
    const s = $('status');
    s.textContent = msg;
    s.className = 'status ' + (ok ? 'ok' : 'err');
  }

  function showResult(ok, html) {
    const r = $('testResult');
    r.className = ok ? 'ok' : 'err';
    r.innerHTML = html;
    r.style.display = 'block';
  }

  /* ---------- aksi ---------- */

  async function onSave() {
    if (!state.ready || $('save').disabled) return;
    setStatus('', true);
    const cfg = currentFormCfg();
    const errors = validate(cfg);
    if (errors.length) { setStatus(errors[0], false); return; }
    $('save').disabled = true;
    try {
      if (cfg.provider === 'custom') {
        const ackErr = checkHttpAck(cfg);
        if (ackErr) { setStatus(ackErr, false); return; }
        await ensureCustomPermission(cfg.customUrl);
      }
      const toSave = {
        provider: cfg.provider,
        systemPrompt: cfg.systemPrompt,
        jawabCaptureAutoAnswer: cfg.jawabCaptureAutoAnswer
      };
      for (const key of PROVIDER_FIELDS[cfg.provider]) toSave[key] = cfg[key];
      if (cfg.provider === 'custom') {
        const u = new URL(cfg.customUrl);
        if (u.protocol === 'http:' && state.ackedHttpHosts.indexOf(u.host) === -1) {
          toSave.jawabAckedHttp = state.ackedHttpHosts.concat(u.host);
        }
      }
      await chrome.storage.local.set(toSave);
      if (toSave.jawabAckedHttp) state.ackedHttpHosts = toSave.jawabAckedHttp;
      setStatus('Tersimpan.', true);
    } catch (e) {
      setStatus(e.message || String(e), false);
    } finally {
      $('save').disabled = false;
    }
  }

  function makeTestImage() {
    const c = document.createElement('canvas');
    c.width = 360; c.height = 120;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 360, 120);
    g.fillStyle = '#111111';
    g.font = 'bold 34px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('TES VISION 123', 180, 60);
    return c.toDataURL('image/png');
  }

  async function onTest(isVision) {
    if (!state.ready) return;
    setStatus('', true);
    $('testResult').style.display = 'none';
    const cfg = currentFormCfg();
    const errors = validate(cfg);
    if (errors.length) { setStatus(errors[0], false); return; }
    const btn = $(isVision ? 'testVision' : 'test');
    try {
      if (cfg.provider === 'custom') {
        const ackErr = checkHttpAck(cfg);
        if (ackErr) { setStatus(ackErr, false); return; }
        await ensureCustomPermission(cfg.customUrl);
      }
      btn.disabled = true;
      const target = cfg.provider + ' / ' +
        (cfg.provider === 'openai' ? cfg.openaiModel :
          cfg.provider === 'anthropic' ? cfg.anthropicModel :
            cfg.provider === 'gemini' ? cfg.geminiModel : (cfg.customModel || '(model kosong)'));
      setStatus('Menghubungi ' + target + ' ... (memakai API sungguhan)', true);
      const msg = { type: isVision ? 'test-vision' : 'test', cfg: cfg };
      if (isVision) msg.imageDataUrl = makeTestImage();
      const res = await chrome.runtime.sendMessage(msg);
      if (res && res.ok) {
        setStatus('Berhasil.', true);
        showResult(true, '<b>' + escapeHtml(res.target || target) + '</b><br>Respons: ' + escapeHtml(res.text || '(kosong)'));
      } else {
        setStatus('Gagal.', false);
        showResult(false, '<b>' + escapeHtml(target) + '</b><br>' + escapeHtml((res && res.error) || 'tidak diketahui'));
      }
    } catch (e) {
      setStatus('Gagal.', false);
      showResult(false, escapeHtml(e.message || String(e)));
    } finally {
      btn.disabled = false;
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* ---------- init ---------- */

  function setLoading(loading) {
    document.querySelectorAll('.prov').forEach((card) => { card.disabled = loading; });
    for (const id of ['save', 'test', 'testVision', 'systemPrompt', 'captureAutoAnswer', 'cutOpacity', 'panelOpacity']) {
      $(id).disabled = loading;
    }
  }

  setLoading(true);
  document.querySelectorAll('.prov').forEach((card) => {
    card.addEventListener('click', () => selectProvider(card.dataset.p));
  });
  $('save').addEventListener('click', onSave);
  $('cutOpacity').addEventListener('input', async (e) => {
    const pct = Number(e.target.value);
    $('cutOpacityVal').textContent = String(pct);
    try { await chrome.storage.local.set({ jawabCutOpacity: pct / 100 }); }
    catch (err) { setStatus('Gagal menyimpan opasitas: ' + err.message, false); }
  });
  $('panelOpacity').addEventListener('input', async (e) => {
    const pct = Number(e.target.value);
    $('panelOpacityVal').textContent = String(pct);
    try { await chrome.storage.local.set({ jawabPanelOpacity: pct / 100 }); }
    catch (err) { setStatus('Gagal menyimpan opasitas: ' + err.message, false); }
  });
  $('test').addEventListener('click', () => onTest(false));
  $('testVision').addEventListener('click', () => onTest(true));

  load().catch((e) => setStatus('Gagal memuat pengaturan: ' + e.message, false));
})();
