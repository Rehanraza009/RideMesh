// ==============================================================================
// STAGE C3: CAPTAIN EARNINGS ANALYTICS & ASIA/KOLKATA AGGREGATION
// Pure domain module (no Firebase/DOM dependency) for deterministic integer-paise
// earnings calculations, Asia/Kolkata (UTC+05:30) boundaries, and chart series.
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

export const IST_TIMEZONE = 'Asia/Kolkata';
export const IST_OFFSET_MS = 330 * 60 * 1000; // Fixed UTC+05:30 (no DST)
const DAY_MS = 24 * 60 * 60 * 1000;

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toShiftedIstDate(input) {
  const ms =
    typeof input === 'number'
      ? input
      : input instanceof Date
        ? input.getTime()
        : Date.parse(input);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms + IST_OFFSET_MS);
}

/**
 * Convert an ISO timestamp or Date into 'YYYY-MM-DD' in Asia/Kolkata.
 */
export function getIstDateKey(input) {
  const shifted = toShiftedIstDate(input);
  if (!shifted) return '';
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

/**
 * Convert 'YYYY-MM-DD' in Asia/Kolkata to UTC ISO boundary strings [startIso, endIso].
 */
export function istDateRangeToUtcIso(startDateKey, endDateKey = startDateKey) {
  const matchStart = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(startDateKey || '').trim());
  const matchEnd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(endDateKey || '').trim());
  if (!matchStart || !matchEnd) {
    throw new Error('Dates must use YYYY-MM-DD format.');
  }
  const startUtcMs =
    Date.UTC(Number(matchStart[1]), Number(matchStart[2]) - 1, Number(matchStart[3]), 0, 0, 0, 0) -
    IST_OFFSET_MS;
  const endUtcMs =
    Date.UTC(Number(matchEnd[1]), Number(matchEnd[2]) - 1, Number(matchEnd[3]), 23, 59, 59, 999) -
    IST_OFFSET_MS;

  if (startUtcMs > endUtcMs) {
    throw new Error('Start date cannot be after end date.');
  }

  return {
    startDateKey: `${matchStart[1]}-${matchStart[2]}-${matchStart[3]}`,
    endDateKey: `${matchEnd[1]}-${matchEnd[2]}-${matchEnd[3]}`,
    startMs: startUtcMs,
    endMs: endUtcMs,
    startIso: new Date(startUtcMs).toISOString(),
    endIso: new Date(endUtcMs).toISOString()
  };
}

/**
 * Enumerate every 'YYYY-MM-DD' date key inclusively between two IST date keys (capped safely).
 */
export function enumerateIstDateKeys(startDateKey, endDateKey, maxDays = 120) {
  const { startMs, endMs } = istDateRangeToUtcIso(startDateKey, endDateKey);
  const startDayMs = startMs + IST_OFFSET_MS;
  const endDayMs = endMs + IST_OFFSET_MS;
  const keys = [];
  for (let cur = startDayMs; cur <= endDayMs && keys.length < maxDays; cur += DAY_MS) {
    const d = new Date(cur);
    keys.push(`${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`);
  }
  return keys;
}

/**
 * Compute Asia/Kolkata bounds for Today, This Week (Mon-Sun), This Month, or Custom range.
 */
