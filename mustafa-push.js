// Shared Daily Midnight Web Push Client (Mustafa & Asinat)
// - Each signed-in person controls notifications independently for their OWN device
// - Mustafa automatically syncs Asinat's authorized email/UID from /conversations/main
// - Authenticates every request with a verified Firebase ID token
// - Zero hardcoded secrets, zero dummy/test messages, zero unsafe HTML sinks

import { initFirebaseClient, subscribeAuth, ensureFreshToken } from './firebase-chat-core.js';

const OWNER_EMAIL = 'kkoh2009h@gmail.com';
const API_BASE = (() => {
  const custom = typeof window !== 'undefined' && typeof window.ASINAT_PUSH_API_URL === 'string'
    ? window.ASINAT_PUSH_API_URL.trim().replace(/\/+$/, '')
    : '';
  return custom;
})();

let currentUser = null;
let currentEndpoint = '';
let lastStatus = null;
let busy = false;
let partnerSyncedForUid = '';

function el(id) {
  return document.getElementById(id);
}

function apiUrl(route) {
  return `${API_BASE}${route}`;
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function isOwnerUser(user) {
  return Boolean(
    user
    && user.emailVerified === true
    && typeof user.email === 'string'
    && user.email.trim().toLowerCase() === OWNER_EMAIL,
  );
}

function getDeviceLabel(role) {
  const ua = (navigator.userAgent || '').toLowerCase();
  const who = role === 'partner' ? 'أسينات' : 'مصطفى';
  if (/iphone/.test(ua)) return `iPhone — ${who}`;
  if (/ipad/.test(ua)) return `iPad — ${who}`;
  if (/android/.test(ua)) return `Android — ${who}`;
  return `متصفح — ${who}`;
}

function setStatusMessage(text, tone = 'neutral') {
  const statusEl = el('mustafaPushStatusText');
  if (!statusEl) return;
  statusEl.textContent = text;
  statusEl.dataset.tone = tone;
}

function showToast(msg) {
  const toast = el('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3200);
}

async function readLocalSubscriptionEndpoint() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return '';
  try {
    const reg = await navigator.serviceWorker.getRegistration('./');
    if (!reg) return '';
    const sub = await reg.pushManager.getSubscription();
    return sub?.endpoint || '';
  } catch (_e) {
    return '';
  }
}

async function authedFetch(route, options = {}) {
  if (!currentUser) throw new Error('يجب تسجيل الدخول أولاً.');
  const token = await ensureFreshToken(currentUser);
  const res = await fetch(apiUrl(route), {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  let body = null;
  try {
    body = await res.json();
  } catch (_e) {
    body = null;
  }
  if (!res.ok) {
    const err = new Error(body?.message || `HTTP ${res.status}`);
    err.code = body?.error || `HTTP_${res.status}`;
    err.status = res.status;
    throw err;
  }
  return body;
}

function renderStatus(data) {
  lastStatus = data;
  const sw = el('mustafaDailyPushSwitch');
  const sendBtn = el('mustafaPushSendNowBtn');
  const unsubBtn = el('mustafaPushUnsubBtn');
  const metaEl = el('mustafaPushMetaText');

  const enabled = Boolean(data?.enabled);
  const configured = Boolean(data?.configured);
  const subscribedHere = Boolean(data?.deviceSubscribed);
  const who = data?.displayName || (isOwnerUser(currentUser) ? 'مصطفى' : 'أسينات');

  if (sw) {
    sw.setAttribute('aria-checked', enabled && subscribedHere ? 'true' : 'false');
    sw.classList.toggle('active', enabled && subscribedHere);
    sw.disabled = busy;
  }

  if (sendBtn) {
    sendBtn.classList.toggle('hidden', !configured || !subscribedHere);
    sendBtn.disabled = busy || !data?.eligible;
  }

  if (unsubBtn) {
    unsubBtn.classList.toggle('hidden', !subscribedHere);
    unsubBtn.disabled = busy;
  }

  if (!configured) {
    setStatusMessage('الخادم يحتاج إعداد مفاتيح VAPID (VAPID_PUBLIC_KEY و VAPID_PRIVATE_KEY) في لوحة الإعدادات حتى يبدأ الإرسال الفعلي.', 'warn');
  } else if (subscribedHere && enabled) {
    setStatusMessage(`مفعّل على جهاز ${who} — يصل يومياً الساعة 12:00 منتصف الليل بتوقيت العراق حتى لو الموقع مغلق.`, 'ok');
  } else if (subscribedHere && !enabled) {
    setStatusMessage(`الإشعار اليومي معطّل حالياً على جهاز ${who}. لن يصل أي إشعار لهذا الجهاز حتى تفعيله.`, 'neutral');
  } else {
    setStatusMessage(`فعّل المفتاح لتسجيل جهاز ${who} واستلام إشعار منتصف الليل يومياً.`, 'neutral');
  }

  if (metaEl) {
    const parts = [];
    if (typeof data?.currentDays === 'number' && data?.eligible) {
      parts.push(`العدّاد اليوم (بغداد): ${data.currentDays} يوم`);
    }
    if (data?.lastSentDateKey) {
      parts.push(`آخر إرسال لهذا الجهاز: ${data.lastSentDateKey}`);
    }
    if (data?.summary) {
      parts.push(`مصطفى: ${data.summary.ownerActive}/${data.summary.ownerTotal} مفعّل`);
      parts.push(`أسينات: ${data.summary.partnerActive}/${data.summary.partnerTotal} مفعّل`);
      if (!data.summary.partnerConfigured) {
        parts.push('بريد أسينات غير مربوط بعد في رسائلنا');
      }
    }
    if (data?.lastError) {
      parts.push(`ملاحظة آخر محاولة: ${data.lastError}`);
    }
    metaEl.textContent = parts.join(' • ');
    metaEl.classList.toggle('hidden', parts.length === 0);
  }
}

async function syncPartnerEmailIfOwner() {
  if (!isOwnerUser(currentUser) || partnerSyncedForUid === currentUser.uid) return;
  try {
    const { db } = await initFirebaseClient();
    const { doc, getDoc } = await import('https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js');
    const snap = await getDoc(doc(db, 'conversations', 'main'));
    if (!snap.exists()) return;
    const room = snap.data() || {};
    const partnerEmail = typeof room.partnerEmail === 'string' ? room.partnerEmail.trim().toLowerCase() : '';
    const partnerUid = typeof room.partnerUid === 'string' ? room.partnerUid.trim() : '';
    if (!partnerEmail && !partnerUid) return;
    partnerSyncedForUid = currentUser.uid;
    await authedFetch('/api/push/sync-partner', {
      method: 'POST',
      body: JSON.stringify({ partnerEmail, partnerUid }),
    }).catch(() => {
      partnerSyncedForUid = '';
    });
  } catch (_e) {
    // Non-fatal: partner can also be set via PARTNER_EMAIL env var
  }
}

async function refreshStatus() {
  if (!currentUser) return;
  const row = el('mustafaDailyPushRow');
  const sw = el('mustafaDailyPushSwitch');
  try {
    currentEndpoint = await readLocalSubscriptionEndpoint();
    if (isOwnerUser(currentUser)) {
      await syncPartnerEmailIfOwner();
    }
    const qs = currentEndpoint ? `?endpoint=${encodeURIComponent(currentEndpoint)}` : '';
    const data = await authedFetch(`/api/push/status${qs}`, { method: 'GET' });
    if (row) row.classList.remove('hidden');
    renderStatus(data);
  } catch (err) {
    if (err?.status === 403 && !isOwnerUser(currentUser)) {
      // Hide cleanly for unrelated third-party accounts
      if (row) row.classList.add('hidden');
      return;
    }
    if (row) row.classList.remove('hidden');
    if (sw) sw.disabled = false;
    setStatusMessage(err?.message || 'تعذر الاتصال بخادم الإشعارات حالياً.', 'warn');
  }
}

async function getPushRegistration() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    throw new Error('هذا المتصفح لا يدعم إشعارات Push بالخلفية. على iPhone ثبّت التطبيق على الشاشة الرئيسية أولاً.');
  }
  const existing = await navigator.serviceWorker.getRegistration('./');
  if (existing) {
    return navigator.serviceWorker.ready;
  }
  await navigator.serviceWorker.register('./sw.js', { scope: './' });
  return navigator.serviceWorker.ready;
}

async function handleToggle() {
  if (busy || !currentUser) return;
  const sw = el('mustafaDailyPushSwitch');
  const isCurrentlyOn = Boolean(lastStatus?.enabled && lastStatus?.deviceSubscribed);
  const nextEnabled = !isCurrentlyOn;

  busy = true;
  if (sw) sw.disabled = true;

  try {
    currentEndpoint = await readLocalSubscriptionEndpoint();

    if (!nextEnabled) {
      const updated = await authedFetch('/api/push/toggle', {
        method: 'POST',
        body: JSON.stringify({ enabled: false, endpoint: currentEndpoint }),
      });
      renderStatus(updated);
      showToast('تم إيقاف الإشعار اليومي على هذا الجهاز');
      return;
    }

    // If this device is already registered on the server, just flip enabled=true
    if (lastStatus?.deviceSubscribed && currentEndpoint) {
      const updated = await authedFetch('/api/push/toggle', {
        method: 'POST',
        body: JSON.stringify({ enabled: true, endpoint: currentEndpoint }),
      });
      renderStatus(updated);
      showToast('تم إعادة تفعيل الإشعار اليومي على هذا الجهاز ❤️');
      return;
    }

    if (!lastStatus?.configured || !lastStatus?.publicKey) {
      const cfgRes = await fetch(apiUrl('/api/push/config'), { cache: 'no-store' });
      const cfg = await cfgRes.json().catch(() => null);
      if (!cfg?.configured || !cfg?.publicKey) {
        setStatusMessage('لا يمكن تفعيل Push قبل ضبط مفاتيح VAPID على الخادم (Settings > Secrets).', 'warn');
        showToast('مفاتيح VAPID غير مضبوطة على الخادم بعد');
        return;
      }
      lastStatus = { ...(lastStatus || {}), configured: true, publicKey: cfg.publicKey };
    }

    const reg = await getPushRegistration();
    let permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }
    if (permission !== 'granted') {
      setStatusMessage('تم رفض إذن الإشعارات بالمتصفح. اسمح بالإشعارات من إعدادات الموقع في هاتفك ثم أعد المحاولة.', 'warn');
      return;
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(lastStatus.publicKey),
      });
    }
    currentEndpoint = sub.endpoint;

    const updated = await authedFetch('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({
        subscription: sub.toJSON(),
        deviceLabel: getDeviceLabel(lastStatus?.role || (isOwnerUser(currentUser) ? 'owner' : 'partner')),
      }),
    });
    renderStatus(updated);
    showToast('تم تفعيل الإشعار اليومي على هذا الجهاز ❤️');
  } catch (err) {
    setStatusMessage(err?.message || 'تعذر تفعيل الإشعارات حالياً.', 'warn');
    showToast(err?.message || 'تعذر تفعيل الإشعارات');
  } finally {
    busy = false;
    if (sw) sw.disabled = false;
  }
}

