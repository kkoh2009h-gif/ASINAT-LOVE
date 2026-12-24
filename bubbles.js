// Bubbles («بابلز 💙») — Animated AI Companion powered by server-side Gemini API (/api/bubbles)
// Zero-build vanilla module, safe DOM Markdown rendering (ZERO innerHTML).
// Completely isolated from Firebase private messaging («رسائلنا ❤️») and never holds any API key.
// Note: Static hosts like GitHub Pages cannot run /api/bubbles; point window.ASINAT_BUBBLES_API_URL
// to a deployed Node/serverless proxy if hosting the frontend separately on GitHub Pages.

(() => {
  'use strict';

  const STORAGE_KEY = 'asinat_bubbles_ai_v2';
  const MAX_THREADS = 18;
  const MAX_MSGS_PER_THREAD = 60;
  const MAX_CONTEXT_TURNS = 16;
  const MAX_INPUT_CHARS = 1200;
  const REQUEST_TIMEOUT_MS = 32000;
  const WELCOME_TEXT = 'هلا أسينات! آني بابلز، صديقتج الذكية 💙 اسأليني أي شي بالعلم، الدراسة، التقنية، الترجمة، أو سولفي وياي بأي وقت!';
  const ROAM_MIN_MS = 6500;
  const ROAM_MAX_MS = 11500;
  const DRAG_PAUSE_MS = 28000;
  const DRAG_THRESHOLD_PX = 8;

  const API_ENDPOINT = (
    typeof window !== 'undefined'
    && typeof window.ASINAT_BUBBLES_API_URL === 'string'
    && window.ASINAT_BUBBLES_API_URL.trim()
  )
    ? window.ASINAT_BUBBLES_API_URL.trim()
    : '/api/bubbles';

  const prefersReducedMotion = () =>
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function createId() {
    return `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function createWelcomeMsg() {
    return {
      id: createId(),
      from: 'bubbles',
      text: WELCOME_TEXT,
      ts: new Date().toISOString(),
      isWelcome: true,
    };
  }

  function createThread() {
    const now = new Date().toISOString();
    return {
      id: createId(),
      title: 'محادثة جديدة',
      createdAt: now,
      updatedAt: now,
      messages: [createWelcomeMsg()],
    };
  }

  const state = {
    open: false,
    minimized: false,
    historyOpen: false,
    threads: [],
    activeThreadId: '',
    pos: null,
    greetedOnce: false,
    pauseRoamUntil: 0,
    isSending: false,
  };

  let mascotEl = null;
  let chatWinEl = null;
  let historyPanelEl = null;
  let historyListEl = null;
  let historyBtnEl = null;
  let msgsEl = null;
  let typingEl = null;
  let inputEl = null;
  let sendBtnEl = null;
  let dotEl = null;
  let miniPillEl = null;

  let roamTimer = null;
  let gestureTimer = null;
  let activeAbortCtrl = null;
  let isDragging = false;
  let dragMoved = false;
  let dragPointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragOriginX = 0;
  let dragOriginY = 0;
  let currentX = 0;
  let currentY = 0;

  // ==================== Local Storage Persistence ====================
  function getActiveThread() {
    let thread = state.threads.find((t) => t.id === state.activeThreadId);
    if (!thread) {
      if (state.threads.length === 0) {
        thread = createThread();
        state.threads.unshift(thread);
      } else {
        thread = state.threads[0];
      }
      state.activeThreadId = thread.id;
    }
    return thread;
  }

  function sanitizeMessage(m) {
    if (!m || (m.from !== 'bubbles' && m.from !== 'user') || typeof m.text !== 'string') {
      return null;
    }
    return {
      id: typeof m.id === 'string' && m.id ? m.id : createId(),
      from: m.from,
      text: m.text.slice(0, 8000),
      ts: typeof m.ts === 'string' ? m.ts : new Date().toISOString(),
      isWelcome: Boolean(m.isWelcome),
      isError: Boolean(m.isError),
      retryPrompt: typeof m.retryPrompt === 'string' ? m.retryPrompt.slice(0, MAX_INPUT_CHARS) : '',
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.threads)) {
          state.threads = parsed.threads
            .filter((t) => t && typeof t.id === 'string' && Array.isArray(t.messages))
            .slice(0, MAX_THREADS)
            .map((t) => ({
              id: t.id,
              title: typeof t.title === 'string' && t.title.trim() ? t.title.trim().slice(0, 60) : 'محادثة جديدة',
              createdAt: typeof t.createdAt === 'string' ? t.createdAt : new Date().toISOString(),
              updatedAt: typeof t.updatedAt === 'string' ? t.updatedAt : new Date().toISOString(),
              messages: t.messages.map(sanitizeMessage).filter(Boolean).slice(-MAX_MSGS_PER_THREAD),
            }));
        }
        if (typeof parsed.activeThreadId === 'string') {
          state.activeThreadId = parsed.activeThreadId;
        }
        if (parsed.pos && typeof parsed.pos.x === 'number' && typeof parsed.pos.y === 'number') {
          state.pos = { x: parsed.pos.x, y: parsed.pos.y };
        }
        state.minimized = Boolean(parsed.minimized);
        state.greetedOnce = Boolean(parsed.greetedOnce);
      }
    } catch (_e) {
      // Ignore corrupt localStorage safely
    }
    const active = getActiveThread();
    if (active.messages.length === 0) {
      active.messages.push(createWelcomeMsg());
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        threads: state.threads.slice(0, MAX_THREADS),
        activeThreadId: state.activeThreadId,
        pos: state.pos,
        minimized: state.minimized,
        greetedOnce: state.greetedOnce,
      }));
    } catch (_e) {
      // Ignore storage quota / private mode failures
    }
  }

  // ==================== Safe Geometry & Roaming ====================
  function getMascotSize() {
    return window.innerWidth <= 520 ? 74 : 88;
  }

  function getSafeBounds() {
    const size = getMascotSize();
    const bottomNav = document.querySelector('.bottom-nav');
    const navVisible = bottomNav && window.getComputedStyle(bottomNav).display !== 'none';
    const bottomSafe = navVisible ? 88 : 22;
    const topSafe = 78;
    const edgePad = 10;
    const maxX = Math.max(edgePad, window.innerWidth - size - edgePad);
    const maxY = Math.max(topSafe, window.innerHeight - size - bottomSafe);
    return { minX: edgePad, maxX, minY: topSafe, maxY, size };
  }

  function clampPosition(x, y) {
    const { minX, maxX, minY, maxY } = getSafeBounds();
    return {
      x: Math.min(maxX, Math.max(minX, Math.round(x))),
      y: Math.min(maxY, Math.max(minY, Math.round(y))),
    };
  }

  function applyPosition(x, y, instant = false) {
    if (!mascotEl) return;
    const next = clampPosition(x, y);
    currentX = next.x;
    currentY = next.y;
    mascotEl.classList.toggle('is-instant', instant);
    mascotEl.style.transform = `translate3d(${next.x}px, ${next.y}px, 0)`;
    if (instant) {
      void mascotEl.offsetWidth;
      mascotEl.classList.remove('is-instant');
    }
  }

  function setThinking(thinking) {
    state.isSending = Boolean(thinking);
    if (mascotEl) mascotEl.classList.toggle('is-thinking', state.isSending);
    if (typingEl) typingEl.classList.toggle('hidden', !state.isSending);
    if (sendBtnEl) {
      sendBtnEl.disabled = state.isSending;
      sendBtnEl.textContent = state.isSending ? '…' : 'إرسال';
    }
    if (inputEl) inputEl.disabled = state.isSending;
  }

  function triggerGesture(gesture, durationMs = 1500) {
    if (!mascotEl || prefersReducedMotion()) return;
    mascotEl.classList.remove('is-wave', 'is-jump', 'is-laugh');
    if (gestureTimer) clearTimeout(gestureTimer);
    if (!gesture) return;
    void mascotEl.offsetWidth;
    mascotEl.classList.add(`is-${gesture}`);
    gestureTimer = setTimeout(() => {
      if (mascotEl) mascotEl.classList.remove('is-wave', 'is-jump', 'is-laugh');
    }, durationMs);
  }

  function pickGestureForReply(text) {
    if (/!|😄|🎉|😂|هاها|فرح|رائع|ممتاز/.test(text)) return 'laugh';
    if (/\n|1\.|•|- /.test(text) || text.length > 220) return 'jump';
    return 'wave';
  }

  function pickEdgeWaypoint() {
    const { minX, maxX, minY, maxY } = getSafeBounds();
    const onLeft = Math.random() < 0.5;
    const targetX = onLeft ? minX : maxX;
    const rangeY = Math.max(1, maxY - minY);
    return { x: targetX, y: Math.round(minY + Math.random() * rangeY) };
  }

  function scheduleNextRoam() {
    if (roamTimer) clearTimeout(roamTimer);
    const delay = ROAM_MIN_MS + Math.random() * (ROAM_MAX_MS - ROAM_MIN_MS);
    roamTimer = setTimeout(() => {
      const canRoam = (
        !prefersReducedMotion()
        && !isDragging
        && !state.open
        && !state.isSending
        && !document.hidden
        && !document.body.classList.contains('chat-fullscreen-active')
        && Date.now() >= state.pauseRoamUntil
      );
      if (canRoam && mascotEl) {
        const roll = Math.random();
        if (roll < 0.58) {
          const wp = pickEdgeWaypoint();
          mascotEl.classList.add('is-flying');
          applyPosition(wp.x, wp.y, false);
          setTimeout(() => {
            if (mascotEl) mascotEl.classList.remove('is-flying');
          }, 1850);
        } else {
          const gestures = ['wave', 'jump', 'laugh'];
          triggerGesture(gestures[Math.floor(Math.random() * gestures.length)], 1650);
        }
      }
      scheduleNextRoam();
    }, delay);
  }

  // ==================== Safe DOM Markdown Renderer (ZERO innerHTML) ====================
  function isSafeHttpsUrl(rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch (_e) {
      return false;
    }
  }

  function appendInlineFormatted(target, rawText) {
    const text = String(rawText || '');
    // Matches **bold**, `code`, [label](https://...), or bare https:// URLs
    const tokenRe = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>()]+[^\s<>().,;!?])/g;
    let lastIndex = 0;
    let match;

    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > lastIndex) {
        target.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = token.slice(2, -2);
        target.appendChild(strong);
      } else if (token.startsWith('`') && token.endsWith('`')) {
        const code = document.createElement('code');
        code.textContent = token.slice(1, -1);
        target.appendChild(code);
      } else if (token.startsWith('[')) {
        const linkMatch = /^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(token);
        if (linkMatch && isSafeHttpsUrl(linkMatch[2])) {
          const a = document.createElement('a');
          a.textContent = linkMatch[1];
          a.href = linkMatch[2];
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          target.appendChild(a);
        } else {
          target.appendChild(document.createTextNode(token));
        }
      } else if (isSafeHttpsUrl(token)) {
        const a = document.createElement('a');
        a.textContent = token;
        a.href = token;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        target.appendChild(a);
      } else {
        target.appendChild(document.createTextNode(token));
      }
      lastIndex = tokenRe.lastIndex;
    }

    if (lastIndex < text.length) {
      target.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function renderRichContent(text) {
    const container = document.createElement('div');
    container.className = 'bubbles-rich-content';

    const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Fenced code block ```
      if (line.trim().startsWith('```')) {
        const codeLines = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i += 1;
        }
        i += 1; // skip closing fence
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = codeLines.join('\n');
        pre.appendChild(code);
        container.appendChild(pre);
        continue;
      }

      if (!line.trim()) {
        i += 1;
        continue;
      }

      // Headings (# / ## / ###)
      const headingMatch = /^#{1,3}\s+(.+)$/.exec(line.trim());
      if (headingMatch) {
        const h4 = document.createElement('h4');
        appendInlineFormatted(h4, headingMatch[1]);
        container.appendChild(h4);
        i += 1;
        continue;
      }

      // Unordered list (- / * / •)
      if (/^\s*[-*•]\s+/.test(line)) {
        const ul = document.createElement('ul');
        while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
          const li = document.createElement('li');
          appendInlineFormatted(li, lines[i].replace(/^\s*[-*•]\s+/, ''));
          ul.appendChild(li);
          i += 1;
        }
        container.appendChild(ul);
        continue;
      }

      // Ordered list (1. / 2. ...)
      if (/^\s*\d+[.)]\s+/.test(line)) {
        const ol = document.createElement('ol');
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
          const li = document.createElement('li');
          appendInlineFormatted(li, lines[i].replace(/^\s*\d+[.)]\s+/, ''));
          ol.appendChild(li);
          i += 1;
        }
        container.appendChild(ol);
        continue;
      }

      // Paragraph
      const pLines = [];
      while (
        i < lines.length
        && lines[i].trim()
        && !lines[i].trim().startsWith('```')
        && !/^#{1,3}\s+/.test(lines[i].trim())
        && !/^\s*[-*•]\s+/.test(lines[i])
        && !/^\s*\d+[.)]\s+/.test(lines[i])
      ) {
        pLines.push(lines[i]);
        i += 1;
      }
      const p = document.createElement('p');
      pLines.forEach((pLine, idx) => {
        if (idx > 0) p.appendChild(document.createElement('br'));
        appendInlineFormatted(p, pLine);
      });
      container.appendChild(p);
    }

    return container;
  }

  // ==================== UI Rendering ====================
  function formatTime(iso) {
    try {
      return new Intl.DateTimeFormat('ar-IQ', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(iso ? new Date(iso) : new Date());
    } catch (_e) {
      return '';
    }
  }

  function copyText(text, btn) {
    const done = () => {
      const old = btn.textContent;
      btn.textContent = 'تم النسخ ✓';
      setTimeout(() => { btn.textContent = old; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {
        fallbackCopy(text, done);
      });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, cb) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'true');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      cb();
    } catch (_e) {}
  }

  function renderHistoryList() {
    if (!historyListEl) return;
    historyListEl.textContent = '';

    if (state.threads.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'bubbles-history-empty';
      empty.textContent = 'لا توجد محادثات محفوظة بعد.';
      historyListEl.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    state.threads.forEach((thread) => {
      const row = document.createElement('div');
      row.className = `bubbles-history-item${thread.id === state.activeThreadId ? ' is-active' : ''}`;

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'bubbles-history-open';
      openBtn.textContent = thread.title || 'محادثة جديدة';
      openBtn.addEventListener('click', () => {
        state.activeThreadId = thread.id;
        state.historyOpen = false;
        saveState();
        renderMessages();
        renderHistoryList();
        syncWindowUI();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'bubbles-history-del';
      delBtn.setAttribute('aria-label', 'حذف المحادثة');
      delBtn.title = 'حذف';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteThread(thread.id);
      });

      row.append(openBtn, delBtn);
      frag.appendChild(row);
    });
    historyListEl.appendChild(frag);
  }

  function renderMessages() {
    if (!msgsEl) return;
    const thread = getActiveThread();
    msgsEl.textContent = '';

    const frag = document.createDocumentFragment();
    thread.messages.forEach((msg) => {
      const row = document.createElement('div');
      row.className = `bubbles-msg-row ${msg.from === 'user' ? 'is-user' : 'is-bubbles'}`;

      const bubble = document.createElement('div');
      bubble.className = `bubbles-msg-bubble${msg.isError ? ' is-error' : ''}`;

      if (msg.from === 'bubbles' && !msg.isError) {
        bubble.appendChild(renderRichContent(msg.text));
      } else {
        const p = document.createElement('p');
        p.textContent = msg.text;
        bubble.appendChild(p);
      }

      const footer = document.createElement('div');
      footer.className = 'bubbles-msg-footer';

      const time = document.createElement('span');
      time.className = 'bubbles-msg-time';
      time.textContent = formatTime(msg.ts);
      footer.appendChild(time);

      if (msg.from === 'bubbles' && !msg.isError && !msg.isWelcome) {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'bubbles-copy-btn';
        copyBtn.textContent = 'نسخ';
        copyBtn.addEventListener('click', () => copyText(msg.text, copyBtn));
        footer.appendChild(copyBtn);
      }

      if (msg.isError && msg.retryPrompt) {
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'bubbles-retry-btn';
        retryBtn.textContent = 'إعادة المحاولة';
        retryBtn.addEventListener('click', () => {
          retryMessage(msg.id, msg.retryPrompt);
        });
        footer.appendChild(retryBtn);
      }

      bubble.appendChild(footer);
      row.appendChild(bubble);
      frag.appendChild(row);
    });

    msgsEl.appendChild(frag);
    requestAnimationFrame(() => {
      if (msgsEl) msgsEl.scrollTop = msgsEl.scrollHeight;
    });
  }

  function syncWindowUI() {
    if (!chatWinEl || !miniPillEl || !dotEl) return;
    const isVisible = state.open && !state.minimized;
    chatWinEl.classList.toggle('is-open', isVisible);
    chatWinEl.setAttribute('aria-hidden', String(!isVisible));
    miniPillEl.classList.toggle('hidden', !(state.open && state.minimized));
    dotEl.classList.toggle('hidden', state.greetedOnce);
    if (historyPanelEl) historyPanelEl.classList.toggle('hidden', !state.historyOpen);
    if (historyBtnEl) historyBtnEl.setAttribute('aria-expanded', String(state.historyOpen));
  }

  function openChat() {
    state.open = true;
    state.minimized = false;
    state.greetedOnce = true;
    getActiveThread();
    renderMessages();
    renderHistoryList();
    syncWindowUI();
    saveState();
    if (!state.isSending) triggerGesture('wave', 1300);
    if (inputEl && !state.isSending) {
      setTimeout(() => {
        try { inputEl.focus(); } catch (_e) {}
      }, 200);
    }
  }

  function minimizeChat() {
    state.open = true;
    state.minimized = true;
    state.historyOpen = false;
    syncWindowUI();
    saveState();
  }

  function closeChat() {
    state.open = false;
    state.minimized = false;
    state.historyOpen = false;
    syncWindowUI();
    saveState();
  }

  // ==================== Thread Operations ====================
  function startNewChat() {
    if (activeAbortCtrl) {
      activeAbortCtrl.abort();
      activeAbortCtrl = null;
    }
    setThinking(false);
    const thread = createThread();
    state.threads.unshift(thread);
    if (state.threads.length > MAX_THREADS) {
      state.threads = state.threads.slice(0, MAX_THREADS);
    }
    state.activeThreadId = thread.id;
    state.historyOpen = false;
    saveState();
    renderMessages();
    renderHistoryList();
    syncWindowUI();
    triggerGesture('wave', 1100);
    if (inputEl) {
      try { inputEl.focus(); } catch (_e) {}
    }
  }

  function clearCurrentChat() {
    if (activeAbortCtrl) {
      activeAbortCtrl.abort();
      activeAbortCtrl = null;
    }
    setThinking(false);
    const thread = getActiveThread();
    thread.messages = [createWelcomeMsg()];
    thread.title = 'محادثة جديدة';
    thread.updatedAt = new Date().toISOString();
    saveState();
    renderMessages();
    renderHistoryList();
    triggerGesture('wave', 1000);
  }

  function deleteThread(threadId) {
    state.threads = state.threads.filter((t) => t.id !== threadId);
    if (state.activeThreadId === threadId) {
      if (state.threads.length === 0) {
        const fresh = createThread();
        state.threads.push(fresh);
      }
      state.activeThreadId = state.threads[0].id;
    }
    saveState();
    renderMessages();
    renderHistoryList();
  }

  function clearAllThreads() {
    if (activeAbortCtrl) {
      activeAbortCtrl.abort();
      activeAbortCtrl = null;
    }
    setThinking(false);
    const fresh = createThread();
    state.threads = [fresh];
    state.activeThreadId = fresh.id;
    state.historyOpen = false;
    saveState();
    renderMessages();
    renderHistoryList();
    syncWindowUI();
    triggerGesture('wave', 1000);
  }

  function appendMessageToThread(thread, msg) {
    thread.messages.push(msg);
    if (thread.messages.length > MAX_MSGS_PER_THREAD) {
      thread.messages = thread.messages.slice(-MAX_MSGS_PER_THREAD);
    }
    thread.updatedAt = new Date().toISOString();
    if (msg.from === 'user' && thread.title === 'محادثة جديدة') {
      const compact = msg.text.replace(/\s+/g, ' ').trim();
      thread.title = compact.length > 34 ? `${compact.slice(0, 34)}…` : compact;
    }
    // Move active thread to top of history list
    const idx = state.threads.findIndex((t) => t.id === thread.id);
    if (idx > 0) {
      state.threads.splice(idx, 1);
      state.threads.unshift(thread);
    }
    saveState();
    renderMessages();
    renderHistoryList();
  }

  // ==================== Real Gemini Backend Request ====================
  function buildApiMessages(thread) {
    const valid = thread.messages.filter((m) => !m.isError && !m.isWelcome);
    const recent = valid.slice(-MAX_CONTEXT_TURNS);
    return recent.map((m) => ({
      role: m.from === 'user' ? 'user' : 'model',
      text: m.text,
    }));
  }

  async function requestAiReply(thread, promptForRetry) {
    if (!navigator.onLine) {
      appendMessageToThread(thread, {
        id: createId(),
        from: 'bubbles',
        text: 'يبدو ماكو اتصال بالإنترنت حالياً يا أسينات. تأكدي من الشبكة وجرّبي إعادة المحاولة 💙',
        ts: new Date().toISOString(),
        isError: true,
        retryPrompt: promptForRetry,
      });
      triggerGesture('wave', 1000);
      return;
    }

    const payloadMessages = buildApiMessages(thread);
    if (payloadMessages.length === 0) return;

    const controller = new AbortController();
    activeAbortCtrl = controller;
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    setThinking(true);
    if (msgsEl) {
      requestAnimationFrame(() => {
        msgsEl.scrollTop = msgsEl.scrollHeight;
      });
    }

    try {
      const response = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: payloadMessages }),
        signal: controller.signal,
      });

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      let data = null;
      if (contentType.includes('application/json')) {
        data = await response.json();
      }

      if (!response.ok) {
        let errorText = data && typeof data.message === 'string' ? data.message : '';
        if (!errorText) {
          if (response.status === 404 || response.status === 405) {
            errorText = 'خدمة بابلز الذكية (/api/bubbles) غير متوفرة على هذه الاستضافة الثابتة (مثل GitHub Pages). تعمل مباشرةً عبر خادم Node.js أو ربط Proxy خادمي آمن.';
          } else {
            errorText = `تعذر الحصول على رد من بابلز حالياً (رمز الخطأ: ${response.status}).`;
          }
        }
        appendMessageToThread(thread, {
          id: createId(),
          from: 'bubbles',
          text: errorText,
          ts: new Date().toISOString(),
          isError: true,
          retryPrompt: promptForRetry,
        });
        triggerGesture('wave', 1000);
        return;
      }

      if (!data || typeof data.reply !== 'string' || !data.reply.trim()) {
        appendMessageToThread(thread, {
          id: createId(),
          from: 'bubbles',
          text: 'ما وصلني رد نصي صحيح من الخادم. قد تكون هذه النسخة مرفوعة على استضافة ثابتة بدون خادم خلفي للذكاء الاصطناعي.',
          ts: new Date().toISOString(),
          isError: true,
          retryPrompt: promptForRetry,
        });
        triggerGesture('wave', 1000);
        return;
      }

      const replyText = data.reply.trim();
      appendMessageToThread(thread, {
        id: createId(),
        from: 'bubbles',
        text: replyText,
        ts: new Date().toISOString(),
      });
      triggerGesture(pickGestureForReply(replyText), 1550);
    } catch (err) {
      if (err && err.name === 'AbortError') {
        // Only show timeout error if user did not start a brand-new chat/clear
        if (activeAbortCtrl === controller) {
          appendMessageToThread(thread, {
            id: createId(),
            from: 'bubbles',
            text: 'انتهت مهلة انتظار الرد. جرّبي إعادة المحاولة يا أسينات 💙',
            ts: new Date().toISOString(),
            isError: true,
            retryPrompt: promptForRetry,
          });
        }
      } else {
        appendMessageToThread(thread, {
          id: createId(),
          from: 'bubbles',
          text: 'تعذر الوصول إلى خادم بابلز حالياً. تأكدي من الاتصال أو من تشغيل الخادم الخلفي ثم أعيدي المحاولة 💙',
          ts: new Date().toISOString(),
          isError: true,
          retryPrompt: promptForRetry,
        });
      }
      triggerGesture('wave', 1000);
    } finally {
      clearTimeout(timeoutId);
      if (activeAbortCtrl === controller) {
        activeAbortCtrl = null;
        setThinking(false);
      }
    }
  }

  function sendUserText(raw) {
    if (state.isSending) return;
    const text = String(raw || '').replace(/\r\n/g, '\n').trim().slice(0, MAX_INPUT_CHARS);
    if (!text) return;

    const thread = getActiveThread();
    state.historyOpen = false;
    syncWindowUI();

    appendMessageToThread(thread, {
      id: createId(),
      from: 'user',
      text,
      ts: new Date().toISOString(),
    });
    if (inputEl) inputEl.value = '';

    requestAiReply(thread, text);
  }

  function retryMessage(errorMsgId, retryPrompt) {
    if (state.isSending) return;
    const thread = getActiveThread();
    thread.messages = thread.messages.filter((m) => m.id !== errorMsgId);
    saveState();
    renderMessages();
    requestAiReply(thread, retryPrompt);
  }

  // ==================== Dragging (Pointer Events: Touch & Mouse) ====================
  function onPointerDown(e) {
    if (!mascotEl) return;
    if (e.button !== undefined && e.button !== 0) return;
    isDragging = true;
    dragMoved = false;
    dragPointerId = e.pointerId;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragOriginX = currentX;
    dragOriginY = currentY;
    mascotEl.classList.add('is-dragging');
    try { mascotEl.setPointerCapture(e.pointerId); } catch (_err) {}
  }

  function onPointerMove(e) {
    if (!isDragging || e.pointerId !== dragPointerId) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (!dragMoved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
      dragMoved = true;
    }
    if (dragMoved) {
      applyPosition(dragOriginX + dx, dragOriginY + dy, true);
    }
  }

  function onPointerUp(e) {
    if (!isDragging || e.pointerId !== dragPointerId) return;
    isDragging = false;
    dragPointerId = null;
    if (mascotEl) {
      mascotEl.classList.remove('is-dragging');
      try { mascotEl.releasePointerCapture(e.pointerId); } catch (_err) {}
    }
    if (dragMoved) {
      state.pos = { x: currentX, y: currentY };
      state.pauseRoamUntil = Date.now() + DRAG_PAUSE_MS;
      saveState();
      triggerGesture('jump', 900);
    } else if (state.open && !state.minimized) {
      if (!state.isSending) {
        const gestures = ['laugh', 'jump', 'wave'];
        triggerGesture(gestures[Math.floor(Math.random() * gestures.length)], 1300);
      }
    } else {
      openChat();
    }
  }

  function initBubbles() {
    mascotEl = document.getElementById('bubblesMascot');
    chatWinEl = document.getElementById('bubblesChatWindow');
    historyPanelEl = document.getElementById('bubblesHistoryPanel');
    historyListEl = document.getElementById('bubblesHistoryList');
    historyBtnEl = document.getElementById('bubblesHistoryBtn');
    msgsEl = document.getElementById('bubblesMessages');
    typingEl = document.getElementById('bubblesTyping');
    inputEl = document.getElementById('bubblesInput');
    sendBtnEl = document.getElementById('bubblesSendBtn');
    dotEl = document.getElementById('bubblesDot');
    miniPillEl = document.getElementById('bubblesMiniPill');

    if (!mascotEl || !chatWinEl) return;
    loadState();

    const { minX, maxY } = getSafeBounds();
    const initial = state.pos || { x: minX, y: maxY };
    applyPosition(initial.x, initial.y, true);

    renderMessages();
    renderHistoryList();
    syncWindowUI();

    mascotEl.addEventListener('pointerdown', onPointerDown);
    mascotEl.addEventListener('pointermove', onPointerMove);
    mascotEl.addEventListener('pointerup', onPointerUp);
    mascotEl.addEventListener('pointercancel', onPointerUp);

    mascotEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openChat();
      }
    });

    const minBtn = document.getElementById('bubblesMinimizeBtn');
    const closeBtn = document.getElementById('bubblesCloseBtn');
    const form = document.getElementById('bubblesForm');
    const newChatBtn = document.getElementById('bubblesNewChatBtn');
    const clearBtn = document.getElementById('bubblesClearBtn');
    const clearAllBtn = document.getElementById('bubblesClearAllBtn');

    if (minBtn) minBtn.addEventListener('click', minimizeChat);
    if (closeBtn) closeBtn.addEventListener('click', closeChat);
    if (miniPillEl) miniPillEl.addEventListener('click', openChat);
    if (newChatBtn) newChatBtn.addEventListener('click', startNewChat);
    if (clearBtn) clearBtn.addEventListener('click', clearCurrentChat);
    if (clearAllBtn) clearAllBtn.addEventListener('click', clearAllThreads);

    if (historyBtnEl) {
      historyBtnEl.addEventListener('click', () => {
        state.historyOpen = !state.historyOpen;
        renderHistoryList();
        syncWindowUI();
      });
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        sendUserText(inputEl ? inputEl.value : '');
      });
    }

    document.querySelectorAll('.bubbles-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const prompt = chip.getAttribute('data-bubble-msg') || chip.textContent;
        sendUserText(prompt);
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.open && !state.minimized) {
        if (state.historyOpen) {
          state.historyOpen = false;
          syncWindowUI();
        } else {
          minimizeChat();
        }
      }
    });

    window.addEventListener('resize', () => {
      applyPosition(currentX, currentY, true);
    });

    window.addEventListener('asinat:viewchange', () => {
      if (prefersReducedMotion() || isDragging || state.open || state.isSending || Date.now() < state.pauseRoamUntil) return;
      const wp = pickEdgeWaypoint();
      mascotEl.classList.add('is-flying');
      applyPosition(wp.x, wp.y, false);
      setTimeout(() => {
        if (mascotEl) mascotEl.classList.remove('is-flying');
      }, 1700);
    });

    setTimeout(() => {
      if (!state.isSending) triggerGesture('wave', 1500);
    }, 900);
    scheduleNextRoam();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBubbles);
  } else {
    initBubbles();
  }
})();