export function getIstPeriodBounds(period = 'today', { now = new Date(), customStartDate = '', customEndDate = '' } = {}) {
  const shiftedNow = toShiftedIstDate(now) || toShiftedIstDate(new Date());
  const y = shiftedNow.getUTCFullYear();
  const m = shiftedNow.getUTCMonth();
  const d = shiftedNow.getUTCDate();
  const todayKey = `${y}-${pad2(m + 1)}-${pad2(d)}`;

  if (period === 'today') {
    return {
      period: 'today',
      label: 'Today (IST)',
      ...istDateRangeToUtcIso(todayKey, todayKey)
    };
  }

  if (period === 'week') {
    // Monday-based week in Asia/Kolkata (Mon .. Sun)
    const dow = shiftedNow.getUTCDay(); // 0=Sun..6=Sat
    const diffToMon = dow === 0 ? 6 : dow - 1;
    const monShifted = new Date(Date.UTC(y, m, d - diffToMon));
    const sunShifted = new Date(Date.UTC(monShifted.getUTCFullYear(), monShifted.getUTCMonth(), monShifted.getUTCDate() + 6));
    const startKey = `${monShifted.getUTCFullYear()}-${pad2(monShifted.getUTCMonth() + 1)}-${pad2(monShifted.getUTCDate())}`;
    const endKey = `${sunShifted.getUTCFullYear()}-${pad2(sunShifted.getUTCMonth() + 1)}-${pad2(sunShifted.getUTCDate())}`;
    return {
      period: 'week',
      label: 'This Week (Mon–Sun IST)',
      ...istDateRangeToUtcIso(startKey, endKey)
    };
  }

  if (period === 'month') {
    const firstKey = `${y}-${pad2(m + 1)}-01`;
    const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const lastKey = `${y}-${pad2(m + 1)}-${pad2(lastDay)}`;
    return {
      period: 'month',
      label: `${SHORT_MONTHS[m]} ${y} (IST)`,
      ...istDateRangeToUtcIso(firstKey, lastKey)
    };
  }

  if (period === 'custom') {
    const start = customStartDate || todayKey;
    const end = customEndDate || start;
    const range = istDateRangeToUtcIso(start, end);
    return {
      period: 'custom',
      label: range.startDateKey === range.endDateKey
        ? `${range.startDateKey} (IST)`
        : `${range.startDateKey} → ${range.endDateKey} (IST)`,
      ...range
    };
  }

  return getIstPeriodBounds('today', { now });
}

/**
 * Format an ISO timestamp in readable Asia/Kolkata local display (e.g. "20 Dec, 5:06 PM").
 */
