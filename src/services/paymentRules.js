// ==============================================================================
// STAGE C1: PAYMENT VALIDATION RULES & LIFECYCLE STATE MACHINE
// Pure domain module shared by React services, unit tests, and security checks.
// Uses integer paise exclusively; preserves Razorpay Test disabled by default.
// ==============================================================================

export const STAGE_C1_PAYMENT_METHODS = {
  CASH: 'CASH',
  DIRECT_UPI: 'DIRECT_UPI',
  RAZORPAY_TEST: 'RAZORPAY_TEST'
};

export const ALLOWED_C1_METHODS = Object.values(STAGE_C1_PAYMENT_METHODS);

export const PAYMENT_STATES = {
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  AWAITING_CONFIRMATION: 'AWAITING_CONFIRMATION',
  PAID: 'PAID',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED'
};

export const VERIFICATION_TYPES = {
  NONE: 'NONE',
  CAPTAIN_MANUAL_CONFIRMATION: 'CAPTAIN_MANUAL_CONFIRMATION',
  GATEWAY_TEST_UNVERIFIED: 'GATEWAY_TEST_UNVERIFIED',
  GATEWAY_TEST_SERVER_VERIFIED: 'GATEWAY_TEST_SERVER_VERIFIED',
  SERVER_VERIFIED: 'SERVER_VERIFIED'
};

export const PAYMENT_ENVIRONMENTS = {
  PRODUCTION: 'PRODUCTION',
  TEST: 'TEST'
};

export const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9][a-zA-Z0-9.-]{1,31}$/;

/**
 * Validate standard UPI VPA format (e.g. name@okaxis, 9876543210@ybl).
 */
export function isValidUpiId(upiId) {
  if (typeof upiId !== 'string') return false;
  const trimmed = upiId.trim();
  if (!UPI_ID_REGEX.test(trimmed)) return false;
  const [, handle] = trimmed.split('@');
  if (!handle || handle.includes('..') || handle.endsWith('.') || handle.endsWith('-')) return false;
  return true;
}

/**
 * Safely encode an Android UPI deep-link intent using authoritative paise amount.
 */
export function buildUpiPaymentUri({ upiId, payeeName = 'RideMesh Captain', amountInPaise, bookingId = '', note = '' }) {
  const cleanUpi = String(upiId || '').trim();
  if (!isValidUpiId(cleanUpi)) {
    throw new Error('Captain UPI ID is missing or invalid.');
  }
  if (!Number.isInteger(amountInPaise) || amountInPaise <= 0) {
    throw new Error('Authoritative payment amount must be positive.');
  }

  const amountStr = (amountInPaise / 100).toFixed(2);
  const cleanName = String(payeeName || 'RideMesh Captain').trim().slice(0, 60) || 'RideMesh Captain';
  const cleanNote = String(note || (bookingId ? `RideMesh Ride ${String(bookingId).slice(-8)}` : 'RideMesh Ride Payment'))
    .trim()
    .slice(0, 80);

  const params = new URLSearchParams({
    pa: cleanUpi,
    pn: cleanName,
    am: amountStr,
    cu: 'INR',
    tn: cleanNote
  });
  if (bookingId) {
    params.set('tr', String(bookingId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 35));
  }
  return `upi://pay?${params.toString()}`;
}

/**
 * Passengers may switch between CASH and DIRECT_UPI only while PENDING/FAILED and unverified.
 */
export function canPassengerSwitchPaymentMethod(paymentDoc) {
  if (!paymentDoc) return true;
  return (
    [PAYMENT_STATES.PENDING, PAYMENT_STATES.FAILED].includes(paymentDoc.paymentStatus) &&
    paymentDoc.verificationType === VERIFICATION_TYPES.NONE
  );
}

/**
 * Format integer paise cleanly in INR (e.g. ₹33 or ₹145.50).
 */
export function formatInrFromPaise(amountInPaise) {
  if (!Number.isInteger(amountInPaise) || amountInPaise < 0) return '₹0';
  const rupees = amountInPaise / 100;
  return amountInPaise % 100 === 0 ? `₹${rupees}` : `₹${rupees.toFixed(2)}`;
}

