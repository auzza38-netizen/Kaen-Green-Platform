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
import { getFirestore, Firestore } from 'firebase/firestore';

export interface FirebaseRuntimeConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}

const configModules = import.meta.glob<{ default: FirebaseRuntimeConfig }>(
  '../firebase-applet-config.json',
  { eager: true }
);

const getRuntimeFirebaseConfig = (): FirebaseRuntimeConfig | null => {
  const env = import.meta.env;
  const fileConfig = configModules['../firebase-applet-config.json']?.default;

  const apiKey = env.VITE_FIREBASE_API_KEY?.trim() || fileConfig?.apiKey?.trim();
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

export const firebaseConfig = getRuntimeFirebaseConfig();

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

try {
  if (firebaseConfig) {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = firebaseConfig.firestoreDatabaseId
      ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getFirestore(app);
  } else if (getApps().length > 0) {
    app = getApp();
    auth = getAuth(app);
    db = getFirestore(app);
  }
} catch (err) {
  console.error('Firebase initialization failed:', err);
  app = null;
  auth = null;
  db = null;
}

export { app, auth, db };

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
