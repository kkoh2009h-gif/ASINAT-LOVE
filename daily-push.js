// Shared Mustafa + Asinat Daily Web Push engine & Asia/Baghdad midnight scheduler
// - Zero hardcoded private keys (VAPID keys loaded strictly from process.env)
// - Verifies Firebase ID tokens via Google's public X.509 certificates (no IAM needed)
// - Authorizes ONLY Mustafa (verified owner email) and Asinat (verified partner email/UID
//   synced by Mustafa from /conversations/main or set via optional PARTNER_EMAIL env var)
// - Independent per-device enable/disable toggle and per-device daily deduplication
// - Validates push endpoints against real Web Push provider hosts (SSRF-safe)
// - Computes live days since 2026-12-10 in Asia/Baghdad (UTC+3)

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { sendNotification, setVapidDetails } from 'web-push';

export const BAGHDAD_TZ = 'Asia/Baghdad';
export const START_DATE = { year: 2026, month: 12, day: 10 }; // 2026-12-10 00:00 Asia/Baghdad
const MS_PER_DAY = 86400000;
const MAX_SUBSCRIPTIONS_PER_ROLE = 5;
const GOOGLE_CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const DEFAULT_OWNER_EMAIL = 'kkoh2009h@gmail.com';
const DEFAULT_PROJECT_ID = 'weighty-elixir-qdtd0';

const ALLOWED_PUSH_HOST_PATTERNS = [
  /^fcm\.googleapis\.com$/i,
  /^android\.googleapis\.com$/i,
  /^updates\.push\.services\.mozilla\.com$/i,
  /^push\.services\.mozilla\.com$/i,
  /^web\.push\.apple\.com$/i,
  /^[a-z0-9-]+\.push\.apple\.com$/i,
  /^[a-z0-9-]+\.notify\.windows\.com$/i,
];

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const baghdadPartsFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: BAGHDAD_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

let cachedCerts = null;
let cachedCertsExpiresAt = 0;
let configuredVapidSignature = '';
let schedulerTimer = null;
let safetyInterval = null;
let dispatchInFlight = false;

function readFirebaseProjectId(baseDir) {
  if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_PROJECT_ID.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  try {
    const raw = fs.readFileSync(path.join(baseDir, 'firebase-applet-config.json'), 'utf8');
    const cfg = JSON.parse(raw);
    if (cfg && typeof cfg.projectId === 'string' && cfg.projectId.trim()) {
      return cfg.projectId.trim();
    }
  } catch (_e) {
    // Fallback below
  }
  return DEFAULT_PROJECT_ID;
}

export function getOwnerEmail() {
  return (process.env.OWNER_EMAIL || DEFAULT_OWNER_EMAIL).trim().toLowerCase();
}

export function getEnvPartnerEmail() {
  const raw = (process.env.PARTNER_EMAIL || '').trim().toLowerCase();
  return EMAIL_RE.test(raw) ? raw : '';
}

export function getVapidConfig() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || `mailto:${getOwnerEmail()}`).trim();
  const configured = Boolean(publicKey && privateKey && subject);
  return { configured, publicKey, privateKey, subject };
}

function ensureWebPushConfigured() {
  const cfg = getVapidConfig();
  if (!cfg.configured) return { ok: false, error: 'MISSING_VAPID_KEYS' };
  const sig = `${cfg.subject}|${cfg.publicKey}|${cfg.privateKey}`;
  if (configuredVapidSignature !== sig) {
    setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
    configuredVapidSignature = sig;
  }
  return { ok: true, publicKey: cfg.publicKey };
}

