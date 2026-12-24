// Firebase Core Client (Zero-Build CDN ESM — GitHub Pages compatible)
// Loads public Firebase web identifiers from ./firebase-applet-config.json
// No private secrets, no passwords, no hardcoded credentials.

import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  setPersistence,
  browserLocalPersistence,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
  initializeFirestore,
  doc,
  getDocFromServer,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

export const ChatState = Object.freeze({
  CHECKING: 'checking',
  AUTHENTICATED: 'authenticated',
  LOADING_ROOM: 'loading-room',
  READY: 'ready',
  UNAUTHENTICATED: 'unauthenticated',
  PERMISSION_ERROR: 'permission-error',
  CONNECTION_ERROR: 'connection-error',
  ROOM_ERROR: 'room-error',
});

const CONFIG_TIMEOUT_MS = 10000;
const TEST_CONN_TIMEOUT_MS = 8000;

let cachedPromise = null;
let cachedInstances = null;

export function makeCodedError(code, message, cause = null) {
  const err = new Error(message);
  err.code = code;
  if (cause) err.cause = cause;
  return err;
}

export function withTimeout(promise, ms, code = 'deadline-exceeded', label = 'العملية') {
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(makeCodedError(code, `انتهت المهلة الزمنية (${Math.round(ms / 1000)} ث) أثناء ${label}.`));
    }, ms);
  });

  return Promise.race([
    Promise.resolve(promise).finally(() => {
      if (timer) clearTimeout(timer);
    }),
    timeoutPromise,
  ]);
}

export function getRawErrorCode(error) {
  if (!error) return 'unknown';
  if (typeof error.code === 'string' && error.code) return error.code.toLowerCase();
  const msg = String(error.message || error || '').toLowerCase();
  if (msg.includes('permission-denied') || msg.includes('missing or insufficient permissions')) {
    return 'permission-denied';
  }
  if (msg.includes('unauthenticated') || msg.includes('user-token-expired')) {
    return 'unauthenticated';
  }
  if (msg.includes('not-found') || msg.includes('no document to update')) {
    return 'not-found';
  }
  if (msg.includes('deadline-exceeded') || msg.includes('timeout')) {
    return 'deadline-exceeded';
  }
  if (msg.includes('offline') || msg.includes('network') || msg.includes('failed to fetch') || msg.includes('unavailable')) {
    return 'unavailable';
  }
  return 'unknown';
}

export function classifyFirebaseError(error, context = 'room') {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { state: ChatState.CONNECTION_ERROR, code: 'offline' };
  }
  const code = getRawErrorCode(error);
  if (code === 'permission-denied') {
    return { state: ChatState.PERMISSION_ERROR, code: 'permission-denied' };
  }
  if (
    code === 'unauthenticated'
    || code === 'auth/user-token-expired'
    || code === 'auth/id-token-expired'
    || code === 'auth/user-disabled'
    || code === 'auth/invalid-user-token'
    || code === 'auth/requires-recent-login'
  ) {
    return { state: ChatState.UNAUTHENTICATED, code };
  }
  if (
    code === 'unavailable'
    || code === 'deadline-exceeded'
    || code === 'config-timeout'
    || code === 'config-load-failed'
    || code === 'auth-timeout'
    || code === 'auth/network-request-failed'
    || code === 'network-request-failed'
  ) {
    return { state: ChatState.CONNECTION_ERROR, code };
  }
  if (context === 'init' || context === 'auth') {
    return { state: ChatState.CONNECTION_ERROR, code };
  }
  return { state: ChatState.ROOM_ERROR, code };
}

