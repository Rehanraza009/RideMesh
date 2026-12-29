// ==============================================================================
// STAGE C5: FIREBASE ADMIN SDK INITIALIZER (SPARK PLAN COMPATIBLE)
// Supports explicit service account credentials or Firebase Emulator Suite.
// ==============================================================================
import fs from 'node:fs';
import path from 'node:path';
import admin from 'firebase-admin';

export function initFirebaseAdmin(config) {
  if (admin.apps.length > 0) {
    const existing = admin.app();
    return {
      ready: true,
      app: existing,
      auth: existing.auth(),
      db: existing.firestore(),
      fieldValue: admin.firestore.FieldValue,
      mode: process.env.FIRESTORE_EMULATOR_HOST ? 'emulator' : 'service-account'
    };
  }

  const projectId = config?.firebaseProjectId || 'ridemesh-8acbe';

  try {
    if (config?.firebaseServiceAccountJson) {
      const parsed = JSON.parse(config.firebaseServiceAccountJson);
      const app = admin.initializeApp({
        credential: admin.credential.cert(parsed),
        projectId: parsed.project_id || projectId
      });
      return {
        ready: true,
        app,
        auth: app.auth(),
        db: app.firestore(),
        fieldValue: admin.firestore.FieldValue,
        mode: 'service-account-json'
      };
    }

    if (config?.firebaseServiceAccountPath) {
      const resolved = path.resolve(config.firebaseServiceAccountPath);
      if (!fs.existsSync(resolved)) {
        return {
          ready: false,
          error: `Firebase service account file not found at configured path.`
        };
      }
      const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
      const app = admin.initializeApp({
        credential: admin.credential.cert(parsed),
        projectId: parsed.project_id || projectId
      });
      return {
        ready: true,
        app,
        auth: app.auth(),
        db: app.firestore(),
        fieldValue: admin.firestore.FieldValue,
        mode: 'service-account-file'
      };
    }

    if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      const app = admin.initializeApp({ projectId });
      return {
        ready: true,
        app,
        auth: app.auth(),
        db: app.firestore(),
        fieldValue: admin.firestore.FieldValue,
        mode: 'emulator'
      };
    }

    if (process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
      const app = admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        projectId
      });
      return {
        ready: true,
        app,
        auth: app.auth(),
        db: app.firestore(),
        fieldValue: admin.firestore.FieldValue,
        mode: 'adc'
      };
    }

    return {
      ready: false,
      error:
        'Firebase Admin credentials are not configured. Set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON (or emulator env vars for local testing).'
    };
  } catch (err) {
    return {
      ready: false,
      error: `Unable to initialize Firebase Admin SDK: ${err?.message || 'configuration error'}`
    };
  }
}

// Stage D2.3: Strictly isolated named Firebase Admin instance for FCM Notifications.
// Never falls back to OTP service account secrets in production; missing creds never throw.
export function initNotificationFirebaseAdmin(config, { appName = 'ridemesh-notifications' } = {}) {
  const existing = admin.apps.find((a) => a && a.name === appName);
  if (existing) {
    return {
      ready: true,
      app: existing,
      auth: existing.auth(),
      db: existing.firestore(),
      messaging: typeof existing.messaging === 'function' ? existing.messaging() : null,
      fieldValue: admin.firestore.FieldValue,
      mode: process.env.FIRESTORE_EMULATOR_HOST ? 'emulator' : 'named-service-account'
    };
  }

  const projectId = config?.firebaseProjectId || 'ridemesh-8acbe';

  try {
    if (config?.notificationServiceAccountJson) {
      const parsed = JSON.parse(config.notificationServiceAccountJson);
      const app = admin.initializeApp(
        {
          credential: admin.credential.cert(parsed),
          projectId: parsed.project_id || projectId
        },
        appName
      );
      return {
        ready: true,
        app,
        auth: app.auth(),
        db: app.firestore(),
        messaging: typeof app.messaging === 'function' ? app.messaging() : null,
        fieldValue: admin.firestore.FieldValue,
        mode: 'service-account-json'
      };
    }

    if (config?.notificationServiceAccountPath) {
      const resolved = path.resolve(config.notificationServiceAccountPath);
      if (!fs.existsSync(resolved)) {
        return {
          ready: false,
          error: 'Notification Firebase service account file not found at configured path.'
        };
      }
      const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
      const app = admin.initializeApp(
        {
          credential: admin.credential.cert(parsed),
          projectId: parsed.project_id || projectId
        },
        appName
      );
      return {
        ready: true,
        app,
        auth: app.auth(),
        db: app.firestore(),
        messaging: typeof app.messaging === 'function' ? app.messaging() : null,
        fieldValue: admin.firestore.FieldValue,
        mode: 'service-account-file'
      };
    }

    if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      const app = admin.initializeApp({ projectId }, appName);
      return {
        ready: true,
        app,
        auth: app.auth(),
        db: app.firestore(),
        messaging: null,
        fieldValue: admin.firestore.FieldValue,
        mode: 'emulator'
      };
    }

    return {
      ready: false,
      error: 'FCM_FIREBASE_SERVICE_ACCOUNT_JSON is not configured. Notification dispatch stays inactive.'
    };
  } catch (err) {
    return {
      ready: false,
      error: `Unable to initialize notification Firebase Admin SDK: ${err?.message || 'configuration error'}`
    };
  }
}
