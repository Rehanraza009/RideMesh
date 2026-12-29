// ==============================================================================
// STAGE D1 + D2.3: RENDER FREE WEB SERVICE ENTRYPOINT
// Hosts isolated /api/otp/* AND /api/notifications/* routes using SEPARATE
// named Firebase Admin credentials so OTP IAM permissions stay untouched.
// Notification init failures never prevent OTP startup; Razorpay stays unmounted.
// ==============================================================================
import {
  ensureServerEnvLoaded,
  loadNotificationBackendConfig,
  loadOtpBackendConfig
} from './config.js';
import { initFirebaseAdmin, initNotificationFirebaseAdmin } from './firebaseAdmin.js';
import { createOtpApp } from './otpApp.js';
import { createNotificationRouter } from './notificationApp.js';
import { NOTIFICATION_EVENTS } from './notificationRules.js';

ensureServerEnvLoaded();
const config = loadOtpBackendConfig(process.env);
const adminInit = initFirebaseAdmin(config);

if (!adminInit.ready) {
  console.warn(`[RideMesh OTP Backend] ${adminInit.error}`);
}
if (!config.isOtpConfigured) {
  console.warn('[RideMesh OTP Backend] OTP_HMAC_SECRET or OTP_ENCRYPTION_KEY missing or invalid.');
}

// Stage D2.3: Separate isolated notification module; never throws or blocks OTP boot.
const notifyConfig = loadNotificationBackendConfig(process.env);
let notifyAdminInit = { ready: false, error: 'Notifications disabled.' };
try {
  notifyAdminInit = initNotificationFirebaseAdmin(notifyConfig);
  if (!notifyAdminInit.ready) {
    console.warn(`[RideMesh Notification Module] ${notifyAdminInit.error}`);
  }
} catch (err) {
  console.warn(`[RideMesh Notification Module] Disabled safely: ${err?.message || 'init error'}`);
}

const notificationModule = createNotificationRouter({
  config: notifyConfig,
  notificationAuth: notifyAdminInit.ready ? notifyAdminInit.auth : null,
  notificationDb: notifyAdminInit.ready ? notifyAdminInit.db : null,
  notificationMessaging: notifyAdminInit.ready ? notifyAdminInit.messaging : null,
  fieldValue: notifyAdminInit.ready ? notifyAdminInit.fieldValue : null
});

const onOtpVerifiedHook =
  notifyConfig.notificationsEnabled && notifyAdminInit.ready
    ? ({ actorUid, bookingId, rideId }) => {
        setImmediate(() => {
          notificationModule.dispatchService
            .dispatchAuthorizedEvent({
              actorUid,
              eventType: NOTIFICATION_EVENTS.RIDE_STARTED,
              bookingId,
              rideId,
              bypassActorRoleCheckForTrustedServer: true
            })
            .catch(() => {});
        });
      }
    : null;

const app = createOtpApp({
  config,
  adminAuth: adminInit.ready ? adminInit.auth : null,
  db: adminInit.ready ? adminInit.db : null,
  fieldValue: adminInit.ready ? adminInit.fieldValue : null,
  onOtpVerifiedHook,
  notificationRouter: notificationModule.router
});

app.listen(config.otpPort, config.bindHost, () => {
  console.log(
    `[RideMesh Hosted Backend] Listening on http://${config.bindHost}:${config.otpPort} ` +
      `(otpAdmin=${adminInit.ready}, otpCryptoReady=${config.isOtpConfigured}, ` +
      `notifyAdmin=${notifyAdminInit.ready}, pushEnabled=${notifyConfig.notificationsEnabled})`
  );
});