async function handleSendNow() {
  if (busy || !currentUser) return;
  busy = true;
  const sendBtn = el('mustafaPushSendNowBtn');
  if (sendBtn) sendBtn.disabled = true;

  try {
    setStatusMessage('جارٍ إرسال إشعار اليوم الحقيقي إلى جهازك…', 'neutral');
    const result = await authedFetch('/api/push/send-now', { method: 'POST', body: '{}' });
    showToast(`تم إرسال إشعار اليوم (${result.days} يوم) إلى جهازك`);
    await refreshStatus();
  } catch (err) {
    setStatusMessage(err?.message || 'تعذر إرسال الإشعار الآن.', 'warn');
    showToast(err?.message || 'فشل إرسال الإشعار');
  } finally {
    busy = false;
    if (sendBtn) sendBtn.disabled = false;
  }
}

async function handleUnsubscribeDevice() {
  if (busy || !currentUser) return;
  busy = true;
  const unsubBtn = el('mustafaPushUnsubBtn');
  if (unsubBtn) unsubBtn.disabled = true;

  try {
    let endpoint = currentEndpoint || await readLocalSubscriptionEndpoint();
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('./');
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        endpoint = sub.endpoint;
        await sub.unsubscribe().catch(() => {});
      }
    }
    const updated = await authedFetch('/api/push/unsubscribe', {
      method: 'POST',
      body: JSON.stringify({ endpoint }),
    });
    currentEndpoint = '';
    renderStatus(updated);
    showToast('تم إزالة هذا الجهاز من قائمة الإشعارات');
  } catch (err) {
    setStatusMessage(err?.message || 'تعذر إزالة الجهاز.', 'warn');
  } finally {
    busy = false;
    if (unsubBtn) unsubBtn.disabled = false;
  }
}

function bindControls() {
  const sw = el('mustafaDailyPushSwitch');
  const sendBtn = el('mustafaPushSendNowBtn');
  const unsubBtn = el('mustafaPushUnsubBtn');

  if (sw) sw.addEventListener('click', handleToggle);
  if (sendBtn) sendBtn.addEventListener('click', handleSendNow);
  if (unsubBtn) unsubBtn.addEventListener('click', handleUnsubscribeDevice);
}

function initSharedDailyPush() {
  const row = el('mustafaDailyPushRow');
  const signedOutHint = el('dailyPushSignedOutRow');
  if (!row) return;
  bindControls();

  subscribeAuth((user) => {
    currentUser = user;
    if (!user) {
      row.classList.add('hidden');
      if (signedOutHint) signedOutHint.classList.remove('hidden');
      lastStatus = null;
      partnerSyncedForUid = '';
      return;
    }
    if (signedOutHint) signedOutHint.classList.add('hidden');
    refreshStatus();
  }, () => {
    row.classList.add('hidden');
    if (signedOutHint) signedOutHint.classList.remove('hidden');
  }).catch(() => {
    row.classList.add('hidden');
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSharedDailyPush);
} else {
  initSharedDailyPush();
}
