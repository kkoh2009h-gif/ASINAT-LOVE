// Stages 2–5: Private Two-Person Real-Time Messaging («رسائلنا ❤️»)
// Zero-build ESM module — GitHub Pages compatible.
// Uses Firebase Authentication (Google Sign-In) + Cloud Firestore real-time listeners.
// Security is enforced exclusively by Firestore Security Rules — never by UI hiding or JS secrets.

import {
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  writeBatch,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

import {
  initFirebaseClient,
  ensureFreshToken,
  signInWithGoogle,
  logOut,
  subscribeAuth,
  handleFirestoreError,
  OperationType,
  ChatState,
  withTimeout,
  classifyFirebaseError,
  getRawErrorCode,
  resetFirebaseInitCache,
} from './firebase-chat-core.js';

// Signal the lightweight boot watchdog in index.html that ESM imports loaded cleanly
if (typeof window !== 'undefined') {
  window.__asinatChatBooted = true;
  if (typeof window.__asinatClearChatBootWatchdog === 'function') {
    window.__asinatClearChatBootWatchdog();
  }
}

const CONV_ID = 'main';
const CONV_PATH = `conversations/${CONV_ID}`;
const MSGS_PATH = `conversations/${CONV_ID}/messages`;
const OWNER_EMAIL = 'kkoh2009h@gmail.com';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MAX_MSG_LEN = 2000;
const MSG_FETCH_LIMIT = 150;
const BAGHDAD_TZ = 'Asia/Baghdad';

const AUTH_INIT_TIMEOUT_MS = 12000;
const ROOM_FETCH_TIMEOUT_MS = 12000;
const MSGS_INITIAL_TIMEOUT_MS = 12000;
const SLOW_LOADING_HINT_MS = 5000;
const WRITE_TIMEOUT_MS = 12000;

const EMOJI_PALETTE = [
  '❤️', '💗', '💖', '💕', '🥰', '😍', '😘', '🥺',
  '😊', '☺️', '🌹', '🌸', '✨', '🌙', '⭐', '🤍',
  '🫶', '🤗', '🥹', '😭', '😂', '🙏', '💐', '🎵',
];

let fb = null;
let currentUser = null;
let currentChatState = ChatState.CHECKING;
let authUnsub = null;
let roomUnsub = null;
let msgsUnsub = null;
let authTimeoutTimer = null;
let slowHintTimer = null;
let msgsInitialTimer = null;
let authFlowSeq = 0;
let hasReceivedAuthEvent = false;
let currentRoom = null;
let currentMessages = [];
let hasLoadedInitialMsgs = false;
let unreadCount = 0;
let pendingResetConfirm = false;
let resetTimer = null;
let pendingDeleteMsgId = null;
let deleteTimer = null;
let receiptAttempted = new Set();
let seenMsgIds = new Set();
let ownerDetailsInitialized = false;
let chimeCtx = null;

// Fullscreen & private image sharing state
// NOTE: Cloud Storage for Firebase returns 404 (requires paid Blaze plan activation).
// Free secure alternative: immutable compressed WebP/JPEG documents inside
// /conversations/main/media/{mediaId}, protected by the exact same Eight-Pillar
// firestore.rules Master Gate (strictly Mustafa & linked Asinat; NO public URLs).
const STORAGE_ENABLED = false; // Cloud Storage bucket not provisioned on Spark plan
const MEDIA_MODE = 'firestore-private';
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_MEDIA_MIMES = ['image/webp', 'image/jpeg'];
const BASE64_STRICT_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_RAW_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB raw input cap before compression
const MAX_MEDIA_BINARY_BYTES = 450 * 1024; // 450 KB binary cap (matches firestore.rules 460800)
const MAX_MEDIA_BASE64_LEN = 600000; // Matches firestore.rules 600000
const MAX_IMAGE_DIM = 960;
const MEDIA_UPLOAD_TIMEOUT_MS = 25000;
const MEDIA_FETCH_TIMEOUT_MS = 15000;

let isChatFullscreen = false;
let pendingImage = null; // { blob, dataBase64, previewUrl, fileName, width, height, mime, size }
let isUploadingImage = false;
const mediaCache = new Map(); // Ephemeral RAM-only cache (never persisted or put in SW cache)
const mediaInFlight = new Map();

function el(id) {
  return document.getElementById(id);
}

function showChatNotice(message, type = 'info') {
  const box = el('chatStatusNotice');
  if (!box) return;
  if (!message) {
    box.textContent = '';
    box.classList.add('hidden');
    box.classList.remove('is-error', 'is-success');
    return;
  }
  box.textContent = message;
  box.classList.remove('hidden', 'is-error', 'is-success');
  if (type === 'error') box.classList.add('is-error');
  if (type === 'success') box.classList.add('is-success');
}

function setOnlyPanel(activeId) {
  const ids = [
    'chatLoadingPanel',
    'chatErrorPanel',
    'chatSignedOutPanel',
    'chatOwnerCreatePanel',
    'chatPartnerClaimPanel',
    'chatUnauthorizedPanel',
    'chatRoomPanel',
  ];
  ids.forEach((id) => {
    const node = el(id);
    if (node) node.classList.toggle('hidden', id !== activeId);
  });
}

function clearTimers() {
  if (authTimeoutTimer) {
    clearTimeout(authTimeoutTimer);
    authTimeoutTimer = null;
  }
  if (slowHintTimer) {
    clearTimeout(slowHintTimer);
    slowHintTimer = null;
  }
}

function clearMsgsInitialTimer() {
  if (msgsInitialTimer) {
    clearTimeout(msgsInitialTimer);
    msgsInitialTimer = null;
  }
}

function setChatState(nextState) {
  currentChatState = nextState;
  const view = el('view-chat');
  if (view) view.setAttribute('data-chat-state', nextState);
}

function showLoadingState(state, title, desc) {
  clearTimers();
  setChatState(state);
  setOnlyPanel('chatLoadingPanel');
  const titleEl = el('chatLoadingTitle');
  const descEl = el('chatLoadingDesc');
  const retryWrap = el('chatLoadingRetryWrap');
  if (titleEl) titleEl.textContent = title;
  if (descEl) descEl.textContent = desc;
  if (retryWrap) retryWrap.classList.add('hidden');

  // If loading takes longer than 5s, expose a non-intrusive Retry button early
  slowHintTimer = setTimeout(() => {
    if (
      currentChatState === ChatState.CHECKING
      || currentChatState === ChatState.AUTHENTICATED
      || currentChatState === ChatState.LOADING_ROOM
    ) {
      const wrap = el('chatLoadingRetryWrap');
      if (wrap) wrap.classList.remove('hidden');
    }
  }, SLOW_LOADING_HINT_MS);
}

function showSignedOutState(reasonText = '') {
  clearTimers();
  clearMsgsInitialTimer();
  setChatState(ChatState.UNAUTHENTICATED);
  setOnlyPanel('chatSignedOutPanel');
  const descEl = el('chatSignedOutDesc');
  if (descEl) {
    descEl.textContent = reasonText
      || 'هذا القسم محمي بالكامل ولا يظهر لأي زائر عام. سجل الدخول بحساب Google الموثّق الخاص بك (مصطفى أو أسينات المدعوة) للدخول.';
  }
}

function showErrorPanel(state, { icon = '⚠️', title, desc, code = '', showSignOut = false } = {}) {
  clearTimers();
  clearMsgsInitialTimer();
  setChatState(state);
  setOnlyPanel('chatErrorPanel');
  const iconEl = el('chatErrorIcon');
  const titleEl = el('chatErrorTitle');
  const descEl = el('chatErrorDesc');
  const codeEl = el('chatErrorCode');
  const signOutBtn = el('chatErrorSignOutBtn');
  if (iconEl) iconEl.textContent = icon;
  if (titleEl) titleEl.textContent = title || 'تعذّر فتح المحادثة';
  if (descEl) descEl.textContent = desc || 'حدث خطأ أثناء الاتصال بالمحادثة الخاصة.';
  if (codeEl) {
    if (code) {
      codeEl.textContent = String(code).toUpperCase();
      codeEl.classList.remove('hidden');
    } else {
      codeEl.textContent = '';
      codeEl.classList.add('hidden');
    }
  }
  if (signOutBtn) {
    signOutBtn.classList.toggle('hidden', !showSignOut || !currentUser);
  }
}

function showUnauthorizedState(email, customHint = '') {
  clearTimers();
  clearMsgsInitialTimer();
  setChatState(ChatState.PERMISSION_ERROR);
  setOnlyPanel('chatUnauthorizedPanel');
  const msgEl = el('chatUnauthEmail');
  const hintEl = el('chatUnauthHint');
  if (msgEl) msgEl.textContent = email || 'هذا الحساب';
  if (hintEl) {
    hintEl.textContent = customHint
      || 'إذا كنتِ أسينات، تأكدي أن مصطفى أضاف نفس بريد Google الخاص بيج في الدعوة ثم أعيدي المحاولة.';
  }
}

function describeErrorForPanel(error, context = 'room') {
  const { state, code } = classifyFirebaseError(error, context);
  if (state === ChatState.CONNECTION_ERROR) {
    if (code === 'offline') {
      return {
        state,
        icon: '📡',
        title: 'لا يوجد اتصال بالإنترنت',
        desc: 'تعذّر الاتصال بغرفة المحادثة حالياً لأن الجهاز غير متصل. تحققي من الإنترنت ثم اضغطي إعادة المحاولة.',
        code: 'OFFLINE',
        showSignOut: false,
      };
    }
    if (code === 'config-load-failed' || code === 'config-timeout') {
      return {
        state,
        icon: '⚙️',
        title: 'تعذّر تحميل إعدادات الاتصال',
        desc: 'تعذّر قراءة ملف firebase-applet-config.json أو انتهت مهلة تحميله. تأكدي من الاتصال وأعيدي المحاولة.',
        code: code.toUpperCase(),
        showSignOut: false,
      };
    }
    return {
      state,
      icon: '🌐',
      title: 'تعذّر الاتصال بقاعدة البيانات',
      desc: 'انتهت مهلة الاتصال أو تعذّر الوصول إلى خوادم Firebase حالياً. تحققي من الإنترنت وأعيدي المحاولة.',
      code: code.toUpperCase(),
      showSignOut: Boolean(currentUser),
    };
  }
  if (state === ChatState.PERMISSION_ERROR) {
    return {
      state,
      icon: '⛔',
      title: 'مشكلة في الصلاحيات',
      desc: 'رفضت قواعد الأمان الوصول إلى الغرفة الخاصة. تأكدي أنكِ تستخدمين الحساب الموثّق المسموح له (مصطفى أو أسينات المدعوة).',
      code: 'PERMISSION_DENIED',
      showSignOut: true,
    };
  }
  if (state === ChatState.UNAUTHENTICATED) {
    return {
      state,
      icon: '🔒',
      title: 'انتهت صلاحية الجلسة',
      desc: 'يرجى تسجيل الدخول مجدداً بحساب Google الموثّق للوصول إلى المحادثة.',
      code: code.toUpperCase(),
      showSignOut: false,
    };
  }
  return {
    state: ChatState.ROOM_ERROR,
    icon: '💌',
    title: 'تعذّر فتح غرفة المحادثة',
    desc: code === 'not-found'
      ? 'لم يتم العثور على غرفة المحادثة الخاصة بعد. يجب أن ينشئها حساب مصطفى أولاً.'
      : 'حدث خطأ أثناء تحميل غرفة المحادثة من Firestore. اضغطي إعادة المحاولة.',
    code: code.toUpperCase(),
    showSignOut: Boolean(currentUser),
  };
}

function cleanupRoomListener() {
  if (roomUnsub) {
    roomUnsub();
    roomUnsub = null;
  }
}

function cleanupMsgsListener() {
  clearMsgsInitialTimer();
  if (msgsUnsub) {
    msgsUnsub();
    msgsUnsub = null;
  }
  currentMessages = [];
  hasLoadedInitialMsgs = false;
  receiptAttempted.clear();
  seenMsgIds.clear();
}

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

function isVerifiedOwner(user) {
  return Boolean(
    user
    && user.emailVerified === true
    && normalizeEmail(user.email) === OWNER_EMAIL
  );
}

function isChatViewActive() {
  const panel = el('view-chat');
  return Boolean(panel && panel.classList.contains('active'));
}

function updateUnreadBadge() {
  const badge = el('chatNavBadge');
  if (!badge) return;
  if (unreadCount > 0) {
    badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
    badge.classList.remove('hidden');
  } else {
    badge.textContent = '0';
    badge.classList.add('hidden');
  }
}

function clearUnread() {
  if (unreadCount !== 0) {
    unreadCount = 0;
    updateUnreadBadge();
  }
}

function playSoftChime() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!chimeCtx) chimeCtx = new AC();
    if (chimeCtx.state === 'suspended') return;
    const now = chimeCtx.currentTime;
    const osc = chimeCtx.createOscillator();
    const gain = chimeCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    osc.connect(gain);
    gain.connect(chimeCtx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  } catch (_e) {
    // Silent fallback when browser blocks audio before gesture
  }
}

