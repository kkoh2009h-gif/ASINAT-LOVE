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
  signInWithGoogle,
  logOut,
  subscribeAuth,
  handleFirestoreError,
  OperationType,
} from './firebase-chat-core.js';

const CONV_ID = 'main';
const CONV_PATH = `conversations/${CONV_ID}`;
const MSGS_PATH = `conversations/${CONV_ID}/messages`;
const OWNER_EMAIL = 'kkoh2009h@gmail.com';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MAX_MSG_LEN = 2000;
const MSG_FETCH_LIMIT = 150;
const BAGHDAD_TZ = 'Asia/Baghdad';

const EMOJI_PALETTE = [
  '❤️', '💗', '💖', '💕', '🥰', '😍', '😘', '🥺',
  '😊', '☺️', '🌹', '🌸', '✨', '🌙', '⭐', '🤍',
  '🫶', '🤗', '🥹', '😭', '😂', '🙏', '💐', '🎵',
];

let fb = null;
let currentUser = null;
let roomUnsub = null;
let msgsUnsub = null;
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
// NOTE: Cloud Storage for Firebase requires manual activation on the Blaze plan + deploying storage.rules.
// Keep STORAGE_ENABLED = false until the bucket is created in Firebase Console.
const STORAGE_ENABLED = false;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_RAW_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB raw input cap before compression
const MAX_UPLOAD_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB compressed limit matching storage.rules
const MAX_IMAGE_DIM = 1280;

let isChatFullscreen = false;
let pendingImage = null; // { blob, previewUrl, fileName, width, height, mime, size }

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

function cleanupRoomListener() {
  if (roomUnsub) {
    roomUnsub();
    roomUnsub = null;
  }
}

function cleanupMsgsListener() {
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
  const snippet = String(msg.text || '').slice(0, 90);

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

    if (msg.imageUrl && typeof msg.imageUrl === 'string' && /^https:\/\//i.test(msg.imageUrl)) {
      const imgBtn = document.createElement('button');
      imgBtn.type = 'button';
      imgBtn.className = 'chat-bubble-img-btn';
      imgBtn.setAttribute('aria-label', 'فتح الصورة بالحجم الكامل');
      const img = document.createElement('img');
      img.className = 'chat-bubble-img';
      img.src = msg.imageUrl;
      img.alt = msg.text ? String(msg.text).slice(0, 80) : 'صورة خاصة في المحادثة';
      img.loading = 'lazy';
      imgBtn.appendChild(img);
      imgBtn.addEventListener('click', () => openLightbox(msg.imageUrl, img.alt));
      bubble.appendChild(imgBtn);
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

  msgsUnsub = onSnapshot(
    q,
    (snapshot) => {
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
      cleanupMsgsListener();
      showChatNotice('تعذّر جلب الرسائل الفورية حالياً. تحقق من اتصال الإنترنت وأعد فتح القسم.', 'error');
      try {
        handleFirestoreError(error, OperationType.LIST, MSGS_PATH);
      } catch (_logged) {}
    }
  );
}

async function handleSendMessage(e) {
  e.preventDefault();
  if (!fb || !currentUser || !currentRoom) return;

  // Handle selected image honestly before attempting upload
  if (pendingImage) {
    if (!STORAGE_ENABLED) {
      const retryBtn = el('chatImageRetryBtn');
      if (retryBtn) retryBtn.hidden = false;
      showChatNotice(
        'رفع الصور الخاصة متوقف حالياً لأن Firebase Storage يحتاج تفعيلاً يدوياً على خطة Blaze ونشر ملف storage.rules من Firebase Console. يمكنك إلغاء الصورة ومواصلة إرسال الرسائل النصية بأمان.',
        'error'
      );
      return;
    }
  }

  const input = el('chatMsgInput');
  const sendBtn = el('chatSendBtn');
  if (!input) return;

  const rawText = input.value.replace(/\r\n/g, '\n').trim();
  if (!rawText) return;
  const text = rawText.slice(0, MAX_MSG_LEN);

  const isOwner = currentRoom.ownerUid === currentUser.uid;
  const isPartner = Boolean(currentRoom.partnerUid && currentRoom.partnerUid === currentUser.uid);
  if (!isOwner && !isPartner) {
    showChatNotice('ليس لديك صلاحية إرسال رسائل في هذه الغرفة.', 'error');
    return;
  }

  const senderRole = isOwner ? 'owner' : 'partner';
  const senderName = (isOwner ? currentRoom.ownerName : currentRoom.partnerName)
    || (isOwner ? 'مصطفى' : 'أسينات');

  if (sendBtn) sendBtn.disabled = true;
  showChatNotice('');

  try {
    const msgsRef = collection(fb.db, 'conversations', CONV_ID, 'messages');
    await addDoc(msgsRef, {
      convId: CONV_ID,
      senderUid: currentUser.uid,
      senderRole,
      senderName: String(senderName).trim().slice(0, 60) || (isOwner ? 'مصطفى' : 'أسينات'),
      text,
      status: 'sent',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    input.value = '';
    autoSizeTextarea();
    updateCharCount();
    closeEmojiPanel();
    requestAnimationFrame(() => scrollMessagesToBottom(true));
  } catch (error) {
    showChatNotice('تعذّر إرسال الرسالة حالياً. تحقق من الاتصال وحاول مجدداً.', 'error');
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
  try {
    await deleteDoc(doc(fb.db, 'conversations', CONV_ID, 'messages', msgId));
  } catch (error) {
    showChatNotice('تعذّر حذف الرسالة.', 'error');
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
    setOnlyPanel('chatUnauthorizedPanel');
    const msgEl = el('chatUnauthEmail');
    if (msgEl) msgEl.textContent = user.email || '';
    return;
  }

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

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        URL.revokeObjectURL(objectUrl);
        let { naturalWidth: w, naturalHeight: h } = img;
        if (!w || !h) {
          reject(new Error('invalid_image'));
          return;
        }
        const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const outMime = file.type === 'image/png' ? 'image/webp' : (file.type === 'image/webp' ? 'image/webp' : 'image/jpeg');
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('encode_failed'));
              return;
            }
            if (blob.size > MAX_UPLOAD_IMAGE_BYTES) {
              canvas.toBlob(
                (blobLow) => {
                  if (!blobLow || blobLow.size > MAX_UPLOAD_IMAGE_BYTES) {
                    reject(new Error('too_large'));
                    return;
                  }
                  resolve({ blob: blobLow, width: targetW, height: targetH, mime: 'image/jpeg' });
                },
                'image/jpeg',
                0.68
              );
              return;
            }
            resolve({ blob, width: targetW, height: targetH, mime: blob.type || outMime });
          },
          outMime,
          0.82
        );
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('decode_failed'));
    };
    img.src = objectUrl;
  });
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
    const compressed = await compressImageFile(file);
    const previewUrl = URL.createObjectURL(compressed.blob);
    pendingImage = {
      blob: compressed.blob,
      previewUrl,
      fileName: file.name || 'photo',
      width: compressed.width,
      height: compressed.height,
      mime: compressed.mime,
      size: compressed.blob.size,
    };

    const bar = el('chatImagePreviewBar');
    const thumb = el('chatImagePreviewThumb');
    const nameEl = el('chatImagePreviewName');
    const infoEl = el('chatImagePreviewInfo');
    if (thumb) thumb.src = previewUrl;
    if (nameEl) nameEl.textContent = pendingImage.fileName.slice(0, 40);
    if (infoEl) {
      infoEl.textContent = `${compressed.width}×${compressed.height} · ${formatBytes(compressed.blob.size)}${STORAGE_ENABLED ? '' : ' · معاينة فقط (يتطلب تفعيل Storage)'}`;
    }
    if (bar) bar.classList.remove('hidden');
  } catch (err) {
    const msg = err && err.message === 'too_large'
      ? 'بقيت الصورة أكبر من 2 ميجابايت بعد الضغط. اختاري صورة أصغر.'
      : 'تعذّر قراءة الصورة المختارة. تأكدي أنها صورة سليمة بصيغة JPG أو PNG أو WEBP.';
    showChatNotice(msg, 'error');
  }
}

