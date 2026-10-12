/* Jawab - background service worker v0.2.0
   Port "jawab-stream":
   - {type:'ask', text, question}             -> jawab teks (streaming)
   - {type:'ask-image', rect, dpr, question}  -> screenshot area -> vision (streaming)
   Message {type:'test'} -> tes koneksi provider (sekali jalan)
*/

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

async function getConfig() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULTS));
  return Object.assign({}, DEFAULTS, stored);
}

function buildUserMessage(text, question) {
  const q = (question || '').trim();
  if (q) {
    return 'Teks yang diseleksi:\n"""\n' + text + '\n"""\n\nPertanyaan: ' + q;
  }
  return 'Teks yang diseleksi:\n"""\n' + text + '\n"""\n\nJelaskan atau jawab teks di atas dengan ringkas.';
}

function visionPrompt(question) {
  const q = (question || '').trim();
  let p = 'Gambar berikut berisi soal atau teks. Baca dengan teliti.\n' +
    'Jawab dalam Bahasa Indonesia dengan format ini untuk setiap nomor soal:\n' +
    '1.\nPenjelasan: [penjelasan singkat cara menjawab]\nJawaban: [jawaban akhir yang tegas dan langsung]\n\n' +
    'Jangan bertele-tele. Jika ada beberapa soal, jawab semuanya berurutan.';
  if (q) p += '\nPertanyaan tambahan: ' + q;
  return p;
}

/* fetch dengan timeout agar tidak menggantung selamanya */
async function fetchT(url, opts, ms) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms || 60000);
  try {
    return await fetch(url, Object.assign({}, opts, { signal: c.signal }));
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error('Permintaan timeout (60 detik). Periksa koneksi atau ganti provider.');
    throw e;
  } finally {
    clearTimeout(t);
  }
}

/* Client generik untuk API yang kompatibel OpenAI (OpenAI resmi + custom/9Router).
   Streaming via Server-Sent Events. */
async function streamOpenAICompatible({ url, apiKey, model, messages, onToken }) {
  const endpoint = url.replace(/\/+$/, '') + '/chat/completions';
  const res = await fetchT(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + apiKey
    },
    body: JSON.stringify({ model: model, stream: true, messages: messages })
  });
  if (!res.ok || !res.body) {
    throw new Error('HTTP ' + res.status + ': ' + (await res.text()).slice(0, 200));
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop();
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith('data:')) continue;
      const data = t.slice(5).trim();
      if (data === '[DONE]') return;
      try {
        const tok = JSON.parse(data).choices?.[0]?.delta?.content;
        if (tok) onToken(tok);
      } catch (e) { /* abaikan baris yang belum lengkap */ }
    }
  }
}

/* Anthropic Messages API, streaming SSE.
   Header anthropic-dangerous-direct-browser-access wajib untuk request dari browser. */
async function streamAnthropic({ apiKey, model, system, messages, onToken }) {
  const res = await fetchT('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({ model: model, max_tokens: 1024, system: system, stream: true, messages: messages })
  });
  if (!res.ok || !res.body) {
    throw new Error('HTTP ' + res.status + ': ' + (await res.text()).slice(0, 200));
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let event = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop();
    for (const line of lines) {
      const t = line.trim();
      if (t.startsWith('event:')) { event = t.slice(6).trim(); continue; }
      if (!t.startsWith('data:')) continue;
      if (event !== 'content_block_delta') continue;
      try {
        const d = JSON.parse(t.slice(5).trim()).delta;
        if (d && d.type === 'text_delta' && d.text) onToken(d.text);
      } catch (e) { /* abaikan */ }
    }
  }
}

/* Google Gemini, non-streaming (satu respons penuh). */
async function askGemini({ apiKey, model, system, contents, onToken }) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/'
    + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey);
  const res = await fetchT(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: system }] },
      contents: contents
    })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error('HTTP ' + res.status + ': ' + String(json.error?.message || 'gagal').slice(0, 200));
  }
  const text = (json.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  if (!text) throw new Error('Respons kosong dari Gemini.');
  onToken(text);
}

/* Screenshot tab yang terlihat, lalu crop ke rect (dalam CSS px, dikali dpr).
   Hasil: JPEG base64, sisi terpanjang max 1568px. */