export function handleFirestoreError(error, operationType, path) {
  const user = cachedInstances?.auth?.currentUser || null;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    code: getRawErrorCode(error),
    authInfo: {
      userId: user?.uid || null,
      email: user?.email || null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId || null,
      providerInfo: (user?.providerData || []).map((p) => ({
        providerId: p.providerId || null,
        email: p.email || null,
      })),
    },
    operationType,
    path: path ?? null,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function fetchConfigWithTimeout(url) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw makeCodedError('offline', 'لا يوجد اتصال بالإنترنت حالياً.');
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer = null;
  try {
    if (controller) {
      timer = setTimeout(() => controller.abort(), CONFIG_TIMEOUT_MS);
    }
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller ? controller.signal : undefined,
    });
    if (!res.ok) {
      throw makeCodedError('config-load-failed', `تعذّر تحميل ملف إعدادات Firebase (${res.status}).`);
    }
    return await res.json();
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw makeCodedError('config-timeout', 'انتهت مهلة تحميل ملف إعدادات Firebase.');
    }
    if (err && err.code) throw err;
    throw makeCodedError('config-load-failed', 'تعذّر قراءة ملف إعدادات Firebase.', err);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function testConnection(db) {
  try {
    await withTimeout(
      getDocFromServer(doc(db, 'test', 'connection')),
      TEST_CONN_TIMEOUT_MS,
      'deadline-exceeded',
      'فحص اتصال Firestore'
    );
  } catch (error) {
    const code = getRawErrorCode(error);
    if (code === 'permission-denied') {
      // Expected when default-deny rules protect /test/connection — server IS reachable.
      return;
    }
    if (error instanceof Error && error.message.toLowerCase().includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client is offline).');
    } else if (code !== 'deadline-exceeded') {
      console.warn('Firestore startup connectivity check warning:', code);
    }
  }
}

function createFirestoreInstance(app, databaseId) {
  try {
    // Auto-detect long polling prevents WebChannel from hanging indefinitely on mobile CGNAT/proxies/iframes
    return initializeFirestore(
      app,
      { experimentalAutoDetectLongPolling: true },
      databaseId
    );
  } catch (_alreadyInitialized) {
    return getFirestore(app, databaseId);
  }
}

export async function initFirebaseClient() {
  if (cachedInstances) return cachedInstances;
  if (cachedPromise) return cachedPromise;

  cachedPromise = (async () => {
    const config = await fetchConfigWithTimeout('./firebase-applet-config.json');
    if (!config || !config.projectId || !config.apiKey || !config.firestoreDatabaseId) {
      throw makeCodedError('invalid-config', 'بيانات إعدادات Firebase غير مكتملة داخل firebase-applet-config.json.');
    }

    const app = getApps().length ? getApp() : initializeApp(config);
    // CRITICAL: Always pass explicit firestoreDatabaseId (never rely on '(default)')
    const db = createFirestoreInstance(app, config.firestoreDatabaseId);
    const auth = getAuth(app);

    // Ensure session persistence cleanly without crashing in strict private WebViews
    try {
      await withTimeout(setPersistence(auth, browserLocalPersistence), 4000, 'auth-timeout', 'تهيئة حفظ الجلسة');
    } catch (_persistenceErr) {
      // Non-fatal: Auth falls back to in-memory/session persistence automatically
    }

    const googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });

    cachedInstances = {
      app,
      db,
      auth,
      googleProvider,
      config,
      OperationType,
      ChatState,
      handleFirestoreError,
    };

    if (typeof window !== 'undefined') {
      testConnection(db);
    }
    return cachedInstances;
  })();

  try {
    return await cachedPromise;
  } catch (err) {
    cachedPromise = null;
    throw err;
  }
}

export async function ensureFreshToken(user, timeoutMs = 10000) {
  if (!user || typeof user.getIdToken !== 'function') {
    throw makeCodedError('unauthenticated', 'لا توجد جلسة مستخدم صالحة.');
  }
  return withTimeout(user.getIdToken(false), timeoutMs, 'deadline-exceeded', 'التحقق من صلاحية الجلسة');
}

export async function signInWithGoogle() {
  const { auth, googleProvider } = await initFirebaseClient();
  return signInWithPopup(auth, googleProvider);
}

export async function logOut() {
  const { auth } = await initFirebaseClient();
  return signOut(auth);
}

export async function subscribeAuth(callback, onError) {
  const { auth } = await initFirebaseClient();
  return onAuthStateChanged(auth, callback, onError);
}

export function resetFirebaseInitCache() {
  if (!cachedInstances) {
    cachedPromise = null;
  }
}

if (typeof window !== 'undefined') {
  window.AsinatFirebase = {
    OperationType,
    ChatState,
    initFirebaseClient,
    ensureFreshToken,
    signInWithGoogle,
    logOut,
    subscribeAuth,
    handleFirestoreError,
    withTimeout,
    classifyFirebaseError,
    getRawErrorCode,
    resetFirebaseInitCache,
  };
}