/**
 * Razorpay Test Mode feature flag (disabled until dedicated Stage C2 integration).
 * Live mode is never enabled on Spark client builds without server-side verification.
 */
export function isRazorpayTestEnabled(envObj = null) {
  const source = envObj || (typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {});
  return String(source?.VITE_ENABLE_RAZORPAY_TEST || '').toLowerCase() === 'true';
}

/**
 * Convert INR rupee amount safely into integer paise.
 * @param {number|string} amountInr
 * @returns {number} Integer paise (>= 0), or NaN if invalid
 */
export function rupeesToPaise(amountInr) {
  const numeric = Number(amountInr);
  if (!Number.isFinite(numeric) || numeric < 0) return NaN;
  return Math.round(numeric * 100);
}

/**
 * Derive authoritative fare in integer paise strictly from backend booking/ride records.
 * Never trusts an amount passed from Passenger UI.
 * @param {Object} bookingDoc
 * @param {Object|null} [rideDoc=null]
 * @returns {number}
 */
export function computeAuthoritativeAmountInPaise(bookingDoc, rideDoc = null) {
  if (!bookingDoc || typeof bookingDoc !== 'object') {
    throw new Error('Authoritative booking record is required to compute payment amount.');
  }

  const rawEstimated = Number(bookingDoc.estimatedCost);
  let paise = Number.isFinite(rawEstimated) && rawEstimated > 0 ? rupeesToPaise(rawEstimated) : NaN;

  if (!Number.isInteger(paise) || paise <= 0) {
    const unitFare =
      Number(rideDoc?.pricePerPassenger) > 0
        ? Number(rideDoc.pricePerPassenger)
        : Number(rideDoc?.cost ?? 0);
    const seats = Math.max(1, Number(bookingDoc.seatsRequested || 1));
    paise = rupeesToPaise(unitFare * seats);
  }

  if (!Number.isInteger(paise) || paise <= 0) {
    throw new Error('Unable to determine valid positive fare from authoritative booking record.');
  }
  return paise;
}

/**
 * Only bookings completed by the authorized Captain are eligible for settlement.
 * @param {Object} bookingDoc
 * @returns {{ eligible: boolean, reason?: string }}
 */
export function isBookingEligibleForPayment(bookingDoc) {
  if (!bookingDoc || typeof bookingDoc !== 'object') {
    return { eligible: false, reason: 'Booking record not found.' };
  }
  if (bookingDoc.status !== 'COMPLETED') {
    return {
      eligible: false,
      reason: `Booking must be COMPLETED by Captain before payment settlement (current status: ${bookingDoc.status || 'UNKNOWN'}).`
    };
  }
  if (!bookingDoc.passengerId || !bookingDoc.driverId || !bookingDoc.rideId) {
    return { eligible: false, reason: 'Booking is missing participant or ride ownership metadata.' };
  }
  return { eligible: true };
}

/**
 * Validate payment creation input and construct canonical Stage C1 payment record.
 */
export function buildCanonicalPaymentRecord({
  bookingId,
  bookingDoc,
  rideDoc = null,
  paymentMethod,
  actorUid,
  environment = null,
  nowIso = new Date().toISOString()
}) {
  if (!bookingId || !actorUid) {
    throw new Error('Booking ID and authenticated user UID are required.');
  }
  if (!ALLOWED_C1_METHODS.includes(paymentMethod)) {
    throw new Error(`Unsupported payment method: ${paymentMethod}`);
  }
  if (paymentMethod === STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST && !isRazorpayTestEnabled()) {
    throw new Error('Razorpay Test Mode is disabled until Stage C2 backend integration.');
  }
  if (actorUid !== bookingDoc?.passengerId && actorUid !== bookingDoc?.driverId) {
    throw new Error('Unauthorized: only booking participants can initialize payment.');
  }

  const eligibility = isBookingEligibleForPayment(bookingDoc);
  if (!eligibility.eligible) {
    throw new Error(eligibility.reason);
  }

  const amountInPaise = computeAuthoritativeAmountInPaise(bookingDoc, rideDoc);
  const resolvedEnv =
    paymentMethod === STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST
      ? PAYMENT_ENVIRONMENTS.TEST
      : (environment === PAYMENT_ENVIRONMENTS.TEST ? PAYMENT_ENVIRONMENTS.TEST : PAYMENT_ENVIRONMENTS.PRODUCTION);

  const resolvedUpiId =
    bookingDoc?.captainUpiId && isValidUpiId(bookingDoc.captainUpiId) ? bookingDoc.captainUpiId.trim() : null;

  return {
    paymentId: bookingId,
    bookingId,
    rideId: bookingDoc.rideId,
    passengerId: bookingDoc.passengerId,
    captainId: bookingDoc.driverId,
    captainUpiId: resolvedUpiId,
    captainUpiName: bookingDoc?.captainUpiName || bookingDoc?.driverName || 'RideMesh Captain',
    amountInPaise,
    currency: 'INR',
    paymentMethod,
    paymentStatus: PAYMENT_STATES.PENDING,
    verificationType: VERIFICATION_TYPES.NONE,
    environment: resolvedEnv,
    countsTowardActualEarnings: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    confirmedAt: null
  };
}

