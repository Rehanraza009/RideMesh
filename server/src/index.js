// ==============================================================================
// STAGE C5: LOCAL NODE.JS SERVER ENTRYPOINT (RAZORPAY TEST MODE ONLY)
// ==============================================================================
import Razorpay from 'razorpay';
import { ensureServerEnvLoaded, loadBackendConfig } from './config.js';
import { initFirebaseAdmin } from './firebaseAdmin.js';
import { assertRazorpayTestModeConfig } from './razorpayCrypto.js';
import { createPaymentApp } from './app.js';

ensureServerEnvLoaded();
const config = loadBackendConfig(process.env);
const adminInit = initFirebaseAdmin(config);

let razorpayClient = null;
if (config.razorpayTestMode && config.razorpayKeyId && config.razorpayKeySecret) {
  try {
    const creds = assertRazorpayTestModeConfig({
      razorpayTestMode: config.razorpayTestMode,
      keyId: config.razorpayKeyId,
      keySecret: config.razorpayKeySecret
    });
    razorpayClient = new Razorpay({
      key_id: creds.keyId,
      key_secret: creds.keySecret
    });
  } catch (err) {
    console.warn(`[RideMesh Payment Backend] Razorpay disabled: ${err.message}`);
  }
}

if (!adminInit.ready) {
  console.warn(`[RideMesh Payment Backend] ${adminInit.error}`);
}

const app = createPaymentApp({
  config,
  adminAuth: adminInit.ready ? adminInit.auth : null,
  db: adminInit.ready ? adminInit.db : null,
  razorpayClient
});

app.listen(config.port, '127.0.0.1', () => {
  console.log(
    `[RideMesh Payment Backend] Listening on http://127.0.0.1:${config.port} ` +
      `(testMode=${config.razorpayTestMode}, razorpayReady=${Boolean(razorpayClient)}, firebaseAdmin=${adminInit.ready})`
  );
});
