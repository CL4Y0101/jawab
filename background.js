/* Jawab - background service worker.
   Menerima {text, question} dari content script lewat port "jawab-stream",
   memanggil provider yang aktif, dan mengalirkan token jawaban kembali. */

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

/* Client generik untuk API yang kompatibel OpenAI (OpenAI resmi + custom/9Router).
   Streaming via Server-Sent Events. */
async function streamOpenAICompatible({ url, apiKey, model, system, userText, onToken }) {
  const endpoint = url.replace(/\/+$/, '') + '/chat/completions';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + apiKey
    },
    body: JSON.stringify({
      model: model,
      stream: true,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: userText }
      ]
    })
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
async function streamAnthropic({ apiKey, model, system, userText, onToken }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: model,
      max_tokens: 1024,
      system: system,
      stream: true,
      messages: [{ role: 'user', content: userText }]
    })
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
async function askGemini({ apiKey, model, system, userText, onToken }) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/'
    + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: system }] },
      contents: [{ parts: [{ text: userText }] }]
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

chrome.runtime.onConnect.addListener((port) => {
  port.onMessage.addListener(async (msg) => {
    if (!msg || msg.type !== 'ask') return;
    try {
      const cfg = await getConfig();
      const userText = buildUserMessage(msg.text, msg.question);
      const onToken = (tok) => {
        try { port.postMessage({ type: 'chunk', text: tok }); } catch (e) {}
      };
      switch (cfg.provider) {
        case 'anthropic':
          if (!cfg.anthropicKey) throw new Error('API key Anthropic belum diisi di halaman Pengaturan extension.');
          await streamAnthropic({ apiKey: cfg.anthropicKey, model: cfg.anthropicModel, system: cfg.systemPrompt, userText, onToken });
          break;
        case 'openai':
          if (!cfg.openaiKey) throw new Error('API key OpenAI belum diisi di halaman Pengaturan extension.');
          await streamOpenAICompatible({ url: 'https://api.openai.com/v1', apiKey: cfg.openaiKey, model: cfg.openaiModel, system: cfg.systemPrompt, userText, onToken });
          break;
        case 'gemini':
          if (!cfg.geminiKey) throw new Error('API key Gemini belum diisi di halaman Pengaturan extension.');
          await askGemini({ apiKey: cfg.geminiKey, model: cfg.geminiModel, system: cfg.systemPrompt, userText, onToken });
          break;
        case 'custom':
        default:
          if (!cfg.customUrl) throw new Error('URL endpoint custom belum diisi di halaman Pengaturan extension.');
          await streamOpenAICompatible({ url: cfg.customUrl, apiKey: cfg.customKey, model: cfg.customModel, system: cfg.systemPrompt, userText, onToken });
          break;
      }
      try { port.postMessage({ type: 'done' }); } catch (e) {}
    } catch (err) {
      try { port.postMessage({ type: 'error', message: err.message || String(err) }); } catch (e) {}
    }
  });
});

/* ---- Tes koneksi dari halaman Pengaturan (non-streaming, prompt kecil) ---- */

async function probeOpenAICompatible({ url, apiKey, model }) {
  const endpoint = url.replace(/\/+$/, '') + '/chat/completions';
  const res = await fetch(endpoint, {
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
  const res = await fetch('https://api.anthropic.com/v1/messages', {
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
              system: '', userText: 'Balas hanya dengan kata: ok',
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