function bytesToB64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

async function captureRegion(windowId, rect, dpr) {
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
  const blob = await (await fetch(dataUrl)).blob();
  const bmp = await createImageBitmap(blob);
  const sx = Math.min(Math.max(0, Math.round(rect.x * dpr)), bmp.width - 1);
  const sy = Math.min(Math.max(0, Math.round(rect.y * dpr)), bmp.height - 1);
  const sw = Math.min(Math.round(rect.w * dpr), bmp.width - sx);
  const sh = Math.min(Math.round(rect.h * dpr), bmp.height - sy);
  if (sw < 4 || sh < 4) { bmp.close(); throw new Error('Area terlalu kecil.'); }
  const MAX = 1568;
  const scale = Math.min(1, MAX / Math.max(sw, sh));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(sw * scale)), Math.max(1, Math.round(sh * scale)));
  canvas.getContext('2d').drawImage(bmp, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const out = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  const b64 = bytesToB64(await out.arrayBuffer());
  return { b64: b64, dataUrl: 'data:image/jpeg;base64,' + b64 };
}

async function runText(cfg, msg, onToken) {
  const userText = buildUserMessage(msg.text, msg.question);
  switch (cfg.provider) {
    case 'anthropic':
      if (!cfg.anthropicKey) throw new Error('API key Anthropic belum diisi di halaman Pengaturan extension.');
      await streamAnthropic({ apiKey: cfg.anthropicKey, model: cfg.anthropicModel, system: cfg.systemPrompt, messages: [{ role: 'user', content: userText }], onToken });
      break;
    case 'openai':
      if (!cfg.openaiKey) throw new Error('API key OpenAI belum diisi di halaman Pengaturan extension.');
      await streamOpenAICompatible({ url: 'https://api.openai.com/v1', apiKey: cfg.openaiKey, model: cfg.openaiModel, messages: [{ role: 'system', content: cfg.systemPrompt }, { role: 'user', content: userText }], onToken });
      break;
    case 'gemini':
      if (!cfg.geminiKey) throw new Error('API key Gemini belum diisi di halaman Pengaturan extension.');
      await askGemini({ apiKey: cfg.geminiKey, model: cfg.geminiModel, system: cfg.systemPrompt, contents: [{ parts: [{ text: userText }] }], onToken });
      break;
    case 'custom':
    default:
      if (!cfg.customUrl) throw new Error('URL endpoint custom belum diisi di halaman Pengaturan extension.');
      await streamOpenAICompatible({ url: cfg.customUrl, apiKey: cfg.customKey, model: cfg.customModel, messages: [{ role: 'system', content: cfg.systemPrompt }, { role: 'user', content: userText }], onToken });
      break;
  }
}

async function runImage(cfg, msg, tab, onToken, onThumb) {
  const shot = await Promise.race([
    captureRegion(tab.windowId, msg.rect, msg.dpr || 1),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Gagal memotret layar: timeout 20 detik.')), 20000))
  ]);
  onThumb(shot.dataUrl);
  const prompt = visionPrompt(msg.question);
  const imgUrl = 'data:image/jpeg;base64,' + shot.b64;
  switch (cfg.provider) {
    case 'anthropic':
      if (!cfg.anthropicKey) throw new Error('API key Anthropic belum diisi di halaman Pengaturan extension.');
      await streamAnthropic({
        apiKey: cfg.anthropicKey, model: cfg.anthropicModel,
        system: cfg.systemPrompt + '\n' + prompt,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: shot.b64 } },
          { type: 'text', text: 'Jawab soal pada gambar di atas.' }
        ] }],
        onToken
      });
      break;
    case 'openai':
      if (!cfg.openaiKey) throw new Error('API key OpenAI belum diisi di halaman Pengaturan extension.');
      await streamOpenAICompatible({
        url: 'https://api.openai.com/v1', apiKey: cfg.openaiKey, model: cfg.openaiModel,
        messages: [
          { role: 'system', content: cfg.systemPrompt },
          { role: 'user', content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: imgUrl } }
          ] }
        ],
        onToken
      });
      break;
    case 'gemini':
      if (!cfg.geminiKey) throw new Error('API key Gemini belum diisi di halaman Pengaturan extension.');
      await askGemini({
        apiKey: cfg.geminiKey, model: cfg.geminiModel, system: cfg.systemPrompt,
        contents: [{ parts: [ { text: prompt }, { inline_data: { mime_type: 'image/jpeg', data: shot.b64 } } ] }],
        onToken
      });
      break;
    case 'custom':
    default:
      if (!cfg.customUrl) throw new Error('URL endpoint custom belum diisi di halaman Pengaturan extension.');
      await streamOpenAICompatible({
        url: cfg.customUrl, apiKey: cfg.customKey, model: cfg.customModel,
        messages: [
          { role: 'system', content: cfg.systemPrompt },
          { role: 'user', content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: imgUrl } }
          ] }
        ],
        onToken
      });
      break;
  }
}

