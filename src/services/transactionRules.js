// ==============================================================================
// STAGE C4: TRANSACTION HISTORY, FILTERING & DIGITAL RECEIPT DOMAIN RULES
// Pure module (zero DOM/Firebase dependency) enforcing strict authorization,
// integer-paise math, Asia/Kolkata bounds, manual disclosure, & test isolation.
// ==============================================================================

import {
  PAYMENT_ENVIRONMENTS,
  PAYMENT_STATES,
  STAGE_C1_PAYMENT_METHODS,
  VERIFICATION_TYPES,
  computeAuthoritativeAmountInPaise,
  formatInrFromPaise,
  rupeesToPaise
} from './paymentRules.js';
import {
  formatIstDateTime,
  getIstDateKey,
  getIstPeriodBounds,
  getVerificationMeta
} from './earningsAnalytics.js';

export const MANUAL_SETTLEMENT_DISCLOSURE =
  'Payment manually confirmed by the Captain. Not independently verified by a bank or payment gateway.';
export const SERVER_SETTLEMENT_DISCLOSURE =
  'Payment confirmed via RideMesh server settlement verification.';
export const TEST_RECEIPT_WATERMARK = 'TEST — NOT A REAL PAYMENT';

export const TRANSACTION_STATUS_FILTERS = {
  ALL: 'ALL',
  PAID: 'PAID',
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  AWAITING_CONFIRMATION: 'AWAITING_CONFIRMATION',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED'
};

export function formatShortRef(id) {
  const clean = String(id || '').trim();
  if (!clean) return '------';
  return clean.slice(-8).toUpperCase();
}

export function formatPdfInrFromPaise(amountInPaise) {
  if (!Number.isInteger(amountInPaise) || amountInPaise < 0) return 'INR 0.00';
  return `INR ${(amountInPaise / 100).toFixed(2)}`;
}

