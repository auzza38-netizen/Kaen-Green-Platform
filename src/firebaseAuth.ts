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

export type FirebaseConfigIssue = 'missing-api-key' | 'invalid-api-key' | 'missing-project' | null;

const cleanEnvValue = (value?: string): string =>
  typeof value === 'string' ? value.trim().replace(/^["']|["']$/g, '') : '';

export const isValidFirebaseWebApiKey = (value: string): boolean =>
  /^AIza[0-9A-Za-z_-]{30,}$/.test(value);

let configIssue: FirebaseConfigIssue = null;

const buildRuntimeFirebaseConfig = (): FirebaseRuntimeConfig | null => {
  const env = import.meta.env;
  const fileConfig = fileConfigJson as FirebaseRuntimeConfig | undefined;

  const candidateKeys = [
    cleanEnvValue(env.VITE_FIREBASE_WEB_API_KEY),
    cleanEnvValue(env.VITE_FIREBASE_API_KEY),
    cleanEnvValue(fileConfig?.apiKey)
  ].filter(Boolean);

  const apiKey = candidateKeys.find(isValidFirebaseWebApiKey);
  if (!apiKey) {
    configIssue = candidateKeys.length > 0 ? 'invalid-api-key' : 'missing-api-key';
    return null;
  }

  const authDomain = cleanEnvValue(env.VITE_FIREBASE_AUTH_DOMAIN) || cleanEnvValue(fileConfig?.authDomain);
  const projectId = cleanEnvValue(env.VITE_FIREBASE_PROJECT_ID) || cleanEnvValue(fileConfig?.projectId);
  if (!authDomain || !projectId) {
    configIssue = 'missing-project';
    return null;
  }

  configIssue = null;
  const projectDefaults = projectId === fileConfig?.projectId ? fileConfig : undefined;
  return {
    apiKey,
    authDomain,
    projectId,
    firestoreDatabaseId:
      cleanEnvValue(env.VITE_FIREBASE_DATABASE_ID) || cleanEnvValue(projectDefaults?.firestoreDatabaseId),
    storageBucket: cleanEnvValue(env.VITE_FIREBASE_STORAGE_BUCKET) || cleanEnvValue(projectDefaults?.storageBucket),
    messagingSenderId:
      cleanEnvValue(env.VITE_FIREBASE_MESSAGING_SENDER_ID) || cleanEnvValue(projectDefaults?.messagingSenderId),
    appId: cleanEnvValue(env.VITE_FIREBASE_APP_ID) || cleanEnvValue(projectDefaults?.appId)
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

// Synchronously initialize directly from frontend env & firebase-applet-config.json
applyFirebaseConfig(firebaseConfig);

export const initializeFirebase = async (): Promise<boolean> => {
  if (!auth || !db) {
    applyFirebaseConfig(buildRuntimeFirebaseConfig());
  }
  return Boolean(auth);
};

const provider = new GoogleAuthProvider();
provider.setCustomParameters({
  prompt: 'select_account'
});

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const isFirebaseConfigured = (): boolean => Boolean(auth);
export const isFirestoreConfigured = (): boolean => Boolean(db && auth);
export const getFirebaseConfigIssue = (): FirebaseConfigIssue => configIssue;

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
    const isInvalidFormat = configIssue === 'invalid-api-key';
    const err = new Error(
      isInvalidFormat
        ? 'VITE_FIREBASE_WEB_API_KEY is not a valid Firebase Web API Key (must start with AIza...).'
        : 'Google Sign-In popup is not configured in this build.'
    );
    (err as { code?: string }).code = isInvalidFormat
      ? 'auth/invalid-api-key-format'
      : 'auth/configuration-missing';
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