export function formatIstDateTime(input) {
  const shifted = toShiftedIstDate(input);
  if (!shifted) return '—';
  const day = shifted.getUTCDate();
  const month = SHORT_MONTHS[shifted.getUTCMonth()];
  const hours24 = shifted.getUTCHours();
  const mins = pad2(shifted.getUTCMinutes());
  const ampm = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${day} ${month}, ${hours12}:${mins} ${ampm}`;
}

/**
 * Determine whether an earnings/{bookingId} record qualifies as confirmed production Captain revenue.
 */
export function isEligibleConfirmedEarning(record, captainId = '') {
  if (!record || typeof record !== 'object') return false;
  const ownerId = record.captainId || record.driverId || '';
  if (captainId && ownerId !== captainId) return false;

  if (record.isSimulated === true) return false;
  if (record.sourceCollection === 'testPayments') return false;
  if (record.environment && record.environment !== PAYMENT_ENVIRONMENTS.PRODUCTION) return false;
  if (record.paymentMethod === STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST) return false;
  if (
    record.verificationType === VERIFICATION_TYPES.GATEWAY_TEST_UNVERIFIED ||
    record.verificationType === VERIFICATION_TYPES.GATEWAY_TEST_SERVER_VERIFIED
  ) {
    return false;
  }

  if (
    record.paymentStatus &&
    record.paymentStatus !== PAYMENT_STATES.PAID
  ) {
    return false;
  }

  if (
    ![
      VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
      VERIFICATION_TYPES.SERVER_VERIFIED
    ].includes(record.verificationType)
  ) {
    return false;
  }

  const amountInPaise = Number.isInteger(record.amountInPaise)
    ? record.amountInPaise
    : rupeesToPaise(record.amount || 0);
  if (!Number.isInteger(amountInPaise) || amountInPaise <= 0) return false;

  const ts = Date.parse(record.confirmedAt || record.createdAt || '');
  return Number.isFinite(ts);
}

/**
 * Build interactive hourly (Today) or daily (Week/Month/Custom) chart buckets in Asia/Kolkata,
 * preserving accurate zero-value slots when no earnings were confirmed.
 */
export function buildEarningsChartSeries(confirmedEntries = [], bounds) {
  const safeEntries = Array.isArray(confirmedEntries) ? confirmedEntries : [];

  if (bounds?.period === 'today') {
    const buckets = Array.from({ length: 24 }, (_, hour) => ({
      key: `${pad2(hour)}:00`,
      shortLabel: hour % 4 === 0 ? `${pad2(hour)}` : '',
      fullLabel: `${pad2(hour)}:00 – ${pad2(hour)}:59 IST`,
      amountInPaise: 0,
      cashInPaise: 0,
      upiInPaise: 0,
      count: 0
    }));

    for (const entry of safeEntries) {
      if (entry.confirmedMs < bounds.startMs || entry.confirmedMs > bounds.endMs) continue;
      const shifted = toShiftedIstDate(entry.confirmedMs);
      if (!shifted) continue;
      const h = shifted.getUTCHours();
      const b = buckets[h];
      if (!b) continue;
      b.amountInPaise += entry.amountInPaise;
      if (entry.paymentMethod === STAGE_C1_PAYMENT_METHODS.CASH) {
        b.cashInPaise += entry.amountInPaise;
      } else if (entry.paymentMethod === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI) {
        b.upiInPaise += entry.amountInPaise;
      }
      b.count += 1;
    }
    return buckets;
  }

  const dateKeys = enumerateIstDateKeys(bounds.startDateKey, bounds.endDateKey, 93);
  const bucketMap = new Map();
  const buckets = dateKeys.map((dateKey, idx) => {
    const [yy, mm, dd] = dateKey.split('-').map(Number);
    const utcDay = new Date(Date.UTC(yy, mm - 1, dd));
    const weekday = SHORT_WEEKDAYS[utcDay.getUTCDay()];
    const shortLabel =
      bounds.period === 'week'
        ? weekday
        : dateKeys.length <= 10 || idx === 0 || idx === dateKeys.length - 1 || idx % 5 === 0
          ? `${dd}`
          : '';
    const b = {
      key: dateKey,
      shortLabel,
      fullLabel: `${dd} ${SHORT_MONTHS[mm - 1]} (${weekday})`,
      amountInPaise: 0,
      cashInPaise: 0,
      upiInPaise: 0,
      count: 0
    };
    bucketMap.set(dateKey, b);
    return b;
  });

  for (const entry of safeEntries) {
    if (entry.confirmedMs < bounds.startMs || entry.confirmedMs > bounds.endMs) continue;
    const b = bucketMap.get(entry.istDateKey);
    if (!b) continue;
    b.amountInPaise += entry.amountInPaise;
    if (entry.paymentMethod === STAGE_C1_PAYMENT_METHODS.CASH) {
      b.cashInPaise += entry.amountInPaise;
    } else if (entry.paymentMethod === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI) {
      b.upiInPaise += entry.amountInPaise;
    }
    b.count += 1;
  }

  return buckets;
}

export function getVerificationMeta(verificationType) {
  if (verificationType === VERIFICATION_TYPES.GATEWAY_TEST_SERVER_VERIFIED) {
    return {
      code: VERIFICATION_TYPES.GATEWAY_TEST_SERVER_VERIFIED,
      label: 'Razorpay Test Mode (Simulated Server Verified)',
      shortLabel: 'Test Verified',
      isManual: false,
      isTest: true
    };
  }
  if (verificationType === VERIFICATION_TYPES.GATEWAY_TEST_UNVERIFIED) {
    return {
      code: VERIFICATION_TYPES.GATEWAY_TEST_UNVERIFIED,
      label: 'Test Gateway (Unverified)',
      shortLabel: 'Test Unverified',
      isManual: false,
      isTest: true
    };
  }
  if (verificationType === VERIFICATION_TYPES.SERVER_VERIFIED) {
    return {
      code: VERIFICATION_TYPES.SERVER_VERIFIED,
      label: 'Gateway Verified',
      shortLabel: 'Server Verified',
      isManual: false
    };
  }
  return {
    code: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
    label: 'Manually Confirmed by Captain (Not Bank-Verified)',
    shortLabel: 'Manual Captain Confirm',
    isManual: true
  };
}

/**
 * Compute complete Stage C3 Captain Earnings Dashboard state strictly from canonical
 * earnings/{bookingId} ledger, payments/{bookingId}, rideRequests, and rides.
 */
export function computeCaptainEarningsDashboard({
  captainId = '',
  earningsDocs = [],
  paymentDocs = [],
  bookingDocs = [],
  rideDocs = [],
  period = 'today',
  customStartDate = '',
  customEndDate = '',
  serverAggregates = null,
  completeness = null,
  now = new Date()
} = {}) {
  const todayBounds = getIstPeriodBounds('today', { now });
  const weekBounds = getIstPeriodBounds('week', { now });
  const monthBounds = getIstPeriodBounds('month', { now });

  let activeBounds = todayBounds;
  let rangeError = '';
  try {
    activeBounds = getIstPeriodBounds(period, { now, customStartDate, customEndDate });
  } catch (err) {
    rangeError = err?.message || 'Invalid date range selected.';
    activeBounds = todayBounds;
  }

  // Index rides & bookings by ID for route metadata & legacy fare lookup
  const rideMap = new Map();
  for (const ride of Array.isArray(rideDocs) ? rideDocs : []) {
    if (!ride?.id) continue;
    if (captainId && ride.driverId && ride.driverId !== captainId) continue;
    rideMap.set(ride.id, ride);
  }

  const bookingMap = new Map();
  for (const req of Array.isArray(bookingDocs) ? bookingDocs : []) {
    const id = req?.id || req?.bookingId;
    if (!id) continue;
    if (captainId && req.driverId && req.driverId !== captainId) continue;
    bookingMap.set(id, req);
  }

  const paymentMap = new Map();
  let excludedTestCount = 0;
  let excludedFailedOrCancelledCount = 0;
  for (const pay of Array.isArray(paymentDocs) ? paymentDocs : []) {
    if (!pay) continue;
    if (captainId && pay.captainId && pay.captainId !== captainId) continue;
    if (
      pay.isSimulated === true ||
      pay.sourceCollection === 'testPayments' ||
      pay.environment === PAYMENT_ENVIRONMENTS.TEST ||
      pay.paymentMethod === STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST ||
      pay.verificationType === VERIFICATION_TYPES.GATEWAY_TEST_UNVERIFIED ||
      pay.verificationType === VERIFICATION_TYPES.GATEWAY_TEST_SERVER_VERIFIED
    ) {
      excludedTestCount += 1;
      continue;
    }
    const id = pay?.bookingId || pay?.paymentId || pay?.id;
    if (!id || paymentMap.has(id)) continue;
    paymentMap.set(id, pay);
    if ([PAYMENT_STATES.FAILED, PAYMENT_STATES.CANCELLED].includes(pay.paymentStatus)) {
      excludedFailedOrCancelledCount += 1;
    }
  }

  // Canonical confirmed earnings ledger: earnings/{bookingId} deduplicated strictly by bookingId
  const seenConfirmedBookings = new Set();
  const confirmedEntries = [];

  let totalConfirmedInPaise = 0;
  let todayConfirmedInPaise = 0;
  let weeklyConfirmedInPaise = 0;
  let monthlyConfirmedInPaise = 0;
  let cashConfirmedInPaise = 0;
  let directUpiConfirmedInPaise = 0;
  let manuallyConfirmedInPaise = 0;
  let gatewayVerifiedInPaise = 0;

  let periodConfirmedInPaise = 0;
  let periodCashInPaise = 0;
  let periodDirectUpiInPaise = 0;

  for (const doc of Array.isArray(earningsDocs) ? earningsDocs : []) {
    const bookingId = doc?.bookingId || doc?.earningId || doc?.id;
    if (!bookingId || seenConfirmedBookings.has(bookingId)) continue;

    if (!isEligibleConfirmedEarning(doc, captainId)) {
      if (
        doc &&
        (!captainId || (doc.captainId || doc.driverId) === captainId) &&
        (doc.environment === PAYMENT_ENVIRONMENTS.TEST ||
          doc.isSimulated === true ||
          doc.paymentMethod === STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST)
      ) {
        excludedTestCount += 1;
      }
      continue;
    }

    seenConfirmedBookings.add(bookingId);
    const amountInPaise = Number.isInteger(doc.amountInPaise)
      ? doc.amountInPaise
      : rupeesToPaise(doc.amount || 0);
    const confirmedAt = doc.confirmedAt || doc.createdAt;
    const confirmedMs = Date.parse(confirmedAt);
    const istDateKey = getIstDateKey(confirmedMs);

    const booking = bookingMap.get(bookingId) || null;
    const payment = paymentMap.get(bookingId) || null;
    const ride = rideMap.get(doc.rideId || booking?.rideId || '') || null;

    const verificationMeta = getVerificationMeta(doc.verificationType);
    const pickup =
      booking?.from ||
      booking?.pickupPoint ||
      doc.from ||
      ride?.from ||
      'Passenger Pickup';
    const destination =
      booking?.destination ||
      doc.destination ||
      ride?.to ||
      'Passenger Drop';

    const entry = {
      bookingId,
      shortRef: `#${String(bookingId).slice(-6).toUpperCase()}`,
      rideId: doc.rideId || booking?.rideId || '',
      passengerName: booking?.passengerName || 'Passenger',
      pickup,
      destination,
      routeLabel: `${pickup} → ${destination}`,
      confirmedAt,
      confirmedMs,
      istDateKey,
      formattedDateTime: formatIstDateTime(confirmedMs),
      paymentMethod: doc.paymentMethod,
      amountInPaise,
      formattedAmount: formatInrFromPaise(amountInPaise),
      verificationType: doc.verificationType,
      verificationMeta,
      seats: Number(booking?.seatsRequested || 1)
    };

    confirmedEntries.push(entry);

    totalConfirmedInPaise += amountInPaise;
    if (confirmedMs >= todayBounds.startMs && confirmedMs <= todayBounds.endMs) {
      todayConfirmedInPaise += amountInPaise;
    }
    if (confirmedMs >= weekBounds.startMs && confirmedMs <= weekBounds.endMs) {
      weeklyConfirmedInPaise += amountInPaise;
    }
    if (confirmedMs >= monthBounds.startMs && confirmedMs <= monthBounds.endMs) {
      monthlyConfirmedInPaise += amountInPaise;
    }

    if (doc.paymentMethod === STAGE_C1_PAYMENT_METHODS.CASH) {
      cashConfirmedInPaise += amountInPaise;
    } else if (doc.paymentMethod === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI) {
      directUpiConfirmedInPaise += amountInPaise;
    }

    if (verificationMeta.isManual) {
      manuallyConfirmedInPaise += amountInPaise;
    } else {
      gatewayVerifiedInPaise += amountInPaise;
    }

    if (confirmedMs >= activeBounds.startMs && confirmedMs <= activeBounds.endMs) {
      periodConfirmedInPaise += amountInPaise;
      if (doc.paymentMethod === STAGE_C1_PAYMENT_METHODS.CASH) {
        periodCashInPaise += amountInPaise;
      } else if (doc.paymentMethod === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI) {
        periodDirectUpiInPaise += amountInPaise;
      }
    }
  }

  confirmedEntries.sort((a, b) => b.confirmedMs - a.confirmedMs);

  // Completed bookings & unique completed rides + Pending receivables calculation
  const completedBookingIds = new Set(seenConfirmedBookings);
  const completedRideIds = new Set();

  for (const ride of rideMap.values()) {
    if (ride.status === 'COMPLETED' && ride.id) {
      completedRideIds.add(ride.id);
    }
  }
  for (const entry of confirmedEntries) {
    if (entry.rideId) completedRideIds.add(entry.rideId);
  }

  let pendingPaymentInPaise = 0;
  let pendingBookingsCount = 0;
  let awaitingConfirmationCount = 0;
  let uninitializedCompletedBookingsCount = 0;
  const seenPendingBookings = new Set();

  for (const [bookingId, booking] of bookingMap.entries()) {
    if (booking.status !== 'COMPLETED') continue;
    completedBookingIds.add(bookingId);
    if (booking.rideId) completedRideIds.add(booking.rideId);

    if (seenConfirmedBookings.has(bookingId)) continue;

    const payment = paymentMap.get(bookingId) || null;
    if (payment) {
      if (
        payment.environment === PAYMENT_ENVIRONMENTS.TEST ||
        payment.paymentMethod === STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST ||
        payment.verificationType === VERIFICATION_TYPES.GATEWAY_TEST_UNVERIFIED
      ) {
        continue;
      }
      if (
        payment.paymentStatus === PAYMENT_STATES.PAID ||
        payment.paymentStatus === PAYMENT_STATES.CANCELLED
      ) {
        continue;
      }
      if (payment.paymentStatus === PAYMENT_STATES.AWAITING_CONFIRMATION) {
        awaitingConfirmationCount += 1;
      }
      const amt = Number.isInteger(payment.amountInPaise)
        ? payment.amountInPaise
        : computeAuthoritativeAmountInPaise(booking, rideMap.get(booking.rideId));
      if (Number.isInteger(amt) && amt > 0) {
        seenPendingBookings.add(bookingId);
        pendingPaymentInPaise += amt;
        pendingBookingsCount += 1;
      }
    } else {
      // COMPLETED booking without an initialized payments/{bookingId} document yet
      try {
        const amt = computeAuthoritativeAmountInPaise(booking, rideMap.get(booking.rideId));
        if (Number.isInteger(amt) && amt > 0) {
          seenPendingBookings.add(bookingId);
          pendingPaymentInPaise += amt;
          pendingBookingsCount += 1;
          uninitializedCompletedBookingsCount += 1;
        }
      } catch {
        // Skip bookings lacking valid fare fields
      }
    }
  }

  // Also include unsettled production payment docs if booking doc fell outside the recent slice
  for (const [bookingId, payment] of paymentMap.entries()) {
    if (seenConfirmedBookings.has(bookingId) || seenPendingBookings.has(bookingId)) continue;
    if (bookingMap.has(bookingId)) continue; // already evaluated strictly by booking.status === 'COMPLETED'
    if (
      payment.environment === PAYMENT_ENVIRONMENTS.TEST ||
      payment.paymentMethod === STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST ||
      payment.verificationType === VERIFICATION_TYPES.GATEWAY_TEST_UNVERIFIED
    ) {
      continue;
    }
    if (
      [PAYMENT_STATES.PENDING, PAYMENT_STATES.PROCESSING, PAYMENT_STATES.AWAITING_CONFIRMATION].includes(
        payment.paymentStatus
      )
    ) {
      if (payment.paymentStatus === PAYMENT_STATES.AWAITING_CONFIRMATION) {
        awaitingConfirmationCount += 1;
      }
      const amt = Number.isInteger(payment.amountInPaise) ? payment.amountInPaise : 0;
      if (amt > 0) {
        seenPendingBookings.add(bookingId);
        pendingPaymentInPaise += amt;
        pendingBookingsCount += 1;
        completedBookingIds.add(bookingId);
        if (payment.rideId) completedRideIds.add(payment.rideId);
      }
    }
  }

  const periodEntries = confirmedEntries.filter(
    (entry) => entry.confirmedMs >= activeBounds.startMs && entry.confirmedMs <= activeBounds.endMs
  );

  const chartSeries = buildEarningsChartSeries(confirmedEntries, activeBounds);

  // Completeness & server-aggregation reconciliation (never silently show partial totals as complete)
  const earningsComplete = completeness?.earningsComplete ?? true;
  const bookingsComplete = completeness?.bookingsComplete ?? true;
  const paymentsComplete = completeness?.paymentsComplete ?? true;
  const hasServerLifetime =
    Number.isInteger(serverAggregates?.lifetimeTotalInPaise) &&
    Number.isInteger(serverAggregates?.lifetimeCount);
  const hasServerPeriod =
    Number.isInteger(serverAggregates?.periodTotalInPaise) &&
    Number.isInteger(serverAggregates?.periodCount);
  const hasServerCompletedBookings = Number.isInteger(serverAggregates?.completedBookingsCount);

  const authoritativeTotalConfirmedInPaise =
    !earningsComplete && hasServerLifetime
      ? Math.max(totalConfirmedInPaise, serverAggregates.lifetimeTotalInPaise)
      : totalConfirmedInPaise;
  const authoritativePeriodConfirmedInPaise =
    !earningsComplete && hasServerPeriod
      ? Math.max(periodConfirmedInPaise, serverAggregates.periodTotalInPaise)
      : periodConfirmedInPaise;
  const authoritativeConfirmedBookingsCount =
    !earningsComplete && hasServerLifetime
      ? Math.max(seenConfirmedBookings.size, serverAggregates.lifetimeCount)
      : seenConfirmedBookings.size;
  const authoritativeCompletedBookingsCount =
    !bookingsComplete && hasServerCompletedBookings
      ? Math.max(completedBookingIds.size, serverAggregates.completedBookingsCount)
      : completedBookingIds.size;

  const isLifetimeExact = Boolean(earningsComplete || hasServerLifetime);
  const isBreakdownComplete = Boolean(earningsComplete);
  const isPendingComplete = Boolean(earningsComplete && bookingsComplete && paymentsComplete);
  const isPartialSummary = Boolean(!isLifetimeExact || !isBreakdownComplete || !isPendingComplete);
  const partialNotice = isPartialSummary
    ? !isLifetimeExact
      ? 'Unable to verify full lifetime ledger while offline or capped. Synced records shown.'
      : !isBreakdownComplete
        ? 'Lifetime headline total matches server ledger; method/period breakdown covers scanned records.'
        : 'Pending receivables or ride counts reached scan budget; older completed bookings may be omitted.'
    : '';

  return {
    captainId,
    currency: 'INR',
    timezone: IST_TIMEZONE,
    activeBounds,
    rangeError,
    // Completeness metadata
    isLifetimeExact,
    isBreakdownComplete,
    isPendingComplete,
    isPartialSummary,
    partialNotice,
    // Headline monetary metrics (integer paise)
    totalConfirmedInPaise: authoritativeTotalConfirmedInPaise,
    todayConfirmedInPaise,
    weeklyConfirmedInPaise,
    monthlyConfirmedInPaise,
    periodConfirmedInPaise: authoritativePeriodConfirmedInPaise,
    cashConfirmedInPaise,
    directUpiConfirmedInPaise,
    periodCashInPaise,
    periodDirectUpiInPaise,
    manuallyConfirmedInPaise,
    gatewayVerifiedInPaise,
    pendingPaymentInPaise,
    // Counts
    confirmedBookingsCount: authoritativeConfirmedBookingsCount,
    completedBookingsCount: authoritativeCompletedBookingsCount,
    uniqueCompletedRidesCount: completedRideIds.size,
    pendingBookingsCount,
    awaitingConfirmationCount,
    uninitializedCompletedBookingsCount,
    excludedTestCount,
    excludedFailedOrCancelledCount,
    // Lists & chart
    confirmedEntries,
    periodEntries,
    chartSeries
  };
}
