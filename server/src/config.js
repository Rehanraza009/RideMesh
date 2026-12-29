// ==============================================================================
// STAGE C5: BACKEND CONFIGURATION LOADER (TEST MODE ONLY)
// Reads server/.env and validates safe defaults without logging secrets.
// ==============================================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { isTestRazorpayKeyId, isValidWebhookSecret } from './razorpayCrypto.js';
import { isNonPlaceholderSecret } from './otpCrypto.js';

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

export function loadOtpBackendConfig(env = process.env) {
  const port = Math.max(1, Number(env.PORT || env.OTP_PORT || 8788));
  const firebaseProjectId = String(env.FIREBASE_PROJECT_ID || 'ridemesh-8acbe').trim();
  const firebaseServiceAccountPath = String(env.FIREBASE_SERVICE_ACCOUNT_PATH || '').trim();
  const firebaseServiceAccountJson = String(env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();

  const otpHmacSecret = String(env.OTP_HMAC_SECRET || '').trim();
  const otpEncryptionKey = String(env.OTP_ENCRYPTION_KEY || '').trim();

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
    otpPort: port,
    bindHost: String(env.HOST || '0.0.0.0').trim(),
    nodeEnv: String(env.NODE_ENV || 'development').trim(),
    firebaseProjectId,
    firebaseServiceAccountPath,
    firebaseServiceAccountJson,
    otpHmacSecret,
    otpEncryptionKey,
    isOtpConfigured:
      isNonPlaceholderSecret(otpHmacSecret, 32) &&
      isNonPlaceholderSecret(otpEncryptionKey, 32) &&
      otpHmacSecret !== otpEncryptionKey,
    otpMaxFailedAttempts: Math.max(3, Math.min(10, Number(env.OTP_MAX_ATTEMPTS || 5))),
    otpLockoutMs: Math.max(30, Number(env.OTP_LOCKOUT_SECONDS || 300)) * 1000,
    otpTtlMs: Math.max(300, Number(env.OTP_TTL_SECONDS || 21600)) * 1000,
    otpReplaceCooldownMs: Math.max(5, Number(env.OTP_REPLACE_COOLDOWN_SECONDS || 30)) * 1000,
    otpMaxReplacementsPerGeneration: Math.max(1, Number(env.OTP_MAX_REPLACEMENTS || 5)),
    allowedOrigins: allowedOrigins.length > 0 ? allowedOrigins : defaultOrigins,
    rateLimitWindowMs: Math.max(1000, Number(env.RATE_LIMIT_WINDOW_MS || 60000)),
    rateLimitMaxRequests: Math.max(10, Number(env.RATE_LIMIT_MAX_REQUESTS || 60)),
    userBookingRateLimitMax: Math.max(5, Number(env.OTP_USER_BOOKING_RATE_LIMIT_MAX || 20))
  };
}

export function loadNotificationBackendConfig(env = process.env) {
  const otpBase = loadOtpBackendConfig(env);
  return {
    firebaseProjectId: otpBase.firebaseProjectId,
    notificationServiceAccountJson: String(env.FCM_FIREBASE_SERVICE_ACCOUNT_JSON || '').trim(),
    notificationServiceAccountPath: String(env.FCM_FIREBASE_SERVICE_ACCOUNT_PATH || '').trim(),
    notificationsEnabled: String(env.ENABLE_PUSH_NOTIFICATIONS || 'false').trim().toLowerCase() === 'true',
    maxActiveDevicesPerUser: Math.max(1, Math.min(10, Number(env.NOTIFICATION_MAX_DEVICES_PER_USER || 5))),
    dispatchLeaseMs: Math.max(5000, Number(env.NOTIFICATION_LEASE_MS || 30000)),
    dispatchMaxAttempts: Math.max(1, Math.min(8, Number(env.NOTIFICATION_MAX_RETRIES || 4))),
    dispatchBaseBackoffMs: Math.max(1000, Number(env.NOTIFICATION_BASE_BACKOFF_MS || 15000)),
    nearbyThresholdMeters: 250,
    gpsMaxStalenessMs: 75000,
    gpsMaxAccuracyMeters: 80,
    reconcileLimit: 10,
    allowedOrigins: otpBase.allowedOrigins,
    rateLimitWindowMs: otpBase.rateLimitWindowMs,
    rateLimitMaxRequests: Math.max(10, Number(env.NOTIFICATION_RATE_LIMIT_MAX || 60)),
    userActionRateLimitMax: Math.max(5, Number(env.NOTIFICATION_USER_RATE_LIMIT_MAX || 30))
  };
}
