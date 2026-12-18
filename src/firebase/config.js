// ==============================================================================
// RIDEMESH CENTRALIZED FIREBASE INITIALIZATION & CONFIGURATION
// Connects cleanly to project ridemesh-8acbe with Spark-plan Storage guard.
// ==============================================================================
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, browserLocalPersistence, setPersistence, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage, connectStorageEmulator } from 'firebase/storage';
import { getMessaging, isSupported } from 'firebase/messaging';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

// Check if credentials have been populated with valid values
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.apiKey !== 'your_api_key_here' &&
  firebaseConfig.projectId &&
  firebaseConfig.projectId !== 'your_project_id'
);

// Spark (Free) Plan: Storage remains disabled unless explicitly enabled
export const isStorageEnabled = Boolean(
  isFirebaseConfigured &&
  import.meta.env.VITE_FIREBASE_STORAGE_ENABLED === 'true' &&
  firebaseConfig.storageBucket &&
  !firebaseConfig.storageBucket.includes('your_project_id')
);

let app = null;
let auth = null;
let db = null;
let storage = null;
let messaging = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    auth = getAuth(app);
    setPersistence(auth, browserLocalPersistence).catch(() => {
      // Keep default persistence if WebView/private mode restricts browserLocalPersistence
    });
    db = getFirestore(app);

    if (isStorageEnabled) {
      storage = getStorage(app);
    }

    // Optional local Firebase Emulator Suite wiring (strictly excluded from production builds)
    if ((import.meta.env.DEV || import.meta.env.MODE === 'emulator') && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
      try {
        const emuHost = import.meta.env.VITE_FIREBASE_EMULATOR_HOST || '127.0.0.1';
        connectAuthEmulator(auth, `http://${emuHost}:9099`, { disableWarnings: true });
        connectFirestoreEmulator(db, emuHost, 8080);
        if (storage) {
          connectStorageEmulator(storage, emuHost, 9199);
        }
      } catch {
        // Ignore duplicate emulator hookups during Vite HMR
      }
    }

    // Initialize Messaging if supported in current client environment
    isSupported().then((supported) => {
      if (supported) {
        messaging = getMessaging(app);
      }
    }).catch(() => {
      // Messaging not supported or permission blocked in webview/offline
    });
  } catch (error) {
    console.warn('[RideMesh] Firebase initialization warning:', error.message);
  }
} else if (import.meta.env.DEV) {
  console.info(
    '[RideMesh] Firebase config not detected. Add VITE_FIREBASE_* keys to .env to connect live project.'
  );
}

export { app, auth, db, storage, messaging };
export default app;
