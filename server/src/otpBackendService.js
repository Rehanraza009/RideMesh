// ==============================================================================
// STAGE D1: ATOMIC 4-DIGIT RIDE OTP SERVICE (FIREBASE ADMIN SDK + SPARK PLAN)
// Stores HMAC-SHA-256 verification digests & AES-256-GCM Passenger recovery
// ciphertexts exclusively in protected Firestore collection bookingOtps/{id}.
// Enforces booking generation binding, constant-time HMAC check, persistent
// failed-attempt lockouts, shared-ride isolation & atomic ride-start transition.
// ==============================================================================
import {
  assertOtpServerSecrets,
  computeBookingOtpHmac,
  decryptOtpForRecovery,
  encryptOtpForRecovery,
  generateFourDigitOtp,
  isValidFourDigitOtp,
  verifyBookingOtpHmac
} from './otpCrypto.js';

export const BOOKING_OTPS_COLLECTION = 'bookingOtps';
export const RIDE_REQUESTS_COLLECTION = 'rideRequests';
export const RIDES_COLLECTION = 'rides';
export const USERS_COLLECTION = 'users';

export const OTP_STATUS = {
  ACTIVE: 'ACTIVE',
  CONSUMED: 'CONSUMED',
  REPLACED: 'REPLACED',
  EXPIRED: 'EXPIRED',
  CANCELLED: 'CANCELLED'
};

export const ELIGIBLE_OTP_ISSUANCE_BOOKING_STATUSES = ['ACCEPTED', 'ARRIVING', 'ARRIVED'];

export class OtpHttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

function isCaptainApprovedProfile(userDoc) {
  if (!userDoc || typeof userDoc !== 'object') return false;
  const role = String(userDoc.role || '').trim().toLowerCase();
  const status = String(userDoc.captainVerificationStatus || '').trim().toUpperCase();
  return role === 'driver' && userDoc.verified === true && status === 'APPROVED';
}

function resolveBookingGeneration(reqData) {
  const gen = Number(reqData?.bookingGeneration);
  return Number.isInteger(gen) && gen >= 1 ? gen : 1;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const MAX_SCHEDULED_OTP_HORIZON_MS = 14 * 24 * 60 * 60 * 1000;

function parseTime12hOr24hToMinutes(timeStr) {
  const raw = String(timeStr || '').trim().toUpperCase();
  if (!raw) return null;
  const m12 = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (m12) {
    let hh = Number(m12[1]);
    const mm = Number(m12[2]);
    if (hh < 1 || hh > 12 || mm < 0 || mm > 59) return null;
    if (m12[3] === 'AM' && hh === 12) hh = 0;
    else if (m12[3] === 'PM' && hh !== 12) hh += 12;
    return hh * 60 + mm;
  }
  const m24 = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) {
    const hh = Number(m24[1]);
    const mm = Number(m24[2]);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
    return hh * 60 + mm;
  }
  return null;
}

export function resolveScheduledDepartureMs(rideData = null, reqData = null, nowMs = Date.now()) {
  const explicitRideMs = Number(rideData?.departureTimestampMs);
  if (Number.isFinite(explicitRideMs) && explicitRideMs > 0) return explicitRideMs;
  const explicitReqMs = Number(reqData?.departureTimestampMs);
  if (Number.isFinite(explicitReqMs) && explicitReqMs > 0) return explicitReqMs;

  const rawDate = String(rideData?.date || reqData?.date || '').trim();
  const rawTime = String(
    rideData?.departureTime || rideData?.time || reqData?.time || ''
  ).trim();
  if (!rawDate || !rawTime) return null;

  const mins = parseTime12hOr24hToMinutes(rawTime);
  if (mins === null) return null;

  const istNow = new Date(nowMs + IST_OFFSET_MS);
  let y = istNow.getUTCFullYear();
  let m = istNow.getUTCMonth() + 1;
  let d = istNow.getUTCDate();

  const lowerDate = rawDate.toLowerCase();
  if (lowerDate === 'today') {
    // keep today IST Y/M/D
  } else if (lowerDate === 'tomorrow') {
    const tomorrowIst = new Date(Date.UTC(y, m - 1, d + 1));
    y = tomorrowIst.getUTCFullYear();
    m = tomorrowIst.getUTCMonth() + 1;
    d = tomorrowIst.getUTCDate();
  } else {
    const isoMatch = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!isoMatch) return null;
    y = Number(isoMatch[1]);
    m = Number(isoMatch[2]);
    d = Number(isoMatch[3]);
  }

  const hours = Math.floor(mins / 60);
  const minutes = mins % 60;
  return Date.UTC(y, m - 1, d, hours, minutes, 0, 0) - IST_OFFSET_MS;
}