function fireIncomingNotification(msg) {
  if (isChatViewActive() && !document.hidden) return;
  unreadCount += 1;
  updateUnreadBadge();
  playSoftChime();

  const sender = msg.senderName || 'رسالة جديدة';
  const snippet = msg.text
    ? String(msg.text).slice(0, 90)
    : (msg.messageType === 'image' ? '📷 أرسل صورة خاصة' : 'رسالة جديدة');

  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      const n = new Notification(`رسائلنا ❤️ · ${sender}`, {
        body: snippet,
        tag: 'asinat-chat-message',
      });
      n.onclick = () => {
        try { window.focus(); } catch (_e) {}
        const navBtn = document.querySelector('.nav-link[data-nav="chat"]')
          || document.querySelector('.realm-tile[data-nav="chat"]');
        if (navBtn) navBtn.click();
        n.close();
      };
    } catch (_e) {
      // Some mobile WebViews reject Notification constructor without SW
    }
  }
}

function syncNotifyButton() {
  const btn = el('chatNotifyBtn');
  if (!btn) return;
  if (typeof Notification === 'undefined') {
    btn.textContent = 'التنبيه داخل الموقع فقط';
    btn.disabled = true;
    return;
  }
  if (Notification.permission === 'granted') {
    btn.textContent = 'التنبيهات مفعّلة ✓';
    btn.disabled = true;
  } else if (Notification.permission === 'denied') {
    btn.textContent = 'التنبيهات محظورة بالمتصفح';
    btn.disabled = true;
  } else {
    btn.textContent = 'تفعيل تنبيهات المتصفح';
    btn.disabled = false;
  }
}

async function handleEnableNotifications() {
  if (typeof Notification === 'undefined') return;
  try {
    const res = await Notification.requestPermission();
    syncNotifyButton();
    if (res === 'granted') {
      showChatNotice('تم تفعيل تنبيهات المتصفح للرسائل الجديدة أثناء بقاء الموقع مفتوحاً.', 'success');
    } else if (res === 'denied') {
      showChatNotice('تم رفض إذن الإشعارات من المتصفح. ستبقى شارة الرسائل الجديدة داخل الموقع فعّالة.', 'info');
    }
  } catch (_e) {
    syncNotifyButton();
  }
}

function toMs(ts) {
  if (!ts) return Number.MAX_SAFE_INTEGER;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts === 'number') return ts;
  const parsed = Date.parse(ts);
  return Number.isNaN(parsed) ? Number.MAX_SAFE_INTEGER : parsed;
}

