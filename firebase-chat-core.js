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
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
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

let cachedPromise = null;
let cachedInstances = null;

export function handleFirestoreError(error, operationType, path) {
  const user = cachedInstances?.auth?.currentUser || null;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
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

async function testConnection(db) {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function initFirebaseClient() {
  if (cachedInstances) return cachedInstances;
  if (cachedPromise) return cachedPromise;

  cachedPromise = (async () => {
    const res = await fetch('./firebase-applet-config.json', { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Unable to load Firebase config (${res.status})`);
    }
    const config = await res.json();
    if (!config || !config.projectId || !config.apiKey || !config.firestoreDatabaseId) {
      throw new Error('Incomplete Firebase config in firebase-applet-config.json');
    }

    const app = getApps().length ? getApp() : initializeApp(config);
    // CRITICAL: Always pass explicit firestoreDatabaseId (never rely on '(default)')
    const db = getFirestore(app, config.firestoreDatabaseId);
    const auth = getAuth(app);
    const googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });

    cachedInstances = {
      app,
      db,
      auth,
      googleProvider,
      config,
      OperationType,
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

export async function signInWithGoogle() {
  const { auth, googleProvider } = await initFirebaseClient();
  return signInWithPopup(auth, googleProvider);
}

export async function logOut() {
  const { auth } = await initFirebaseClient();
  return signOut(auth);
}

export async function subscribeAuth(callback) {
  const { auth } = await initFirebaseClient();
  return onAuthStateChanged(auth, callback);
}

if (typeof window !== 'undefined') {
  window.AsinatFirebase = {
    OperationType,
    initFirebaseClient,
    signInWithGoogle,
    logOut,
    subscribeAuth,
    handleFirestoreError,
  };
}