function openLightbox(url, altText) {
  const box = el('chatLightbox');
  const img = el('chatLightboxImg');
  if (!box || !img || !/^https:\/\//i.test(url)) return;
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

function attachRoomListener(user) {
  cleanupRoomListener();
  const roomRef = doc(fb.db, 'conversations', CONV_ID);

  roomUnsub = onSnapshot(
    roomRef,
    (snap) => {
      if (!snap.exists()) {
        cleanupMsgsListener();
        currentRoom = null;
        if (isVerifiedOwner(user)) {
          setOnlyPanel('chatOwnerCreatePanel');
        } else {
          setOnlyPanel('chatUnauthorizedPanel');
        }
        return;
      }
      renderRoomState(snap.data(), user);
    },
    (error) => {
      cleanupRoomListener();
      cleanupMsgsListener();
      currentRoom = null;
      const code = error && error.code ? error.code : '';
      if (code === 'permission-denied') {
        setOnlyPanel('chatUnauthorizedPanel');
        const msgEl = el('chatUnauthEmail');
        if (msgEl) msgEl.textContent = user.email || '';
      } else {
        showChatNotice('تعذّر تحديث حالة الغرفة حالياً. تأكد من الاتصال بالإنترنت وحاول مجدداً.', 'error');
      }
      try {
        handleFirestoreError(error, OperationType.GET, CONV_PATH);
      } catch (_logged) {}
    }
  );
}

async function handleAuthChange(user) {
  currentUser = user || null;
  currentRoom = null;
  ownerDetailsInitialized = false;
  cleanupRoomListener();
  cleanupMsgsListener();
  clearUnread();
  showChatNotice('');
  renderSignedInIdentity(currentUser);

  if (!currentUser) {
    setOnlyPanel('chatSignedOutPanel');
    return;
  }

  if (currentUser.emailVerified !== true) {
    setOnlyPanel('chatUnauthorizedPanel');
    showChatNotice('يجب استخدام حساب Google ببريد إلكتروني موثّق للدخول إلى الغرفة الخاصة.', 'error');
    return;
  }

  setOnlyPanel('chatLoadingPanel');
  const roomRef = doc(fb.db, 'conversations', CONV_ID);

  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) {
      if (isVerifiedOwner(currentUser)) {
        setOnlyPanel('chatOwnerCreatePanel');
      } else {
        setOnlyPanel('chatUnauthorizedPanel');
        const msgEl = el('chatUnauthEmail');
        if (msgEl) msgEl.textContent = currentUser.email || '';
      }
      return;
    }
    renderRoomState(snap.data(), currentUser);
    attachRoomListener(currentUser);
  } catch (error) {
    const code = error && error.code ? error.code : '';
    if (code === 'permission-denied') {
      setOnlyPanel('chatUnauthorizedPanel');
      const msgEl = el('chatUnauthEmail');
      if (msgEl) msgEl.textContent = currentUser.email || '';
    } else {
      setOnlyPanel('chatSignedOutPanel');
      showChatNotice('تعذّر الاتصال بقاعدة البيانات حالياً. تأكد من الإنترنت وأعد المحاولة.', 'error');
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
    await setDoc(roomRef, {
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
    });
    showChatNotice('تم إنشاء غرفة «رسائلنا ❤️» الخاصة بنجاح! أضف الآن بريد أسينات في Google لدعوتها.', 'success');
    attachRoomListener(currentUser);
  } catch (error) {
    showChatNotice('تعذّر إنشاء الغرفة الخاصة. تأكد من صلاحيات الحساب وحاول مجدداً.', 'error');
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
    await updateDoc(roomRef, {
      title: titleVal,
      ownerName: ownerNameVal,
      partnerName: partnerNameVal,
      partnerEmail: emailVal,
      partnerUid: nextPartnerUid,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    showChatNotice(
      emailChanged
        ? (emailVal
            ? `تم حفظ الدعوة للبريد (${emailVal}) بنجاح! انسخ رابط الدعوة وأرسله لأسينات.`
            : 'تمت إزالة بريد الدعوة وإغلاق مقعد الشريك.')
        : 'تم حفظ إعدادات الغرفة بنجاح.',
      'success'
    );
  } catch (error) {
    showChatNotice('تعذّر حفظ الدعوة حالياً. تحقق من البريد المدخل واتصالك بالإنترنت.', 'error');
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
    await updateDoc(roomRef, {
      partnerEmail: '',
      partnerUid: '',
      status: 'waiting_partner',
      updatedAt: serverTimestamp(),
    });
    const emailInput = el('chatPartnerEmailInput');
    if (emailInput) emailInput.value = '';
    showChatNotice('تم إلغاء ربط الحساب السابق فوراً. لا يمكنه قراءة الغرفة أو الدخول إليها بعد الآن.', 'success');
  } catch (error) {
    showChatNotice('تعذّر إلغاء الربط حالياً.', 'error');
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
    await updateDoc(roomRef, {
      partnerUid: currentUser.uid,
      status: 'active',
      updatedAt: serverTimestamp(),
    });
    showChatNotice('أهلاً بيج! تم ربط حسابج بالغرفة الخاصة بنجاح ❤️', 'success');
  } catch (error) {
    showChatNotice('تعذّر قبول الدعوة. تأكدي إنج مسجلة الدخول بنفس البريد الذي أضافه مصطفى.', 'error');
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
  cleanupRoomListener();
  cleanupMsgsListener();
  currentRoom = null;
  clearUnread();
  showChatNotice('');
  try {
    await logOut();
  } catch (_e) {
    showChatNotice('تعذّر تسجيل الخروج حالياً.', 'error');
  }
}

function wireEvents() {
  const signInBtn = el('chatGoogleSignInBtn');
  const signOutBtn = el('chatSignOutBtn');
  const unauthSignOutBtn = el('chatUnauthSignOutBtn');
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

  window.addEventListener('asinat:viewchange', (e) => {
    const view = e.detail && e.detail.view;
    if (view === 'chat') {
      clearUnread();
      markPendingReceipts();
      requestAnimationFrame(() => scrollMessagesToBottom(false));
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

async function initChatModule() {
  buildEmojiPicker();
  syncNotifyButton();
  wireEvents();
  setOnlyPanel('chatLoadingPanel');

  try {
    fb = await initFirebaseClient();
    await subscribeAuth(handleAuthChange);
  } catch (_err) {
    setOnlyPanel('chatSignedOutPanel');
    showChatNotice('تعذّر تهيئة Firebase حالياً. تأكد من وجود firebase-applet-config.json والاتصال بالإنترنت.', 'error');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initChatModule);
} else {
  initChatModule();
}
