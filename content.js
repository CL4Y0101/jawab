/* Jawab - content script v0.3.0
   - Tombol "?" untuk seleksi teks/kode -> popup aksi (Simpan/Salin/Tanya AI).
   - Tombol gunting draggable -> capture area -> preview -> Simpan/Unduh/Proses AI.
   - State draft eksplisit; hidePanel() tidak pernah menghapus draft.
   - Capture sekali per snapshot; retry/reuse memakai gambar yang sama.
   - Request otomatis setelah capture hanya aktif lewat opsi Settings.
*/
(function () {
  'use strict';
  if (window.__jawabLoaded) return;
  window.__jawabLoaded = true;

  /* ============ state ============ */
  let host = null;
  let shadow = null;
  let qBtn = null;        /* tombol "?" seleksi */
  let cutBtn = null;      /* tombol gunting */
  let panel = null;       /* popup */
  let draft = null;       /* {kind:'text',text,isCode,language,sourceUrl,sourceTitle}
                             | {kind:'image',imageId,thumb,title,sourceUrl,sourceTitle} */
  let port = null;
  let currentRequestId = null;
  let lastRaw = '';
  let lastMeta = null;
  let answering = false;
  let expectDisconnect = false;
  let captureSession = null; /* {overlay, rectEl, startX, startY, cancelled, ...listeners} */
  let currentAction = 'explain';
  let panelOpener = null;
  let captureAutoAnswer = false; /* opsional dari Settings: setelah potret langsung jalankan Jawab Soal */
  let conversation = []; /* [{role, text, display}] konteks follow-up panel ini */
  let pendingTurn = null; /* turn user yang sedang menunggu jawaban */

  const MIN_SEL = 3;

  /* ============ css (dark mode) ============ */
  const CSS = `
    .jbtn{position:fixed;z-index:2147483647;width:44px;height:44px;border-radius:50%;
      border:1px solid rgba(255,255,255,.13);background:rgba(22,22,30,.66);color:#d8d8e2;
      font-size:17px;font-weight:700;cursor:pointer;
      box-shadow:0 2px 10px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;
      font-family:system-ui,sans-serif;pointer-events:auto;}
    .jbtn:hover{background:rgba(48,48,62,.92);opacity:1 !important;}
    .jbtn:active,.jbtn2:active,.jx:active{transform:translateY(1px);}
    button:focus-visible,input:focus-visible{outline:3px solid #c4c4d4;outline-offset:2px;}
    .jcut{width:44px;height:44px;font-size:20px;background:rgba(22,22,30,.66);
      border:1px solid rgba(255,255,255,.13);box-shadow:0 2px 8px rgba(0,0,0,.45);}
    .jcut:hover{background:rgba(48,48,62,.92);border-color:rgba(255,255,255,.25);opacity:1 !important;}
    .jpanel{position:fixed;z-index:2147483647;width:340px;max-width:calc(100vw - 24px);
      resize:both;min-width:280px;min-height:180px;max-height:calc(100vh - 16px);display:flex;flex-direction:column;
      background:rgba(27,27,38,var(--jpanel-alpha,.85));border:1px solid #2c2c3a;border-radius:14px;box-shadow:0 8px 32px rgba(0,0,0,.5);
      font-family:system-ui,sans-serif;font-size:13px;color:#eceaf4;overflow:hidden;pointer-events:auto;}
    .jhead{display:flex;align-items:center;gap:8px;padding:10px 12px;background:rgba(18,18,26,.96);color:#d8d8e2;
      border-bottom:1px solid #2c2c3a;
      font-weight:700;font-size:13px;cursor:move;user-select:none;-webkit-user-select:none;}
    .jhead .jx{margin-left:auto;background:none;border:none;color:#fff;font-size:16px;cursor:pointer;
      width:44px;height:44px;padding:2px 6px;border-radius:6px;}
    .jhead .jx:hover{background:rgba(255,255,255,.2);}
    .jbody{padding:10px 12px;flex:1 1 auto;min-height:0;overflow-y:auto;}
    .jprev{background:#262633;border-radius:8px;padding:8px 10px;margin:0 0 8px;max-height:140px;
      overflow:auto;white-space:pre-wrap;word-break:break-word;font-size:12px;color:#eceaf4;}
    .jthumb{width:100%;aspect-ratio:16/9;object-fit:contain;border-radius:8px;margin-bottom:8px;display:block;background:#262633;}
    .jrow{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;}
    .jbtn2{border:1px solid #3a3a4d;background:#1e1e28;color:#b8b8c8;border-radius:18px;
      min-height:44px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;}
    .jbtn2:hover{background:#2a2a38;}
    .jbtn2.on{background:#3a3a4d;color:#fff;border-color:#55556a;}
    .jbtn2:disabled{opacity:.5;cursor:not-allowed;}
    .jinput{width:100%;min-width:0;min-height:44px;box-sizing:border-box;border:1px solid #3a3a4d;border-radius:8px;
      padding:7px 9px;font-size:12px;margin-bottom:8px;font-family:inherit;
      background:#111118;color:#eceaf4;}
    .jsec{font-size:11px;font-weight:700;color:#9aa0b4;text-transform:uppercase;
      letter-spacing:.04em;margin:10px 0 6px;}
    .jlabel{display:block;font-size:11px;font-weight:700;color:#b8b8c8;margin:8px 0 4px;}
    .jans{background:#14141c;border-radius:8px;padding:8px 10px;font-size:13px;line-height:1.55;
      max-height:260px;overflow-y:auto;word-break:break-word;margin-bottom:8px;color:#eceaf4;}
    .jans:empty{display:none;}
    .jans p{margin:6px 0;}
    .jans pre{background:#0e0e14;color:#e8e8f0;padding:8px;border-radius:6px;overflow:auto;font-size:12px;}
    .jans code{background:#2c2c3a;color:#e8e8f0;border-radius:4px;padding:1px 5px;font-size:12px;}
    .jans pre code{background:none;padding:0;}
    .jerr{background:#2a1414;color:#f87171;border:1px solid #7f1d1d;border-radius:8px;
      padding:8px 10px;font-size:12px;margin-bottom:8px;}
    .jload{color:#9aa0b4;font-size:12px;margin-bottom:8px;}
    .jthread{margin-bottom:8px;}
    .jthread:empty{display:none;}
    .jturn{border-left:3px solid #3a3a4d;padding:4px 8px;margin-bottom:6px;font-size:12px;line-height:1.5;color:#c8c8d8;word-break:break-word;}
    .jturn b{color:#eceaf4;}
    .jturn p{margin:4px 0;}
    .jfollow{display:flex;gap:6px;margin-bottom:8px;}
    .jfollow .jinput{margin-bottom:0;flex:1;}
    .jfollow .jbtn2{white-space:nowrap;}
    .jnote{background:#2a2111;border:1px solid #92600a;color:#fcd34d;border-radius:8px;
      padding:8px 10px;font-size:12px;margin-bottom:8px;}
    .jcap{position:fixed;inset:0;z-index:2147483646;cursor:crosshair;background:rgba(0,0,0,.08);pointer-events:auto;}
    .jcap-rect{position:fixed;border:2px solid rgba(255,255,255,.55);background:rgba(255,255,255,.06);z-index:2147483646;}
    .jcap-hint{position:fixed;z-index:2147483646;background:#111;color:#fff;font-size:12px;
      padding:6px 10px;border-radius:8px;pointer-events:none;font-family:system-ui,sans-serif;}
    .jtoast{position:fixed;z-index:2147483647;bottom:24px;left:50%;transform:translateX(-50%);
      background:#111;color:#fff;font-size:13px;padding:10px 16px;border-radius:10px;
      box-shadow:0 4px 16px rgba(0,0,0,.3);font-family:system-ui,sans-serif;max-width:80vw;pointer-events:auto;}
  `;

  function ensureHost() {
    if (host) return;
    host = document.createElement('div');
    host.id = 'jawab-host';
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    document.documentElement.appendChild(host);
    shadow = host.attachShadow({ mode: 'open' });
    const st = document.createElement('style');
    st.textContent = CSS;
    shadow.appendChild(st); /* style HARUS di dalam shadow root agar berlaku */
  }

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  /* escape HTML: renderer tidak pernah memasukkan raw HTML */
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* mini markdown: escape dulu, lalu bold/code/fenced-code/list */
  function md(src) {
    let h = esc(src);
    const blocks = [];
    h = h.replace(/```(\w*)\n?([\s\S]*?)```/g, (m, lang, code) => {
      blocks.push('<pre><code>' + code + '</code></pre>');
      return '\u0000' + (blocks.length - 1) + '\u0000';
    });
    h = h.replace(/^### (.*)$/gm, '<b>$1</b>')
      .replace(/^## (.*)$/gm, '<b>$1</b>')
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/^\s*[-*] (.*)$/gm, '<li>$1</li>')
      .replace(/^\s*\d+\. (.*)$/gm, '<li>$1</li>');
    h = h.split('\n').map((ln) => ln.trim() ? '<p>' + ln + '</p>' : '').join('');
    h = h.replace(/\u0000(\d+)\u0000/g, (m, i) => blocks[+i]);
    return h;
  }

  function toast(msg, ms) {
    ensureHost();
    const t = el('div', 'jtoast', esc(msg));
    t.setAttribute('role', 'status');
    t.setAttribute('aria-live', 'polite');
    shadow.appendChild(t);
    setTimeout(() => t.remove(), ms || 3500);
  }

  /* ============ messaging ke background ============ */

  function bg(msg) {
    return chrome.runtime.sendMessage(msg);
  }

  async function loadBtnPos() {
    try {
      const r = await bg({ type: 'ui-pref-get' });
      if (r && r.ok) return { left: r.btnLeft, top: r.btnTop, cutOpacity: r.cutOpacity, panelAlpha: r.panelAlpha, autoAnswer: r.captureAutoAnswer === true };
    } catch (e) {}
    return { left: null, top: null, cutOpacity: 0.6, panelAlpha: 0.85, autoAnswer: false };
  }

  function saveBtnPos(left, top) {
    bg({ type: 'ui-pref-set', left: left, top: top }).catch(() => {});
  }

  /* ============ tombol gunting (draggable) ============ */

  function initScissors() {
    ensureHost();
    if (cutBtn) return;
    cutBtn = el('button', 'jbtn jcut', '&#9986;');
    cutBtn.title = 'Potret area (atau klik ikon Jawab / Alt+Shift+S)';
    cutBtn.setAttribute('aria-label', 'Potret area untuk Jawab');
    shadow.appendChild(cutBtn);
    loadBtnPos().then((p) => {
      captureAutoAnswer = p.autoAnswer;
      if (typeof p.left === 'number') cutBtn.style.left = p.left + 'px';
      else cutBtn.style.right = '18px';
      if (typeof p.top === 'number') cutBtn.style.top = p.top + 'px';
      else cutBtn.style.bottom = '18px';
      cutBtn.style.opacity = String(p.cutOpacity);
      /* var CSS menembus shadow DOM, jadi panel ikut transparan */
      if (host) host.style.setProperty('--jpanel-alpha', String(p.panelAlpha));
    });
    let sx, sy, ox, oy, moved;
    cutBtn.addEventListener('mousedown', (e) => {
      moved = false; sx = e.clientX; sy = e.clientY;
      const r = cutBtn.getBoundingClientRect(); ox = r.left; oy = r.top;
      cutBtn.style.right = 'auto'; cutBtn.style.bottom = 'auto';
      const mm = (ev) => {
        if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 6) moved = true;
        if (moved) {
          cutBtn.style.left = (ox + ev.clientX - sx) + 'px';
          cutBtn.style.top = (oy + ev.clientY - sy) + 'px';
        }
      };
      const mu = () => {
        document.removeEventListener('mousemove', mm);
        document.removeEventListener('mouseup', mu);
        if (moved) {
          const r2 = cutBtn.getBoundingClientRect();
          saveBtnPos(Math.round(r2.left), Math.round(r2.top));
        } else {
          enterCaptureMode();
        }
      };
      document.addEventListener('mousemove', mm);
      document.addEventListener('mouseup', mu);
    });
  }

  /* ============ tombol "?" seleksi teks ============ */

  function inPasswordField(node) {
    let n = node;
    while (n && n !== document.documentElement) {
      if (n.tagName === 'INPUT' && n.type === 'password') return true;
      n = n.parentNode;
    }
    return false;
  }

  function getSelectionInfo() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const raw = sel.toString();
    if (!raw || raw.trim().length < MIN_SEL) return null; /* trim hanya untuk validasi */
    const node = sel.anchorNode;
    if (node && inPasswordField(node)) return null;
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    /* deteksi kode: ancestor pre/code atau class language-* */
    let isCode = false, language = '';
    let n = node && node.parentNode;
    let depth = 0;
    while (n && n !== document.body && depth < 6) {
      const tag = n.tagName;
      if (tag === 'PRE' || tag === 'CODE') { isCode = true; }
      const cls = (n.className && typeof n.className === 'string') ? n.className : '';
      const m = /language-([\w+-]+)/.exec(cls);
      if (m) { isCode = true; language = m[1]; }
      n = n.parentNode; depth++;
    }
    return { raw: raw, isCode: isCode, language: language, rect: rect };
  }

  function showQBtn(x, y) {
    ensureHost();
    hideQBtn();
    qBtn = el('button', 'jbtn', '?');
    qBtn.title = 'Tanya Jawab';
    qBtn.setAttribute('aria-label', 'Tanya Jawab tentang seleksi');
    qBtn.style.left = Math.min(x, window.innerWidth - 44) + 'px';
    qBtn.style.top = Math.max(4, y - 44) + 'px';
    qBtn.addEventListener('mousedown', (e) => e.stopPropagation());
    qBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const info = getSelectionInfo();
      if (!info) { hideQBtn(); return; }
      startTextDraft(info);
    });
    shadow.appendChild(qBtn);
  }

  function hideQBtn() {
    if (qBtn) { qBtn.remove(); qBtn = null; }
  }

  document.addEventListener('mouseup', (e) => {
    if (captureSession) return;
    if (host && host.contains(e.target)) return;
    setTimeout(() => {
      if (captureSession || panel) return;
      const info = getSelectionInfo();
      if (info && info.rect) {
        showQBtn(info.rect.right, info.rect.top);
      } else {
        hideQBtn();
      }
    }, 10);
  });

  document.addEventListener('mousedown', (e) => {
    if (host && host.contains(e.target)) return;
    hideQBtn();
  });

  document.addEventListener('keyup', (e) => {
    if (captureSession || panel) return;
    if (e.key === 'Shift' || e.key.startsWith('Arrow')) {
      const info = getSelectionInfo();
      if (info && info.rect) showQBtn(info.rect.right, info.rect.top);
    }
  });

  /* ============ draft teks ============ */

  function startTextDraft(info) {
    hideQBtn();
    discardDraft();
    draft = {
      kind: 'text',
      text: info.raw, /* mentah: spasi/tab/newline dipertahankan */
      isCode: info.isCode,
      language: info.language,
      sourceUrl: location.href,
      sourceTitle: document.title
    };
    currentAction = 'explain';
    openPanel('text', info.rect);
  }

  /* ============ capture mode ============ */

  function enterCaptureMode() {
    if (captureSession) return; /* idempotent */
    hideQBtn();
    closePanel(); /* draft baru: buang draft lama secara eksplisit */
    ensureHost();
    const overlay = el('div', 'jcap');
    const rectEl = el('div', 'jcap-rect');
    rectEl.style.display = 'none';
    const hint = el('div', 'jcap-hint', 'Seret area yang ingin dipotret. ESC untuk batal.');
    shadow.appendChild(overlay);
    shadow.appendChild(rectEl);
    shadow.appendChild(hint);
    const session = {
      overlay: overlay, rectEl: rectEl, hint: hint,
      startX: 0, startY: 0, dragging: false, cancelled: false
    };
    captureSession = session;

    const onMoveHint = (e) => {
      hint.style.left = (e.clientX + 14) + 'px';
      hint.style.top = (e.clientY + 14) + 'px';
    };
    const onDown = (e) => {
      if (session.cancelled) return;
      session.dragging = true;
      session.startX = e.clientX; session.startY = e.clientY;
    };
    const onMove = (e) => {
      onMoveHint(e);
      if (!session.dragging || session.cancelled) return;
      const x = Math.min(e.clientX, session.startX);
      const y = Math.min(e.clientY, session.startY);
      const w = Math.abs(e.clientX - session.startX);
      const h = Math.abs(e.clientY - session.startY);
      rectEl.style.display = 'block';
      rectEl.style.left = x + 'px'; rectEl.style.top = y + 'px';
      rectEl.style.width = w + 'px'; rectEl.style.height = h + 'px';
      session.rect = { x: x, y: y, w: w, h: h };
    };
    const onUp = (e) => {
      if (session.cancelled || !session.dragging) { cleanupCapture(); return; }
      const r = session.rect;
      cleanupCapture();
      if (r && r.w >= 8 && r.h >= 8) {
        finishCapture(r);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        session.cancelled = true;
        cleanupCapture();
        toast('Potret dibatalkan.');
      }
    };
    session.listeners = [
      [overlay, 'mousedown', onDown],
      [document, 'mousemove', onMove],
      [document, 'mousemove', onMoveHint],
      [document, 'mouseup', onUp],
      [document, 'keydown', onKey]
    ];
    for (const [t, ev, fn] of session.listeners) t.addEventListener(ev, fn);
  }

  /* cleanup idempotent: lepas SEMUA listener, pulihkan, tandai batal */
  function cleanupCapture() {
    const s = captureSession;
    captureSession = null;
    if (!s) return;
    if (s.listeners) {
      for (const [t, ev, fn] of s.listeners) {
        try { t.removeEventListener(ev, fn); } catch (e) {}
      }
    }
    try { s.overlay.remove(); } catch (e) {}
    try { s.rectEl.remove(); } catch (e) {}
    try { s.hint.remove(); } catch (e) {}
  }

  const paintSync = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  async function finishCapture(rect) {
    const metrics = {
      scrollX: window.scrollX, scrollY: window.scrollY,
      innerWidth: window.innerWidth, innerHeight: window.innerHeight,
      dpr: window.devicePixelRatio || 1
    };
    /* Sembunyikan seluruh UI Jawab agar tidak ikut terpotret, sinkron dengan paint. */
    const prevDisplay = host.style.display;
    host.style.display = 'none';
    await paintSync();
    let res;
    try {
      res = await bg({ type: 'capture-region', rect: rect, metrics: metrics });
    } catch (e) {
      res = { ok: false, error: 'Gagal menghubungi extension: ' + e.message };
    }
    host.style.display = prevDisplay;
    if (!res || !res.ok) {
      draft = { kind: 'image', snippetId: null, imageId: null, error: (res && res.error) || 'Gagal memotret.' };
      openPanel('image', rect);
      return;
    }
    /* Validasi metrik sesudah capture: scroll/zoom/resize membatalkan. */
    const now = {
      scrollX: window.scrollX, scrollY: window.scrollY,
      innerWidth: window.innerWidth, innerHeight: window.innerHeight,
      dpr: window.devicePixelRatio || 1
    };
    const changed = ['scrollX', 'scrollY', 'innerWidth', 'innerHeight', 'dpr']
      .some((k) => now[k] !== metrics[k]);
    if (changed) {
      bg({ type: 'delete-draft', id: res.id }).catch(() => {});
      draft = { kind: 'image', snippetId: null, imageId: null, error: 'Halaman berubah (scroll/zoom/resize) saat memotret. Ulangi potret.' };
      openPanel('image', rect);
      return;
    }
    draft = {
      kind: 'image',
      snippetId: res.id, /* id snippet (untuk Simpan/Unduh) */
      imageId: res.blobId, /* id blob (untuk request AI) */
      thumb: res.thumb,
      title: '',
      sourceUrl: location.href,
      sourceTitle: document.title
    };
    currentAction = 'explain';
    openPanel('image', rect);
    /* Storage dibatasi ke TRUSTED_CONTEXTS; jangan bergantung pada event di content script. */
    const prefs = await loadBtnPos();
    if (prefs.autoAnswer && !answering && draft && draft.imageId === res.blobId) startAsk({ question: '', action: 'answer' });
  }

  /* ============ panel ============ */

  function hidePanel() {
    /* hanya cleanup UI; draft TIDAK disentuh */
    if (panel) { panel.remove(); panel = null; }
    if (port) {
      expectDisconnect = true;
      try { port.disconnect(); } catch (e) {}
      port = null;
    }
    answering = false;
    currentRequestId = null;
    lastRaw = '';
    conversation = [];
    pendingTurn = null;
  }

  function discardDraft() { draft = null; }

  function closePanel() {
    /* ✕ / ESC: tutup UI dan buang draft memori (draft gambar sudah aman di IDB) */
    if (draft && draft.kind === 'image' && draft.imageId && !draft.savedOnce) {
      /* biarkan sebagai draft di library; cleanup TTL yang menghapus */
    }
    hidePanel();
    discardDraft();
    if (panelOpener && panelOpener.isConnected) panelOpener.focus();
    panelOpener = null;
  }

  function placePanel(panelEl, anchorRect) {
    let x = window.innerWidth - 364;
    let y = 80;
    if (anchorRect) {
      x = Math.min(anchorRect.left, window.innerWidth - 364);
      y = Math.min(Math.max(8, anchorRect.bottom + 8), window.innerHeight - 200);
      if (x < 8) x = 8;
    }
    panelEl.style.left = Math.max(8, x) + 'px';
    panelEl.style.top = Math.max(8, y) + 'px';
  }

  function openPanel(mode, anchorRect) {
    panelOpener = (mode === 'image' ? cutBtn : qBtn);
    hidePanel(); /* UI lama dihancurkan; draft tetap milik pemanggil */
    ensureHost();
    panel = el('div', 'jpanel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-labelledby', 'jawab-panel-title');
    panel.tabIndex = -1;
    const head = el('div', 'jhead',
      '<span id="jawab-panel-title">' + (mode === 'image' ? 'Jawab - tangkapan layar' : 'Jawab - seleksi') + '</span>');
    const x = el('button', 'jx', '&times;');
    x.setAttribute('aria-label', 'Tutup');
    x.addEventListener('click', () => closePanel());
    head.appendChild(x);
    panel.appendChild(head);
    const body = el('div', 'jbody');
    panel.appendChild(body);
    if (mode === 'image') buildImageBody(body);
    else buildTextBody(body);
    shadow.appendChild(panel);
    placePanel(panel, anchorRect);
    /* drag panel via header */
    let px, py, pox, poy, pmoved;
    head.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('.jx')) return; /* tombol close */
      pmoved = false; px = e.clientX; py = e.clientY;
      const r = panel.getBoundingClientRect(); pox = r.left; poy = r.top;
      const mm = (ev) => {
        if (Math.abs(ev.clientX - px) + Math.abs(ev.clientY - py) > 4) pmoved = true;
        if (pmoved) {
          panel.style.left = Math.max(0, Math.min(pox + ev.clientX - px, window.innerWidth - 60)) + 'px';
          panel.style.top = Math.max(0, Math.min(poy + ev.clientY - py, window.innerHeight - 40)) + 'px';
        }
      };
      const mu = () => {
        document.removeEventListener('mousemove', mm);
        document.removeEventListener('mouseup', mu);
      };
      document.addEventListener('mousemove', mm);
      document.addEventListener('mouseup', mu);
      e.preventDefault();
    });
    const input = body.querySelector('.jinput');
    if (input) input.focus();
    else panel.focus();
  }

  function answerEls(body) {
    const thread = el('div', 'jthread');
    body.appendChild(thread);
    const ans = el('div', 'jans');
    ans.setAttribute('aria-live', 'polite');
    body.appendChild(ans);
    const row = el('div', 'jrow');
    const stop = el('button', 'jbtn2', 'Stop');
    stop.style.display = 'none';
    stop.setAttribute('aria-label', 'Hentikan request');
    stop.addEventListener('click', () => stopAsk('dibatalkan pengguna'));
    const copy = el('button', 'jbtn2', 'Salin jawaban');
    copy.style.display = 'none';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(lastRaw);
        copy.textContent = 'Tersalin!';
        setTimeout(() => { copy.textContent = 'Salin jawaban'; }, 1500);
      } catch (e) { toast('Gagal menyalin.'); }
    });
    row.appendChild(stop);
    row.appendChild(copy);
    body.appendChild(row);
    const follow = el('div', 'jfollow');
    follow.style.display = 'none';
    const followInput = el('input', 'jinput', '');
    followInput.placeholder = 'Tanya lanjut, Enter untuk kirim';
    followInput.setAttribute('aria-label', 'Pertanyaan lanjutan');
    const followBtn = el('button', 'jbtn2', 'Tanya lanjut');
    const sendFollow = () => {
      const q = followInput.value.trim();
      if (!q) { toast('Isi pertanyaan lanjutan dulu.'); return; }
      followInput.value = '';
      startAsk({ question: q, action: 'custom', followUp: true });
    };
    followBtn.addEventListener('click', sendFollow);
    followInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendFollow(); });
    follow.appendChild(followInput);
    follow.appendChild(followBtn);
    body.appendChild(follow);
    return { ans: ans, stop: stop, copy: copy, thread: thread, follow: follow, followInput: followInput };
  }

  /* ---- body teks ---- */

  function buildTextBody(body) {
    const prev = el('pre', 'jprev', esc(draft.text));
    body.appendChild(prev);

    const typeRow = el('div', 'jrow');
    const tBtn = el('button', 'jbtn2' + (draft.isCode ? '' : ' on'), 'Teks');
    const cBtn = el('button', 'jbtn2' + (draft.isCode ? ' on' : ''), 'Kode');
    const langLabel = el('label', 'jlabel', 'Bahasa kode');
    const lang = el('input', 'jinput', '');
    lang.id = 'jawab-code-language';
    langLabel.htmlFor = lang.id;
    lang.placeholder = 'cth: js, python';
    lang.value = draft.language || '';
    langLabel.style.display = draft.isCode ? '' : 'none';
    lang.style.display = draft.isCode ? '' : 'none';
    lang.style.marginBottom = '0';
    lang.style.width = '140px';
    tBtn.addEventListener('click', () => {
      draft.isCode = false; tBtn.classList.add('on'); cBtn.classList.remove('on'); langLabel.style.display = 'none'; lang.style.display = 'none';
    });
    cBtn.addEventListener('click', () => {
      draft.isCode = true; cBtn.classList.add('on'); tBtn.classList.remove('on'); langLabel.style.display = ''; lang.style.display = '';
    });
    lang.addEventListener('input', () => { draft.language = lang.value; });
    typeRow.appendChild(tBtn); typeRow.appendChild(cBtn); typeRow.appendChild(langLabel); typeRow.appendChild(lang);
    body.appendChild(typeRow);

    const row = el('div', 'jrow');
    const save = el('button', 'jbtn2', 'Simpan');
    const copy = el('button', 'jbtn2', 'Salin');
    save.addEventListener('click', async () => {
      save.disabled = true;
      try {
        const r = await bg({
          type: 'save-text-snippet',
          snippet: {
            text: draft.text, isCode: draft.isCode, language: draft.language,
            title: (draft.isCode ? 'Kode: ' : '') + draft.text.slice(0, 60).replace(/\s+/g, ' '),
            sourceUrl: draft.sourceUrl, sourceTitle: draft.sourceTitle
          }
        });
        if (r && r.ok) toast('Tersimpan di Library.');
        else toast('Gagal menyimpan: ' + ((r && r.error) || ''));
      } catch (e) { toast('Gagal menyimpan: ' + e.message); }
      save.disabled = false;
    });
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(draft.text); toast('Tersalin.'); }
      catch (e) { toast('Gagal menyalin.'); }
    });
    row.appendChild(save); row.appendChild(copy);
    body.appendChild(row);

    const sec = el('div', 'jsec', 'Tanya AI (tidak otomatis)');
    body.appendChild(sec);
    const chips = el('div', 'jrow');
    const actions = [['explain', 'Jelaskan'], ['summarize', 'Ringkas'], ['translate', 'Terjemahkan']];
    const chipBtns = {};
    for (const [key, label] of actions) {
      const b = el('button', 'jbtn2' + (key === currentAction ? ' on' : ''), label);
      b.addEventListener('click', () => {
        currentAction = key;
        for (const k of Object.keys(chipBtns)) chipBtns[k].classList.toggle('on', k === key);
      });
      chipBtns[key] = b;
      chips.appendChild(b);
    }
    body.appendChild(chips);
    const qLabel = el('label', 'jlabel', 'Pertanyaan tambahan (opsional)');
    const q = el('input', 'jinput', '');
    q.id = 'jawab-text-question';
    qLabel.htmlFor = q.id;
    q.placeholder = 'Enter untuk kirim';
    q.setAttribute('aria-label', 'Pertanyaan tambahan');
    body.appendChild(qLabel);
    body.appendChild(q);
    const go = el('button', 'jbtn2', 'Tanya AI');
    go.addEventListener('click', () => startAsk({ question: q.value, action: currentAction }));
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') startAsk({ question: q.value, action: currentAction }); });
    body.appendChild(go);

    const a = answerEls(body);
    body._jawab = a;
  }

  /* ---- body gambar ---- */

  function buildImageBody(body) {
    if (draft.error || !draft.imageId) {
      const err = el('div', 'jerr', esc(draft.error || 'Gambar tidak valid.'));
      body.appendChild(err);
      const row = el('div', 'jrow');
      const re = el('button', 'jbtn2', 'Potret Lagi');
      re.addEventListener('click', () => { closePanel(); enterCaptureMode(); });
      row.appendChild(re);
      body.appendChild(row);
      return;
    }
    const titleLabel = el('label', 'jlabel', 'Judul (opsional)');
    const title = el('input', 'jinput', '');
    title.id = 'jawab-image-title';
    titleLabel.htmlFor = title.id;
    title.value = draft.title || '';
    title.setAttribute('aria-label', 'Judul gambar');
    title.addEventListener('input', () => { draft.title = title.value; });
    body.appendChild(titleLabel);
    body.appendChild(title);

    const img = el('img', 'jthumb', '');
    img.src = draft.thumb;
    img.alt = 'Preview potret area';
    body.appendChild(img);

    const row = el('div', 'jrow');
    const save = el('button', 'jbtn2', 'Simpan');
    const dl = el('button', 'jbtn2', 'Unduh');
    const re = el('button', 'jbtn2', 'Potret Lagi');
    save.addEventListener('click', async () => {
      save.disabled = true;
      try {
        const r = await bg({ type: 'finalize-image-snippet', id: draft.snippetId, title: draft.title });
        if (r && r.ok) { draft.savedOnce = true; toast('Tersimpan di Library.'); }
        else toast('Gagal menyimpan: ' + ((r && r.error) || ''));
      } catch (e) { toast('Gagal menyimpan: ' + e.message); }
      save.disabled = false;
    });
    dl.addEventListener('click', async () => {
      try {
        const r = await bg({ type: 'download-image', id: draft.snippetId });
        if (r && r.ok) toast('Mengunduh...');
        else toast('Gagal mengunduh: ' + ((r && r.error) || ''));
      } catch (e) { toast('Gagal mengunduh: ' + e.message); }
    });
    re.addEventListener('click', () => { closePanel(); enterCaptureMode(); });
    row.appendChild(save); row.appendChild(dl); row.appendChild(re);
    body.appendChild(row);

    const sec = el('div', 'jsec', 'Proses dengan AI (gambar yang sama dipakai ulang)');
    body.appendChild(sec);
    const presets = el('div', 'jrow');
    const defs = [
      ['explain', 'Jelaskan'], ['summarize', 'Ringkas'], ['translate', 'Terjemahkan'],
      ['extract', 'Ekstrak Teks'], ['answer', 'Jawab Soal']
    ];
    for (const [key, label] of defs) {
      const b = el('button', 'jbtn2', label);
      b.addEventListener('click', () => startAsk({ question: q.value, action: key }));
      presets.appendChild(b);
    }
    body.appendChild(presets);
    const qLabel = el('label', 'jlabel', 'Pertanyaan custom (opsional)');
    const q = el('input', 'jinput', '');
    q.id = 'jawab-image-question';
    qLabel.htmlFor = q.id;
    q.setAttribute('aria-label', 'Pertanyaan custom');
    body.appendChild(qLabel);
    body.appendChild(q);
    const go = el('button', 'jbtn2', 'Proses');
    go.addEventListener('click', () => {
      if (!q.value.trim()) { toast('Isi pertanyaan custom dulu, atau pakai preset di atas.'); return; }
      startAsk({ question: q.value, action: 'custom' });
    });
    body.appendChild(go);

    const a = answerEls(body);
    body._jawab = a;
  }

  const ACTION_LABEL = {
    explain: 'Jelaskan', summarize: 'Ringkas', translate: 'Terjemahkan',
    extract: 'Ekstrak Teks', answer: 'Jawab Soal', custom: 'Pertanyaan'
  };

  function renderThread(a) {
    if (!a || !a.thread) return;
    a.thread.innerHTML = conversation.map((turn) =>
      '<div class="jturn"><b>' + (turn.role === 'user' ? 'Kamu' : 'Jawab') + ':</b> ' +
      md(turn.display || turn.text) + '</div>'
    ).join('');
  }

  function commitTurn(a) {
    if (!pendingTurn) return;
    conversation.push(pendingTurn);
    if (lastRaw.trim()) {
      conversation.push({ role: 'assistant', text: lastRaw.trim(), display: lastRaw.trim() });
    }
    pendingTurn = null;
    renderThread(a);
    if (a && a.follow) a.follow.style.display = lastRaw.trim() ? '' : 'none';
  }

  function historyForRequest() {
    const turns = conversation.map((turn) => ({ role: turn.role, text: turn.text }));
    if (turns.length <= 10) return turns;
    /* jaga turn pertama (konteks snippet/gambar) + 8 turn terakhir */
    return [turns[0]].concat(turns.slice(-8));
  }

  /* ============ port client: requestId, stop, stale-guard ============ */

  function ensurePort() {
    if (port) return;
    port = chrome.runtime.connect({ name: 'jawab-stream' });
    port.onMessage.addListener(onPortMessage);
    port.onDisconnect.addListener(() => {
      const wasAnswering = answering;
      const rid = currentRequestId;
      port = null;
      answering = false;
      currentRequestId = null;
      if (wasAnswering && !expectDisconnect && rid) {
        const a = panel && panel.querySelector('.jbody')._jawab;
        if (a) {
          a.stop.style.display = 'none';
          const err = el('div', 'jerr', 'Koneksi ke extension terputus. ' +
            (lastRaw ? 'Sebagian jawaban di atas mungkin tidak lengkap.' : 'Tidak ada jawaban yang diterima.'));
          a.ans.after(err);
          if (lastRaw) a.copy.style.display = '';
        }
      }
      expectDisconnect = false;
    });
  }

  function onPortMessage(m) {
    if (!m || m.requestId !== currentRequestId) return; /* abaikan respons basi */
    const body = panel && panel.querySelector('.jbody');
    const a = body && body._jawab;
    if (!a) return;
    if (m.type === 'chunk') {
      lastRaw += m.text;
      a.ans.innerHTML = md(lastRaw);
    } else if (m.type === 'done') {
      lastMeta = m.meta || null;
      finishAnswer(a, false);
    } else if (m.type === 'incomplete') {
      lastRaw += '\n\n[Jawaban terputus sebelum selesai.]';
      a.ans.innerHTML = md(lastRaw);
      finishAnswer(a, true);
    } else if (m.type === 'error') {
      answering = false;
      a.stop.style.display = 'none';
      const err = el('div', 'jerr', esc(m.message || 'Terjadi kesalahan.'));
      if (lastRaw) {
        /* simpan parsial sebagai parsial: jawaban tetap tampil + tombol salin */
        a.ans.after(err);
        a.copy.style.display = '';
        commitTurn(a);
      } else {
        pendingTurn = null;
        a.ans.innerHTML = '';
        a.ans.after(err);
      }
      expectDisconnect = true;
      try { port.disconnect(); } catch (e) {}
      port = null;
      currentRequestId = null;
    }
  }

  function finishAnswer(a, wasIncomplete) {
    answering = false;
    a.stop.style.display = 'none';
    if (!lastRaw.trim()) {
      a.ans.innerHTML = '';
      const err = el('div', 'jerr',
        'Tidak ada jawaban dari provider. Untuk gambar, pastikan provider mendukung vision (coba Gemini/OpenAI/Anthropic).');
      a.ans.after(err);
    } else {
      a.copy.style.display = '';
    }
    commitTurn(a);
    expectDisconnect = true;
    try { port.disconnect(); } catch (e) {}
    port = null;
    currentRequestId = null;
  }

  function startAsk(opts) {
    if (answering || !draft) return;
    if (draft.kind === 'image' && !draft.imageId) {
      toast('Gambar tidak valid. Potret lagi.');
      return;
    }
    const body = panel && panel.querySelector('.jbody');
    const a = body && body._jawab;
    if (!a) return;
    const isFollowUp = !!opts.followUp && conversation.length > 0;
    if (!isFollowUp) {
      conversation = [];
      renderThread(a);
    }
    const actionLabel = ACTION_LABEL[opts.action] || 'Pertanyaan';
    const q = (opts.question || '').trim();
    if (isFollowUp) {
      pendingTurn = { role: 'user', text: q, display: q };
    } else if (draft.kind === 'text') {
      pendingTurn = {
        role: 'user',
        text: actionLabel + ' ' + (draft.isCode ? 'kode' : 'teks') + ' berikut dalam Bahasa Indonesia.\n\nKonten:\n"""\n' +
          draft.text + '\n"""' + (q ? '\n\nPertanyaan: ' + q : ''),
        display: actionLabel + (q ? ': ' + q : '')
      };
    } else {
      pendingTurn = {
        role: 'user',
        text: actionLabel + ' gambar yang dilampirkan.' + (q ? ' Pertanyaan: ' + q : ''),
        display: actionLabel + (q ? ': ' + q : '')
      };
    }
    answering = true;
    lastRaw = '';
    lastMeta = null;
    a.ans.innerHTML = '';
    a.copy.style.display = 'none';
    if (a.follow) a.follow.style.display = 'none';
    const loading = el('div', 'jload', 'Memproses... (Gemini: respons penuh, tanpa streaming)');
    a.ans.after(loading);
    a.stop.style.display = '';
    const requestId = 'r-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36);
    currentRequestId = requestId;
    const payload = {
      type: 'ask',
      requestId: requestId,
      question: opts.question || '',
      action: opts.action || 'explain',
      history: isFollowUp ? historyForRequest() : [],
      draft: draft.kind === 'text'
        ? { kind: 'text', text: draft.text, isCode: draft.isCode, language: draft.language }
        : { kind: 'image', imageId: draft.imageId }
    };
    try {
      ensurePort();
      port.postMessage(payload);
    } catch (e) {
      loading.remove();
      answering = false;
      currentRequestId = null;
      a.stop.style.display = 'none';
      pendingTurn = null;
      expectDisconnect = true;
      try { if (port) port.disconnect(); } catch (err) {}
      port = null;
      toast('Gagal menghubungi extension.');
      return;
    }
    /* hapus indikator loading saat konten jawaban pertama muncul */
    const obs = new MutationObserver(() => {
      if (a.ans.innerHTML) { loading.remove(); obs.disconnect(); }
    });
    obs.observe(a.ans, { childList: true });
    setTimeout(() => { loading.remove(); obs.disconnect(); }, 120000);
  }

  function stopAsk(reason) {
    if (!answering || !currentRequestId) return;
    try { if (port) port.postMessage({ type: 'stop', requestId: currentRequestId }); } catch (e) {}
    const body = panel && panel.querySelector('.jbody');
    const a = body && body._jawab;
    answering = false;
    if (a) {
      a.stop.style.display = 'none';
      const n = el('div', 'jnote', 'Dihentikan' + (reason ? ': ' + esc(reason) : '') + '.');
      a.ans.after(n);
      if (lastRaw.trim()) a.copy.style.display = '';
      commitTurn(a);
    }
    expectDisconnect = true;
    try { if (port) port.disconnect(); } catch (e) {}
    port = null;
    currentRequestId = null;
  }

  /* ============ keyboard global ============ */

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (captureSession) return; /* ditangani listener capture sendiri */
    if (panel) {
      if (answering) stopAsk('dibatalkan');
      closePanel();
      const sel = window.getSelection();
      if (sel) sel.removeAllRanges();
      hideQBtn();
    } else {
      hideQBtn();
    }
  });

  /* pesan dari background (ikon toolbar / shortcut) */
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'jawab-enter-capture') {
      enterCaptureMode();
    }
  });

  /* ============ init ============ */

  initScissors();

  /* opasitas tombol gunting & panel bisa diubah dari Settings; terapkan langsung tanpa reload tab */
  try {
    chrome.storage.onChanged.addListener((chg, area) => {
      if (area !== 'local') return;
      if (chg.jawabCutOpacity && cutBtn) {
        let op = Number(chg.jawabCutOpacity.newValue);
        if (isFinite(op)) cutBtn.style.opacity = String(Math.min(1, Math.max(0.2, op)));
      }
      if (chg.jawabCaptureAutoAnswer) captureAutoAnswer = chg.jawabCaptureAutoAnswer.newValue === true;
      if (chg.jawabPanelOpacity && host) {
        let pa = Number(chg.jawabPanelOpacity.newValue);
        if (isFinite(pa)) host.style.setProperty('--jpanel-alpha', String(Math.min(1, Math.max(0.5, pa))));
      }
    });
  } catch (e) {}
})();
