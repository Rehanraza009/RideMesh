import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STAGE_C1_PAYMENT_METHODS,
  PAYMENT_STATES,
  VERIFICATION_TYPES,
  PAYMENT_ENVIRONMENTS,
  isRazorpayTestEnabled,
  rupeesToPaise,
  computeAuthoritativeAmountInPaise,
  isBookingEligibleForPayment,
  buildCanonicalPaymentRecord,
  validatePaymentTransition,
  summarizeCaptainEarningsLedger
} from '../src/services/paymentRules.js';

const baseBooking = {
  rideId: 'ride_101',
  passengerId: 'pass_1',
  driverId: 'cap_1',
  seatsRequested: 1,
  estimatedCost: 145.5,
  status: 'COMPLETED'
};

test('Stage C1: converts INR to integer paise and derives authoritative fare only from booking', () => {
  assert.equal(rupeesToPaise(33), 3300);
  assert.equal(rupeesToPaise(145.5), 14550);
  assert.equal(Number.isNaN(rupeesToPaise(-10)), true);

  assert.equal(computeAuthoritativeAmountInPaise(baseBooking), 14550);
  assert.equal(
    computeAuthoritativeAmountInPaise({ ...baseBooking, estimatedCost: 0 }, { pricePerPassenger: 80 }),
    8000
  );
  assert.equal(
    computeAuthoritativeAmountInPaise(
      { rideId: 'ride_legacy', passengerId: 'p1', driverId: 'c1', seatsRequested: 2, status: 'COMPLETED' },
      { pricePerPassenger: 0, cost: 65 }
    ),
    13000
  );
  assert.throws(() => computeAuthoritativeAmountInPaise(null), /Authoritative booking record/);
});

test('Stage C1: only COMPLETED bookings are eligible for payment settlement', () => {
  assert.equal(isBookingEligibleForPayment(baseBooking).eligible, true);
  assert.equal(isBookingEligibleForPayment({ ...baseBooking, status: 'PENDING' }).eligible, false);
  assert.equal(isBookingEligibleForPayment({ ...baseBooking, status: 'ACCEPTED' }).eligible, false);
  assert.equal(isBookingEligibleForPayment({ ...baseBooking, status: 'IN_PROGRESS' }).eligible, false);
  assert.equal(isBookingEligibleForPayment({ ...baseBooking, status: 'CANCELLED' }).eligible, false);
});

test('Stage C1: Razorpay Test Mode is disabled by default unless explicitly enabled', () => {
  assert.equal(isRazorpayTestEnabled({}), false);
  assert.equal(isRazorpayTestEnabled({ VITE_ENABLE_RAZORPAY_TEST: 'false' }), false);
  assert.equal(isRazorpayTestEnabled({ VITE_ENABLE_RAZORPAY_TEST: 'true' }), true);

  assert.throws(
    () =>
      buildCanonicalPaymentRecord({
        bookingId: 'ride_101_pass_1',
        bookingDoc: baseBooking,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST,
        actorUid: 'pass_1'
      }),
    /disabled until Stage C2/i
  );
});

test('Stage C1: builds canonical payment record with authoritative paise and safe defaults', () => {
  const rec = buildCanonicalPaymentRecord({
    bookingId: 'ride_101_pass_1',
    bookingDoc: baseBooking,
    paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
    actorUid: 'pass_1',
    nowIso: '2026-12-19T12:00:00.000Z'
  });

  assert.equal(rec.paymentId, 'ride_101_pass_1');
  assert.equal(rec.bookingId, 'ride_101_pass_1');
  assert.equal(rec.passengerId, 'pass_1');
  assert.equal(rec.captainId, 'cap_1');
  assert.equal(rec.amountInPaise, 14550);
  assert.equal(rec.currency, 'INR');
  assert.equal(rec.paymentMethod, STAGE_C1_PAYMENT_METHODS.DIRECT_UPI);
  assert.equal(rec.paymentStatus, PAYMENT_STATES.PENDING);
  assert.equal(rec.verificationType, VERIFICATION_TYPES.NONE);
  assert.equal(rec.environment, PAYMENT_ENVIRONMENTS.PRODUCTION);
  assert.equal(rec.countsTowardActualEarnings, false);
  assert.equal(rec.confirmedAt, null);

  assert.throws(
    () =>
      buildCanonicalPaymentRecord({
        bookingId: 'ride_101_pass_1',
        bookingDoc: baseBooking,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
        actorUid: 'intruder_99'
      }),
    /Unauthorized/i
  );
});