/**
 * Enforce controlled state transitions and role authorization on payment updates.
 */
export function validatePaymentTransition({
  currentStatus,
  nextStatus,
  actorRole, // 'passenger' | 'captain' | 'server'
  paymentMethod,
  verificationType = VERIFICATION_TYPES.NONE,
  environment = PAYMENT_ENVIRONMENTS.PRODUCTION
}) {
  if (!Object.values(PAYMENT_STATES).includes(currentStatus) || !Object.values(PAYMENT_STATES).includes(nextStatus)) {
    return { allowed: false, reason: 'Invalid payment status value.' };
  }
  if (currentStatus === PAYMENT_STATES.PAID) {
    return { allowed: false, reason: 'Completed payments are immutable and cannot transition further.' };
  }

  if (actorRole === 'passenger') {
    const passengerTransitions = {
      [PAYMENT_STATES.PENDING]: [
        PAYMENT_STATES.PROCESSING,
        PAYMENT_STATES.AWAITING_CONFIRMATION,
        PAYMENT_STATES.FAILED,
        PAYMENT_STATES.CANCELLED
      ],
      [PAYMENT_STATES.PROCESSING]: [
        PAYMENT_STATES.AWAITING_CONFIRMATION,
        PAYMENT_STATES.FAILED,
        PAYMENT_STATES.CANCELLED
      ],
      [PAYMENT_STATES.FAILED]: [PAYMENT_STATES.PENDING]
    };

    if (nextStatus === PAYMENT_STATES.PAID) {
      return { allowed: false, reason: 'Passengers cannot mark payments as PAID.' };
    }
    if (verificationType !== VERIFICATION_TYPES.NONE) {
      return { allowed: false, reason: 'Passengers cannot assign payment verification types.' };
    }
    const allowedNext = passengerTransitions[currentStatus] || [];
    if (!allowedNext.includes(nextStatus)) {
      return { allowed: false, reason: `Passenger cannot transition payment from ${currentStatus} to ${nextStatus}.` };
    }
    return { allowed: true };
  }

  if (actorRole === 'captain') {
    if (nextStatus === PAYMENT_STATES.PAID) {
      if (![STAGE_C1_PAYMENT_METHODS.CASH, STAGE_C1_PAYMENT_METHODS.DIRECT_UPI].includes(paymentMethod)) {
        return {
          allowed: false,
          reason: `Captains can only manually confirm CASH or DIRECT_UPI payments (received ${paymentMethod}).`
        };
      }
      if (![PAYMENT_STATES.PENDING, PAYMENT_STATES.AWAITING_CONFIRMATION].includes(currentStatus)) {
        return { allowed: false, reason: `Cannot manually confirm payment from ${currentStatus}.` };
      }
      if (verificationType !== VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION) {
        return {
          allowed: false,
          reason: 'Manual Captain confirmation must use verificationType CAPTAIN_MANUAL_CONFIRMATION.'
        };
      }
      return { allowed: true, countsTowardActualEarnings: environment === PAYMENT_ENVIRONMENTS.PRODUCTION };
    }

    if ([PAYMENT_STATES.FAILED, PAYMENT_STATES.CANCELLED].includes(nextStatus)) {
      if (![PAYMENT_STATES.PENDING, PAYMENT_STATES.AWAITING_CONFIRMATION].includes(currentStatus)) {
        return { allowed: false, reason: `Captain cannot transition payment from ${currentStatus} to ${nextStatus}.` };
      }
      if (verificationType !== VERIFICATION_TYPES.NONE) {
        return { allowed: false, reason: 'Non-PAID status cannot carry a verified confirmation type.' };
      }
      return { allowed: true };
    }

    return { allowed: false, reason: `Captain transition ${currentStatus} -> ${nextStatus} is not permitted.` };
  }

  if (actorRole === 'server') {
    if (nextStatus === PAYMENT_STATES.PAID && verificationType !== VERIFICATION_TYPES.SERVER_VERIFIED) {
      return { allowed: false, reason: 'Gateway payment completion requires SERVER_VERIFIED status.' };
    }
    return { allowed: true, countsTowardActualEarnings: environment === PAYMENT_ENVIRONMENTS.PRODUCTION };
  }

  return { allowed: false, reason: 'Unauthorized actor role for payment transition.' };
}