export function getBaghdadParts(date = new Date()) {
  const parts = baghdadPartsFmt.formatToParts(date);
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

export function formatDateKey(parts) {
  const y = String(parts.year).padStart(4, '0');
  const m = String(parts.month).padStart(2, '0');
  const d = String(parts.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeDailyInfo(nowDate = new Date()) {
  const now = getBaghdadParts(nowDate);
  const startUtc = Date.UTC(START_DATE.year, START_DATE.month - 1, START_DATE.day);
  const nowUtc = Date.UTC(now.year, now.month - 1, now.day);
  const days = Math.round((nowUtc - startUtc) / MS_PER_DAY);
  const dateKey = formatDateKey(now);
  const body = `❤️ مرّ ${days} يوم ويا كريمتك وحبيبتك أسينات، الله يديمكم لبعض، وكل يوم وحبكم يكبر أكثر. 💍❤️`;
  return {
    dateKey,
    now,
    days,
    eligible: days >= 0,
    title: 'عالم أسينات ❤️',
    body,
  };
}

export function getMsUntilNextBaghdadMidnight(nowDate = new Date()) {
  const now = getBaghdadParts(nowDate);
  // Asia/Baghdad is permanently UTC+3 (no DST)
  const nextMidnightUtcMs = Date.UTC(now.year, now.month - 1, now.day + 1, -3, 0, 0, 250);
  return Math.max(1000, nextMidnightUtcMs - nowDate.getTime());
}

function getNextMidnightIso(nowDate = new Date()) {
  return new Date(nowDate.getTime() + getMsUntilNextBaghdadMidnight(nowDate)).toISOString();
}

function resolveStateFilePath(baseDir) {
  const envPath = (process.env.PUSH_STATE_FILE || '').trim();
  if (envPath) return path.resolve(envPath);
  return path.join(baseDir, '.push-data', 'daily-push.json');
}

function createEmptyState(ownerEmail) {
  return {
    ownerEmail,
    partnerEmail: getEnvPartnerEmail(),
    partnerUid: '',
    subscriptions: [],
    lastGlobalDispatchAt: '',
    lastGlobalResult: null,
    updatedAt: '',
  };
}

function normalizeSubscriptionEntry(raw, fallbackOwnerEmail) {
  if (!raw || typeof raw !== 'object' || typeof raw.endpoint !== 'string' || !raw.subscription) {
    return null;
  }
  const role = raw.role === 'partner' ? 'partner' : 'owner';
  const userEmail = typeof raw.userEmail === 'string' && raw.userEmail
    ? raw.userEmail.trim().toLowerCase()
    : (typeof raw.ownerEmail === 'string' ? raw.ownerEmail.trim().toLowerCase() : fallbackOwnerEmail);
  const userUid = typeof raw.userUid === 'string' && raw.userUid
    ? raw.userUid
    : (typeof raw.ownerUid === 'string' ? raw.ownerUid : '');
  return {
    endpoint: raw.endpoint,
    subscription: raw.subscription,
    role,
    userUid,
    userEmail,
    deviceLabel: typeof raw.deviceLabel === 'string' && raw.deviceLabel.trim()
      ? raw.deviceLabel.trim().slice(0, 80)
      : (role === 'partner' ? 'هاتف أسينات' : 'هاتف مصطفى'),
    enabled: raw.enabled !== false,
    lastSentDateKey: typeof raw.lastSentDateKey === 'string' ? raw.lastSentDateKey : '',
    lastSentAt: typeof raw.lastSentAt === 'string' ? raw.lastSentAt : '',
    lastSentDays: Number.isInteger(raw.lastSentDays) ? raw.lastSentDays : null,
    lastError: typeof raw.lastError === 'string' ? raw.lastError : '',
    registeredAt: typeof raw.registeredAt === 'string' ? raw.registeredAt : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
  };
}

function loadState(stateFile, ownerEmail) {
  try {
    if (!fs.existsSync(stateFile)) return createEmptyState(ownerEmail);
    const raw = fs.readFileSync(stateFile, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createEmptyState(ownerEmail);

    const legacyEnabled = typeof parsed.enabled === 'boolean' ? parsed.enabled : true;
    const legacyLastSent = typeof parsed.lastSentDateKey === 'string' ? parsed.lastSentDateKey : '';
    const storedPartnerEmail = typeof parsed.partnerEmail === 'string' && EMAIL_RE.test(parsed.partnerEmail.trim())
      ? parsed.partnerEmail.trim().toLowerCase()
      : '';
    const partnerEmail = getEnvPartnerEmail() || storedPartnerEmail;
    const partnerUid = typeof parsed.partnerUid === 'string' ? parsed.partnerUid.trim() : '';

    const subs = Array.isArray(parsed.subscriptions)
      ? parsed.subscriptions
        .map((item) => {
          const norm = normalizeSubscriptionEntry(item, ownerEmail);
          if (!norm) return null;
          // Migrate legacy owner-only records cleanly without losing prior state
          if (typeof item.enabled !== 'boolean') norm.enabled = legacyEnabled;
          if (!norm.lastSentDateKey && legacyLastSent && norm.role === 'owner') {
            norm.lastSentDateKey = legacyLastSent;
          }
          return norm;
        })
        .filter(Boolean)
      : [];

    // Cap per role so neither account can crowd out the other
    const ownerSubs = subs.filter((s) => s.role === 'owner').slice(-MAX_SUBSCRIPTIONS_PER_ROLE);
    const partnerSubs = subs.filter((s) => s.role === 'partner').slice(-MAX_SUBSCRIPTIONS_PER_ROLE);

    return {
      ownerEmail,
      partnerEmail,
      partnerUid,
      subscriptions: [...ownerSubs, ...partnerSubs],
      lastGlobalDispatchAt: typeof parsed.lastGlobalDispatchAt === 'string' ? parsed.lastGlobalDispatchAt : '',
      lastGlobalResult: parsed.lastGlobalResult && typeof parsed.lastGlobalResult === 'object' ? parsed.lastGlobalResult : null,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch (_e) {
    return createEmptyState(ownerEmail);
  }
}

function saveState(stateFile, state) {
  const dir = path.dirname(stateFile);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmpFile = `${stateFile}.tmp.${process.pid}.${Date.now()}`;
  const payload = JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2);
  fs.writeFileSync(tmpFile, payload, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, stateFile);
}

function decodeBase64Url(str) {
  if (typeof str !== 'string' || !/^[A-Za-z0-9\-_]+$/.test(str)) return null;
  const padLen = (4 - (str.length % 4)) % 4;
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  return Buffer.from(padded, 'base64');
}

function validatePushSubscription(rawSub) {
  if (!rawSub || typeof rawSub !== 'object') {
    return { error: 'بيانات اشتراك الإشعارات غير صالحة.' };
  }
  const endpoint = typeof rawSub.endpoint === 'string' ? rawSub.endpoint.trim() : '';
  if (!endpoint || endpoint.length > 2048) {
    return { error: 'رابط الاشتراك غير صالح.' };
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(endpoint);
  } catch (_e) {
    return { error: 'صيغة رابط الاشتراك غير صحيحة.' };
  }
  if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password || parsedUrl.port) {
    return { error: 'يجب أن يكون رابط الاشتراك عبر HTTPS ومن مزود إشعارات معتمد.' };
  }
  const hostAllowed = ALLOWED_PUSH_HOST_PATTERNS.some((re) => re.test(parsedUrl.hostname));
  if (!hostAllowed) {
    return { error: 'مزود الإشعارات غير مدرج ضمن القائمة المسموح بها.' };
  }

  const keys = rawSub.keys;
  if (!keys || typeof keys !== 'object') {
    return { error: 'مفاتيح التشفير الخاصة بالاشتراك مفقودة.' };
  }
  const p256dh = typeof keys.p256dh === 'string' ? keys.p256dh.trim() : '';
  const auth = typeof keys.auth === 'string' ? keys.auth.trim() : '';
  const p256dhBuf = decodeBase64Url(p256dh);
  const authBuf = decodeBase64Url(auth);
  if (!p256dhBuf || p256dhBuf.length !== 65) {
    return { error: 'مفتاح p256dh غير صالح.' };
  }
  if (!authBuf || authBuf.length !== 16) {
    return { error: 'مفتاح auth غير صالح.' };
  }

  return {
    subscription: {
      endpoint: parsedUrl.toString(),
      expirationTime: typeof rawSub.expirationTime === 'number' ? rawSub.expirationTime : null,
      keys: { p256dh, auth },
    },
  };
}

async function fetchGoogleCerts() {
  const now = Date.now();
  if (cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }
  const res = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    throw new Error(`CERT_FETCH_FAILED_${res.status}`);
  }
  const certs = await res.json();
  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.max(300, Math.min(3600, Number(maxAgeMatch[1]))) : 1800;
  cachedCerts = certs;
  cachedCertsExpiresAt = now + ttlSec * 1000;
  return certs;
}

export async function verifyFirebaseIdToken(idToken, projectId) {
  if (typeof idToken !== 'string' || !idToken) {
    return { ok: false, status: 401, error: 'UNAUTHENTICATED', message: 'يجب تسجيل الدخول أولاً.' };
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    return { ok: false, status: 401, error: 'INVALID_TOKEN', message: 'رمز الجلسة غير صالح.' };
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const headerBuf = decodeBase64Url(headerB64);
  const payloadBuf = decodeBase64Url(payloadB64);
  const sigBuf = decodeBase64Url(sigB64);
  if (!headerBuf || !payloadBuf || !sigBuf) {
    return { ok: false, status: 401, error: 'INVALID_TOKEN', message: 'تعذر قراءة رمز الجلسة.' };
  }

  let header;
  let payload;
  try {
    header = JSON.parse(headerBuf.toString('utf8'));
    payload = JSON.parse(payloadBuf.toString('utf8'));
  } catch (_e) {
    return { ok: false, status: 401, error: 'INVALID_TOKEN', message: 'صيغة رمز الجلسة غير صالحة.' };
  }

  if (header?.alg !== 'RS256' || typeof header?.kid !== 'string' || !header.kid) {
    return { ok: false, status: 401, error: 'INVALID_TOKEN', message: 'توقيع رمز الجلسة غير مدعوم.' };
  }

  let certs;
  try {
    certs = await fetchGoogleCerts();
  } catch (_e) {
    return { ok: false, status: 503, error: 'AUTH_VERIFY_UNAVAILABLE', message: 'تعذر التحقق من جلسة Firebase حالياً. حاول مرة ثانية.' };
  }

  const certPem = certs[header.kid];
  if (typeof certPem !== 'string') {
    return { ok: false, status: 401, error: 'INVALID_TOKEN', message: 'مفتاح توقيع الجلسة غير معروف.' };
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const validSig = verifier.verify(certPem, sigBuf);
  if (!validSig) {
    return { ok: false, status: 401, error: 'INVALID_TOKEN', message: 'توقيع رمز الجلسة غير صحيح.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIss = `https://securetoken.google.com/${projectId}`;
  if (payload?.aud !== projectId || payload?.iss !== expectedIss) {
    return { ok: false, status: 401, error: 'INVALID_TOKEN', message: 'رمز الجلسة لا يخص هذا المشروع.' };
  }
  if (typeof payload?.sub !== 'string' || !payload.sub) {
    return { ok: false, status: 401, error: 'INVALID_TOKEN', message: 'معرف المستخدم مفقود.' };
  }
  if (typeof payload?.exp !== 'number' || payload.exp <= nowSec) {
    return { ok: false, status: 401, error: 'TOKEN_EXPIRED', message: 'انتهت صلاحية الجلسة. أعد تسجيل الدخول.' };
  }
  if (typeof payload?.iat !== 'number' || payload.iat > nowSec + 60) {
    return { ok: false, status: 401, error: 'INVALID_TOKEN', message: 'توقيت رمز الجلسة غير صالح.' };
  }

  return { ok: true, claims: payload };
}

function constantTimeEquals(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isAuthorizedPushMember(entry, state) {
  if (!entry || typeof entry.endpoint !== 'string' || !entry.subscription) return false;
  if (entry.role === 'owner' && entry.userEmail === state.ownerEmail) return true;
  if (entry.role === 'partner') {
    if (state.partnerUid && entry.userUid === state.partnerUid) return true;
    if (state.partnerEmail && entry.userEmail === state.partnerEmail) return true;
  }
  return false;
}

function buildUserStatus(state, vapid, user, currentEndpoint) {
  const info = computeDailyInfo();
  const mySubs = state.subscriptions.filter((s) => s.role === user.role && s.userEmail === user.email);
  const myDevice = currentEndpoint
    ? mySubs.find((s) => s.endpoint === currentEndpoint) || null
    : (mySubs[mySubs.length - 1] || null);
  const myEnabledCount = mySubs.filter((s) => s.enabled).length;

  const response = {
    configured: vapid.configured,
    publicKey: vapid.configured ? vapid.publicKey : null,
    role: user.role,
    displayName: user.role === 'owner' ? 'مصطفى' : 'أسينات',
    deviceSubscribed: Boolean(myDevice),
    enabled: myDevice ? Boolean(myDevice.enabled) : false,
    myDevices: mySubs.length,
    myEnabledDevices: myEnabledCount,
    timezone: BAGHDAD_TZ,
    sendTime: '00:00',
    nextSendAt: getNextMidnightIso(),
    currentDays: info.eligible ? info.days : 0,
    dateKey: info.dateKey,
    eligible: info.eligible,
    lastSentDateKey: myDevice?.lastSentDateKey || null,
    lastSentAt: myDevice?.lastSentAt || null,
    lastError: myDevice?.lastError || null,
  };

  // Owner sees only aggregate counts for both accounts (never partner endpoints/keys)
  if (user.role === 'owner') {
    const ownerActive = state.subscriptions.filter((s) => s.role === 'owner' && s.enabled).length;
    const ownerTotal = state.subscriptions.filter((s) => s.role === 'owner').length;
    const partnerActive = state.subscriptions.filter((s) => s.role === 'partner' && s.enabled).length;
    const partnerTotal = state.subscriptions.filter((s) => s.role === 'partner').length;
    response.summary = {
      ownerTotal,
      ownerActive,
      partnerTotal,
      partnerActive,
      partnerConfigured: Boolean(state.partnerEmail || state.partnerUid),
      lastGlobalDispatchAt: state.lastGlobalDispatchAt || null,
      lastGlobalResult: state.lastGlobalResult || null,
    };
  }

  return response;
}

export async function dispatchDailyPush({
  baseDir,
  markDailySent = true,
  force = false,
  targetRole = null,
  targetUserEmail = null,
}) {
  const ownerEmail = getOwnerEmail();
  const stateFile = resolveStateFilePath(baseDir);
  const vapidCheck = ensureWebPushConfigured();
  if (!vapidCheck.ok) {
    return {
      ok: false,
      status: 503,
      error: 'MISSING_VAPID_KEYS',
      message: 'مفاتيح الإشعارات (VAPID_PUBLIC_KEY و VAPID_PRIVATE_KEY) غير مضبوطة على الخادم بعد.',
    };
  }

  const info = computeDailyInfo();
  if (!info.eligible) {
    return {
      ok: false,
      status: 409,
      error: 'BEFORE_START_DATE',
      message: 'لم يحن تاريخ البداية (10 ديسمبر 2026) بتوقيت العراق بعد.',
    };
  }

  if (dispatchInFlight) {
    return {
      ok: false,
      status: 409,
      error: 'DISPATCH_IN_PROGRESS',
      message: 'عملية إرسال جارية حالياً، يرجى الانتظار لحظات.',
    };
  }

  dispatchInFlight = true;
  try {
    const state = loadState(stateFile, ownerEmail);

    // Filter strictly to authorized Mustafa / Asinat devices
    let targets = state.subscriptions.filter((entry) => isAuthorizedPushMember(entry, state));
    if (targetRole) {
      targets = targets.filter((entry) => entry.role === targetRole);
    }
    if (targetUserEmail) {
      targets = targets.filter((entry) => entry.userEmail === targetUserEmail);
    }
    if (!force) {
      targets = targets.filter((entry) => entry.enabled);
      if (markDailySent) {
        // Strict per-device once-per-day guard in Asia/Baghdad
        targets = targets.filter((entry) => entry.lastSentDateKey !== info.dateKey);
      }
    }

    if (targets.length === 0) {
      const hasAnyForScope = state.subscriptions.some((entry) => (
        isAuthorizedPushMember(entry, state)
        && (!targetRole || entry.role === targetRole)
        && (!targetUserEmail || entry.userEmail === targetUserEmail)
      ));
      if (!force && hasAnyForScope) {
        return {
          ok: true,
          skipped: true,
          reason: 'NOTHING_DUE',
          dateKey: info.dateKey,
          message: 'لا توجد أجهزة مفعّلة بانتظار إشعار هذا اليوم.',
        };
      }
      return {
        ok: false,
        status: 404,
        error: 'NO_SUBSCRIBED_DEVICE',
        message: targetRole === 'partner'
          ? 'لا يوجد هاتف مسجل لأسينات بعد. فعّلي الإشعار من هاتفج أولاً.'
          : 'لا يوجد هاتف مسجل لاستلام الإشعارات بعد. فعّل الإشعار من هاتفك أولاً.',
      };
    }

    const payload = JSON.stringify({
      title: info.title,
      body: info.body,
      tag: `asinat-daily-${info.dateKey}`,
      url: './#together',
      icon: './public/icons/icon-192.png',
      badge: './public/icons/icon-192.png',
      dateKey: info.dateKey,
      days: info.days,
    });

    let sent = 0;
    let failed = 0;
    const perRole = { owner: 0, partner: 0 };
    const deadEndpoints = new Set();
    const nowIso = new Date().toISOString();

    for (const entry of targets) {
      try {
        await sendNotification(entry.subscription, payload, {
          TTL: 3600 * 6,
          urgency: 'normal',
        });
        sent += 1;
        perRole[entry.role] = (perRole[entry.role] || 0) + 1;
        entry.lastError = '';
        if (markDailySent) {
          entry.lastSentDateKey = info.dateKey;
          entry.lastSentAt = nowIso;
          entry.lastSentDays = info.days;
        }
      } catch (err) {
        failed += 1;
        const statusCode = Number(err?.statusCode || 0);
        if (statusCode === 404 || statusCode === 410) {
          deadEndpoints.add(entry.endpoint);
        } else {
          entry.lastError = String(err?.statusCode || err?.message || 'PUSH_FAILED').slice(0, 120);
        }
      }
    }

    if (deadEndpoints.size > 0) {
      state.subscriptions = state.subscriptions.filter((s) => !deadEndpoints.has(s.endpoint));
    }

    if (!targetRole && !targetUserEmail) {
      state.lastGlobalDispatchAt = nowIso;
      state.lastGlobalResult = {
        sent,
        failed,
        removed: deadEndpoints.size,
        ownerSent: perRole.owner,
        partnerSent: perRole.partner,
        dateKey: info.dateKey,
        days: info.days,
        at: nowIso,
      };
    }

    saveState(stateFile, state);

    if (sent === 0) {
      return {
        ok: false,
        status: 502,
        error: 'PUSH_DELIVERY_FAILED',
        message: 'تعذر إيصال الإشعار إلى مزود Push حالياً.',
        sent,
        failed,
        removed: deadEndpoints.size,
      };
    }

    return {
      ok: true,
      sent,
      failed,
      removed: deadEndpoints.size,
      perRole,
      dateKey: info.dateKey,
      days: info.days,
      body: info.body,
    };
  } finally {
    dispatchInFlight = false;
  }
}

export function startDailyPushScheduler(baseDir) {
  stopDailyPushScheduler();

  const scheduleNext = () => {
    const waitMs = getMsUntilNextBaghdadMidnight(new Date());
    const safeMs = Math.min(waitMs, 24 * 3600 * 1000);
    schedulerTimer = setTimeout(async () => {
      try {
        const result = await dispatchDailyPush({ baseDir, markDailySent: true, force: false });
        if (!result.skipped) {
          console.log('[daily-push] midnight dispatch:', result.ok ? `sent=${result.sent} owner=${result.perRole?.owner || 0} partner=${result.perRole?.partner || 0} days=${result.days}` : result.error);
        }
      } catch (err) {
        console.error('[daily-push] midnight error:', err?.message || err);
      } finally {
        scheduleNext();
      }
    }, safeMs);
    if (typeof schedulerTimer.unref === 'function') schedulerTimer.unref();
  };

  scheduleNext();

  // Safety sweep during 00:00-00:05 Asia/Baghdad for sleep/wake recovery (per-device dedup prevents duplicates)
  safetyInterval = setInterval(async () => {
    const info = computeDailyInfo(new Date());
    if (info.now.hour === 0 && info.now.minute <= 5) {
      try {
        await dispatchDailyPush({ baseDir, markDailySent: true, force: false });
      } catch (_e) {
        // Logged on actual midnight timer
      }
    }
  }, 60 * 1000);
  if (typeof safetyInterval.unref === 'function') safetyInterval.unref();
}

export function stopDailyPushScheduler() {
  if (schedulerTimer) {
    clearTimeout(schedulerTimer);
    schedulerTimer = null;
  }
  if (safetyInterval) {
    clearInterval(safetyInterval);
    safetyInterval = null;
  }
}

export function registerDailyPushRoutes(app, { baseDir, checkRateLimit, getClientIp }) {
  const projectId = readFirebaseProjectId(baseDir);
  const ownerEmail = getOwnerEmail();
  const stateFile = resolveStateFilePath(baseDir);

  async function requireAuthorizedUser(req, res, next) {
    const limit = checkRateLimit(`push:${getClientIp(req)}`);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      return res.status(429).json({
        error: 'LOCAL_RATE_LIMITED',
        message: `طلبات كثيرة خلال وقت قصير. انتظر ${limit.retryAfterSec} ثانية.`,
      });
    }
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'UNAUTHENTICATED',
        message: 'يجب تسجيل الدخول بحساب مصطفى أو أسينات أولاً.',
      });
    }
    const token = authHeader.slice(7).trim();
    const verified = await verifyFirebaseIdToken(token, projectId);
    if (!verified.ok) {
      return res.status(verified.status).json({ error: verified.error, message: verified.message });
    }
    const claims = verified.claims;
    const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
    const emailVerified = claims.email_verified === true;
    if (!emailVerified || !email) {
      return res.status(403).json({
        error: 'EMAIL_NOT_VERIFIED',
        message: 'يجب استخدام حساب Google موثّق بالبريد الإلكتروني.',
      });
    }

    const state = loadState(stateFile, ownerEmail);
    let role = null;
    if (email === ownerEmail) {
      role = 'owner';
    } else if (
      (state.partnerUid && claims.sub === state.partnerUid)
      || (state.partnerEmail && email === state.partnerEmail)
    ) {
      role = 'partner';
    }

    if (!role) {
      return res.status(403).json({
        error: 'NOT_ALLOWED_ACCOUNT',
        message: 'هذا الإشعار مخصّص لمصطفى وأسينات فقط. إذا كنتِ أسينات، اطلبي من مصطفى فتح الإعدادات أو ربط بريدج في «رسائلنا» أولاً.',
      });
    }

    req.pushUser = { uid: claims.sub, email, role };
    next();
  }

  function requireOwnerOnly(req, res, next) {
    if (!req.pushUser || req.pushUser.role !== 'owner') {
      return res.status(403).json({
        error: 'OWNER_ONLY',
        message: 'هذا الإجراء متاح لحساب مصطفى فقط.',
      });
    }
    next();
  }

  // Public non-secret config check (never exposes private key or subscription data)
  app.get('/api/push/config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const vapid = getVapidConfig();
    return res.json({
      configured: vapid.configured,
      publicKey: vapid.configured ? vapid.publicKey : null,
      timezone: BAGHDAD_TZ,
      sendTime: '00:00',
    });
  });

  app.get('/api/push/status', requireAuthorizedUser, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const state = loadState(stateFile, ownerEmail);
    const vapid = getVapidConfig();
    const endpoint = typeof req.query.endpoint === 'string' ? req.query.endpoint.trim() : '';
    return res.json(buildUserStatus(state, vapid, req.pushUser, endpoint));
  });

  // Owner automatically syncs Asinat's authorized email/UID from /conversations/main (zero extra env var!)
  app.post('/api/push/sync-partner', requireAuthorizedUser, requireOwnerOnly, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawEmail = typeof req.body?.partnerEmail === 'string' ? req.body.partnerEmail.trim().toLowerCase() : '';
    const rawUid = typeof req.body?.partnerUid === 'string' ? req.body.partnerUid.trim() : '';
    if (rawEmail && (!EMAIL_RE.test(rawEmail) || rawEmail === ownerEmail || rawEmail.length > 160)) {
      return res.status(400).json({ error: 'INVALID_PARTNER_EMAIL', message: 'بريد أسينات غير صالح.' });
    }
    if (rawUid && !/^[a-zA-Z0-9_-]{1,128}$/.test(rawUid)) {
      return res.status(400).json({ error: 'INVALID_PARTNER_UID', message: 'معرف حساب أسينات غير صالح.' });
    }
    const state = loadState(stateFile, ownerEmail);
    state.partnerEmail = getEnvPartnerEmail() || rawEmail;
    state.partnerUid = rawUid;
    saveState(stateFile, state);
    const vapid = getVapidConfig();
    return res.json({
      ok: true,
      partnerConfigured: Boolean(state.partnerEmail || state.partnerUid),
      ...buildUserStatus(state, vapid, req.pushUser, ''),
    });
  });

  app.post('/api/push/subscribe', requireAuthorizedUser, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const vapid = getVapidConfig();
    if (!vapid.configured) {
      return res.status(503).json({
        error: 'MISSING_VAPID_KEYS',
        message: 'مفاتيح VAPID غير مضبوطة على الخادم بعد. أضف VAPID_PUBLIC_KEY و VAPID_PRIVATE_KEY في إعدادات الخادم (Settings > Secrets).',
      });
    }

    const validated = validatePushSubscription(req.body?.subscription);
    if (validated.error) {
      return res.status(400).json({ error: 'INVALID_SUBSCRIPTION', message: validated.error });
    }

    const state = loadState(stateFile, ownerEmail);
    const newSub = validated.subscription;
    const nowIso = new Date().toISOString();
    const defaultLabel = req.pushUser.role === 'partner' ? 'هاتف أسينات' : 'هاتف مصطفى';
    const label = typeof req.body?.deviceLabel === 'string'
      ? req.body.deviceLabel.replace(/[\r\n<>]/g, '').trim().slice(0, 80)
      : defaultLabel;

    // Prevent one account from hijacking another account's endpoint
    const existingIdx = state.subscriptions.findIndex((s) => s.endpoint === newSub.endpoint);
    const prev = existingIdx >= 0 ? state.subscriptions[existingIdx] : null;
    if (prev && prev.userEmail !== req.pushUser.email) {
      return res.status(409).json({
        error: 'ENDPOINT_IN_USE',
        message: 'هذا الجهاز مسجل بالفعل بحساب آخر.',
      });
    }
    const entry = {
      endpoint: newSub.endpoint,
      subscription: newSub,
      role: req.pushUser.role,
      userUid: req.pushUser.uid,
      userEmail: req.pushUser.email,
      deviceLabel: label || defaultLabel,
      enabled: true,
      lastSentDateKey: prev && prev.userEmail === req.pushUser.email ? prev.lastSentDateKey : '',
      lastSentAt: prev && prev.userEmail === req.pushUser.email ? prev.lastSentAt : '',
      lastSentDays: prev && prev.userEmail === req.pushUser.email ? prev.lastSentDays : null,
      lastError: '',
      registeredAt: prev && prev.userEmail === req.pushUser.email ? prev.registeredAt : nowIso,
      updatedAt: nowIso,
    };

    if (existingIdx >= 0) {
      state.subscriptions[existingIdx] = entry;
    } else {
      state.subscriptions.push(entry);
    }

    const ownerSubs = state.subscriptions.filter((s) => s.role === 'owner').slice(-MAX_SUBSCRIPTIONS_PER_ROLE);
    const partnerSubs = state.subscriptions.filter((s) => s.role === 'partner').slice(-MAX_SUBSCRIPTIONS_PER_ROLE);
    state.subscriptions = [...ownerSubs, ...partnerSubs];

    saveState(stateFile, state);
    return res.json({
      ok: true,
      ...buildUserStatus(state, vapid, req.pushUser, newSub.endpoint),
    });
  });

  // Each person toggles ONLY their own device (or their own devices if endpoint omitted)
  app.post('/api/push/toggle', requireAuthorizedUser, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (typeof req.body?.enabled !== 'boolean') {
      return res.status(400).json({ error: 'INVALID_REQUEST', message: 'قيمة التفعيل غير صالحة.' });
    }
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    const state = loadState(stateFile, ownerEmail);
    let updatedAny = false;

    state.subscriptions.forEach((s) => {
      if (s.role !== req.pushUser.role || s.userEmail !== req.pushUser.email) return;
      if (endpoint && s.endpoint !== endpoint) return;
      s.enabled = req.body.enabled;
      s.updatedAt = new Date().toISOString();
      updatedAny = true;
    });

    if (!updatedAny) {
      return res.status(404).json({
        error: 'DEVICE_NOT_SUBSCRIBED',
        message: 'هذا الجهاز غير مسجل بعد. فعّل الإشعار من المفتاح لمنح الإذن وتسجيل الجهاز.',
      });
    }

    saveState(stateFile, state);
    const vapid = getVapidConfig();
    return res.json({
      ok: true,
      ...buildUserStatus(state, vapid, req.pushUser, endpoint),
    });
  });

  // Each person unsubscribes ONLY their own device
  app.post('/api/push/unsubscribe', requireAuthorizedUser, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    const state = loadState(stateFile, ownerEmail);
    state.subscriptions = state.subscriptions.filter((s) => {
      const isMine = s.role === req.pushUser.role && s.userEmail === req.pushUser.email;
      if (!isMine) return true;
      if (!endpoint) return false;
      return s.endpoint !== endpoint;
    });
    saveState(stateFile, state);
    const vapid = getVapidConfig();
    return res.json({
      ok: true,
      ...buildUserStatus(state, vapid, req.pushUser, ''),
    });
  });

  // Sends today's REAL calculated daily message (no hardcoded number / no dummy test text) to the caller's own device(s) ONLY
  app.post('/api/push/send-now', requireAuthorizedUser, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = await dispatchDailyPush({
      baseDir,
      markDailySent: false,
      force: true,
      targetRole: _req.pushUser.role,
      targetUserEmail: _req.pushUser.email,
    });
    if (!result.ok) {
      return res.status(result.status || 502).json(result);
    }
    return res.json(result);
  });

  // External cron trigger protected by PUSH_CRON_SECRET -> sends to ALL enabled devices of BOTH Mustafa & Asinat (once per device per Baghdad day)
  app.post('/api/push/cron', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cronSecret = (process.env.PUSH_CRON_SECRET || '').trim();
    if (!cronSecret) {
      return res.status(503).json({
        error: 'CRON_SECRET_NOT_CONFIGURED',
        message: 'PUSH_CRON_SECRET غير مضبوط على الخادم.',
      });
    }
    const authHeader = req.headers.authorization || '';
    const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!provided || !constantTimeEquals(provided, cronSecret)) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'رمز الجدولة غير صحيح.' });
    }
    const result = await dispatchDailyPush({ baseDir, markDailySent: true, force: false });
    if (!result.ok) {
      return res.status(result.status || 502).json(result);
    }
    return res.json(result);
  });
}