test('Stage C1: enforces controlled payment state transitions and blocks Passenger self-confirmation', () => {
  // Passenger can move PENDING -> PROCESSING -> AWAITING_CONFIRMATION (returning from UPI app)
  assert.equal(
    validatePaymentTransition({
      currentStatus: PAYMENT_STATES.PENDING,
      nextStatus: PAYMENT_STATES.PROCESSING,
      actorRole: 'passenger',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
      verificationType: VERIFICATION_TYPES.NONE
    }).allowed,
    true
  );

  assert.equal(
    validatePaymentTransition({
      currentStatus: PAYMENT_STATES.PROCESSING,
      nextStatus: PAYMENT_STATES.AWAITING_CONFIRMATION,
      actorRole: 'passenger',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
      verificationType: VERIFICATION_TYPES.NONE
    }).allowed,
    true
  );

  // Returning from UPI app / Passenger cannot mark PAID
  assert.equal(
    validatePaymentTransition({
      currentStatus: PAYMENT_STATES.PROCESSING,
      nextStatus: PAYMENT_STATES.PAID,
      actorRole: 'passenger',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
      verificationType: VERIFICATION_TYPES.NONE
    }).allowed,
    false
  );

  // Retry path FAILED -> PENDING allowed; invalid AWAITING_CONFIRMATION -> PENDING denied
  assert.equal(
    validatePaymentTransition({
      currentStatus: PAYMENT_STATES.FAILED,
      nextStatus: PAYMENT_STATES.PENDING,
      actorRole: 'passenger',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH
    }).allowed,
    true
  );
  assert.equal(
    validatePaymentTransition({
      currentStatus: PAYMENT_STATES.AWAITING_CONFIRMATION,
      nextStatus: PAYMENT_STATES.PENDING,
      actorRole: 'passenger',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH
    }).allowed,
    false
  );

  // Captain can manually confirm CASH or DIRECT_UPI with CAPTAIN_MANUAL_CONFIRMATION
  const capConfirm = validatePaymentTransition({
    currentStatus: PAYMENT_STATES.AWAITING_CONFIRMATION,
    nextStatus: PAYMENT_STATES.PAID,
    actorRole: 'captain',
    paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
    verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
    environment: PAYMENT_ENVIRONMENTS.PRODUCTION
  });
  assert.equal(capConfirm.allowed, true);
  assert.equal(capConfirm.countsTowardActualEarnings, true);

  // Captain cannot manually confirm RAZORPAY_TEST or omit CAPTAIN_MANUAL_CONFIRMATION
  assert.equal(
    validatePaymentTransition({
      currentStatus: PAYMENT_STATES.PENDING,
      nextStatus: PAYMENT_STATES.PAID,
      actorRole: 'captain',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST,
      verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
      environment: PAYMENT_ENVIRONMENTS.TEST
    }).allowed,
    false
  );
  assert.equal(
    validatePaymentTransition({
      currentStatus: PAYMENT_STATES.AWAITING_CONFIRMATION,
      nextStatus: PAYMENT_STATES.PAID,
      actorRole: 'captain',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
      verificationType: VERIFICATION_TYPES.SERVER_VERIFIED
    }).allowed,
    false
  );

  // Completed PAID payments cannot transition further
  assert.equal(
    validatePaymentTransition({
      currentStatus: PAYMENT_STATES.PAID,
      nextStatus: PAYMENT_STATES.CANCELLED,
      actorRole: 'captain',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
      verificationType: VERIFICATION_TYPES.NONE
    }).allowed,
    false
  );

  // Server verification requires SERVER_VERIFIED
  assert.equal(
    validatePaymentTransition({
      currentStatus: PAYMENT_STATES.PROCESSING,
      nextStatus: PAYMENT_STATES.PAID,
      actorRole: 'server',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST,
      verificationType: VERIFICATION_TYPES.NONE,
      environment: PAYMENT_ENVIRONMENTS.TEST
    }).allowed,
    false
  );
});

test('Stage C1: earnings ledger deduplicates bookings and isolates simulated test payments', () => {
  const summary = summarizeCaptainEarningsLedger(
    [
      // Duplicate entries for booking b1 -> counted only once
      {
        bookingId: 'b1',
        captainId: 'cap_1',
        amountInPaise: 3300,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
        paymentStatus: PAYMENT_STATES.PAID,
        verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
        environment: PAYMENT_ENVIRONMENTS.PRODUCTION
      },
      {
        bookingId: 'b1',
        captainId: 'cap_1',
        amountInPaise: 3300,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
        paymentStatus: PAYMENT_STATES.PAID,
        verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
        environment: PAYMENT_ENVIRONMENTS.PRODUCTION
      },
      // Server-verified production booking b2
      {
        bookingId: 'b2',
        captainId: 'cap_1',
        amountInPaise: 5000,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
        paymentStatus: PAYMENT_STATES.PAID,
        verificationType: VERIFICATION_TYPES.SERVER_VERIFIED,
        environment: PAYMENT_ENVIRONMENTS.PRODUCTION
      },
      // Pending settlement b3
      {
        bookingId: 'b3',
        captainId: 'cap_1',
        amountInPaise: 2500,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
        paymentStatus: PAYMENT_STATES.AWAITING_CONFIRMATION,
        verificationType: VERIFICATION_TYPES.NONE,
        environment: PAYMENT_ENVIRONMENTS.PRODUCTION
      },
      // Razorpay test transaction b4 -> NEVER added to actualConfirmedEarningsInPaise
      {
        bookingId: 'b4',
        captainId: 'cap_1',
        amountInPaise: 9900,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST,
        paymentStatus: PAYMENT_STATES.PAID,
        verificationType: VERIFICATION_TYPES.SERVER_VERIFIED,
        environment: PAYMENT_ENVIRONMENTS.TEST
      },
      // Different captain record -> ignored
      {
        bookingId: 'b5',
        captainId: 'cap_other',
        amountInPaise: 7000,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
        paymentStatus: PAYMENT_STATES.PAID,
        verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
        environment: PAYMENT_ENVIRONMENTS.PRODUCTION
      }
    ],
    'cap_1'
  );

  assert.equal(summary.actualConfirmedEarningsInPaise, 8300);
  assert.equal(summary.manuallyConfirmedEarningsInPaise, 3300);
  assert.equal(summary.gatewayVerifiedEarningsInPaise, 5000);
  assert.equal(summary.pendingSettlementInPaise, 2500);
  assert.equal(summary.simulatedTestVolumeInPaise, 9900);
  assert.equal(summary.eligiblePaidCount, 2);
  assert.equal(summary.pendingCount, 1);
  assert.equal(summary.testCount, 1);
});