/**
 * Aggregate Captain earnings ledger deterministically from payment records,
 * deduplicating by canonical bookingId and strictly isolating simulated/test payments.
 */
export function summarizeCaptainEarningsLedger(paymentRecords = [], captainId = '') {
  const seenBookings = new Set();
  const seenTestBookings = new Set();
  const summary = {
    captainId,
    currency: 'INR',
    actualConfirmedEarningsInPaise: 0,
    manuallyConfirmedEarningsInPaise: 0,
    gatewayVerifiedEarningsInPaise: 0,
    pendingSettlementInPaise: 0,
    simulatedTestVolumeInPaise: 0,
    eligiblePaidCount: 0,
    pendingCount: 0,
    testCount: 0
  };

  for (const record of Array.isArray(paymentRecords) ? paymentRecords : []) {
    if (!record || (captainId && record.captainId !== captainId)) continue;
    const dedupKey = record.bookingId || record.paymentId || record.testPaymentId;
    if (!dedupKey) continue;

    const amount = Number.isInteger(record.amountInPaise) ? record.amountInPaise : rupeesToPaise(record.amount || 0);
    if (!Number.isInteger(amount) || amount <= 0) continue;

    const isTestRecord =
      record.isSimulated === true ||
      record.sourceCollection === 'testPayments' ||
      record.environment === PAYMENT_ENVIRONMENTS.TEST ||
      record.paymentMethod === STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST ||
      record.verificationType === VERIFICATION_TYPES.GATEWAY_TEST_UNVERIFIED ||
      record.verificationType === VERIFICATION_TYPES.GATEWAY_TEST_SERVER_VERIFIED;

    if (isTestRecord) {
      if (seenTestBookings.has(dedupKey)) continue;
      seenTestBookings.add(dedupKey);
      summary.simulatedTestVolumeInPaise += amount;
      summary.testCount += 1;
      continue;
    }

    if (seenBookings.has(dedupKey)) continue;
    seenBookings.add(dedupKey);

    if (record.paymentStatus === PAYMENT_STATES.PAID) {
      if (record.verificationType === VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION) {
        summary.actualConfirmedEarningsInPaise += amount;
        summary.manuallyConfirmedEarningsInPaise += amount;
        summary.eligiblePaidCount += 1;
      } else if (record.verificationType === VERIFICATION_TYPES.SERVER_VERIFIED) {
        summary.actualConfirmedEarningsInPaise += amount;
        summary.gatewayVerifiedEarningsInPaise += amount;
        summary.eligiblePaidCount += 1;
      }
    } else if (
      [PAYMENT_STATES.PENDING, PAYMENT_STATES.PROCESSING, PAYMENT_STATES.AWAITING_CONFIRMATION].includes(
        record.paymentStatus
      )
    ) {
      summary.pendingSettlementInPaise += amount;
      summary.pendingCount += 1;
    }
  }

  return summary;
}
