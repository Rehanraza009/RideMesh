// ==============================================================================
// STAGE C5: CONSTANT-TIME RAZORPAY SIGNATURE & TEST-KEY GUARDRAILS
// Uses Node built-in crypto.timingSafeEqual; enforces test-only rzp_test_ keys.
// ==============================================================================
import crypto from 'node:crypto';

export function isTestRazorpayKeyId(keyId) {
  return typeof keyId === 'string' && /^rzp_test_[a-zA-Z0-9]{6,}$/.test(keyId.trim());
}

export function isValidWebhookSecret(secret) {
  const s = String(secret || '').trim();
  if (s.length < 12) return false;
  const lower = s.toLowerCase();
  if (
    lower.startsWith('replace_with_') ||
    lower.startsWith('your_') ||
    lower.includes('placeholder')
  ) {
    return false;
  }
  return true;
}

export function assertRazorpayTestModeConfig({
  razorpayTestMode = false,
  keyId = '',
  keySecret = ''
} = {}) {
  if (!razorpayTestMode) {
    throw new Error('Razorpay Test Mode is disabled on the backend (set RAZORPAY_TEST_MODE=true).');
  }
  const cleanKeyId = String(keyId || '').trim();
  const cleanSecret = String(keySecret || '').trim();
  if (!cleanKeyId || !cleanSecret) {
    throw new Error('Razorpay Test credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured.');
  }
  if (cleanKeyId.startsWith('rzp_live_')) {
    throw new Error('Live Razorpay keys (rzp_live_*) are strictly blocked in Stage C5 Test Mode.');
  }
  if (!isTestRazorpayKeyId(cleanKeyId)) {
    throw new Error('RAZORPAY_KEY_ID must be a valid Razorpay Test Mode key starting with rzp_test_.');
  }
  return { keyId: cleanKeyId, keySecret: cleanSecret };
}

export function timingSafeHexEquals(expectedHex, providedHex) {
  const a = String(expectedHex || '').trim().toLowerCase();
  const b = String(providedHex || '').trim().toLowerCase();
  if (!/^[a-f0-9]+$/.test(a) || !/^[a-f0-9]+$/.test(b)) return false;
  if (a.length === 0 || a.length !== b.length || a.length % 2 !== 0) return false;
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function computeRazorpayPaymentSignature({ orderId, paymentId, keySecret }) {
  if (!orderId || !paymentId || !keySecret) {
    throw new Error('orderId, paymentId, and keySecret are required to compute HMAC signature.');
  }
  return crypto
    .createHmac('sha256', String(keySecret))
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

export function verifyRazorpayPaymentSignature({ orderId, paymentId, signature, keySecret }) {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const expected = computeRazorpayPaymentSignature({ orderId, paymentId, keySecret });
  return timingSafeHexEquals(expected, signature);
}

export function computeRazorpayWebhookSignature({ rawBody, webhookSecret }) {
  if (!webhookSecret) {
    throw new Error('RAZORPAY_WEBHOOK_SECRET is required for webhook signature computation.');
  }
  const bodyBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody || ''), 'utf8');
  return crypto.createHmac('sha256', String(webhookSecret)).update(bodyBuf).digest('hex');
}

export function verifyRazorpayWebhookSignature({ rawBody, signatureHeader, webhookSecret }) {
  if (!rawBody || !signatureHeader || !webhookSecret) return false;
  const expected = computeRazorpayWebhookSignature({ rawBody, webhookSecret });
  return timingSafeHexEquals(expected, signatureHeader);
}
