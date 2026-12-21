// ==============================================================================
// STAGE C5: BACKEND CONFIGURATION LOADER (TEST MODE ONLY)
// Reads server/.env and validates safe defaults without logging secrets.
// ==============================================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { isTestRazorpayKeyId, isValidWebhookSecret } from './razorpayCrypto.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRoot = path.resolve(__dirname, '..');

let envLoaded = false;
export function ensureServerEnvLoaded() {
  if (envLoaded) return;
  envLoaded = true;
  const envPath = path.join(serverRoot, '.env');
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}

export function loadBackendConfig(env = process.env) {
  const port = Math.max(1, Number(env.PORT || 8787));
  const razorpayTestMode = String(env.RAZORPAY_TEST_MODE || 'false').toLowerCase() === 'true';
  const razorpayKeyId = String(env.RAZORPAY_KEY_ID || '').trim();
  const razorpayKeySecret = String(env.RAZORPAY_KEY_SECRET || '').trim();
  const razorpayWebhookSecret = String(env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const firebaseProjectId = String(env.FIREBASE_PROJECT_ID || 'ridemesh-8acbe').trim();
  const firebaseServiceAccountPath = String(env.FIREBASE_SERVICE_ACCOUNT_PATH || '').trim();
  const firebaseServiceAccountJson = String(env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();

  const defaultOrigins = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'capacitor://localhost',
    'http://localhost',
    'https://localhost'
  ];
  const allowedOrigins = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return {
    port,
    nodeEnv: String(env.NODE_ENV || 'development').trim(),
    razorpayTestMode,
    razorpayKeyId,
    razorpayKeySecret,
    razorpayWebhookSecret,
    isRazorpayConfigured:
      razorpayTestMode && isTestRazorpayKeyId(razorpayKeyId) && Boolean(razorpayKeySecret),
    isWebhookConfigured: isValidWebhookSecret(razorpayWebhookSecret),
    firebaseProjectId,
    firebaseServiceAccountPath,
    firebaseServiceAccountJson,
    allowedOrigins: allowedOrigins.length > 0 ? allowedOrigins : defaultOrigins,
    rateLimitWindowMs: Math.max(1000, Number(env.RATE_LIMIT_WINDOW_MS || 60000)),
    rateLimitMaxRequests: Math.max(5, Number(env.RATE_LIMIT_MAX_REQUESTS || 30))
  };
}
