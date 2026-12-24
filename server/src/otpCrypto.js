// ==============================================================================
// STAGE D1: CRYPTOGRAPHIC 4-DIGIT OTP GENERATION, HMAC & RECOVERY ENCRYPTION
// Uses Node.js built-in crypto (randomInt, HKDF-SHA-256, HMAC-SHA-256,
// timingSafeEqual, and AES-256-GCM authenticated encryption with booking AAD).
// ==============================================================================
import crypto from 'node:crypto';

const OTP_HMAC_DOMAIN = 'RideMesh-OTP-HMAC-v1';
const OTP_AES_DOMAIN = 'RideMesh-OTP-Recovery-v1';

export function isValidFourDigitOtp(otp) {
  return typeof otp === 'string' && /^\d{4}$/.test(otp);
}

export function generateFourDigitOtp() {
  const num = crypto.randomInt(0, 10000);
  return String(num).padStart(4, '0');
}

export function isNonPlaceholderSecret(secret, minLength = 32) {
  const clean = String(secret || '').trim();
  if (clean.length < minLength) return false;
  const lower = clean.toLowerCase();
  if (
    lower.startsWith('replace_with_') ||
    lower.startsWith('your_') ||
    lower.includes('placeholder') ||
    lower.includes('changeme') ||
    lower.includes('example')
  ) {
    return false;
  }
  return true;
}

export function assertOtpServerSecrets({ hmacSecret = '', encryptionKey = '' } = {}) {
  const cleanHmac = String(hmacSecret || '').trim();
  const cleanEnc = String(encryptionKey || '').trim();
  if (!isNonPlaceholderSecret(cleanHmac, 32)) {
    throw new Error(
      'OTP_HMAC_SECRET is missing or weak. Provide a non-placeholder secret of at least 32 characters.'
    );
  }
  if (!isNonPlaceholderSecret(cleanEnc, 32)) {
    throw new Error(
      'OTP_ENCRYPTION_KEY is missing or weak. Provide a non-placeholder secret of at least 32 characters.'
    );
  }
  if (cleanHmac === cleanEnc) {
    throw new Error('OTP_HMAC_SECRET and OTP_ENCRYPTION_KEY must be distinct server secrets.');
  }
  return { hmacSecret: cleanHmac, encryptionKey: cleanEnc };
}

function deriveSubkey(rootSecret, saltLabel, infoLabel) {
  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(String(rootSecret), 'utf8'),
      Buffer.from(saltLabel, 'utf8'),
      Buffer.from(infoLabel, 'utf8'),
      32
    )
  );
}

function buildBookingContextString({ bookingId, bookingGeneration, rideId, passengerId, captainId }) {
  const gen = Number(bookingGeneration || 1);
  if (!bookingId || !Number.isInteger(gen) || gen < 1 || !rideId || !passengerId || !captainId) {
    throw new Error('Incomplete OTP booking binding context.');
  }
  return [
    OTP_HMAC_DOMAIN,
    String(bookingId).trim(),
    String(gen),
    String(rideId).trim(),
    String(passengerId).trim(),
    String(captainId).trim()
  ].join('|');
}

export function computeBookingOtpHmac({
  hmacSecret,
  bookingId,
  bookingGeneration,
  rideId,
  passengerId,
  captainId,
  otp
}) {
  if (!isNonPlaceholderSecret(hmacSecret, 32)) {
    throw new Error('Valid OTP_HMAC_SECRET is required.');
  }
  if (!isValidFourDigitOtp(otp)) {
    throw new Error('OTP must be a 4-digit numeric string preserving leading zeros.');
  }
  const subkey = deriveSubkey(hmacSecret, 'RideMesh-OTP-HMAC-Salt-v1', OTP_HMAC_DOMAIN);
  const context = buildBookingContextString({
    bookingId,
    bookingGeneration,
    rideId,
    passengerId,
    captainId
  });
  return crypto.createHmac('sha256', subkey).update(`${context}|${otp}`).digest('hex');
}

export function verifyBookingOtpHmac({
  hmacSecret,
  expectedHmacHex,
  bookingId,
  bookingGeneration,
  rideId,
  passengerId,
  captainId,
  otp
}) {
  if (!isValidFourDigitOtp(otp)) return false;
  const cleanExpected = String(expectedHmacHex || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanExpected)) return false;
  const actualHex = computeBookingOtpHmac({
    hmacSecret,
    bookingId,
    bookingGeneration,
    rideId,
    passengerId,
    captainId,
    otp
  });
  const bufExpected = Buffer.from(cleanExpected, 'hex');
  const bufActual = Buffer.from(actualHex, 'hex');
  if (bufExpected.length !== bufActual.length) return false;
  return crypto.timingSafeEqual(bufExpected, bufActual);
}

function buildRecoveryAad({ bookingId, bookingGeneration, passengerId }) {
  return Buffer.from(
    `${OTP_AES_DOMAIN}|${String(bookingId).trim()}|${Number(bookingGeneration || 1)}|${String(passengerId).trim()}`,
    'utf8'
  );
}

export function encryptOtpForRecovery({
  encryptionKey,
  otp,
  bookingId,
  bookingGeneration,
  passengerId
}) {
  if (!isNonPlaceholderSecret(encryptionKey, 32)) {
    throw new Error('Valid OTP_ENCRYPTION_KEY is required.');
  }
  if (!isValidFourDigitOtp(otp)) {
    throw new Error('OTP must be a 4-digit numeric string.');
  }
  const aesKey = deriveSubkey(encryptionKey, 'RideMesh-OTP-AES-Salt-v1', OTP_AES_DOMAIN);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
  cipher.setAAD(buildRecoveryAad({ bookingId, bookingGeneration, passengerId }));
  const encrypted = Buffer.concat([cipher.update(otp, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    v: 1,
    iv: iv.toString('base64url'),
    tag: authTag.toString('base64url'),
    data: encrypted.toString('base64url')
  };
}

export function decryptOtpForRecovery({
  encryptionKey,
  recoveryCiphertext,
  bookingId,
  bookingGeneration,
  passengerId
}) {
  if (!isNonPlaceholderSecret(encryptionKey, 32)) {
    throw new Error('Valid OTP_ENCRYPTION_KEY is required.');
  }
  if (
    !recoveryCiphertext ||
    typeof recoveryCiphertext !== 'object' ||
    !recoveryCiphertext.iv ||
    !recoveryCiphertext.tag ||
    !recoveryCiphertext.data
  ) {
    throw new Error('Encrypted OTP recovery payload is missing or malformed.');
  }
  const aesKey = deriveSubkey(encryptionKey, 'RideMesh-OTP-AES-Salt-v1', OTP_AES_DOMAIN);
  const iv = Buffer.from(String(recoveryCiphertext.iv), 'base64url');
  const tag = Buffer.from(String(recoveryCiphertext.tag), 'base64url');
  const data = Buffer.from(String(recoveryCiphertext.data), 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
  decipher.setAuthTag(tag);
  decipher.setAAD(buildRecoveryAad({ bookingId, bookingGeneration, passengerId }));
  const plaintext = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  if (!isValidFourDigitOtp(plaintext)) {
    throw new Error('Decrypted OTP failed format integrity check.');
  }
  return plaintext;
}