function formatArabicDateTime(ts) {
  if (!ts) return 'الآن';
  try {
    const d = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
    return new Intl.DateTimeFormat('ar-IQ', {
      timeZone: BAGHDAD_TZ,
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(d);
  } catch (_e) {
    return '—';
  }
}

function formatBaghdadDayKey(ts) {
  try {
    const d = ts && typeof ts.toDate === 'function' ? ts.toDate() : new Date();
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: BAGHDAD_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch (_e) {
    return '';
  }
}

function formatBaghdadDayLabel(ts) {
  try {
    const d = ts && typeof ts.toDate === 'function' ? ts.toDate() : new Date();
    return new Intl.DateTimeFormat('ar-IQ', {
      timeZone: BAGHDAD_TZ,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(d);
  } catch (_e) {
    return '';
  }
}

function formatBaghdadTime(ts) {
  if (!ts) return 'الآن';
  try {
    const d = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
    return new Intl.DateTimeFormat('ar-IQ', {
      timeZone: BAGHDAD_TZ,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d);
  } catch (_e) {
    return '';
  }
}

function statusDisplay(status) {
  if (status === 'read') return { text: '✓✓ تمت القراءة', cls: 'is-read' };
  if (status === 'delivered') return { text: '✓✓ تم الاستلام', cls: 'is-delivered' };
  return { text: '✓ أُرسلت', cls: 'is-sent' };
}

function isNearBottom(container) {
  if (!container) return true;
  return container.scrollHeight - container.scrollTop - container.clientHeight < 110;
}

function scrollMessagesToBottom(smooth = false) {
  const scroller = el('chatMessagesScroll');
  if (!scroller) return;
  if (smooth) {
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
  } else {
    scroller.scrollTop = scroller.scrollHeight;
  }
  const btn = el('chatScrollBottomBtn');
  if (btn) btn.classList.add('hidden');
}

function renderMessagesList(forceScrollBottom = false) {
  const list = el('chatMessagesList');
  const empty = el('chatEmptyState');
  const scroller = el('chatMessagesScroll');
  if (!list || !empty || !currentUser || !currentRoom) return;

  const stickBottom = forceScrollBottom || isNearBottom(scroller);
  list.textContent = '';

  if (currentMessages.length === 0) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  const isOwner = currentRoom.ownerUid === currentUser.uid;
  const frag = document.createDocumentFragment();
  let lastDayKey = '';

  currentMessages.forEach((msg) => {
    const dayKey = formatBaghdadDayKey(msg.createdAt);
    if (dayKey && dayKey !== lastDayKey) {
      lastDayKey = dayKey;
      const divider = document.createElement('div');
      divider.className = 'chat-date-divider';
      const span = document.createElement('span');
      span.textContent = formatBaghdadDayLabel(msg.createdAt);
      divider.appendChild(span);
      frag.appendChild(divider);
    }

    const isMine = msg.senderUid === currentUser.uid;
    const row = document.createElement('div');
    row.className = `chat-msg-row${isMine ? ' is-mine' : ' is-partner'}`;
    row.setAttribute('data-msg-id', msg.id);

    const bubble = document.createElement('article');
    bubble.className = `chat-bubble${isMine ? ' is-mine' : ' is-partner'}`;

    const senderLine = document.createElement('div');
    senderLine.className = 'chat-bubble-sender';
    senderLine.textContent = msg.senderName || (msg.senderRole === 'owner' ? 'مصطفى' : 'أسينات');

    if (msg.messageType === 'image' && msg.mediaId && typeof msg.mediaId === 'string') {
      const slot = document.createElement('div');
      slot.className = 'chat-bubble-media-slot';
      const altText = msg.text ? String(msg.text).slice(0, 80) : 'صورة خاصة في المحادثة';
      const cached = mediaCache.get(msg.mediaId);
      if (cached) {
        slot.appendChild(buildImageButton(cached, altText));
      } else {
        slot.appendChild(buildMediaPlaceholder(msg.mediaId, altText, slot));
        loadPrivateMedia(msg.mediaId, altText, slot);
      }
      bubble.appendChild(slot);
    } else if (msg.imageUrl && typeof msg.imageUrl === 'string' && /^https:\/\//i.test(msg.imageUrl)) {
      const altText = msg.text ? String(msg.text).slice(0, 80) : 'صورة خاصة في المحادثة';
      bubble.appendChild(buildImageButton(msg.imageUrl, altText));
    }

    const body = document.createElement('p');
    body.className = 'chat-bubble-text';
    body.textContent = msg.text || '';
    if (!msg.text) body.classList.add('hidden');

    const footer = document.createElement('div');
    footer.className = 'chat-bubble-meta';

    const time = document.createElement('span');
    time.className = 'chat-bubble-time';
    time.textContent = msg.pending ? 'جارٍ الإرسال…' : formatBaghdadTime(msg.createdAt);
    footer.appendChild(time);

    if (isMine && !msg.pending) {
      const st = statusDisplay(msg.status);
      const stEl = document.createElement('span');
      stEl.className = `chat-bubble-receipt ${st.cls}`;
      stEl.textContent = st.text;
      footer.appendChild(stEl);
    }

    if ((isMine || isOwner) && !msg.pending) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'chat-bubble-del';
      const confirming = pendingDeleteMsgId === msg.id;
      delBtn.textContent = confirming ? 'تأكيد؟' : 'حذف';
      delBtn.setAttribute('aria-label', confirming ? 'تأكيد حذف الرسالة' : 'حذف الرسالة');
      delBtn.addEventListener('click', () => handleDeleteMessage(msg.id));
      footer.appendChild(delBtn);
    }

    bubble.append(senderLine, body, footer);
    row.appendChild(bubble);
    frag.appendChild(row);
  });

  list.appendChild(frag);

  if (stickBottom) {
    requestAnimationFrame(() => scrollMessagesToBottom(false));
  } else {
    const btn = el('chatScrollBottomBtn');
    if (btn) btn.classList.remove('hidden');
  }
}

async function markPendingReceipts() {
  if (!fb || !currentUser || !currentRoom || currentMessages.length === 0) return;

  const canReadNow = isChatViewActive() && !document.hidden;
  const targetStatus = canReadNow ? 'read' : 'delivered';
  const toUpdate = [];

  for (const msg of currentMessages) {
    if (msg.pending || msg.senderUid === currentUser.uid) continue;
    if (msg.status === 'read') continue;
    if (targetStatus === 'delivered' && msg.status === 'delivered') continue;

    const attemptKey = `${msg.id}:${targetStatus}`;
    if (receiptAttempted.has(attemptKey)) continue;
    receiptAttempted.add(attemptKey);
    toUpdate.push({ id: msg.id, target: targetStatus });
  }

  if (toUpdate.length === 0) return;

  // Batch updates in chunks (respecting Firestore limits and avoiding per-item spam)
  const chunkSize = 40;
  for (let i = 0; i < toUpdate.length; i += chunkSize) {
    const slice = toUpdate.slice(i, i + chunkSize);
    const batch = writeBatch(fb.db);
    slice.forEach((item) => {
      batch.update(doc(fb.db, 'conversations', CONV_ID, 'messages', item.id), {
        status: item.target,
        updatedAt: serverTimestamp(),
      });
    });
    try {
      await batch.commit();
    } catch (error) {
      // Clear attempted keys if network temporarily failed so retry works cleanly on reconnect
      if (error && error.code !== 'permission-denied') {
        slice.forEach((item) => receiptAttempted.delete(`${item.id}:${item.target}`));
      }
    }
  }
}

function attachMessagesListener(user) {
  if (msgsUnsub || !fb || !user) return;

  const msgsRef = collection(fb.db, 'conversations', CONV_ID, 'messages');
  // Equality filter matches Firestore Security Rules `resource.data.convId == convId`
  // Client-side chronological sort avoids requiring a composite index on day one.
  const q = query(msgsRef, where('convId', '==', CONV_ID), limit(MSG_FETCH_LIMIT));

  clearMsgsInitialTimer();
  msgsInitialTimer = setTimeout(() => {
    if (!hasLoadedInitialMsgs) {
      showChatNotice(
        'استغرق تحميل الرسائل وقتاً أطول من المعتاد. تحققي من اتصال الإنترنت أو اضغطي إعادة المحاولة.',
        'error'
      );
    }
  }, MSGS_INITIAL_TIMEOUT_MS);

  const flowId = authFlowSeq;
  msgsUnsub = onSnapshot(
    q,
    (snapshot) => {
      if (flowId !== authFlowSeq) return;
      clearMsgsInitialTimer();
      const next = [];
      const newlyArrivedFromPartner = [];

      snapshot.forEach((d) => {
        const data = d.data();
        const isPending = d.metadata && d.metadata.hasPendingWrites;
        next.push({ id: d.id, ...data, pending: Boolean(isPending) });

        if (hasLoadedInitialMsgs && !seenMsgIds.has(d.id) && data.senderUid !== user.uid) {
          newlyArrivedFromPartner.push({ id: d.id, ...data });
        }
        seenMsgIds.add(d.id);
      });

      next.sort((a, b) => {
        const diff = toMs(a.createdAt) - toMs(b.createdAt);
        if (diff !== 0) return diff;
        return a.id.localeCompare(b.id);
      });

      const wasInitial = !hasLoadedInitialMsgs;
      hasLoadedInitialMsgs = true;
      currentMessages = next;
      renderMessagesList(wasInitial);

      if (newlyArrivedFromPartner.length > 0) {
        newlyArrivedFromPartner.forEach((m) => fireIncomingNotification(m));
      }

      markPendingReceipts();
    },
    (error) => {
      if (flowId !== authFlowSeq) return;
      cleanupMsgsListener();
      const { state, code } = classifyFirebaseError(error, 'room');
      if (state === ChatState.PERMISSION_ERROR) {
        showErrorPanel(ChatState.PERMISSION_ERROR, {
          icon: '⛔',
          title: 'مشكلة في صلاحيات الرسائل',
          desc: 'رفضت قواعد الأمان قراءة رسائل الغرفة لهذا الحساب. تأكدي أنكِ تستخدمين حساب مصطفى أو أسينات المربوط.',
          code: 'PERMISSION_DENIED',
          showSignOut: true,
        });
      } else if (state === ChatState.UNAUTHENTICATED) {
        showSignedOutState('انتهت صلاحية جلسة الدخول. يرجى تسجيل الدخول بحساب Google مجدداً.');
      } else {
        showChatNotice(
          `تعذّر جلب الرسائل الفورية حالياً (${code.toUpperCase()}). تحققي من اتصال الإنترنت واضغطي إعادة المحاولة.`,
          'error'
        );
      }
      try {
        handleFirestoreError(error, OperationType.LIST, MSGS_PATH);
      } catch (_logged) {}
    }
  );
}

async function handleSendMessage(e) {
  e.preventDefault();
  if (!fb || !currentUser || !currentRoom || isUploadingImage) return;

  const input = el('chatMsgInput');
  const sendBtn = el('chatSendBtn');
  const retryBtn = el('chatImageRetryBtn');
  const infoEl = el('chatImagePreviewInfo');
  if (!input) return;

  const isOwner = currentRoom.ownerUid === currentUser.uid;
  const isPartner = Boolean(currentRoom.partnerUid && currentRoom.partnerUid === currentUser.uid);
  if (!isOwner && !isPartner) {
    showChatNotice('ليس لديك صلاحية إرسال رسائل في هذه الغرفة.', 'error');
    return;
  }

  const rawText = input.value.replace(/\r\n/g, '\n').trim();
  const text = rawText.slice(0, MAX_MSG_LEN);

  // Require either a valid compressed image OR non-empty text
  if (!pendingImage && !text) return;

  const senderRole = isOwner ? 'owner' : 'partner';
  const senderName = String((isOwner ? currentRoom.ownerName : currentRoom.partnerName)
    || (isOwner ? 'مصطفى' : 'أسينات')).trim().slice(0, 60) || (isOwner ? 'مصطفى' : 'أسينات');

  if (sendBtn) sendBtn.disabled = true;
  if (retryBtn) retryBtn.hidden = true;
  showChatNotice('');

  // Private image upload (atomic writeBatch: /media/{mediaId} + /messages/{messageId})
  if (pendingImage) {
    isUploadingImage = true;
    const imgData = pendingImage;
    if (
      !ALLOWED_MEDIA_MIMES.includes(imgData.mime)
      || !imgData.dataBase64
      || imgData.dataBase64.length > MAX_MEDIA_BASE64_LEN
      || !BASE64_STRICT_RE.test(imgData.dataBase64)
      || imgData.size > MAX_MEDIA_BINARY_BYTES
    ) {
      isUploadingImage = false;
      if (sendBtn) sendBtn.disabled = false;
      if (retryBtn) retryBtn.hidden = false;
      showChatNotice('بيانات الصورة غير صالحة أو تتجاوز الحد المسموح (450 KB). اختاري صورة أخرى.', 'error');
      return;
    }

    if (infoEl) infoEl.textContent = `جارٍ رفع الصورة بأمان (${formatBytes(imgData.size)})…`;

    const mediaRef = doc(collection(fb.db, 'conversations', CONV_ID, 'media'));
    const msgRef = doc(collection(fb.db, 'conversations', CONV_ID, 'messages'));
    const batch = writeBatch(fb.db);

    batch.set(mediaRef, {
      convId: CONV_ID,
      senderUid: currentUser.uid,
      mimeType: imgData.mime,
      dataBase64: imgData.dataBase64,
      width: Math.round(imgData.width),
      height: Math.round(imgData.height),
      sizeBytes: Math.round(imgData.size),
      createdAt: serverTimestamp(),
    });

    batch.set(msgRef, {
      convId: CONV_ID,
      senderUid: currentUser.uid,
      senderRole,
      senderName,
      text,
      messageType: 'image',
      mediaId: mediaRef.id,
      mediaMime: imgData.mime,
      mediaWidth: Math.round(imgData.width),
      mediaHeight: Math.round(imgData.height),
      mediaSize: Math.round(imgData.size),
      status: 'sent',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await withTimeout(
        batch.commit(),
        MEDIA_UPLOAD_TIMEOUT_MS,
        'deadline-exceeded',
        'رفع الصورة الخاصة'
      );
      // Warm ephemeral RAM cache for instant display on sender's screen AFTER server commit succeeded
      const safeDataUrl = `data:${imgData.mime};base64,${imgData.dataBase64}`;
      mediaCache.set(mediaRef.id, safeDataUrl);
      clearPendingImage();
      input.value = '';
      autoSizeTextarea();
      updateCharCount();
      closeEmojiPanel();
      showChatNotice('تم إرسال الصورة الخاصة بنجاح ✓', 'success');
      requestAnimationFrame(() => scrollMessagesToBottom(true));
    } catch (error) {
      const code = getRawErrorCode(error);
      if (retryBtn) retryBtn.hidden = false;
      if (infoEl) {
        infoEl.textContent = `${imgData.width}×${imgData.height} · ${formatBytes(imgData.size)} · فشل الرفع`;
      }
      showChatNotice(
        code === 'permission-denied'
          ? 'رفضت قواعد الأمان رفع الصورة. تأكدي من ربط الحساب بالغرفة وقواعد الأمان.'
          : (code === 'resource-exhausted'
              ? 'تم بلوغ حد الحصة اليومية المجانية في Firestore. حاولي مجدداً غداً.'
              : `فشل رفع الصورة (${code.toUpperCase()}). تحققي من الإنترنت واضغطي إعادة المحاولة.`),
        'error'
      );
      try {
        handleFirestoreError(error, OperationType.WRITE, `conversations/${CONV_ID}/media/${mediaRef.id}`);
      } catch (_logged) {}
    } finally {
      isUploadingImage = false;
      if (sendBtn) sendBtn.disabled = false;
      input.focus();
    }
    return;
  }

  // Plain text message
  try {
    const msgsRef = collection(fb.db, 'conversations', CONV_ID, 'messages');
    await withTimeout(
      addDoc(msgsRef, {
        convId: CONV_ID,
        senderUid: currentUser.uid,
        senderRole,
        senderName,
        text,
        status: 'sent',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      WRITE_TIMEOUT_MS,
      'deadline-exceeded',
      'إرسال الرسالة'
    );
    input.value = '';
    autoSizeTextarea();
    updateCharCount();
    closeEmojiPanel();
    requestAnimationFrame(() => scrollMessagesToBottom(true));
  } catch (error) {
    const code = getRawErrorCode(error);
    showChatNotice(
      code === 'permission-denied'
        ? 'رفضت قواعد الأمان إرسال الرسالة. تأكدي من ربط الحساب بالغرفة.'
        : `تعذّر إرسال الرسالة حالياً (${code.toUpperCase()}). تحققي من الاتصال وحاولي مجدداً.`,
      'error'
    );
    try {
      handleFirestoreError(error, OperationType.CREATE, MSGS_PATH);
    } catch (_logged) {}
  } finally {
    if (sendBtn) sendBtn.disabled = false;
    input.focus();
  }
}

async function handleDeleteMessage(msgId) {
  if (!fb || !currentUser || !currentRoom || !msgId) return;

  if (pendingDeleteMsgId !== msgId) {
    pendingDeleteMsgId = msgId;
    renderMessagesList(false);
    if (deleteTimer) clearTimeout(deleteTimer);
    deleteTimer = setTimeout(() => {
      pendingDeleteMsgId = null;
      renderMessagesList(false);
    }, 3500);
    return;
  }

  pendingDeleteMsgId = null;
  if (deleteTimer) clearTimeout(deleteTimer);
  const targetMsg = currentMessages.find((m) => m.id === msgId);
  const mediaId = targetMsg && targetMsg.mediaId ? targetMsg.mediaId : null;

  try {
    if (mediaId) {
      const batch = writeBatch(fb.db);
      batch.delete(doc(fb.db, 'conversations', CONV_ID, 'messages', msgId));
      batch.delete(doc(fb.db, 'conversations', CONV_ID, 'media', mediaId));
      try {
        await withTimeout(batch.commit(), WRITE_TIMEOUT_MS, 'deadline-exceeded', 'حذف الرسالة والصورة');
      } catch (batchErr) {
        // If media doc was already absent, delete the message document cleanly
        if (getRawErrorCode(batchErr) === 'not-found') {
          await withTimeout(
            deleteDoc(doc(fb.db, 'conversations', CONV_ID, 'messages', msgId)),
            WRITE_TIMEOUT_MS,
            'deadline-exceeded',
            'حذف الرسالة'
          );
        } else {
          throw batchErr;
        }
      }
      mediaCache.delete(mediaId);
    } else {
      await withTimeout(
        deleteDoc(doc(fb.db, 'conversations', CONV_ID, 'messages', msgId)),
        WRITE_TIMEOUT_MS,
        'deadline-exceeded',
        'حذف الرسالة'
      );
    }
  } catch (error) {
    const code = getRawErrorCode(error);
    showChatNotice(`تعذّر حذف الرسالة (${code.toUpperCase()}).`, 'error');
    try {
      handleFirestoreError(error, OperationType.DELETE, `${MSGS_PATH}/${msgId}`);
    } catch (_logged) {}
  }
}

function autoSizeTextarea() {
  const input = el('chatMsgInput');
  if (!input) return;
  input.style.height = 'auto';
  input.style.height = `${Math.min(130, Math.max(44, input.scrollHeight))}px`;
}

function updateCharCount() {
  const input = el('chatMsgInput');
  const counter = el('chatCharCount');
  if (!input || !counter) return;
  counter.textContent = `${input.value.length} / ${MAX_MSG_LEN}`;
}

function buildEmojiPicker() {
  const panel = el('chatEmojiPanel');
  if (!panel) return;
  panel.textContent = '';

  EMOJI_PALETTE.forEach((emoji) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chat-emoji-item';
    btn.textContent = emoji;
    btn.setAttribute('aria-label', `إدراج ${emoji}`);
    btn.addEventListener('click', () => insertEmojiAtCursor(emoji));
    panel.appendChild(btn);
  });
}

function insertEmojiAtCursor(emoji) {
  const input = el('chatMsgInput');
  if (!input) return;
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  const nextVal = input.value.slice(0, start) + emoji + input.value.slice(end);
  if (nextVal.length > MAX_MSG_LEN) return;
  input.value = nextVal;
  const caret = start + emoji.length;
  input.focus();
  try { input.setSelectionRange(caret, caret); } catch (_e) {}
  autoSizeTextarea();
  updateCharCount();
}

function closeEmojiPanel() {
  const panel = el('chatEmojiPanel');
  const toggle = el('chatEmojiToggleBtn');
  if (panel) panel.classList.add('hidden');
  if (toggle) toggle.setAttribute('aria-expanded', 'false');
}

function renderSignedInIdentity(user) {
  const badge = el('chatUserBar');
  const nameEl = el('chatCurrentUserName');
  const emailEl = el('chatCurrentUserEmail');
  if (!badge) return;
  if (!user) {
    badge.classList.add('hidden');
    return;
  }
  badge.classList.remove('hidden');
  if (nameEl) nameEl.textContent = user.displayName || 'حساب موثّق';
  if (emailEl) emailEl.textContent = user.email || '';
}

function renderRoomState(room, user) {
  currentRoom = room;
  const userEmail = normalizeEmail(user.email);
  const isOwner = room.ownerUid === user.uid;
  const isPartner = Boolean(room.partnerUid && room.partnerUid === user.uid);
  const isInvitedClaimer = (
    !isOwner
    && !room.partnerUid
    && room.status === 'waiting_partner'
    && Boolean(room.partnerEmail)
    && normalizeEmail(room.partnerEmail) === userEmail
  );

  if (isInvitedClaimer) {
    cleanupMsgsListener();
    clearTimers();
    setChatState(ChatState.READY);
    setOnlyPanel('chatPartnerClaimPanel');
    const titleEl = el('chatClaimTitle');
    const descEl = el('chatClaimDesc');
    if (titleEl) titleEl.textContent = `أهلاً بيج يا ${room.partnerName || 'أسينات'} ❤️`;
    if (descEl) {
      descEl.textContent = `وصلتج دعوة خاصة من ${room.ownerName || 'مصطفى'} للدخول إلى غرفة «${room.title || 'مصطفى ❤️ أسينات'}» وربط حسابج الموثّق (${user.email}).`;
    }
    return;
  }

  if (!isOwner && !isPartner) {
    cleanupMsgsListener();
    showUnauthorizedState(user.email || '');
    return;
  }

  clearTimers();
  setChatState(ChatState.READY);
  setOnlyPanel('chatRoomPanel');

  const titleEl = el('chatRoomTitle');
  const statusBadge = el('chatRoomStatusBadge');
  const statusText = el('chatRoomStatusText');
  const ownerSlotName = el('chatOwnerSlotName');
  const ownerSlotState = el('chatOwnerSlotState');
  const partnerSlotName = el('chatPartnerSlotName');
  const partnerSlotState = el('chatPartnerSlotState');
  const ownerControls = el('chatOwnerControls');
  const updatedAtEl = el('chatRoomUpdatedAt');

  const isActive = room.status === 'active' && Boolean(room.partnerUid);

  if (titleEl) titleEl.textContent = room.title || 'مصطفى ❤️ أسينات';
  if (statusBadge) {
    statusBadge.textContent = isActive ? 'مرتبطة ومفعّلة ❤️' : 'بانتظار انضمام الشريك';
    statusBadge.classList.toggle('active', isActive);
  }
  if (statusText) {
    statusText.textContent = isActive
      ? 'الحسابان مرتبطان بأمان — كل رسالة تصل فوراً على الهاتفين وتُحفظ داخل Cloud Firestore.'
      : (room.partnerEmail
          ? `تمت دعوة البريد (${room.partnerEmail}). انسخ رابط الدعوة وأرسله لأسينات حتى تنضم بأمان.`
          : 'أضف بريد أسينات في Google من إعدادات الغرفة بالأسفل لدعوتها.');
  }

  if (ownerSlotName) ownerSlotName.textContent = room.ownerName || 'مصطفى';
  if (ownerSlotState) ownerSlotState.textContent = `مرتبط · ${room.ownerEmail}`;

  if (partnerSlotName) partnerSlotName.textContent = room.partnerName || 'أسينات';
  if (partnerSlotState) {
    if (isActive) {
      partnerSlotState.textContent = `مرتبطة · ${room.partnerEmail}`;
    } else if (room.partnerEmail) {
      partnerSlotState.textContent = `دعوة مرسلة إلى: ${room.partnerEmail}`;
    } else {
      partnerSlotState.textContent = 'لم يتم تحديد بريد الدعوة بعد';
    }
  }

  if (updatedAtEl) {
    updatedAtEl.textContent = `آخر تحديث: ${formatArabicDateTime(room.updatedAt)}`;
  }

  if (ownerControls) {
    ownerControls.classList.toggle('hidden', !isOwner);
    if (isOwner) {
      if (!ownerDetailsInitialized) {
        ownerControls.open = !isActive;
        ownerDetailsInitialized = true;
      }

      const inviteInput = el('chatPartnerEmailInput');
      const titleInput = el('chatRoomTitleInput');
      const ownerNameInput = el('chatOwnerNameInput');
      const partnerNameInput = el('chatPartnerNameInput');
      const resetBtn = el('chatResetPartnerBtn');

      if (inviteInput && document.activeElement !== inviteInput) {
        inviteInput.value = room.partnerEmail || '';
      }
      if (titleInput && document.activeElement !== titleInput) {
        titleInput.value = room.title || 'مصطفى ❤️ أسينات';
      }
      if (ownerNameInput && document.activeElement !== ownerNameInput) {
        ownerNameInput.value = room.ownerName || 'مصطفى';
      }
      if (partnerNameInput && document.activeElement !== partnerNameInput) {
        partnerNameInput.value = room.partnerName || 'أسينات';
      }
      if (resetBtn) {
        resetBtn.classList.toggle('hidden', !room.partnerEmail && !room.partnerUid);
      }
    }
  }

  syncFullscreenPeerHeader(room, user);
  attachMessagesListener(user);
  syncNotifyButton();
}

// ==================== Fullscreen Messaging Mode ====================
function syncFullscreenPeerHeader(room, user) {
  const nameEl = el('chatPartnerHeaderName');
  const avatarEl = el('chatPartnerAvatar');
  const statusEl = el('chatPartnerHeaderStatus');
  if (!room || !user) return;

  const isOwner = room.ownerUid === user.uid;
  const peerName = isOwner ? (room.partnerName || 'أسينات') : (room.ownerName || 'مصطفى');
  const isActive = room.status === 'active' && Boolean(room.partnerUid);

  if (nameEl) nameEl.textContent = peerName;
  if (avatarEl) avatarEl.textContent = peerName.trim().charAt(0) || '♥';
  if (statusEl) {
    statusEl.textContent = isActive
      ? 'مرتبطان · مراسلة فورية'
      : 'بانتظار انضمام الشريك';
  }
}

function setChatFullscreen(active) {
  const card = el('chatThreadCard');
  const fsHeader = el('chatFullscreenHeader');
  const toolbar = el('chatThreadToolbar');
  const expandBtn = el('chatFullscreenBtn');
  if (!card) return;

  isChatFullscreen = Boolean(active);
  document.body.classList.toggle('chat-fullscreen-active', isChatFullscreen);
  card.classList.toggle('is-fullscreen', isChatFullscreen);

  if (fsHeader) fsHeader.classList.toggle('hidden', !isChatFullscreen);
  if (toolbar) toolbar.classList.toggle('hidden', isChatFullscreen);
  if (expandBtn) expandBtn.setAttribute('aria-expanded', String(isChatFullscreen));

  if (isChatFullscreen && currentRoom && currentUser) {
    syncFullscreenPeerHeader(currentRoom, currentUser);
    requestAnimationFrame(() => scrollMessagesToBottom(false));
  }
}

// ==================== Image Selection, Validation & Compression ====================
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function clearPendingImage() {
  if (pendingImage && pendingImage.previewUrl) {
    try { URL.revokeObjectURL(pendingImage.previewUrl); } catch (_e) {}
  }
  pendingImage = null;
  const bar = el('chatImagePreviewBar');
  const thumb = el('chatImagePreviewThumb');
  const input = el('chatImageInput');
  const retryBtn = el('chatImageRetryBtn');
  if (bar) bar.classList.add('hidden');
  if (thumb) thumb.setAttribute('src', '');
  if (input) input.value = '';
  if (retryBtn) retryBtn.hidden = true;
}

function isSafeImageSrc(url) {
  if (!url || typeof url !== 'string') return false;
  if (/^https:\/\//i.test(url)) return true;
  const match = url.match(/^data:(image\/(?:webp|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/);
  return Boolean(match && match[2].length <= MAX_MEDIA_BASE64_LEN);
}

function buildImageButton(src, altText) {
  const imgBtn = document.createElement('button');
  imgBtn.type = 'button';
  imgBtn.className = 'chat-bubble-img-btn';
  imgBtn.setAttribute('aria-label', 'فتح الصورة بالحجم الكامل');
  const img = document.createElement('img');
  img.className = 'chat-bubble-img';
  img.src = src;
  img.alt = altText || 'صورة خاصة في المحادثة';
  img.loading = 'lazy';
  imgBtn.appendChild(img);
  imgBtn.addEventListener('click', () => openLightbox(src, img.alt));
  return imgBtn;
}

function buildMediaPlaceholder(mediaId, altText, slot, isError = false, label = 'جارٍ تحميل الصورة الخاصة…') {
  const box = document.createElement('div');
  box.className = `chat-bubble-img-placeholder${isError ? ' is-error' : ''}`;
  const text = document.createElement('span');
  text.textContent = label;
  box.appendChild(text);
  if (isError) {
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn btn-soft btn-sm';
    retry.textContent = 'إعادة تحميل الصورة';
    retry.addEventListener('click', () => {
      slot.textContent = '';
      slot.appendChild(buildMediaPlaceholder(mediaId, altText, slot, false, 'جارٍ إعادة التحميل…'));
      loadPrivateMedia(mediaId, altText, slot);
    });
    box.appendChild(retry);
  }
  return box;
}

async function loadPrivateMedia(mediaId, altText, slot) {
  if (!fb || !mediaId || !slot) return;
  const cached = mediaCache.get(mediaId);
  if (cached) {
    slot.textContent = '';
    slot.appendChild(buildImageButton(cached, altText));
    return;
  }

  let promise = mediaInFlight.get(mediaId);
  if (!promise) {
    const mediaRef = doc(fb.db, 'conversations', CONV_ID, 'media', mediaId);
    promise = withTimeout(getDoc(mediaRef), MEDIA_FETCH_TIMEOUT_MS, 'deadline-exceeded', 'تحميل الصورة الخاصة')
      .then((snap) => {
        if (!snap.exists()) throw new Error('not-found');
        const data = snap.data();
        const mime = data && data.mimeType;
        const b64 = data && data.dataBase64;
        if (!ALLOWED_MEDIA_MIMES.includes(mime) || typeof b64 !== 'string' || !BASE64_STRICT_RE.test(b64) || b64.length > MAX_MEDIA_BASE64_LEN) {
          throw new Error('invalid_media');
        }
        const safeUrl = `data:${mime};base64,${b64}`;
        mediaCache.set(mediaId, safeUrl);
        return safeUrl;
      })
      .finally(() => {
        mediaInFlight.delete(mediaId);
      });
    mediaInFlight.set(mediaId, promise);
  }

  try {
    const safeUrl = await promise;
    if (!slot.isConnected) return;
    slot.textContent = '';
    slot.appendChild(buildImageButton(safeUrl, altText));
  } catch (err) {
    if (!slot.isConnected) return;
    const code = getRawErrorCode(err);
    const label = code === 'not-found'
      ? 'تم حذف هذه الصورة أو لم تعد متاحة.'
      : (code === 'permission-denied'
          ? 'لا توجد صلاحية لعرض الصورة.'
          : 'تعذّر تحميل الصورة الخاصة.');
    slot.textContent = '';
    slot.appendChild(buildMediaPlaceholder(mediaId, altText, slot, true, label));
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('base64_failed'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('base64_failed'));
    reader.readAsDataURL(blob);
  });
}

function canvasToBlobAsync(canvas, mime, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

async function compressImageFile(file) {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const node = new Image();
      node.onload = () => resolve(node);
      node.onerror = () => reject(new Error('decode_failed'));
      node.src = objectUrl;
    });

    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) throw new Error('invalid_image');

    const attempts = [
      { maxDim: MAX_IMAGE_DIM, mime: 'image/webp', quality: 0.80 },
      { maxDim: MAX_IMAGE_DIM, mime: 'image/webp', quality: 0.64 },
      { maxDim: 840, mime: 'image/jpeg', quality: 0.72 },
      { maxDim: 720, mime: 'image/jpeg', quality: 0.60 },
      { maxDim: 560, mime: 'image/jpeg', quality: 0.52 },
    ];

    for (const step of attempts) {
      const scale = Math.min(1, step.maxDim / Math.max(w, h));
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const blob = await canvasToBlobAsync(canvas, step.mime, step.quality);
      if (!blob) continue;
      const actualMime = ALLOWED_MEDIA_MIMES.includes(blob.type) ? blob.type : '';
      if (!actualMime) continue;

      if (blob.size <= MAX_MEDIA_BINARY_BYTES) {
        const dataBase64 = await blobToBase64(blob);
        const validMagic = (actualMime === 'image/webp' && dataBase64.startsWith('UklGR'))
          || (actualMime === 'image/jpeg' && dataBase64.startsWith('/9j/'));
        if (validMagic && dataBase64.length <= MAX_MEDIA_BASE64_LEN && BASE64_STRICT_RE.test(dataBase64)) {
          return { blob, dataBase64, width: targetW, height: targetH, mime: actualMime };
        }
      }
    }

    throw new Error('too_large');
  } finally {
    try { URL.revokeObjectURL(objectUrl); } catch (_e) {}
  }
}

async function handleImagePicked(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    e.target.value = '';
    showChatNotice('الأنواع المدعومة فقط هي JPG وPNG وWEBP.', 'error');
    return;
  }

  if (file.size > MAX_RAW_IMAGE_BYTES) {
    e.target.value = '';
    showChatNotice('حجم الصورة كبير جداً (الحد الأقصى 12 ميجابايت قبل الضغط).', 'error');
    return;
  }

  clearPendingImage();
  showChatNotice('');

  try {
    const bar = el('chatImagePreviewBar');
    const infoEl = el('chatImagePreviewInfo');
    if (bar) bar.classList.remove('hidden');
    if (infoEl) infoEl.textContent = 'جارٍ ضغط الصورة للرفع الخاص…';

    const compressed = await compressImageFile(file);
    const previewUrl = URL.createObjectURL(compressed.blob);
    pendingImage = {
      blob: compressed.blob,
      dataBase64: compressed.dataBase64,
      previewUrl,
      fileName: file.name || 'photo',
      width: compressed.width,
      height: compressed.height,
      mime: compressed.mime,
      size: compressed.blob.size,
    };

    const thumb = el('chatImagePreviewThumb');
    const nameEl = el('chatImagePreviewName');
    if (thumb) thumb.src = previewUrl;
    if (nameEl) nameEl.textContent = pendingImage.fileName.slice(0, 40);
    if (infoEl) {
      infoEl.textContent = `${compressed.width}×${compressed.height} · ${formatBytes(compressed.blob.size)} · جاهزة للإرسال الخاص`;
    }
    if (bar) bar.classList.remove('hidden');
  } catch (err) {
    clearPendingImage();
    const msg = err && err.message === 'too_large'
      ? 'تعذّر ضغط الصورة لتصبح أقل من 450 كيلوبايت. اختاري صورة أصغر أو أبعاداً أقل.'
      : 'تعذّر قراءة الصورة المختارة. تأكدي أنها صورة سليمة بصيغة JPG أو PNG أو WEBP.';
    showChatNotice(msg, 'error');
  }
}

function openLightbox(url, altText) {
  const box = el('chatLightbox');
  const img = el('chatLightboxImg');
  if (!box || !img || !isSafeImageSrc(url)) return;
  img.src = url;
  img.alt = altText || 'صورة من المحادثة';
  box.classList.remove('hidden');
  box.focus();
}

function closeLightbox() {
  const box = el('chatLightbox');
  const img = el('chatLightboxImg');
  if (box) box.classList.add('hidden');
  if (img) img.setAttribute('src', '');
}

function attachRoomListener(user, flowId = authFlowSeq) {
  cleanupRoomListener();
  const roomRef = doc(fb.db, 'conversations', CONV_ID);

  roomUnsub = onSnapshot(
    roomRef,
    (snap) => {
      if (flowId !== authFlowSeq) return;
      clearTimers();
      if (!snap.exists()) {
        cleanupMsgsListener();
        currentRoom = null;
        if (isVerifiedOwner(user)) {
          setChatState(ChatState.READY);
          setOnlyPanel('chatOwnerCreatePanel');
        } else {
          showUnauthorizedState(
            user.email || '',
            'الغرفة الخاصة لم يتم إنشاؤها بعد من حساب مصطفى، أو أن هذا الحساب غير مضاف في الدعوة.'
          );
        }
        return;
      }
      renderRoomState(snap.data(), user);
    },
    (error) => {
      if (flowId !== authFlowSeq) return;
      cleanupRoomListener();
      cleanupMsgsListener();
      currentRoom = null;
      const info = describeErrorForPanel(error, 'room');
      if (info.state === ChatState.PERMISSION_ERROR) {
        showUnauthorizedState(user.email || '');
      } else if (info.state === ChatState.UNAUTHENTICATED) {
        showSignedOutState('انتهت صلاحية جلسة الدخول. يرجى تسجيل الدخول بحساب Google مجدداً.');
      } else {
        showErrorPanel(info.state, info);
      }
      try {
        handleFirestoreError(error, OperationType.GET, CONV_PATH);
      } catch (_logged) {}
    }
  );
}

async function handleAuthChange(user) {
  const flowId = ++authFlowSeq;
  hasReceivedAuthEvent = true;
  currentUser = user || null;
  currentRoom = null;
  ownerDetailsInitialized = false;
  clearTimers();
  cleanupRoomListener();
  cleanupMsgsListener();
  mediaCache.clear();
  mediaInFlight.clear();
  clearUnread();
  showChatNotice('');
  renderSignedInIdentity(currentUser);

  if (!currentUser) {
    showSignedOutState();
    return;
  }

  // Stage 2: Authenticated state recognized immediately
  showLoadingState(
    ChatState.AUTHENTICATED,
    'تم التحقق من حسابج ✓',
    `جارٍ التأكد من صلاحية الجلسة للحساب (${currentUser.email || 'حساب Google'})…`
  );

  if (currentUser.emailVerified !== true) {
    showUnauthorizedState(
      currentUser.email || '',
      'يجب استخدام حساب Google ببريد إلكتروني موثّق للدخول إلى الغرفة الخاصة.'
    );
    showChatNotice('البريد الإلكتروني لهذا الحساب غير موثّق.', 'error');
    return;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    showErrorPanel(ChatState.CONNECTION_ERROR, {
      icon: '📡',
      title: 'لا يوجد اتصال بالإنترنت',
      desc: 'تم التعرف على حسابج، لكن تعذّر فتح غرفة المحادثة لعدم وجود اتصال بالإنترنت. أعيدي الاتصال واضغطي إعادة المحاولة.',
      code: 'OFFLINE',
      showSignOut: true,
    });
    return;
  }

  try {
    await ensureFreshToken(currentUser, AUTH_INIT_TIMEOUT_MS);
  } catch (tokenErr) {
    if (flowId !== authFlowSeq) return;
    const info = describeErrorForPanel(tokenErr, 'auth');
    if (info.state === ChatState.UNAUTHENTICATED) {
      showSignedOutState('انتهت صلاحية الجلسة. يرجى تسجيل الدخول بحساب Google مجدداً.');
    } else {
      showErrorPanel(info.state, info);
    }
    return;
  }

  if (flowId !== authFlowSeq) return;

  // Stage 3: Loading room from Firestore with strict timeout
  showLoadingState(
    ChatState.LOADING_ROOM,
    'جارٍ تحميل المحادثة…',
    'يتم الآن الاتصال بغرفة «مصطفى ❤️ أسينات» الخاصة في Cloud Firestore.'
  );

  const roomRef = doc(fb.db, 'conversations', CONV_ID);

  try {
    const snap = await withTimeout(
      getDoc(roomRef),
      ROOM_FETCH_TIMEOUT_MS,
      'deadline-exceeded',
      'فتح غرفة المحادثة'
    );
    if (flowId !== authFlowSeq) return;

    if (!snap.exists()) {
      clearTimers();
      if (isVerifiedOwner(currentUser)) {
        setChatState(ChatState.READY);
        setOnlyPanel('chatOwnerCreatePanel');
      } else {
        showUnauthorizedState(
          currentUser.email || '',
          'الغرفة الخاصة لم يتم إنشاؤها بعد من حساب مصطفى، أو أن هذا الحساب غير مضاف في الدعوة.'
        );
      }
      return;
    }

    renderRoomState(snap.data(), currentUser);
    attachRoomListener(currentUser, flowId);
  } catch (error) {
    if (flowId !== authFlowSeq) return;
    const info = describeErrorForPanel(error, 'room');
    if (info.state === ChatState.PERMISSION_ERROR) {
      showUnauthorizedState(
        currentUser.email || '',
        isVerifiedOwner(currentUser)
          ? 'رفضت قواعد الأمان قراءة الغرفة رغم استخدام بريد المالك. تأكدي من صلاحيات قاعدة البيانات.'
          : 'المحادثة محصورة بحساب مصطفى وحساب أسينات المدعو فقط. تأكدي أن مصطفى أضاف نفس بريد Google الخاص بيج.'
      );
      const errNotice = isVerifiedOwner(currentUser) ? 'رمز الخطأ: PERMISSION_DENIED' : '';
      if (errNotice) showChatNotice(errNotice, 'error');
    } else if (info.state === ChatState.UNAUTHENTICATED) {
      showSignedOutState('انتهت صلاحية الجلسة أو تم إلغاؤها. يرجى تسجيل الدخول بحساب Google مجدداً.');
    } else {
      showErrorPanel(info.state, info);
    }
    try {
      handleFirestoreError(error, OperationType.GET, CONV_PATH);
    } catch (_logged) {}
  }
}

async function handleCreateRoom() {
  if (!currentUser || !isVerifiedOwner(currentUser)) {
    showChatNotice('إنشاء الغرفة الخاصة متاح لحساب مصطفى الموثّق فقط.', 'error');
    return;
  }
  const btn = el('chatCreateRoomBtn');
  if (btn) btn.disabled = true;
  showChatNotice('');

  const roomRef = doc(fb.db, 'conversations', CONV_ID);
  try {
    await withTimeout(
      setDoc(roomRef, {
        title: 'مصطفى ❤️ أسينات',
        ownerUid: currentUser.uid,
        ownerEmail: normalizeEmail(currentUser.email),
        ownerName: 'مصطفى',
        partnerUid: '',
        partnerEmail: '',
        partnerName: 'أسينات',
        status: 'waiting_partner',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      WRITE_TIMEOUT_MS,
      'deadline-exceeded',
      'إنشاء الغرفة الخاصة'
    );
    showChatNotice('تم إنشاء غرفة «رسائلنا ❤️» الخاصة بنجاح! أضف الآن بريد أسينات في Google لدعوتها.', 'success');
    attachRoomListener(currentUser, authFlowSeq);
  } catch (error) {
    const code = getRawErrorCode(error);
    showChatNotice(`تعذّر إنشاء الغرفة الخاصة (${code.toUpperCase()}). تأكد من صلاحيات الحساب والاتصال وحاول مجدداً.`, 'error');
    try {
      handleFirestoreError(error, OperationType.CREATE, CONV_PATH);
    } catch (_logged) {}
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleSaveInvite(e) {
  e.preventDefault();
  if (!currentUser || !currentRoom || currentRoom.ownerUid !== currentUser.uid) {
    showChatNotice('تعديل الدعوة متاح لصاحب الغرفة (مصطفى) فقط.', 'error');
    return;
  }

  const emailVal = normalizeEmail(el('chatPartnerEmailInput')?.value || '');
  const titleVal = (el('chatRoomTitleInput')?.value || '').trim().slice(0, 100) || 'مصطفى ❤️ أسينات';
  const ownerNameVal = (el('chatOwnerNameInput')?.value || '').trim().slice(0, 60) || 'مصطفى';
  const partnerNameVal = (el('chatPartnerNameInput')?.value || '').trim().slice(0, 60) || 'أسينات';

  if (emailVal && !EMAIL_RE.test(emailVal)) {
    showChatNotice('يرجى إدخال بريد Google صحيح لأسينات (مثال: name@gmail.com).', 'error');
    return;
  }
  if (emailVal && emailVal === normalizeEmail(currentRoom.ownerEmail)) {
    showChatNotice('يجب أن يكون بريد أسينات مختلفاً عن بريد مصطفى.', 'error');
    return;
  }
  if (emailVal.length > 160) {
    showChatNotice('البريد الإلكتروني طويل جداً.', 'error');
    return;
  }

  const saveBtn = el('chatSaveInviteBtn');
  if (saveBtn) saveBtn.disabled = true;
  showChatNotice('');

  const emailChanged = emailVal !== normalizeEmail(currentRoom.partnerEmail);
  const nextPartnerUid = emailChanged ? '' : (currentRoom.partnerUid || '');
  const nextStatus = nextPartnerUid ? 'active' : 'waiting_partner';

  const roomRef = doc(fb.db, 'conversations', CONV_ID);
  try {
    await withTimeout(
      updateDoc(roomRef, {
        title: titleVal,
        ownerName: ownerNameVal,
        partnerName: partnerNameVal,
        partnerEmail: emailVal,
        partnerUid: nextPartnerUid,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      }),
      WRITE_TIMEOUT_MS,
      'deadline-exceeded',
      'حفظ الدعوة'
    );
    showChatNotice(
      emailChanged
        ? (emailVal
            ? `تم حفظ الدعوة للبريد (${emailVal}) بنجاح! انسخ رابط الدعوة وأرسله لأسينات.`
            : 'تمت إزالة بريد الدعوة وإغلاق مقعد الشريك.')
        : 'تم حفظ إعدادات الغرفة بنجاح.',
      'success'
    );
  } catch (error) {
    const code = getRawErrorCode(error);
    showChatNotice(`تعذّر حفظ الدعوة حالياً (${code.toUpperCase()}). تحقق من البريد المدخل واتصالك بالإنترنت.`, 'error');
    try {
      handleFirestoreError(error, OperationType.UPDATE, CONV_PATH);
    } catch (_logged) {}
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
}

async function handleResetPartner() {
  if (!currentUser || !currentRoom || currentRoom.ownerUid !== currentUser.uid) return;
  const btn = el('chatResetPartnerBtn');
  if (!pendingResetConfirm) {
    pendingResetConfirm = true;
    if (btn) btn.textContent = 'تأكيد إلغاء الربط؟';
    if (resetTimer) clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      pendingResetConfirm = false;
      if (btn) btn.textContent = 'إلغاء ربط الشريك / الدعوة';
    }, 4000);
    return;
  }

  pendingResetConfirm = false;
  if (resetTimer) clearTimeout(resetTimer);
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'إلغاء ربط الشريك / الدعوة';
  }

  const roomRef = doc(fb.db, 'conversations', CONV_ID);
  try {
    await withTimeout(
      updateDoc(roomRef, {
        partnerEmail: '',
        partnerUid: '',
        status: 'waiting_partner',
        updatedAt: serverTimestamp(),
      }),
      WRITE_TIMEOUT_MS,
      'deadline-exceeded',
      'إلغاء ربط الشريك'
    );
    const emailInput = el('chatPartnerEmailInput');
    if (emailInput) emailInput.value = '';
    showChatNotice('تم إلغاء ربط الحساب السابق فوراً. لا يمكنه قراءة الغرفة أو الدخول إليها بعد الآن.', 'success');
  } catch (error) {
    const code = getRawErrorCode(error);
    showChatNotice(`تعذّر إلغاء الربط حالياً (${code.toUpperCase()}).`, 'error');
    try {
      handleFirestoreError(error, OperationType.UPDATE, CONV_PATH);
    } catch (_logged) {}
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleClaimPartner() {
  if (!currentUser || !currentRoom) return;
  const btn = el('chatAcceptInviteBtn');
  if (btn) btn.disabled = true;
  showChatNotice('');

  const roomRef = doc(fb.db, 'conversations', CONV_ID);
  try {
    await withTimeout(
      updateDoc(roomRef, {
        partnerUid: currentUser.uid,
        status: 'active',
        updatedAt: serverTimestamp(),
      }),
      WRITE_TIMEOUT_MS,
      'deadline-exceeded',
      'قبول الدعوة'
    );
    showChatNotice('أهلاً بيج! تم ربط حسابج بالغرفة الخاصة بنجاح ❤️', 'success');
  } catch (error) {
    const code = getRawErrorCode(error);
    showChatNotice(`تعذّر قبول الدعوة (${code.toUpperCase()}). تأكدي إنج مسجلة الدخول بنفس البريد الذي أضافه مصطفى.`, 'error');
    try {
      handleFirestoreError(error, OperationType.UPDATE, CONV_PATH);
    } catch (_logged) {}
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleCopyInviteLink() {
  const url = `${window.location.origin}${window.location.pathname}?view=chat`;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
      showChatNotice('تم نسخ رابط الدعوة لأسينات! أرسله لها لتسجيل الدخول بحساب Google المضاف.', 'success');
    } else {
      showChatNotice(`انسخ الرابط يدوياً: ${url}`, 'info');
    }
  } catch (_e) {
    showChatNotice(`انسخ الرابط يدوياً: ${url}`, 'info');
  }
}

async function handleSignInClick() {
  const btn = el('chatGoogleSignInBtn');
  if (btn) btn.disabled = true;
  showChatNotice('');
  try {
    await signInWithGoogle();
  } catch (error) {
    const code = error && error.code ? error.code : '';
    if (code === 'auth/popup-closed-by-user') {
      showChatNotice('تم إغلاق نافذة تسجيل الدخول قبل الإكمال.', 'info');
    } else if (code === 'auth/unauthorized-domain') {
      showChatNotice('هذا النطاق غير مضاف بعد في Authorized domains داخل Firebase Console.', 'error');
    } else {
      showChatNotice('تعذّر تسجيل الدخول بحساب Google. تأكد من السماح بالنوافذ المنبثقة وأعد المحاولة.', 'error');
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleSignOutClick() {
  setChatFullscreen(false);
  clearPendingImage();
  closeLightbox();
  clearTimers();
  cleanupRoomListener();
  cleanupMsgsListener();
  mediaCache.clear();
  mediaInFlight.clear();
  currentRoom = null;
  clearUnread();
  showChatNotice('');
  try {
    await withTimeout(logOut(), 8000, 'deadline-exceeded', 'تسجيل الخروج');
    showSignedOutState();
  } catch (_e) {
    showChatNotice('تعذّر تسجيل الخروج حالياً.', 'error');
  }
}

async function handleRetryConnection() {
  showChatNotice('');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    showErrorPanel(ChatState.CONNECTION_ERROR, {
      icon: '📡',
      title: 'لا يوجد اتصال بالإنترنت',
      desc: 'الجهاز غير متصل بالإنترنت حالياً. أعيدي الاتصال ثم اضغطي إعادة المحاولة.',
      code: 'OFFLINE',
      showSignOut: Boolean(currentUser),
    });
    return;
  }

  if (!fb) {
    resetFirebaseInitCache();
    await startFirebaseAuthFlow();
    return;
  }

  if (fb.auth && fb.auth.currentUser) {
    await handleAuthChange(fb.auth.currentUser);
    return;
  }

  if (!hasReceivedAuthEvent) {
    await startFirebaseAuthFlow();
    return;
  }

  showSignedOutState();
}

function wireEvents() {
  const signInBtn = el('chatGoogleSignInBtn');
  const signOutBtn = el('chatSignOutBtn');
  const unauthSignOutBtn = el('chatUnauthSignOutBtn');
  const errorSignOutBtn = el('chatErrorSignOutBtn');
  const retryBtn = el('chatRetryBtn');
  const loadingRetryBtn = el('chatLoadingRetryBtn');
  const unauthRetryBtn = el('chatUnauthRetryBtn');
  const createBtn = el('chatCreateRoomBtn');
  const inviteForm = el('chatInviteForm');
  const copyLinkBtn = el('chatCopyInviteBtn');
  const resetPartnerBtn = el('chatResetPartnerBtn');
  const acceptBtn = el('chatAcceptInviteBtn');
  const notifyBtn = el('chatNotifyBtn');
  const composerForm = el('chatComposerForm');
  const msgInput = el('chatMsgInput');
  const emojiToggle = el('chatEmojiToggleBtn');
  const emojiPanel = el('chatEmojiPanel');
  const scroller = el('chatMessagesScroll');
  const scrollBottomBtn = el('chatScrollBottomBtn');
  const fsBtn = el('chatFullscreenBtn');
  const fsBackBtn = el('chatExitFullscreenBtn');
  const fsCloseIconBtn = el('chatFsCloseIconBtn');
  const imgBtn = el('chatImageBtn');
  const imgInput = el('chatImageInput');
  const imgCancelBtn = el('chatImageCancelBtn');
  const imgRetryBtn = el('chatImageRetryBtn');
  const lb = el('chatLightbox');
  const lbClose = el('chatLightboxCloseBtn');

  if (signInBtn) signInBtn.addEventListener('click', handleSignInClick);
  if (signOutBtn) signOutBtn.addEventListener('click', handleSignOutClick);
  if (unauthSignOutBtn) unauthSignOutBtn.addEventListener('click', handleSignOutClick);
  if (errorSignOutBtn) errorSignOutBtn.addEventListener('click', handleSignOutClick);
  if (retryBtn) retryBtn.addEventListener('click', handleRetryConnection);
  if (loadingRetryBtn) loadingRetryBtn.addEventListener('click', handleRetryConnection);
  if (unauthRetryBtn) unauthRetryBtn.addEventListener('click', handleRetryConnection);
  if (createBtn) createBtn.addEventListener('click', handleCreateRoom);
  if (inviteForm) inviteForm.addEventListener('submit', handleSaveInvite);
  if (copyLinkBtn) copyLinkBtn.addEventListener('click', handleCopyInviteLink);
  if (resetPartnerBtn) resetPartnerBtn.addEventListener('click', handleResetPartner);
  if (acceptBtn) acceptBtn.addEventListener('click', handleClaimPartner);
  if (notifyBtn) notifyBtn.addEventListener('click', handleEnableNotifications);
  if (composerForm) composerForm.addEventListener('submit', handleSendMessage);

  if (fsBtn) fsBtn.addEventListener('click', () => setChatFullscreen(true));
  if (fsBackBtn) fsBackBtn.addEventListener('click', () => setChatFullscreen(false));
  if (fsCloseIconBtn) fsCloseIconBtn.addEventListener('click', () => setChatFullscreen(false));

  if (imgBtn && imgInput) {
    imgBtn.addEventListener('click', () => imgInput.click());
    imgInput.addEventListener('change', handleImagePicked);
  }
  if (imgCancelBtn) imgCancelBtn.addEventListener('click', clearPendingImage);
  if (imgRetryBtn) {
    imgRetryBtn.addEventListener('click', () => {
      if (composerForm) composerForm.requestSubmit();
    });
  }
  if (lbClose) lbClose.addEventListener('click', closeLightbox);
  if (lb) {
    lb.addEventListener('click', (e) => {
      if (e.target === lb) closeLightbox();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (lb && !lb.classList.contains('hidden')) {
        closeLightbox();
      } else if (isChatFullscreen) {
        setChatFullscreen(false);
      }
    }
  });

  if (msgInput) {
    msgInput.addEventListener('input', () => {
      autoSizeTextarea();
      updateCharCount();
    });
    msgInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 720) {
        e.preventDefault();
        if (composerForm) composerForm.requestSubmit();
      }
    });
  }

  if (emojiToggle && emojiPanel) {
    emojiToggle.addEventListener('click', () => {
      const opening = emojiPanel.classList.contains('hidden');
      emojiPanel.classList.toggle('hidden', !opening);
      emojiToggle.setAttribute('aria-expanded', String(opening));
    });
  }

  if (scroller && scrollBottomBtn) {
    scroller.addEventListener('scroll', () => {
      scrollBottomBtn.classList.toggle('hidden', isNearBottom(scroller));
    });
    scrollBottomBtn.addEventListener('click', () => scrollMessagesToBottom(true));
  }

  window.addEventListener('online', () => {
    if (currentChatState === ChatState.CONNECTION_ERROR || currentChatState === ChatState.ROOM_ERROR) {
      handleRetryConnection();
    } else if (currentChatState === ChatState.READY && currentUser && currentRoom) {
      showChatNotice('عاد الاتصال بالإنترنت ✓', 'success');
      markPendingReceipts();
    }
  });

  window.addEventListener('offline', () => {
    if (
      currentChatState === ChatState.CHECKING
      || currentChatState === ChatState.AUTHENTICATED
      || currentChatState === ChatState.LOADING_ROOM
    ) {
      showErrorPanel(ChatState.CONNECTION_ERROR, {
        icon: '📡',
        title: 'انقطع الاتصال بالإنترنت',
        desc: 'لا يمكن إكمال التحقق أو فتح المحادثة بدون إنترنت. سيعود التحقق تلقائياً فور عودة الاتصال.',
        code: 'OFFLINE',
        showSignOut: Boolean(currentUser),
      });
    } else if (currentChatState === ChatState.READY) {
      showChatNotice('أنتِ الآن بدون إنترنت — ستُرسل الرسائل فور عودة الاتصال.', 'error');
    }
  });

  window.addEventListener('asinat:viewchange', (e) => {
    const view = e.detail && e.detail.view;
    if (view === 'chat') {
      clearUnread();
      markPendingReceipts();
      requestAnimationFrame(() => scrollMessagesToBottom(false));
      if (currentChatState === ChatState.CONNECTION_ERROR && navigator.onLine !== false) {
        handleRetryConnection();
      }
    } else if (isChatFullscreen) {
      setChatFullscreen(false);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isChatViewActive()) {
      clearUnread();
      markPendingReceipts();
    }
  });
}

async function startFirebaseAuthFlow() {
  showLoadingState(
    ChatState.CHECKING,
    'جارٍ التحقق من حسابج…',
    'لحظات قليلة حتى نتأكد من حالة الدخول وربط الغرفة الخاصة.'
  );

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    showErrorPanel(ChatState.CONNECTION_ERROR, {
      icon: '📡',
      title: 'لا يوجد اتصال بالإنترنت',
      desc: 'يتعذّر التحقق من الحساب أو فتح غرفة المحادثة بدون اتصال بالإنترنت.',
      code: 'OFFLINE',
      showSignOut: false,
    });
    return;
  }

  try {
    fb = await initFirebaseClient();
  } catch (err) {
    const info = describeErrorForPanel(err, 'init');
    showErrorPanel(info.state, info);
    return;
  }

  if (authUnsub) {
    authUnsub();
    authUnsub = null;
  }
  hasReceivedAuthEvent = false;

  // Guard against onAuthStateChanged stalling silently (e.g. blocked storage / WebView / slow network)
  authTimeoutTimer = setTimeout(() => {
    if (!hasReceivedAuthEvent) {
      showErrorPanel(ChatState.CONNECTION_ERROR, {
        icon: '⏱️',
        title: 'انتهت مهلة التحقق من الحساب',
        desc: 'لم تستجب خدمة تسجيل الدخول في الوقت المتوقع. تحققي من الإنترنت أو إعدادات المتصفح ثم اضغطي إعادة المحاولة.',
        code: 'AUTH_TIMEOUT',
        showSignOut: false,
      });
    }
  }, AUTH_INIT_TIMEOUT_MS);

  try {
    authUnsub = await subscribeAuth(
      (user) => handleAuthChange(user),
      (authErr) => {
        hasReceivedAuthEvent = true;
        const info = describeErrorForPanel(authErr, 'auth');
        if (info.state === ChatState.UNAUTHENTICATED) {
          showSignedOutState('تعذّر استعادة الجلسة السابقة. يرجى تسجيل الدخول بحساب Google.');
        } else {
          showErrorPanel(info.state, info);
        }
      }
    );
  } catch (err) {
    const info = describeErrorForPanel(err, 'auth');
    showErrorPanel(info.state, info);
  }
}

async function initChatModule() {
  buildEmojiPicker();
  syncNotifyButton();
  wireEvents();
  await startFirebaseAuthFlow();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initChatModule);
} else {
  initChatModule();
}