export function computeBookingOtpExpiresAtMs({ nowMs, otpTtlMs, rideData = null, reqData = null }) {
  const defaultExpiry = nowMs + otpTtlMs;
  const timingMode = String(rideData?.timingMode || '').trim().toLowerCase();
  const scheduledMs = resolveScheduledDepartureMs(rideData, reqData, nowMs);
  if (timingMode !== 'schedule' || !scheduledMs || scheduledMs <= nowMs) {
    return defaultExpiry;
  }
  const scheduledExpiry = scheduledMs + otpTtlMs;
  const cappedHorizon = nowMs + MAX_SCHEDULED_OTP_HORIZON_MS;
  return Math.max(defaultExpiry, Math.min(cappedHorizon, scheduledExpiry));
}

export function createOtpBackendService({
  db,
  config,
  fieldValue = null,
  nowMsFn = () => Date.now(),
  otpGenerator = generateFourDigitOtp,
  onOtpVerifiedHook = null
}) {
  const inFlightIssueLocks = new Map();
  const verifyMutexByBooking = new Map();

  function withSingleFlight(lockMap, key, taskFn) {
    const existing = lockMap.get(key);
    if (existing) return existing;
    const promise = Promise.resolve()
      .then(taskFn)
      .finally(() => {
        if (lockMap.get(key) === promise) {
          lockMap.delete(key);
        }
      });
    lockMap.set(key, promise);
    return promise;
  }

  function withSerializedLock(lockMap, key, taskFn) {
    const prev = lockMap.get(key) || Promise.resolve();
    const next = prev.catch(() => {}).then(taskFn);
    const tail = next.then(
      () => {
        if (lockMap.get(key) === tail) lockMap.delete(key);
      },
      () => {
        if (lockMap.get(key) === tail) lockMap.delete(key);
      }
    );
    lockMap.set(key, tail);
    return next;
  }

  function serverTs(nowMs) {
    if (fieldValue && typeof fieldValue.serverTimestamp === 'function') {
      return fieldValue.serverTimestamp();
    }
    return new Date(nowMs).toISOString();
  }

  function ensureDependencies() {
    if (!db || typeof db.runTransaction !== 'function') {
      throw new OtpHttpError(503, 'FIRESTORE_ADMIN_UNAVAILABLE', 'Verification database is unavailable.');
    }
    let secrets;
    try {
      secrets = assertOtpServerSecrets({
        hmacSecret: config?.otpHmacSecret,
        encryptionKey: config?.otpEncryptionKey
      });
    } catch (err) {
      throw new OtpHttpError(503, 'OTP_CRYPTO_UNCONFIGURED', err?.message || 'OTP crypto keys are not configured.');
    }
    return secrets;
  }

  function assertValidBookingId(rawBookingId) {
    if (typeof rawBookingId !== 'string') {
      throw new OtpHttpError(400, 'INVALID_BOOKING_ID', 'Booking ID must be a valid string.');
    }
    const bookingId = rawBookingId.trim();
    if (!bookingId || bookingId.length > 160 || bookingId.includes('/')) {
      throw new OtpHttpError(400, 'INVALID_BOOKING_ID', 'A valid booking ID is required.');
    }
    return bookingId;
  }

  const maxAttempts = Math.max(3, Number(config?.otpMaxFailedAttempts || 5));
  const lockoutMs = Math.max(30_000, Number(config?.otpLockoutMs || 300_000));
  const otpTtlMs = Math.max(60_000, Number(config?.otpTtlMs || 21_600_000));
  const replaceCooldownMs = Math.max(5_000, Number(config?.otpReplaceCooldownMs || 30_000));
  const maxReplacementsPerGen = Math.max(1, Number(config?.otpMaxReplacementsPerGeneration || 5));

  async function issueOrGetPassengerOtp({ bookingId: rawBookingId, actorUid, replace = false }) {
    const secrets = ensureDependencies();
    const bookingId = assertValidBookingId(rawBookingId);
    if (!actorUid) {
      throw new OtpHttpError(401, 'UNAUTHORIZED', 'Firebase authentication is required.');
    }

    const lockKey = `${bookingId}:${actorUid}:${replace ? 'replace' : 'issue'}`;
    return withSingleFlight(inFlightIssueLocks, lockKey, async () => {
      const nowMs = nowMsFn();
      const ts = serverTs(nowMs);
      const reqRef = db.collection(RIDE_REQUESTS_COLLECTION).doc(bookingId);
      const otpRef = db.collection(BOOKING_OTPS_COLLECTION).doc(bookingId);

      return db.runTransaction(async (tx) => {
        const reqSnap = await tx.get(reqRef);
        if (!reqSnap.exists) {
          throw new OtpHttpError(404, 'BOOKING_NOT_FOUND', 'Booking request not found.');
        }
        const reqData = reqSnap.data() || {};
        if (reqData.passengerId !== actorUid) {
          throw new OtpHttpError(403, 'UNAUTHORIZED_PASSENGER', 'Only the booking Passenger can access this ride OTP.');
        }
        if (!reqData.rideId || !reqData.driverId) {
          throw new OtpHttpError(409, 'BOOKING_INCOMPLETE', 'Booking is missing ride or Captain assignment.');
        }

        const rideRef = db.collection(RIDES_COLLECTION).doc(reqData.rideId);
        const [rideSnap, otpSnap] = await Promise.all([tx.get(rideRef), tx.get(otpRef)]);
        if (!rideSnap.exists) {
          throw new OtpHttpError(404, 'RIDE_NOT_FOUND', 'Associated ride no longer exists.');
        }
        const rideData = rideSnap.data() || {};
        const rideStatus = String(rideData.status || '').toUpperCase();
        if (rideStatus === 'CANCELLED' || rideStatus === 'COMPLETED') {
          throw new OtpHttpError(409, 'RIDE_CLOSED', `Ride is already ${rideStatus.toLowerCase()}.`);
        }

        const bookingStatus = String(reqData.status || '').toUpperCase();
        if (bookingStatus === 'PENDING') {
          throw new OtpHttpError(409, 'BOOKING_NOT_ACCEPTED', 'OTP is issued only after the Captain accepts your booking.');
        }
        if (bookingStatus === 'IN_PROGRESS' || reqData.otpVerified === true) {
          throw new OtpHttpError(409, 'BOOKING_ALREADY_STARTED', 'Ride OTP has already been verified and consumed.');
        }
        if (!ELIGIBLE_OTP_ISSUANCE_BOOKING_STATUSES.includes(bookingStatus)) {
          throw new OtpHttpError(
            409,
            'BOOKING_NOT_ELIGIBLE',
            `OTP is unavailable while booking status is ${bookingStatus || 'unknown'}.`
          );
        }

        const bookingGeneration = resolveBookingGeneration(reqData);
        const existing = otpSnap.exists ? otpSnap.data() || {} : null;
        const sameBinding =
          existing &&
          Number(existing.bookingGeneration || 1) === bookingGeneration &&
          existing.rideId === reqData.rideId &&
          existing.passengerId === reqData.passengerId &&
          existing.captainId === reqData.driverId;

        if (sameBinding && existing.status === OTP_STATUS.ACTIVE && Number(existing.expiresAtMs || 0) > nowMs && !replace) {
          const recoveredOtp = decryptOtpForRecovery({
            encryptionKey: secrets.encryptionKey,
            recoveryCiphertext: existing.recoveryCiphertext,
            bookingId,
            bookingGeneration,
            passengerId: reqData.passengerId
          });
          return {
            bookingId,
            bookingGeneration,
            bookingStatus,
            otp: recoveredOtp,
            status: OTP_STATUS.ACTIVE,
            issuedAtMs: Number(existing.issuedAtMs || nowMs),
            expiresAtMs: Number(existing.expiresAtMs),
            failedAttempts: Number(existing.failedAttempts || 0),
            lockedUntilMs: Number(existing.lockedUntilMs || 0),
            recovered: true
          };
        }

        let carryFailedAttempts = 0;
        let carryLockedUntilMs = 0;
        let carryLockoutCount = 0;
        let nextReplacementCount = 0;

        if (sameBinding) {
          carryFailedAttempts = Number(existing.failedAttempts || 0);
          carryLockedUntilMs = Number(existing.lockedUntilMs || 0);
          carryLockoutCount = Number(existing.lockoutCount || 0);

          if (carryLockedUntilMs > nowMs) {
            const retryAfterSeconds = Math.max(1, Math.ceil((carryLockedUntilMs - nowMs) / 1000));
            throw new OtpHttpError(
              429,
              'OTP_LOCKED',
              `OTP verification is temporarily locked. Try again in ${retryAfterSeconds}s.`,
              { lockedUntilMs: carryLockedUntilMs, retryAfterSeconds }
            );
          }

          if (replace) {
            const ageSinceIssued = nowMs - Number(existing.issuedAtMs || 0);
            if (existing.status === OTP_STATUS.ACTIVE && ageSinceIssued < replaceCooldownMs) {
              const waitSec = Math.max(1, Math.ceil((replaceCooldownMs - ageSinceIssued) / 1000));
              throw new OtpHttpError(
                429,
                'OTP_REPLACE_COOLDOWN',
                `Please wait ${waitSec}s before requesting a replacement OTP.`,
                { retryAfterSeconds: waitSec }
              );
            }
            nextReplacementCount = Number(existing.replacementCount || 0) + 1;
            if (nextReplacementCount > maxReplacementsPerGen) {
              throw new OtpHttpError(
                429,
                'OTP_REPLACE_LIMIT_REACHED',
                'Maximum OTP replacements reached for this booking.'
              );
            }
          } else if (existing.status === OTP_STATUS.CONSUMED) {
            throw new OtpHttpError(409, 'OTP_ALREADY_CONSUMED', 'OTP for this booking has already been consumed.');
          }
        }

        const freshOtp = String(otpGenerator());
        if (!isValidFourDigitOtp(freshOtp)) {
          throw new OtpHttpError(500, 'OTP_GENERATION_FAILED', 'Generated OTP did not satisfy 4-digit invariant.');
        }

        const otpHmac = computeBookingOtpHmac({
          hmacSecret: secrets.hmacSecret,
          bookingId,
          bookingGeneration,
          rideId: reqData.rideId,
          passengerId: reqData.passengerId,
          captainId: reqData.driverId,
          otp: freshOtp
        });
        const recoveryCiphertext = encryptOtpForRecovery({
          encryptionKey: secrets.encryptionKey,
          otp: freshOtp,
          bookingId,
          bookingGeneration,
          passengerId: reqData.passengerId
        });

        const expiresAtMs = computeBookingOtpExpiresAtMs({
          nowMs,
          otpTtlMs,
          rideData,
          reqData
        });
        tx.set(otpRef, {
          bookingId,
          bookingGeneration,
          rideId: reqData.rideId,
          passengerId: reqData.passengerId,
          captainId: reqData.driverId,
          otpHmac,
          recoveryCiphertext,
          status: OTP_STATUS.ACTIVE,
          failedAttempts: carryFailedAttempts,
          lockedUntilMs: carryLockedUntilMs,
          lockoutCount: carryLockoutCount,
          replacementCount: nextReplacementCount,
          issuedAt: ts,
          issuedAtMs: nowMs,
          expiresAtMs,
          replacedAtMs: replace && sameBinding ? nowMs : null,
          consumedAt: null,
          consumedAtMs: null,
          consumedByCaptainId: null,
          lastVerifyIdempotencyKey: null,
          updatedAt: ts,
          updatedAtMs: nowMs
        });

        return {
          bookingId,
          bookingGeneration,
          bookingStatus,
          otp: freshOtp,
          status: OTP_STATUS.ACTIVE,
          issuedAtMs: nowMs,
          expiresAtMs,
          failedAttempts: carryFailedAttempts,
          lockedUntilMs: carryLockedUntilMs,
          replaced: Boolean(replace && sameBinding),
          recovered: false
        };
      });
    });
  }

  async function getPassengerOtp({ bookingId: rawBookingId, actorUid }) {
    const secrets = ensureDependencies();
    const bookingId = assertValidBookingId(rawBookingId);
    if (!actorUid) {
      throw new OtpHttpError(401, 'UNAUTHORIZED', 'Firebase authentication is required.');
    }

    const reqSnap = await db.collection(RIDE_REQUESTS_COLLECTION).doc(bookingId).get();
    if (!reqSnap.exists) {
      throw new OtpHttpError(404, 'BOOKING_NOT_FOUND', 'Booking request not found.');
    }
    const reqData = reqSnap.data() || {};
    if (reqData.passengerId !== actorUid) {
      throw new OtpHttpError(403, 'UNAUTHORIZED_PASSENGER', 'Only the booking Passenger can view this OTP.');
    }

    const bookingStatus = String(reqData.status || '').toUpperCase();
    if (!ELIGIBLE_OTP_ISSUANCE_BOOKING_STATUSES.includes(bookingStatus) || reqData.otpVerified === true) {
      return {
        bookingId,
        bookingStatus,
        bookingGeneration: resolveBookingGeneration(reqData),
        otp: null,
        otpAvailable: false,
        otpVerified: Boolean(reqData.otpVerified),
        status: reqData.otpVerified ? OTP_STATUS.CONSUMED : bookingStatus
      };
    }

    const nowMs = nowMsFn();
    const otpSnap = await db.collection(BOOKING_OTPS_COLLECTION).doc(bookingId).get();
    if (!otpSnap.exists) {
      throw new OtpHttpError(404, 'OTP_NOT_ISSUED', 'Ride OTP has not been issued yet.');
    }
    const otpData = otpSnap.data() || {};
    const bookingGeneration = resolveBookingGeneration(reqData);
    const sameBinding =
      Number(otpData.bookingGeneration || 1) === bookingGeneration &&
      otpData.rideId === reqData.rideId &&
      otpData.passengerId === reqData.passengerId &&
      otpData.captainId === reqData.driverId;

    if (!sameBinding || otpData.status !== OTP_STATUS.ACTIVE) {
      throw new OtpHttpError(409, 'OTP_REISSUANCE_REQUIRED', 'Booking OTP needs fresh issuance.');
    }
    if (Number(otpData.expiresAtMs || 0) <= nowMs) {
      throw new OtpHttpError(410, 'OTP_EXPIRED', 'Current ride OTP expired. Request a new OTP.');
    }

    const otp = decryptOtpForRecovery({
      encryptionKey: secrets.encryptionKey,
      recoveryCiphertext: otpData.recoveryCiphertext,
      bookingId,
      bookingGeneration,
      passengerId: reqData.passengerId
    });

    return {
      bookingId,
      bookingStatus,
      bookingGeneration,
      otp,
      otpAvailable: true,
      status: OTP_STATUS.ACTIVE,
      issuedAtMs: Number(otpData.issuedAtMs || nowMs),
      expiresAtMs: Number(otpData.expiresAtMs),
      failedAttempts: Number(otpData.failedAttempts || 0),
      lockedUntilMs: Number(otpData.lockedUntilMs || 0)
    };
  }

  async function verifyOtpAndStartBooking({
    bookingId: rawBookingId,
    actorUid,
    otp: rawOtp,
    idempotencyKey: rawIdemKey = ''
  }) {
    const secrets = ensureDependencies();
    const bookingId = assertValidBookingId(rawBookingId);
    if (!actorUid) {
      throw new OtpHttpError(401, 'UNAUTHORIZED', 'Firebase authentication is required.');
    }

    if (typeof rawOtp !== 'string') {
      throw new OtpHttpError(400, 'INVALID_OTP_FORMAT', 'OTP must be a 4-digit numeric string.');
    }
    const otp = rawOtp.trim();
    if (!isValidFourDigitOtp(otp)) {
      throw new OtpHttpError(400, 'INVALID_OTP_FORMAT', 'Enter a valid 4-digit numeric OTP.');
    }
    const idempotencyKey = String(rawIdemKey || '').trim().slice(0, 120);

    return withSerializedLock(verifyMutexByBooking, bookingId, async () => {
      const nowMs = nowMsFn();
      const nowIso = new Date(nowMs).toISOString();
      const ts = serverTs(nowMs);

      const reqRef = db.collection(RIDE_REQUESTS_COLLECTION).doc(bookingId);
      const otpRef = db.collection(BOOKING_OTPS_COLLECTION).doc(bookingId);
      const captainUserRef = db.collection(USERS_COLLECTION).doc(actorUid);

      const txOutcome = await db.runTransaction(async (tx) => {
        const reqSnap = await tx.get(reqRef);
        if (!reqSnap.exists) {
          throw new OtpHttpError(404, 'BOOKING_NOT_FOUND', 'Booking request not found.');
        }
        const reqData = reqSnap.data() || {};
        if (reqData.driverId !== actorUid) {
          throw new OtpHttpError(403, 'UNAUTHORIZED_CAPTAIN', 'Only the assigned Captain can verify this booking OTP.');
        }
        if (!reqData.rideId || !reqData.passengerId) {
          throw new OtpHttpError(409, 'BOOKING_INCOMPLETE', 'Booking is missing ride or Passenger details.');
        }

        const rideRef = db.collection(RIDES_COLLECTION).doc(reqData.rideId);
        const [captainSnap, rideSnap, otpSnap] = await Promise.all([
          tx.get(captainUserRef),
          tx.get(rideRef),
          tx.get(otpRef)
        ]);

        const captainDoc = captainSnap.exists ? captainSnap.data() || {} : null;
        if (!isCaptainApprovedProfile(captainDoc)) {
          throw new OtpHttpError(403, 'CAPTAIN_NOT_APPROVED', 'OTP verification requires approved Captain status.');
        }
        if (!rideSnap.exists) {
          throw new OtpHttpError(404, 'RIDE_NOT_FOUND', 'Associated ride listing not found.');
        }
        const rideData = rideSnap.data() || {};
        const rideStatus = String(rideData.status || '').toUpperCase();
        if (rideStatus === 'CANCELLED' || rideStatus === 'COMPLETED') {
          throw new OtpHttpError(409, 'RIDE_CLOSED', `Ride is already ${rideStatus.toLowerCase()}.`);
        }

        const bookingStatus = String(reqData.status || '').toUpperCase();
        const otpData = otpSnap.exists ? otpSnap.data() || {} : null;

        // Lost-response idempotent recovery ONLY when matching exact verified idempotencyKey
        if (
          bookingStatus === 'IN_PROGRESS' &&
          otpData &&
          otpData.status === OTP_STATUS.CONSUMED &&
          otpData.consumedByCaptainId === actorUid &&
          idempotencyKey &&
          otpData.lastVerifyIdempotencyKey === idempotencyKey
        ) {
          return {
            outcome: 'RECOVERED',
            bookingId,
            rideId: reqData.rideId,
            bookingStatus: 'IN_PROGRESS',
            rideStatus: rideData.status || 'IN_PROGRESS',
            startedAt: reqData.startedAt || nowIso
          };
        }

        if (bookingStatus === 'IN_PROGRESS' || reqData.otpVerified === true || otpData?.status === OTP_STATUS.CONSUMED) {
          throw new OtpHttpError(
            409,
            'OTP_ALREADY_CONSUMED',
            'OTP has already been consumed and this booking is already started.'
          );
        }

        if (bookingStatus === 'ACCEPTED' || bookingStatus === 'ARRIVING') {
          throw new OtpHttpError(
            409,
            'ARRIVAL_REQUIRED',
            'Tap "At Pickup" (ARRIVED) before verifying the Passenger OTP.'
          );
        }

        if (bookingStatus !== 'ARRIVED') {
          throw new OtpHttpError(
            409,
            'INVALID_BOOKING_STATUS',
            `Cannot verify OTP while booking is in ${bookingStatus || 'unknown'} state.`
          );
        }

        if (!otpData) {
          throw new OtpHttpError(
            404,
            'OTP_NOT_ISSUED',
            'Passenger OTP has not been issued yet. Ask Passenger to open RideMesh to load their OTP.'
          );
        }

        const bookingGeneration = resolveBookingGeneration(reqData);
        if (
          Number(otpData.bookingGeneration || 1) !== bookingGeneration ||
          otpData.rideId !== reqData.rideId ||
          otpData.passengerId !== reqData.passengerId ||
          otpData.captainId !== actorUid
        ) {
          throw new OtpHttpError(409, 'OTP_STALE_BINDING', 'This OTP does not belong to the active booking generation.');
        }

        if (otpData.status === OTP_STATUS.REPLACED || otpData.status === OTP_STATUS.CANCELLED) {
          throw new OtpHttpError(409, 'OTP_REPLACED', 'This OTP was replaced or cancelled. Ask Passenger for their current OTP.');
        }

        if (otpData.status === OTP_STATUS.EXPIRED || Number(otpData.expiresAtMs || 0) <= nowMs) {
          tx.update(otpRef, {
            status: OTP_STATUS.EXPIRED,
            updatedAt: ts,
            updatedAtMs: nowMs
          });
          return { outcome: 'EXPIRED' };
        }

        const lockedUntilMs = Number(otpData.lockedUntilMs || 0);
        if (lockedUntilMs > nowMs) {
          return {
            outcome: 'LOCKED',
            failedAttempts: Number(otpData.failedAttempts || 0),
            lockedUntilMs
          };
        }

        const matched = verifyBookingOtpHmac({
          hmacSecret: secrets.hmacSecret,
          expectedHmacHex: otpData.otpHmac,
          bookingId,
          bookingGeneration,
          rideId: reqData.rideId,
          passengerId: reqData.passengerId,
          captainId: actorUid,
          otp
        });

        if (!matched) {
          // Reset count cleanly if previous lockout window has now elapsed before this attempt
          const prevAttempts =
            lockedUntilMs > 0 && lockedUntilMs <= nowMs ? 0 : Number(otpData.failedAttempts || 0);
          const nextFailed = prevAttempts + 1;
          const hitLock = nextFailed >= maxAttempts;
          const nextLockedUntilMs = hitLock ? nowMs + lockoutMs : 0;

          tx.update(otpRef, {
            failedAttempts: nextFailed,
            lockedUntilMs: nextLockedUntilMs,
            lockoutCount: hitLock ? Number(otpData.lockoutCount || 0) + 1 : Number(otpData.lockoutCount || 0),
            updatedAt: ts,
            updatedAtMs: nowMs
          });

          return {
            outcome: hitLock ? 'LOCKED_NOW' : 'INVALID_OTP',
            failedAttempts: nextFailed,
            attemptsRemaining: Math.max(0, maxAttempts - nextFailed),
            lockedUntilMs: nextLockedUntilMs
          };
        }

        tx.update(otpRef, {
          status: OTP_STATUS.CONSUMED,
          recoveryCiphertext: null,
          consumedAt: ts,
          consumedAtMs: nowMs,
          consumedByCaptainId: actorUid,
          lastVerifyIdempotencyKey: idempotencyKey || null,
          updatedAt: ts,
          updatedAtMs: nowMs
        });

        tx.update(reqRef, {
          status: 'IN_PROGRESS',
          otpVerified: true,
          otpVerifiedAt: nowIso,
          otpVerifiedGeneration: bookingGeneration,
          startedAt: nowIso,
          updatedAt: nowIso,
          serverUpdatedAt: ts
        });

        const existingStartedIds = Array.isArray(rideData.startedBookingIds) ? rideData.startedBookingIds : [];
        const nextStartedIds = existingStartedIds.includes(bookingId)
          ? existingStartedIds
          : [...existingStartedIds, bookingId];

        tx.update(rideRef, {
          status: 'IN_PROGRESS',
          startedAt: rideData.startedAt || nowIso,
          updatedAt: nowIso,
          serverUpdatedAt: ts,
          startedBookingIds: nextStartedIds,
          otpVerifiedCount: Math.max(nextStartedIds.length, Number(rideData.otpVerifiedCount || 0) + 1)
        });

        return {
          outcome: 'VERIFIED',
          bookingId,
          rideId: reqData.rideId,
          bookingStatus: 'IN_PROGRESS',
          rideStatus: 'IN_PROGRESS',
          startedAt: nowIso,
          otpVerifiedAt: nowIso
        };
      });

      if (txOutcome.outcome === 'EXPIRED') {
        throw new OtpHttpError(410, 'OTP_EXPIRED', 'This OTP has expired. Ask the Passenger to refresh their OTP.');
      }
      if (txOutcome.outcome === 'LOCKED' || txOutcome.outcome === 'LOCKED_NOW') {
        const retryAfterSeconds = Math.max(1, Math.ceil((txOutcome.lockedUntilMs - nowMs) / 1000));
        throw new OtpHttpError(
          429,
          'OTP_LOCKED',
          `Too many incorrect OTP attempts. Try again in ${retryAfterSeconds}s.`,
          {
            failedAttempts: txOutcome.failedAttempts,
            lockedUntilMs: txOutcome.lockedUntilMs,
            retryAfterSeconds
          }
        );
      }
      if (txOutcome.outcome === 'INVALID_OTP') {
        throw new OtpHttpError(
          401,
          'INVALID_OTP',
          `Incorrect OTP. ${txOutcome.attemptsRemaining} attempt(s) remaining before temporary lockout.`,
          {
            failedAttempts: txOutcome.failedAttempts,
            attemptsRemaining: txOutcome.attemptsRemaining
          }
        );
      }

      // Stage D2.3: Non-blocking, feature-gated notification hook after OTP commit.
      // Never delays OTP response or rolls back ride start on notification failure.
      if (txOutcome.outcome === 'VERIFIED' && typeof onOtpVerifiedHook === 'function') {
        queueMicrotask(() => {
          Promise.resolve(
            onOtpVerifiedHook({
              actorUid,
              bookingId,
              rideId: txOutcome.rideId
            })
          ).catch(() => {});
        });
      }

      return txOutcome;
    });
  }

  return {
    issueOrGetPassengerOtp,
    getPassengerOtp,
    verifyOtpAndStartBooking
  };
}
