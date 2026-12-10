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

interface FirebaseRuntimeConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}

const configModules = import.meta.glob<
  { default?: FirebaseRuntimeConfig } & FirebaseRuntimeConfig
>('../firebase-applet-config.json', { eager: true });

const getRuntimeFirebaseConfig = (): FirebaseRuntimeConfig | null => {
  const fileModule = configModules['../firebase-applet-config.json'];
  const fileConfig = fileModule?.default || fileModule;
  if (fileConfig?.apiKey && fileConfig?.authDomain && fileConfig?.projectId) {
    return {
      apiKey: fileConfig.apiKey,
      authDomain: fileConfig.authDomain,
      projectId: fileConfig.projectId,
      storageBucket: fileConfig.storageBucket,
      messagingSenderId: fileConfig.messagingSenderId,
      appId: fileConfig.appId
    };
  }

  const env = import.meta.env;
  const apiKey = env.VITE_FIREBASE_API_KEY;
  const authDomain = env.VITE_FIREBASE_AUTH_DOMAIN;
  const projectId = env.VITE_FIREBASE_PROJECT_ID;

  if (apiKey && authDomain && projectId) {
    return {
      apiKey,
      authDomain,
      projectId,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_FIREBASE_APP_ID
    };
  }
  return null;
};

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

try {
  const config = getRuntimeFirebaseConfig();
  if (config) {
    app = getApps().length > 0 ? getApp() : initializeApp(config);
    auth = getAuth(app);
  } else if (getApps().length > 0) {
    app = getApp();
    auth = getAuth(app);
  }
} catch {
  app = null;
  auth = null;
}

const provider = new GoogleAuthProvider();
provider.setCustomParameters({
  prompt: 'select_account'
});

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const isFirebaseConfigured = (): boolean => Boolean(auth);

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
    (err as any).code = 'auth/configuration-missing';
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
