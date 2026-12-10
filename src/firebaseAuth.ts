import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  signOut,
  Auth,
  User as FirebaseUser
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, Firestore } from 'firebase/firestore';
import fileConfigJson from '../firebase-applet-config.json';

export interface FirebaseRuntimeConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}

const buildRuntimeFirebaseConfig = (overrideApiKey?: string): FirebaseRuntimeConfig | null => {
  const env = import.meta.env;
  const fileConfig = fileConfigJson as FirebaseRuntimeConfig | undefined;

  const apiKey =
    overrideApiKey?.trim() ||
    env.VITE_FIREBASE_API_KEY?.trim() ||
    fileConfig?.apiKey?.trim();
  if (!apiKey) return null;

  const authDomain = env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || fileConfig?.authDomain?.trim();
  const projectId = env.VITE_FIREBASE_PROJECT_ID?.trim() || fileConfig?.projectId?.trim();
  if (!authDomain || !projectId) return null;

  const projectDefaults = projectId === fileConfig?.projectId ? fileConfig : undefined;
  return {
    apiKey,
    authDomain,
    projectId,
    firestoreDatabaseId:
      env.VITE_FIREBASE_DATABASE_ID?.trim() || projectDefaults?.firestoreDatabaseId?.trim(),
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || projectDefaults?.storageBucket,
    messagingSenderId:
      env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || projectDefaults?.messagingSenderId,
    appId: env.VITE_FIREBASE_APP_ID?.trim() || projectDefaults?.appId
  };
};

export let firebaseConfig: FirebaseRuntimeConfig | null = buildRuntimeFirebaseConfig();
export let app: FirebaseApp | null = null;
export let auth: Auth | null = null;
export let db: Firestore | null = null;

const applyFirebaseConfig = (config: FirebaseRuntimeConfig | null) => {
  if (!config) return;
  try {
    firebaseConfig = config;
    app = getApps().length > 0 ? getApp() : initializeApp(config);
    auth = getAuth(app);
    db = config.firestoreDatabaseId
      ? getFirestore(app, config.firestoreDatabaseId)
      : getFirestore(app);
  } catch (err) {
    console.error('Firebase initialization failed:', err);
    app = null;
    auth = null;
    db = null;
  }
};

// Synchronously initialize if build-time key/config is already available
applyFirebaseConfig(firebaseConfig);

let initPromise: Promise<boolean> | null = null;

export const initializeFirebase = async (): Promise<boolean> => {
  if (auth && db) return true;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const localConfig = buildRuntimeFirebaseConfig();
      if (localConfig) {
        applyFirebaseConfig(localConfig);
      } else if (typeof fetch !== 'undefined') {
        const res = await fetch('/api/firebase-browser-config', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as { apiKey?: string };
          const runtimeConfig = buildRuntimeFirebaseConfig(data?.apiKey);
          applyFirebaseConfig(runtimeConfig);
        }
      }

      if (db) {
        try {
          await getDocFromServer(doc(db, 'test', 'connection'));
        } catch (error) {
          if (error instanceof Error && error.message.includes('the client is offline')) {
            console.error('Please check your Firebase configuration.');
          }
        }
      }
      return Boolean(auth);
    } catch {
      return Boolean(auth);
    }
  })();

  return initPromise;
};

const provider = new GoogleAuthProvider();
provider.setCustomParameters({
  prompt: 'select_account'
});

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const isFirebaseConfigured = (): boolean => Boolean(auth);
export const isFirestoreConfigured = (): boolean => Boolean(db && auth);

export const initFirebaseAuth = (
  onAuthSuccess?: (user: FirebaseUser, token: string | null) => void,
  onAuthSignedOut?: () => void
) => {
  if (!auth) {
    return () => {};
  }
  return onAuthStateChanged(auth, (user: FirebaseUser | null) => {
    if (user) {
      if (!isSigningIn && onAuthSuccess) {
        onAuthSuccess(user, cachedAccessToken);
      }
    } else {
      cachedAccessToken = null;
      if (onAuthSignedOut) onAuthSignedOut();
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: FirebaseUser;
  accessToken: string | null;
}> => {
  if (!auth) {
    await initializeFirebase();
  }
  if (!auth) {
    const err = new Error('Google Sign-In popup is not configured in this build.');
    (err as { code?: string }).code = 'auth/configuration-missing';
    throw err;
  }

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken || null;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const logoutFirebase = async () => {
  cachedAccessToken = null;
  if (!auth) return;
  try {
    await signOut(auth);
  } catch {
    // Ignore sign-out errors if user signed in via fallback verification
  }
};
