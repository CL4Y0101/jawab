/* Jawab - content script.
   Mendeteksi teks yang diseleksi -> tombol melayang -> popup jawaban.
   UI dirender di dalam Shadow DOM agar tidak bentrok dengan CSS halaman. */
(() => {
  'use strict';

  const BTN = 34;
  let host = null;
  let shadow = null;
  let floatBtn = null;
  let panel = null;
  let answerEl = null;
  let port = null;
  let currentText = '';
  let answering = false;

  const CSS = `
    .jbtn{pointer-events:auto;position:fixed;width:34px;height:34px;border-radius:50%;
      background:#4f46e5;color:#fff;border:none;cursor:pointer;
      display:flex;align-items:center;justify-content:center;
      box-shadow:0 2px 10px rgba(0,0,0,.35);font-size:17px;font-weight:700;font-family:system-ui,sans-serif;}
    .jbtn:hover{background:#4338ca;}
    .jpanel{pointer-events:auto;position:fixed;width:360px;max-width:92vw;max-height:62vh;overflow:auto;
      background:#ffffff;color:#1e1b2e;border-radius:12px;
      box-shadow:0 8px 30px rgba(0,0,0,.35);font-family:system-ui,-apple-system,sans-serif;font-size:13px;}
    .jhead{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;
      border-bottom:1px solid #e5e7eb;font-weight:700;}
    .jx{background:none;border:none;font-size:16px;cursor:pointer;color:#6b7280;line-height:1;}
    .jx:hover{color:#111;}
    .jsel{padding:8px 12px;background:#f5f3ff;color:#4c1d95;font-size:11.5px;
      max-height:72px;overflow:auto;border-bottom:1px solid #e5e7eb;}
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
    if (panel) { panel.remove(); panel = null; answerEl = null; }
    if (port) { try { port.disconnect(); } catch (e) {} port = null; }
    answering = false;
  }

  function clamp(v, min, max) { return Math.min(Math.max(min, v), max); }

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
      openPanel(parseFloat(floatBtn.style.left), parseFloat(floatBtn.style.top));
    });
    shadow.appendChild(floatBtn);
  }

  function openPanel(x, y) {
    ensureHost();
    hideBtn();
    hidePanel();
    panel = document.createElement('div');
    panel.className = 'jpanel';
    const preview = currentText.length > 220 ? currentText.slice(0, 220) + '…' : currentText;
    panel.innerHTML =
      '<div class="jhead"><span>Jawab</span><button class="jx" title="Tutup">✕</button></div>' +
      '<div class="jsel">' + esc(preview) + '</div>' +
      '<div class="jchips">' +
      '<button class="jchip" data-q="Jelaskan dengan bahasa yang sederhana">Jelaskan</button>' +
      '<button class="jchip" data-q="Ringkas poin-poin pentingnya">Ringkas</button>' +
      '<button class="jchip" data-q="Jawab pertanyaan ini dengan tepat dan langsung">Jawab soal</button>' +
      '</div>' +
      '<div class="jrow"><input class="jinput" placeholder="Tanya sesuatu… (opsional)"><button class="jgo">Kirim</button></div>' +
      '<div class="jans"></div>';
    const px = clamp(x, 8, window.innerWidth - 376);
    let py = y + 12;
    if (py + 320 > window.innerHeight) py = Math.max(8, y - 332);
    panel.style.left = px + 'px';
    panel.style.top = py + 'px';
    shadow.appendChild(panel);

    const input = panel.querySelector('.jinput');
    const go = panel.querySelector('.jgo');
    answerEl = panel.querySelector('.jans');
    panel.querySelector('.jx').addEventListener('click', hidePanel);
    panel.querySelectorAll('.jchip').forEach(c =>
      c.addEventListener('click', () => { input.value = c.dataset.q; doAsk(input.value); })
    );
    go.addEventListener('click', () => doAsk(input.value));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doAsk(input.value); });
    input.focus();
  }

  function doAsk(question) {
    if (answering || !panel) return;
    answering = true;
    const go = panel.querySelector('.jgo');
    if (go) go.disabled = true;
    answerEl.innerHTML = '<div class="jload">Menjawab<span>.</span><span>.</span><span>.</span></div>';
    let raw = '';
    port = chrome.runtime.connect({ name: 'jawab-stream' });
    port.onMessage.addListener((m) => {
      if (!answerEl) return;
      if (m.type === 'chunk') {
        raw += m.text;
        answerEl.innerHTML = md(raw);
      } else if (m.type === 'done') {
        answering = false;
        if (go) go.disabled = false;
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
    port.postMessage({ type: 'ask', text: currentText, question: question || '' });
  }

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
})();