chrome.runtime.onConnect.addListener((port) => {
  port.onMessage.addListener(async (msg) => {
    if (!msg) return;
    const safePost = (o) => { try { port.postMessage(o); } catch (e) {} };
    try {
      const cfg = await getConfig();
      const onToken = (tok) => safePost({ type: 'chunk', text: tok });
      if (msg.type === 'ask-image') {
        const tab = port.sender.tab;
        if (!tab) throw new Error('Tab tidak dikenali.');
        await runImage(cfg, msg, tab, onToken, (dataUrl) => safePost({ type: 'thumb', dataUrl }));
      } else {
        await runText(cfg, msg, onToken);
      }
      safePost({ type: 'done' });
    } catch (err) {
      safePost({ type: 'error', message: err.message || String(err) });
    }
  });
});

/* ---- Tes koneksi dari halaman Pengaturan (non-streaming, prompt kecil) ---- */

async function probeOpenAICompatible({ url, apiKey, model }) {
  const endpoint = url.replace(/\/+$/, '') + '/chat/completions';
  const res = await fetchT(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
    body: JSON.stringify({
      model: model,
      max_tokens: 16,
      messages: [{ role: 'user', content: 'Balas hanya dengan kata: ok' }]
    })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('HTTP ' + res.status + ': ' + JSON.stringify(json).slice(0, 200));
  const text = json.choices?.[0]?.message?.content || '';
  if (!text.trim()) throw new Error('Respons kosong.');
  return text.trim().slice(0, 120);
}

async function probeAnthropic({ apiKey, model }) {
  const res = await fetchT('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: model,
      max_tokens: 16,
      messages: [{ role: 'user', content: 'Balas hanya dengan kata: ok' }]
    })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('HTTP ' + res.status + ': ' + JSON.stringify(json).slice(0, 200));
  const text = (json.content || []).map(b => b.text || '').join('');
  if (!text.trim()) throw new Error('Respons kosong.');
  return text.trim().slice(0, 120);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== 'test') return;
  (async () => {
    try {
      const cfg = await getConfig();
      let text;
      switch (cfg.provider) {
        case 'anthropic':
          if (!cfg.anthropicKey) throw new Error('API key Anthropic belum diisi.');
          text = await probeAnthropic({ apiKey: cfg.anthropicKey, model: cfg.anthropicModel });
          break;
        case 'openai':
          if (!cfg.openaiKey) throw new Error('API key OpenAI belum diisi.');
          text = await probeOpenAICompatible({ url: 'https://api.openai.com/v1', apiKey: cfg.openaiKey, model: cfg.openaiModel });
          break;
        case 'gemini':
          if (!cfg.geminiKey) throw new Error('API key Gemini belum diisi.');
          text = await new Promise((resolve, reject) => {
            askGemini({
              apiKey: cfg.geminiKey, model: cfg.geminiModel,
              system: '', contents: [{ parts: [{ text: 'Balas hanya dengan kata: ok' }] }],
              onToken: (t) => resolve(t.trim().slice(0, 120))
            }).catch(reject);
          });
          break;
        case 'custom':
        default:
          if (!cfg.customUrl) throw new Error('URL endpoint custom belum diisi.');
          text = await probeOpenAICompatible({ url: cfg.customUrl, apiKey: cfg.customKey, model: cfg.customModel });
          break;
      }
      sendResponse({ ok: true, text });
    } catch (err) {
      sendResponse({ ok: false, error: err.message || String(err) });
    }
  })();
  return true;
});
