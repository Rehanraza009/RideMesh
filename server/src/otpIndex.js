// ==============================================================================
// STAGE D1: RENDER FREE WEB SERVICE ENTRYPOINT FOR ISOLATED OTP BACKEND
// Runs ONLY OTP issuance/recovery/verification endpoints over HTTPS on Render.
// Never exposes Razorpay sandbox routes or logs secrets/OTPs/auth tokens.
// ==============================================================================
import { ensureServerEnvLoaded, loadOtpBackendConfig } from './config.js';
import { initFirebaseAdmin } from './firebaseAdmin.js';
import { createOtpApp } from './otpApp.js';

ensureServerEnvLoaded();
const config = loadOtpBackendConfig(process.env);
const adminInit = initFirebaseAdmin(config);

if (!adminInit.ready) {
  console.warn(`[RideMesh OTP Backend] ${adminInit.error}`);
}
if (!config.isOtpConfigured) {
  console.warn('[RideMesh OTP Backend] OTP_HMAC_SECRET or OTP_ENCRYPTION_KEY missing or invalid.');
}

const app = createOtpApp({
  config,
  adminAuth: adminInit.ready ? adminInit.auth : null,
  db: adminInit.ready ? adminInit.db : null,
  fieldValue: adminInit.ready ? adminInit.fieldValue : null
});

app.listen(config.otpPort, config.bindHost, () => {
  console.log(
    `[RideMesh OTP Backend] Listening on http://${config.bindHost}:${config.otpPort} ` +
      `(firebaseAdmin=${adminInit.ready}, otpCryptoReady=${config.isOtpConfigured})`
  );
});
