/* Jawab - content script v0.2.0
   - Seleksi teks -> tombol "?" melayang -> popup jawaban teks
   - Tombol gunting melayang (draggable) -> drag area -> screenshot -> popup jawaban gambar
   UI dirender di dalam Shadow DOM agar tidak bentrok dengan CSS halaman. */
(() => {
  'use strict';

  const BTN = 34;
  const SCISSORS_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>';

  let host = null;
  let shadow = null;
  let floatBtn = null;
  let scissorsBtn = null;
  let panel = null;
  let answerEl = null;
  let thumbEl = null;
  let port = null;
  let currentText = '';
  let panelMode = 'text'; /* 'text' | 'image' */
  let pendingRect = null;
  let answering = false;
  let lastRaw = '';

  const CSS = `
    .jbtn{pointer-events:auto;position:fixed;width:34px;height:34px;border-radius:50%;
      background:#4f46e5;color:#fff;border:none;cursor:pointer;z-index:3;
      display:flex;align-items:center;justify-content:center;
      box-shadow:0 2px 10px rgba(0,0,0,.35);font-size:17px;font-weight:700;font-family:system-ui,sans-serif;}
    .jbtn:hover{background:#4338ca;}
    .jscis{pointer-events:auto;position:fixed;width:42px;height:42px;border-radius:50%;
      background:#4f46e5;color:#fff;border:none;cursor:grab;z-index:3;opacity:.92;
      display:flex;align-items:center;justify-content:center;
      box-shadow:0 2px 12px rgba(0,0,0,.4);}
    .jscis:hover{opacity:1;background:#4338ca;}
    .jscis:active{cursor:grabbing;}
    .jscis svg{width:22px;height:22px;pointer-events:none;}
    .jpanel{pointer-events:auto;position:fixed;width:360px;max-width:92vw;max-height:62vh;overflow:auto;
      background:#ffffff;color:#1e1b2e;border-radius:12px;z-index:4;
      box-shadow:0 8px 30px rgba(0,0,0,.35);font-family:system-ui,-apple-system,sans-serif;font-size:13px;}
    .jhead{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;
      border-bottom:1px solid #e5e7eb;font-weight:700;}
    .jx{background:none;border:none;font-size:16px;cursor:pointer;color:#6b7280;line-height:1;}
    .jx:hover{color:#111;}
    .jsel{padding:8px 12px;background:#f5f3ff;color:#4c1d95;font-size:11.5px;
      max-height:72px;overflow:auto;border-bottom:1px solid #e5e7eb;}
    .jthumb{padding:8px 12px 0;}
    .jthumb img{max-width:100%;border-radius:8px;border:1px solid #e5e7eb;display:block;}
    .jthumb .tload{font-size:11.5px;color:#6b7280;}
    .jrow{display:flex;gap:6px;padding:8px 12px;}
    .jinput{flex:1;border:1px solid #d1d5db;border-radius:8px;padding:7px 10px;font-size:13px;outline:none;min-width:0;}
    .jinput:focus{border-color:#4f46e5;}
    .jgo{background:#4f46e5;color:#fff;border:none;border-radius:8px;padding:7px 14px;
      font-size:13px;cursor:pointer;font-weight:600;white-space:nowrap;}
    .jgo:hover{background:#4338ca;}
    .jgo:disabled{opacity:.6;cursor:default;}
    .jchips{display:flex;gap:6px;padding:0 12px 8px;flex-wrap:wrap;}
    .jchip{background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe;border-radius:20px;
      padding:3px 10px;font-size:11.5px;cursor:pointer;}
    .jchip:hover{background:#e0e7ff;}
    .jans{padding:4px 12px 12px;line-height:1.55;font-size:13px;word-wrap:break-word;}
    .jans p{margin:6px 0;}
    .jans h3,.jans h4{margin:8px 0 4px;}
    .jans ul{margin:4px 0;padding-left:20px;}
    .jans li{margin:2px 0;}
    .jans pre{background:#1e1b2e;color:#e9e4ff;border-radius:8px;padding:10px;overflow:auto;font-size:12px;}
    .jans code{background:#f3f4f6;border-radius:4px;padding:1px 5px;font-size:12px;font-family:ui-monospace,SFMono-Regular,monospace;}
    .jans pre code{background:none;padding:0;color:inherit;}
    .jerr{color:#b91c1c;background:#fef2f2;border-radius:8px;padding:8px;margin:4px 0;}
    .jload{color:#6b7280;padding:4px 0;}
    .jload span{display:inline-block;animation:jb 1s infinite;}
    .jload span:nth-child(2){animation-delay:.2s}
    .jload span:nth-child(3){animation-delay:.4s}
    @keyframes jb{0%,100%{opacity:.2}50%{opacity:1}}
    .jcap{pointer-events:auto;position:fixed;inset:0;z-index:5;cursor:crosshair;background:rgba(0,0,0,.35);}
    .jcap-bar{position:fixed;top:14px;left:50%;transform:translateX(-50%);
      background:#1e1b2e;color:#fff;font-size:13px;padding:8px 18px;border-radius:20px;
      font-family:system-ui,sans-serif;white-space:nowrap;}
    .jcap-rect{position:fixed;border:2px solid #818cf8;background:rgba(79,70,229,.12);}
    .jact{display:flex;gap:8px;padding:0 12px 12px;}
    .jcopy,.jrecap{border:1px solid #c7d2fe;background:#eef2ff;color:#4338ca;border-radius:20px;
      padding:6px 14px;font-size:12px;font-weight:600;cursor:pointer;}
    .jcopy:hover,.jrecap:hover{background:#e0e7ff;}
  `;

  function ensureHost() {
    if (host) return;
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    document.documentElement.appendChild(host);
    shadow = host.attachShadow({ mode: 'open' });
    const st = document.createElement('style');
    st.textContent = CSS;
    shadow.appendChild(st);
  }

  function clamp(v, min, max) { return Math.min(Math.max(min, v), max); }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* Mini markdown renderer: code block, bold, italic, inline code, heading, list. */
  function md(src) {
    const blocks = [];
    let t = esc(src).replace(/```[a-zA-Z]*\n([\s\S]*?)```/g, (m, code) => {
      blocks.push('<pre><code>' + code.replace(/\n$/, '') + '</code></pre>');
      return '\u0000' + (blocks.length - 1) + '\u0000';
    });
    t = t.replace(/^### (.*)$/gm, '<h4>$1</h4>')
         .replace(/^## (.*)$/gm, '<h3>$1</h3>')
         .replace(/^# (.*)$/gm, '<h3>$1</h3>');
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
         .replace(/(^|\W)\*([^*\n]+)\*/g, '$1<em>$2</em>')
         .replace(/`([^`\n]+)`/g, '<code>$1</code>');
    t = t.replace(/^\s*[-*] (.*)$/gm, '<li>$1</li>');
    t = t.replace(/((?:<li>.*<\/li>\s*)+)/g, '<ul>$1</ul>');
    t = t.split(/\n{2,}/).map(p =>
      /^\s*<(h3|h4|ul|pre)/.test(p) ? p : '<p>' + p.replace(/\n/g, '<br>') + '</p>'
    ).join('');
    return t.replace(/\u0000(\d+)\u0000/g, (m, i) => blocks[+i]);
  }

  function hideBtn() {
    if (floatBtn) { floatBtn.remove(); floatBtn = null; }
  }

  function hidePanel() {
    if (panel) { panel.remove(); panel = null; answerEl = null; thumbEl = null; }
    if (port) { try { port.disconnect(); } catch (e) {} port = null; }
    answering = false;
    pendingRect = null;
  }

  /* ---------- tombol "?" untuk teks yang diseleksi ---------- */

  function showBtn(x, y) {
    ensureHost();
    hideBtn();
    floatBtn = document.createElement('button');
    floatBtn.className = 'jbtn';
    floatBtn.textContent = '?';
    floatBtn.title = 'Tanya Jawab AI';
    floatBtn.style.left = clamp(x, 8, window.innerWidth - BTN - 8) + 'px';
    floatBtn.style.top = clamp(y, 8, window.innerHeight - BTN - 8) + 'px';
    floatBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPanel(parseFloat(floatBtn.style.left), parseFloat(floatBtn.style.top), 'text');
    });
    shadow.appendChild(floatBtn);
  }

  /* ---------- tombol gunting melayang (draggable, persisten) ---------- */

  async function initScissors() {
    ensureHost();
    if (scissorsBtn) return;
    let left = window.innerWidth - 58;
    let top = window.innerHeight - 58;
    try {
      const s = await chrome.storage.local.get(['jawabBtnLeft', 'jawabBtnTop']);
      if (typeof s.jawabBtnLeft === 'number') left = clamp(s.jawabBtnLeft, 8, window.innerWidth - 50);
      if (typeof s.jawabBtnTop === 'number') top = clamp(s.jawabBtnTop, 8, window.innerHeight - 50);
    } catch (e) {}
    scissorsBtn = document.createElement('button');
    scissorsBtn.className = 'jscis';
    scissorsBtn.innerHTML = SCISSORS_SVG;
    scissorsBtn.title = 'Potret area lalu tanya AI (bisa digeser)';
    scissorsBtn.style.left = left + 'px';
    scissorsBtn.style.top = top + 'px';
    scissorsBtn.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const sx = e.clientX, sy = e.clientY;
      const sl = parseFloat(scissorsBtn.style.left), st = parseFloat(scissorsBtn.style.top);
      let moved = false;
      const mv = (ev) => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
        if (moved) {
          scissorsBtn.style.left = clamp(sl + dx, 8, window.innerWidth - 50) + 'px';
          scissorsBtn.style.top = clamp(st + dy, 8, window.innerHeight - 50) + 'px';
        }
      };
      const up = () => {
        document.removeEventListener('mousemove', mv);
        document.removeEventListener('mouseup', up);
        if (moved) {
          try {
            chrome.storage.local.set({
              jawabBtnLeft: parseFloat(scissorsBtn.style.left),
              jawabBtnTop: parseFloat(scissorsBtn.style.top)
            });
          } catch (err) {}
        } else {
          enterCaptureMode();
        }
      };
      document.addEventListener('mousemove', mv);
      document.addEventListener('mouseup', up);
    });
    shadow.appendChild(scissorsBtn);
  }

  /* ---------- mode potret area ---------- */

  function enterCaptureMode() {
    ensureHost();
    hideBtn();
    hidePanel();
    const ov = document.createElement('div');
    ov.className = 'jcap';
    ov.innerHTML = '<div class="jcap-bar">Drag untuk memilih area soal, ESC untuk batal</div>' +
      '<div class="jcap-rect" style="display:none"></div>';
    shadow.appendChild(ov);
    const rectEl = ov.querySelector('.jcap-rect');
    const cancel = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') cancel(); };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const x0 = e.clientX, y0 = e.clientY;
      rectEl.style.display = 'block';
      const mv = (ev) => {
        const x = Math.min(x0, ev.clientX), y = Math.min(y0, ev.clientY);
        const w = Math.abs(ev.clientX - x0), h = Math.abs(ev.clientY - y0);
        rectEl.style.left = x + 'px'; rectEl.style.top = y + 'px';
        rectEl.style.width = w + 'px'; rectEl.style.height = h + 'px';
      };
      const up = (ev) => {
        document.removeEventListener('mousemove', mv);
        document.removeEventListener('mouseup', up);
        const x = Math.min(x0, ev.clientX), y = Math.min(y0, ev.clientY);
        const w = Math.abs(ev.clientX - x0), h = Math.abs(ev.clientY - y0);
        cancel();
        if (w > 12 && h > 12) {
          pendingRect = { x, y, w, h };
          openPanel(x + w + 10, y, 'image');
        }
      };
      document.addEventListener('mousemove', mv);
      document.addEventListener('mouseup', up);
    });
  }

  /* ---------- popup jawaban ---------- */

  function openPanel(x, y, mode) {
    ensureHost();
    hideBtn();
    hidePanel();
    panelMode = mode;
    panel = document.createElement('div');
    panel.className = 'jpanel';
    let topHtml;
    if (mode === 'image') {
      topHtml = '<div class="jthumb"><span class="tload">Memotret area...</span></div>';
    } else {
      const preview = currentText.length > 220 ? currentText.slice(0, 220) + '…' : currentText;
      topHtml = '<div class="jsel">' + esc(preview) + '</div>';
    }
    panel.innerHTML =
      '<div class="jhead"><span>' + (mode === 'image' ? 'Jawab - tangkapan layar' : 'Jawab') + '</span>' +
      '<button class="jx" title="Tutup">✕</button></div>' +
      topHtml +
      '<div class="jchips">' +
      '<button class="jchip" data-q="Jelaskan dengan bahasa yang sederhana">Jelaskan</button>' +
      '<button class="jchip" data-q="Ringkas poin-poin pentingnya">Ringkas</button>' +
      '<button class="jchip" data-q="Jawab pertanyaan ini dengan tepat dan langsung">Jawab soal</button>' +
      '</div>' +
      '<div class="jrow"><input class="jinput" placeholder="Tanya sesuatu… (opsional)"><button class="jgo">Kirim</button></div>' +
      '<div class="jans"></div>';
    const px = clamp(x, 8, window.innerWidth - 376);
    let py = y + 12;
    if (py + 340 > window.innerHeight) py = Math.max(8, y - 352);
    panel.style.left = px + 'px';
    panel.style.top = py + 'px';
    shadow.appendChild(panel);

    const input = panel.querySelector('.jinput');
    const go = panel.querySelector('.jgo');
    answerEl = panel.querySelector('.jans');
    thumbEl = panel.querySelector('.jthumb');
    panel.querySelector('.jx').addEventListener('click', hidePanel);
    panel.querySelectorAll('.jchip').forEach(c =>
      c.addEventListener('click', () => { input.value = c.dataset.q; doAsk(input.value); })
    );
    go.addEventListener('click', () => doAsk(input.value));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doAsk(input.value); });
    input.focus();
  }

  /* Tombol aksi ala QuestionAI: salin jawaban + potret lagi */
  function showActions() {
    if (!panel || panel.querySelector('.jact')) return;
    const div = document.createElement('div');
    div.className = 'jact';
    div.innerHTML = '<button class="jcopy">Salin jawaban</button>' +
      (panelMode === 'image' ? '<button class="jrecap">Potret lagi</button>' : '');
    panel.appendChild(div);
    const cp = div.querySelector('.jcopy');
    cp.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(lastRaw);
        cp.textContent = 'Tersalin!';
        setTimeout(() => { cp.textContent = 'Salin jawaban'; }, 1500);
      } catch (e) {
        cp.textContent = 'Gagal menyalin';
      }
    });
    const rc = div.querySelector('.jrecap');
    if (rc) rc.addEventListener('click', () => { hidePanel(); enterCaptureMode(); });
  }

  function doAsk(question) {
    if (answering || !panel) return;
    answering = true;
    lastRaw = '';
    const go = panel.querySelector('.jgo');
    if (go) go.disabled = true;
    const loadingText = panelMode === 'image' ? 'Menganalisis gambar' : 'Menjawab';
    answerEl.innerHTML = '<div class="jload">' + loadingText + '<span>.</span><span>.</span><span>.</span></div>';
    let raw = '';
    port = chrome.runtime.connect({ name: 'jawab-stream' });
    port.onMessage.addListener((m) => {
      if (!answerEl) return;
      if (m.type === 'thumb' && thumbEl) {
        thumbEl.innerHTML = '<img src="' + m.dataUrl + '" alt="Area yang dipotret">';
      } else if (m.type === 'chunk') {
        raw += m.text;
        lastRaw = raw;
        answerEl.innerHTML = md(raw);
      } else if (m.type === 'done') {
        answering = false;
        if (go) go.disabled = false;
        if (!raw.trim()) {
          answerEl.innerHTML = '<div class="jerr">Tidak ada jawaban dari provider. Untuk mode screenshot, pastikan provider mendukung gambar (coba Gemini atau OpenAI, bukan 9Router). Lalu coba lagi.</div>';
        } else {
          showActions();
        }
        try { port.disconnect(); } catch (e) {}
        port = null;
      } else if (m.type === 'error') {
        answering = false;
        if (go) go.disabled = false;
        answerEl.innerHTML = '<div class="jerr">' + esc(m.message || 'Terjadi kesalahan.') + '</div>';
        try { port.disconnect(); } catch (e) {}
        port = null;
      }
    });
    if (panelMode === 'image' && pendingRect) {
      port.postMessage({ type: 'ask-image', rect: pendingRect, dpr: window.devicePixelRatio || 1, question: question || '' });
    } else {
      port.postMessage({ type: 'ask', text: currentText, question: question || '' });
    }
  }

  /* ---------- event halaman ---------- */

  /* Event target dari Shadow DOM ter-retarget ke host, jadi host.contains() cukup. */
  document.addEventListener('mouseup', (e) => {
    if (host && host.contains(e.target)) return;
    setTimeout(() => {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : '';
      if (text.length >= 3) {
        currentText = text;
        try {
          const r = sel.getRangeAt(0).getBoundingClientRect();
          showBtn(r.right + 6, r.bottom + 6);
        } catch (err) {
          showBtn(e.clientX + 6, e.clientY + 6);
        }
      } else {
        hideBtn();
      }
    }, 10);
  });

  document.addEventListener('mousedown', (e) => {
    if (host && host.contains(e.target)) return;
    hidePanel();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { hidePanel(); hideBtn(); }
  });

  document.addEventListener('scroll', () => hideBtn(), true);

  initScissors();
})();
