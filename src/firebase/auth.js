// ==============================================================================
// FIREBASE AUTHENTICATION WRAPPER
// Connects directly to Firebase Auth when configured; blocks mock fallbacks in production.
// ==============================================================================
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  verifyBeforeUpdateEmail,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  reload
} from 'firebase/auth';
import { auth, isFirebaseConfigured } from './config';

const OFFLINE_AUTH_KEY = 'ridemesh_offline_auth_user';

const assertLiveAuthReady = () => {
  if (isFirebaseConfigured && auth) return true;
  if (import.meta.env.DEV) return false;
  throw new Error('Firebase Authentication is not configured for this build.');
};

export const firebaseSignUp = async (email, password, fullName) => {
  if (assertLiveAuthReady()) {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    if (fullName) {
      await updateProfile(userCredential.user, { displayName: fullName });
    }
    try {
      await sendEmailVerification(userCredential.user);
    } catch {
      // Do not fail registration if verification email triggers rate limits
    }
    return userCredential.user;
  }

  // Dev-only fallback when Firebase keys are deliberately unset
  const mockUser = {
    uid: 'user_' + Date.now(),
    email,
    displayName: fullName || 'RideMesh Commuter',
    photoURL: '',
    emailVerified: false
  };
  localStorage.setItem(OFFLINE_AUTH_KEY, JSON.stringify(mockUser));
  return mockUser;
};

export const firebaseSignIn = async (email, password) => {
  if (assertLiveAuthReady()) {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    return userCredential.user;
  }

  const existing = localStorage.getItem(OFFLINE_AUTH_KEY);
  const user = existing
    ? JSON.parse(existing)
    : {
        uid: 'user_default',
        email,
        displayName: 'RideMesh Commuter',
        photoURL: '',
        emailVerified: true
      };
  localStorage.setItem(OFFLINE_AUTH_KEY, JSON.stringify(user));
  return user;
};

export const firebaseSignOut = async () => {
  if (isFirebaseConfigured && auth) {
    await signOut(auth);
  }
  localStorage.removeItem(OFFLINE_AUTH_KEY);
};

export const firebaseResetPassword = async (email) => {
  if (assertLiveAuthReady()) {
    return sendPasswordResetEmail(auth, email);
  }
  return true;
};

export const firebaseSendVerificationEmail = async () => {
  if (isFirebaseConfigured && auth?.currentUser) {
    await sendEmailVerification(auth.currentUser);
    return { success: true, email: auth.currentUser.email };
  }
  throw new Error('Sign in with a live Firebase account to verify your email.');
};

export const firebaseRefreshCurrentUser = async () => {
  if (isFirebaseConfigured && auth?.currentUser) {
    await reload(auth.currentUser);
    return auth.currentUser;
  }
  return null;
};

export const firebaseUpdateAuthProfile = async ({ displayName, photoURL }) => {
  if (isFirebaseConfigured && auth?.currentUser) {
    const patch = {};
    if (typeof displayName === 'string') patch.displayName = displayName;
    if (typeof photoURL === 'string') patch.photoURL = photoURL;
    if (Object.keys(patch).length > 0) {
      await updateProfile(auth.currentUser, patch);
    }
    return { success: true };
  }

  if (import.meta.env.DEV && !isFirebaseConfigured) {
    try {
      const stored = localStorage.getItem(OFFLINE_AUTH_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (typeof displayName === 'string') parsed.displayName = displayName;
        if (typeof photoURL === 'string') parsed.photoURL = photoURL;
        localStorage.setItem(OFFLINE_AUTH_KEY, JSON.stringify(parsed));
      }
    } catch {
      // ignore storage errors
    }
    return { success: true };
  }

  throw new Error('Authenticated Firebase session required to update profile.');
};

export const firebaseRequestEmailChange = async (newEmail) => {
  const cleanEmail = (newEmail || '').trim();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { success: false, error: 'Please enter a valid email address.' };
  }

  if (isFirebaseConfigured && auth?.currentUser) {
    try {
      await verifyBeforeUpdateEmail(auth.currentUser, cleanEmail);
      return {
        success: true,
        verificationSent: true,
        message: `Verification link sent to ${cleanEmail}. Confirm it in your inbox to complete the email change.`
      };
    } catch (error) {
      if (error?.code === 'auth/requires-recent-login') {
        return {
          success: false,
          requiresReauth: true,
          error: 'For security, please log out and sign back in before changing your email address.'
        };
      }
      return {
        success: false,
        error: error?.message || 'Unable to send email verification link right now.'
      };
    }
  }

  return {
    success: false,
    requiresFirebaseAuth: true,
    error: 'Email updates require live Firebase authentication verification.'
  };
};

export const firebaseSubscribeAuth = (callback) => {
  if (isFirebaseConfigured && auth) {
    return onAuthStateChanged(auth, callback);
  }

  if (import.meta.env.DEV) {
    const stored = localStorage.getItem(OFFLINE_AUTH_KEY);
    if (stored) {
      try {
        callback(JSON.parse(stored));
      } catch {
        callback(null);
      }
    } else {
      callback(null);
    }
  } else {
    callback(null);
  }

  return () => {};
};

export const firebaseGoogleSignIn = async () => {
  if (assertLiveAuthReady()) {
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, provider);
    return result.user;
  }

  const mockUser = {
    uid: 'user_google_' + Date.now(),
    email: 'rehan@ridemesh.dev',
    displayName: 'Mohd Rehan',
    photoURL: '',
    emailVerified: true
  };
  localStorage.setItem(OFFLINE_AUTH_KEY, JSON.stringify(mockUser));
  return mockUser;
};

export const firebaseAppleSignIn = async () => {
  return firebaseGoogleSignIn();
};