function stableHexHash(input) {
  const str = String(input || '');
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

/**
 * Deterministic, collision-resistant receipt identity derived from canonical bookingId.
 */
export function buildReceiptNumber(bookingId, { isTest = false } = {}) {
  const clean = String(bookingId || '').trim();
  if (!clean) return '';
  const suffix = clean.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase().padStart(6, 'X');
  const prefix = isTest ? 'RM-TEST' : 'RM-RCP';
  return `${prefix}-${stableHexHash(clean).slice(0, 6)}-${suffix}`;
}

export function buildReceiptFilename(receipt) {
  const ref = String(receipt?.receiptNumber || buildReceiptNumber(receipt?.bookingId) || 'Receipt')
    .replace(/[^a-zA-Z0-9._-]/g, '-');
  const prefix = receipt?.isSimulated || receipt?.txScope === 'test' ? 'RideMesh-Test-Receipt' : 'RideMesh-Receipt';
  return `${prefix}-${ref}.pdf`;
}

function sanitizeVehicleDisplay(vehicle, fallback = 'Registered RideMesh Vehicle') {
  if (!vehicle) return fallback;
  if (typeof vehicle === 'string') return vehicle.trim() || fallback;
  if (typeof vehicle === 'object') {
    const parts = [
      vehicle.make || vehicle.brand || vehicle.manufacturer || '',
      vehicle.model || vehicle.vehicleName || '',
      vehicle.plate || vehicle.registrationNumber || vehicle.numberPlate || ''
    ]
      .map((s) => String(s || '').trim())
      .filter(Boolean);
    return parts.join(' • ') || fallback;
  }
  return fallback;
}

function isSimulatedOrTestRecord(payment, earning) {
  const p = payment || {};
  const e = earning || {};
  return Boolean(
    p.sourceCollection === 'testPayments' ||
      p.environment === PAYMENT_ENVIRONMENTS.TEST ||
      e.environment === PAYMENT_ENVIRONMENTS.TEST ||
      e.isSimulated === true ||
      p.isSimulated === true ||
      p.paymentMethod === STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST ||
      e.paymentMethod === STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST ||
      p.verificationType === VERIFICATION_TYPES.GATEWAY_TEST_UNVERIFIED ||
      e.verificationType === VERIFICATION_TYPES.GATEWAY_TEST_UNVERIFIED ||
      p.verificationType === VERIFICATION_TYPES.GATEWAY_TEST_SERVER_VERIFIED ||
      e.verificationType === VERIFICATION_TYPES.GATEWAY_TEST_SERVER_VERIFIED
  );
}

/**
 * Build unified privacy-preserving transactions strictly for `viewerUid` ('passenger' or 'driver').
 * Keeps isolated Stage C5 `testPaymentDocs` separate from canonical production `paymentDocs`
 * so test settlements NEVER reduce actual fares or inflate Captain production earnings.
 */
export function buildUnifiedTransactions({
  viewerRole = 'passenger',
  viewerUid = '',
  paymentDocs = [],
  testPaymentDocs = [],
  bookingDocs = [],
  earningDocs = [],
  rideDocs = [],
  completeness = null,
  serverAggregates = null
} = {}) {
  const isDriver = viewerRole === 'driver' || viewerRole === 'captain';

  const rideMap = new Map();
  for (const r of Array.isArray(rideDocs) ? rideDocs : []) {
    if (r?.id) rideMap.set(r.id, r);
  }

  const earningMap = new Map();
  for (const e of Array.isArray(earningDocs) ? earningDocs : []) {
    const id = e?.bookingId || e?.earningId || e?.id;
    if (!id || earningMap.has(id)) continue;
    const owner = e.captainId || e.driverId || '';
    if (viewerUid && owner !== viewerUid) continue;
    earningMap.set(id, e);
  }

  const paymentMap = new Map();
  for (const p of Array.isArray(paymentDocs) ? paymentDocs : []) {
    const id = p?.bookingId || p?.paymentId || p?.id;
    if (!id || paymentMap.has(id)) continue;
    const owner = isDriver ? p.captainId : p.passengerId;
    if (viewerUid && owner !== viewerUid) continue;
    paymentMap.set(id, p);
  }

  const bookingMap = new Map();
  for (const b of Array.isArray(bookingDocs) ? bookingDocs : []) {
    const id = b?.id || b?.bookingId;
    if (!id || bookingMap.has(id)) continue;
    const owner = isDriver ? b.driverId : b.passengerId;
    if (viewerUid && owner !== viewerUid) continue;
    bookingMap.set(id, b);
  }

  const candidateIds = new Set([
    ...paymentMap.keys(),
    ...earningMap.keys(),
    ...[...bookingMap.entries()]
      .filter(([, b]) => b?.status === 'COMPLETED')
      .map(([id]) => id)
  ]);

  const transactions = [];
  let totalConfirmedInPaise = 0;
  let pendingPaymentInPaise = 0;
  let cashConfirmedInPaise = 0;
  let directUpiConfirmedInPaise = 0;
  let confirmedCount = 0;
  let pendingCount = 0;
  let processingCount = 0;
  let awaitingConfirmationCount = 0;
  let failedCount = 0;
  let cancelledCount = 0;
  let testCount = 0;
  let uninitializedCompletedCount = 0;

  for (const bookingId of candidateIds) {
    const booking = bookingMap.get(bookingId) || null;
    const payment = paymentMap.get(bookingId) || null;
    const earning = isDriver ? (earningMap.get(bookingId) || null) : null;
    const ride = rideMap.get(booking?.rideId || payment?.rideId || earning?.rideId || '') || null;

    // Exclude cancelled/declined/incomplete bookings that never produced a payment record
    if (booking && booking.status !== 'COMPLETED' && !payment && !earning) {
      continue;
    }

    const simulated = isSimulatedOrTestRecord(payment, earning);
    const effectiveStatus = payment?.paymentStatus || (earning ? PAYMENT_STATES.PAID : PAYMENT_STATES.PENDING);
    const effectiveMethod =
      payment?.paymentMethod ||
      earning?.paymentMethod ||
      booking?.paymentMethod ||
      STAGE_C1_PAYMENT_METHODS.DIRECT_UPI;
    const effectiveVerification =
      payment?.verificationType ||
      earning?.verificationType ||
      (effectiveStatus === PAYMENT_STATES.PAID
        ? VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION
        : VERIFICATION_TYPES.NONE);

    let amountInPaise = 0;
    if (Number.isInteger(payment?.amountInPaise) && payment.amountInPaise > 0) {
      amountInPaise = payment.amountInPaise;
    } else if (Number.isInteger(earning?.amountInPaise) && earning.amountInPaise > 0) {
      amountInPaise = earning.amountInPaise;
    } else if (booking) {
      try {
        amountInPaise = computeAuthoritativeAmountInPaise(booking, ride);
      } catch {
        amountInPaise = rupeesToPaise(booking?.estimatedCost || 0) || 0;
      }
    }
    if (!Number.isInteger(amountInPaise) || amountInPaise <= 0) continue;

    const confirmedAt = payment?.confirmedAt || earning?.confirmedAt || null;
    const completedAt = booking?.completedAt || booking?.updatedAt || ride?.updatedAt || null;
    const createdAt = payment?.createdAt || earning?.createdAt || booking?.createdAt || new Date().toISOString();
    const sortIso = confirmedAt || payment?.updatedAt || createdAt;
    const sortMs = Date.parse(sortIso) || Date.parse(createdAt) || 0;

    const pickup = booking?.pickupPoint || booking?.from || ride?.from || 'Passenger Pickup';
    const destination = booking?.destination || booking?.to || ride?.to || 'Passenger Drop';
    const vehicleLabel = sanitizeVehicleDisplay(
      booking?.vehicle || ride?.vehicle || booking?.vehicleCategory || ride?.vehicleCategory
    );

    const isReceiptEligible =
      Boolean(viewerUid) &&
      effectiveStatus === PAYMENT_STATES.PAID &&
      Boolean(payment || earning) &&
      (!booking || booking.status === 'COMPLETED') &&
      (!isDriver
        ? !payment || payment.passengerId === viewerUid
        : (!payment || payment.captainId === viewerUid));

    const verificationMeta = getVerificationMeta(effectiveVerification);
    const shortRef = formatShortRef(bookingId);

    const item = {
      txKey: bookingId,
      txScope: 'production',
      isIsolatedTestTransaction: false,
      bookingId,
      shortRef,
      paymentId: payment?.paymentId || payment?.id || (earning ? bookingId : null),
      rideId: booking?.rideId || payment?.rideId || earning?.rideId || '',
      hasPaymentDoc: Boolean(payment),
      pickup,
      destination,
      routeLabel: `${pickup} → ${destination}`,
      passengerName: booking?.passengerName || 'Passenger',
      captainName: booking?.driverName || ride?.driverName || 'Assigned Captain',
      vehicleLabel,
      paymentMethod: effectiveMethod,
      paymentStatus: effectiveStatus,
      verificationType: effectiveVerification,
      verificationMeta,
      environment: simulated ? PAYMENT_ENVIRONMENTS.TEST : PAYMENT_ENVIRONMENTS.PRODUCTION,
      isSimulated: simulated,
      amountInPaise,
      formattedAmount: formatInrFromPaise(amountInPaise),
      pdfAmount: formatPdfInrFromPaise(amountInPaise),
      confirmedAt,
      completedAt,
      createdAt,
      sortTimestampMs: sortMs,
      istDateKey: getIstDateKey(sortMs),
      formattedDateTime: formatIstDateTime(sortMs),
      formattedConfirmedDateTime: confirmedAt ? formatIstDateTime(confirmedAt) : '—',
      receiptEligible: isReceiptEligible,
      receiptNumber: isReceiptEligible ? buildReceiptNumber(bookingId, { isTest: simulated }) : null
    };

    transactions.push(item);

    if (simulated) {
      testCount += 1;
      continue;
    }

    if (effectiveStatus === PAYMENT_STATES.PAID) {
      totalConfirmedInPaise += amountInPaise;
      confirmedCount += 1;
      if (effectiveMethod === STAGE_C1_PAYMENT_METHODS.CASH) {
        cashConfirmedInPaise += amountInPaise;
      } else if (effectiveMethod === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI) {
        directUpiConfirmedInPaise += amountInPaise;
      }
    } else if (
      (!booking || booking.status === 'COMPLETED') &&
      effectiveStatus !== PAYMENT_STATES.CANCELLED
    ) {
      pendingPaymentInPaise += amountInPaise;
      pendingCount += 1;
      if (!payment) uninitializedCompletedCount += 1;
      if (effectiveStatus === PAYMENT_STATES.PROCESSING) processingCount += 1;
      if (effectiveStatus === PAYMENT_STATES.AWAITING_CONFIRMATION) awaitingConfirmationCount += 1;
      if (effectiveStatus === PAYMENT_STATES.FAILED) failedCount += 1;
    } else if (effectiveStatus === PAYMENT_STATES.CANCELLED) {
      cancelledCount += 1;
    }
  }

  // Append isolated Razorpay Test Mode transactions (testPayments/{bookingId}) separately;
  // never overwrite production payments or affect production confirmed/pending/earnings totals.
  const seenTestKeys = new Set();
  for (const tp of Array.isArray(testPaymentDocs) ? testPaymentDocs : []) {
    const bookingId = tp?.bookingId || tp?.testPaymentId || tp?.id;
    if (!bookingId || seenTestKeys.has(bookingId)) continue;
    const owner = isDriver ? tp.captainId : tp.passengerId;
    if (viewerUid && owner !== viewerUid) continue;
    seenTestKeys.add(bookingId);

    const booking = bookingMap.get(bookingId) || null;
    const ride = rideMap.get(booking?.rideId || tp?.rideId || '') || null;
    const amountInPaise = Number.isInteger(tp?.amountInPaise) && tp.amountInPaise > 0
      ? tp.amountInPaise
      : (booking ? computeAuthoritativeAmountInPaise(booking, ride) : 0);
    if (!Number.isInteger(amountInPaise) || amountInPaise <= 0) continue;

    const tpStatus = tp.paymentStatus || PAYMENT_STATES.PENDING;
    const tpVerification = tp.verificationType || VERIFICATION_TYPES.NONE;
    const confirmedAt = tp.confirmedAt || null;
    const completedAt = booking?.completedAt || booking?.updatedAt || null;
    const createdAt = tp.createdAt || booking?.createdAt || new Date().toISOString();
    const sortIso = confirmedAt || tp.updatedAt || createdAt;
    const sortMs = Date.parse(sortIso) || Date.parse(createdAt) || 0;
    const pickup = booking?.pickupPoint || booking?.from || ride?.from || 'Passenger Pickup';
    const destination = booking?.destination || booking?.to || ride?.to || 'Passenger Drop';
    const vehicleLabel = sanitizeVehicleDisplay(
      booking?.vehicle || ride?.vehicle || booking?.vehicleCategory || ride?.vehicleCategory
    );
    const isTestReceiptEligible =
      Boolean(viewerUid) &&
      tpStatus === PAYMENT_STATES.PAID &&
      tpVerification === VERIFICATION_TYPES.GATEWAY_TEST_SERVER_VERIFIED &&
      (!booking || booking.status === 'COMPLETED') &&
      (!isDriver ? tp.passengerId === viewerUid : tp.captainId === viewerUid);

    transactions.push({
      txKey: `test_${bookingId}`,
      txScope: 'test',
      isIsolatedTestTransaction: true,
      bookingId,
      shortRef: formatShortRef(bookingId),
      paymentId: tp.razorpayPaymentId || tp.razorpayOrderId || tp.testPaymentId || bookingId,
      razorpayOrderId: tp.razorpayOrderId || null,
      razorpayPaymentId: tp.razorpayPaymentId || null,
      rideId: booking?.rideId || tp.rideId || '',
      hasPaymentDoc: true,
      pickup,
      destination,
      routeLabel: `${pickup} → ${destination}`,
      passengerName: booking?.passengerName || 'Passenger',
      captainName: booking?.driverName || ride?.driverName || 'Assigned Captain',
      vehicleLabel,
      paymentMethod: STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST,
      paymentStatus: tpStatus,
      subStatus: tp.subStatus || null,
      verificationType: tpVerification,
      verificationMeta: getVerificationMeta(tpVerification),
      environment: PAYMENT_ENVIRONMENTS.TEST,
      isSimulated: true,
      amountInPaise,
      formattedAmount: formatInrFromPaise(amountInPaise),
      pdfAmount: formatPdfInrFromPaise(amountInPaise),
      confirmedAt,
      completedAt,
      createdAt,
      sortTimestampMs: sortMs,
      istDateKey: getIstDateKey(sortMs),
      formattedDateTime: formatIstDateTime(sortMs),
      formattedConfirmedDateTime: confirmedAt ? formatIstDateTime(confirmedAt) : '—',
      receiptEligible: isTestReceiptEligible,
      receiptNumber: isTestReceiptEligible ? buildReceiptNumber(bookingId, { isTest: true }) : null
    });
    testCount += 1;
  }

  transactions.sort((a, b) => b.sortTimestampMs - a.sortTimestampMs);

  const paymentsComplete = completeness?.paymentsComplete ?? true;
  const bookingsComplete = completeness?.bookingsComplete ?? true;
  const earningsComplete = isDriver ? (completeness?.earningsComplete ?? true) : true;
  const isPartialDataset = Boolean(!paymentsComplete || !bookingsComplete || !earningsComplete);
  const serverConfirmedCount = isDriver ? serverAggregates?.lifetimeCount : null;
  const serverTotalPaise = isDriver ? serverAggregates?.lifetimeTotalInPaise : null;

  const finalConfirmedInPaise =
    !earningsComplete && Number.isInteger(serverTotalPaise)
      ? Math.max(totalConfirmedInPaise, serverTotalPaise)
      : totalConfirmedInPaise;

  const finalConfirmedCount =
    !earningsComplete && Number.isInteger(serverConfirmedCount)
      ? Math.max(confirmedCount, serverConfirmedCount)
      : confirmedCount;

  const partialNotice = isPartialDataset
    ? 'Showing scanned records only; some older transactions or receivables may be outside the scan window or offline.'
    : '';

  return {
    viewerRole: isDriver ? 'driver' : 'passenger',
    viewerUid,
    transactions,
    summary: {
      totalConfirmedInPaise: finalConfirmedInPaise,
      pendingPaymentInPaise,
      cashConfirmedInPaise,
      directUpiConfirmedInPaise,
      confirmedCount: finalConfirmedCount,
      pendingCount,
      processingCount,
      awaitingConfirmationCount,
      failedCount,
      cancelledCount,
      testCount,
      uninitializedCompletedCount,
      isPartialDataset,
      partialNotice
    }
  };
}

/**
 * Filter unified transactions across ALL scanned records (never silently limited to page 1),
 * enforcing Asia/Kolkata bounds and recalculating filtered totals accurately.
 */
export function filterTransactions(
  transactions = [],
  {
    statusFilter = TRANSACTION_STATUS_FILTERS.ALL,
    methodFilter = 'ALL',
    datePeriod = 'all',
    customStartDate = '',
    customEndDate = '',
    searchQuery = '',
    now = new Date()
  } = {}
) {
  const safeList = Array.isArray(transactions) ? transactions : [];
  let dateBounds = null;
  let rangeError = '';

  if (datePeriod && datePeriod !== 'all') {
    try {
      dateBounds = getIstPeriodBounds(datePeriod, { now, customStartDate, customEndDate });
    } catch (err) {
      rangeError = err?.message || 'Invalid date filter range.';
    }
  }

  const normalizedQuery = String(searchQuery || '').trim().toLowerCase();

  const filtered = safeList.filter((tx) => {
    if (statusFilter && statusFilter !== TRANSACTION_STATUS_FILTERS.ALL) {
      if (tx.paymentStatus !== statusFilter) return false;
    }

    if (methodFilter && methodFilter !== 'ALL') {
      if (tx.paymentMethod !== methodFilter) return false;
    }

    if (dateBounds) {
      if (tx.sortTimestampMs < dateBounds.startMs || tx.sortTimestampMs > dateBounds.endMs) {
        return false;
      }
    }

    if (normalizedQuery) {
      const haystack = [
        tx.bookingId,
        tx.shortRef,
        tx.paymentId,
        tx.rideId,
        tx.receiptNumber,
        tx.pickup,
        tx.destination,
        tx.captainName,
        tx.passengerName,
        tx.vehicleLabel
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }

    return true;
  });

  let filteredConfirmedInPaise = 0;
  let filteredPendingInPaise = 0;
  for (const tx of filtered) {
    if (tx.isSimulated) continue;
    if (tx.paymentStatus === PAYMENT_STATES.PAID) {
      filteredConfirmedInPaise += tx.amountInPaise;
    } else if (tx.paymentStatus !== PAYMENT_STATES.CANCELLED) {
      filteredPendingInPaise += tx.amountInPaise;
    }
  }

  return {
    items: filtered,
    filteredConfirmedInPaise,
    filteredPendingInPaise,
    totalCount: filtered.length,
    rangeError
  };
}

/**
 * Validate authoritative Firestore state and construct a deterministic digital ride receipt.
 * Rejects unpaid, processing, awaiting, failed, cancelled, or unauthorized access.
 */
export function buildDigitalReceipt({
  bookingId,
  viewerUid,
  paymentDoc,
  bookingDoc = null,
  earningDoc = null,
  rideDoc = null,
  txScope = 'production'
} = {}) {
  const cleanBookingId = String(bookingId || '').trim();
  if (!cleanBookingId) {
    return { eligible: false, reason: 'Booking reference is required for receipt generation.', receipt: null };
  }
  if (!viewerUid) {
    return { eligible: false, reason: 'Authentication required to view ride receipts.', receipt: null };
  }
  if (!paymentDoc) {
    return {
      eligible: false,
      reason: 'Payment record has not been initialized yet. Receipts are issued only after confirmed payment.',
      receipt: null
    };
  }

  const isPassengerOwner = paymentDoc.passengerId === viewerUid;
  const isCaptainOwner = paymentDoc.captainId === viewerUid;
  if (!isPassengerOwner && !isCaptainOwner) {
    return {
      eligible: false,
      reason: 'Unauthorized: you can only access receipts for your own rides.',
      receipt: null
    };
  }

  if (bookingDoc) {
    if (bookingDoc.passengerId !== paymentDoc.passengerId || bookingDoc.driverId !== paymentDoc.captainId) {
      return {
        eligible: false,
        reason: 'Receipt blocked: booking participants do not match the canonical payment record.',
        receipt: null
      };
    }
    if (bookingDoc.status !== 'COMPLETED') {
      return {
        eligible: false,
        reason: `Receipt unavailable while booking status is ${bookingDoc.status}.`,
        receipt: null
      };
    }
  }

  if (paymentDoc.paymentStatus !== PAYMENT_STATES.PAID) {
    return {
      eligible: false,
      reason: `Digital receipts are issued only for PAID transactions (current status: ${paymentDoc.paymentStatus}).`,
      receipt: null
    };
  }

  const isIsolatedTestScope = txScope === 'test' || paymentDoc.sourceCollection === 'testPayments';
  if (
    isIsolatedTestScope &&
    paymentDoc.verificationType !== VERIFICATION_TYPES.GATEWAY_TEST_SERVER_VERIFIED
  ) {
    return {
      eligible: false,
      reason: 'Razorpay Test receipts are issued only after trusted backend signature and capture verification.',
      receipt: null
    };
  }

  const amountInPaise = Number.isInteger(paymentDoc.amountInPaise)
    ? paymentDoc.amountInPaise
    : Number.isInteger(earningDoc?.amountInPaise)
      ? earningDoc.amountInPaise
      : 0;
  if (!Number.isInteger(amountInPaise) || amountInPaise <= 0) {
    return {
      eligible: false,
      reason: 'Authoritative confirmed fare amount is missing or invalid.',
      receipt: null
    };
  }

  const simulated = isSimulatedOrTestRecord(paymentDoc, earningDoc);
  const confirmedAt = paymentDoc.confirmedAt || earningDoc?.confirmedAt || paymentDoc.updatedAt;
  const completedAt = bookingDoc?.completedAt || bookingDoc?.updatedAt || null;
  const verificationType = paymentDoc.verificationType || earningDoc?.verificationType || VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION;
  const verificationMeta = getVerificationMeta(verificationType);
  const method = paymentDoc.paymentMethod || STAGE_C1_PAYMENT_METHODS.DIRECT_UPI;
  const methodLabel =
    method === STAGE_C1_PAYMENT_METHODS.CASH
      ? 'Cash'
      : method === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI
        ? 'Direct UPI'
        : 'Razorpay Test';

  const pickup = bookingDoc?.pickupPoint || bookingDoc?.from || rideDoc?.from || 'Passenger Pickup';
  const destination = bookingDoc?.destination || bookingDoc?.to || rideDoc?.to || 'Passenger Drop';
  const receiptNumber = buildReceiptNumber(cleanBookingId, { isTest: isIsolatedTestScope });

  const disclosure = simulated
    ? `${TEST_RECEIPT_WATERMARK}. Simulated Razorpay test transaction; does not reduce real fare or count toward Captain earnings.`
    : verificationType === VERIFICATION_TYPES.SERVER_VERIFIED
      ? SERVER_SETTLEMENT_DISCLOSURE
      : MANUAL_SETTLEMENT_DISCLOSURE;

  const receipt = {
    receiptNumber,
    heading: isIsolatedTestScope
      ? 'RideMesh — Razorpay Test Payment Receipt'
      : 'RideMesh — Ride Payment Receipt',
    txScope: isIsolatedTestScope ? 'test' : 'production',
    bookingId: cleanBookingId,
    bookingShortRef: formatShortRef(cleanBookingId),
    paymentId: paymentDoc.razorpayPaymentId || paymentDoc.paymentId || cleanBookingId,
    razorpayOrderId: paymentDoc.razorpayOrderId || null,
    razorpayPaymentId: paymentDoc.razorpayPaymentId || null,
    rideId: paymentDoc.rideId || bookingDoc?.rideId || rideDoc?.id || '',
    confirmedAt,
    confirmedAtIst: confirmedAt ? `${formatIstDateTime(confirmedAt)} IST` : '—',
    completedAt,
    completedAtIst: completedAt ? `${formatIstDateTime(completedAt)} IST` : '—',
    passengerName: bookingDoc?.passengerName || 'RideMesh Passenger',
    captainName: bookingDoc?.driverName || rideDoc?.driverName || 'RideMesh Captain',
    vehicleLabel: sanitizeVehicleDisplay(
      bookingDoc?.vehicle || rideDoc?.vehicle || bookingDoc?.vehicleCategory || rideDoc?.vehicleCategory
    ),
    pickup,
    destination,
    routeLabel: `${pickup} → ${destination}`,
    amountInPaise,
    currency: 'INR',
    formattedAmount: formatInrFromPaise(amountInPaise),
    pdfAmount: formatPdfInrFromPaise(amountInPaise),
    paymentMethod: method,
    paymentMethodLabel: methodLabel,
    paymentStatus: PAYMENT_STATES.PAID,
    verificationType,
    verificationLabel: verificationMeta.label,
    disclosure,
    isSimulated: simulated,
    watermarkText: simulated ? TEST_RECEIPT_WATERMARK : '',
    filename: buildReceiptFilename({ receiptNumber, bookingId: cleanBookingId, isSimulated: simulated, txScope: isIsolatedTestScope ? 'test' : 'production' })
  };

  return { eligible: true, reason: '', receipt };
}
