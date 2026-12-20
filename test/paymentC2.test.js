import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STAGE_C1_PAYMENT_METHODS,
  PAYMENT_STATES,
  VERIFICATION_TYPES,
  PAYMENT_ENVIRONMENTS,
  isValidUpiId,
  buildUpiPaymentUri,
  canPassengerSwitchPaymentMethod,
  formatInrFromPaise,
  buildCanonicalPaymentRecord,
  validatePaymentTransition,
  summarizeCaptainEarningsLedger
} from '../src/services/paymentRules.js';
import { launchUpiPaymentIntent } from '../src/services/upiLauncher.js';
import { formatVehicleLabel } from '../src/services/captainRules.js';
import fs from 'node:fs';
import path from 'node:path';

test('Stage C2: validates UPI IDs strictly and encodes authoritative INR deep-link URI', () => {
  assert.equal(isValidUpiId('rahul.sharma@okaxis'), true);
  assert.equal(isValidUpiId('9876543210@ybl'), true);
  assert.equal(isValidUpiId('captain-1_pay@icici'), true);

  assert.equal(isValidUpiId(''), false);
  assert.equal(isValidUpiId('invalidupi'), false);
  assert.equal(isValidUpiId('a@ok'), false); // <2 chars before @
  assert.equal(isValidUpiId('bad user@okaxis'), false);
  assert.equal(isValidUpiId('name@bank..com'), false);
  assert.equal(isValidUpiId('name@bank.'), false);

  const uri = buildUpiPaymentUri({
    upiId: 'rahul.sharma@okaxis',
    payeeName: 'Rahul Sharma',
    amountInPaise: 14550,
    bookingId: 'ride_101_pass_1'
  });

  assert.equal(uri.startsWith('upi://pay?'), true);
  const parsed = new URL(uri);
  assert.equal(parsed.searchParams.get('pa'), 'rahul.sharma@okaxis');
  assert.equal(parsed.searchParams.get('pn'), 'Rahul Sharma');
  assert.equal(parsed.searchParams.get('am'), '145.50');
  assert.equal(parsed.searchParams.get('cu'), 'INR');
  assert.equal(parsed.searchParams.get('tr'), 'ride_101_pass_1');

  assert.throws(
    () => buildUpiPaymentUri({ upiId: 'bad-vpa', amountInPaise: 5000 }),
    /missing or invalid/i
  );
  assert.throws(
    () => buildUpiPaymentUri({ upiId: 'valid@okicici', amountInPaise: 0 }),
    /must be positive/i
  );
});

test('Stage C2: formats INR cleanly from integer paise', () => {
  assert.equal(formatInrFromPaise(3300), '₹33');
  assert.equal(formatInrFromPaise(14550), '₹145.50');
  assert.equal(formatInrFromPaise(-1), '₹0');
});

test('Stage C2: enforces pre-settlement method switching rules without deleting payment records', () => {
  assert.equal(canPassengerSwitchPaymentMethod(null), true);
  assert.equal(
    canPassengerSwitchPaymentMethod({
      paymentStatus: PAYMENT_STATES.PENDING,
      verificationType: VERIFICATION_TYPES.NONE
    }),
    true
  );
  assert.equal(
    canPassengerSwitchPaymentMethod({
      paymentStatus: PAYMENT_STATES.FAILED,
      verificationType: VERIFICATION_TYPES.NONE
    }),
    true
  );
  assert.equal(
    canPassengerSwitchPaymentMethod({
      paymentStatus: PAYMENT_STATES.PROCESSING,
      verificationType: VERIFICATION_TYPES.NONE
    }),
    false
  );
  assert.equal(
    canPassengerSwitchPaymentMethod({
      paymentStatus: PAYMENT_STATES.AWAITING_CONFIRMATION,
      verificationType: VERIFICATION_TYPES.NONE
    }),
    false
  );
  assert.equal(
    canPassengerSwitchPaymentMethod({
      paymentStatus: PAYMENT_STATES.PAID,
      verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION
    }),
    false
  );
});

test('Stage C2: carries Captain UPI metadata safely on canonical payment only when valid', () => {
  const rec = buildCanonicalPaymentRecord({
    bookingId: 'ride_22_pass_2',
    bookingDoc: {
      rideId: 'ride_22',
      passengerId: 'pass_2',
      driverId: 'cap_2',
      driverName: 'Vikram Singh',
      captainUpiId: 'vikram@okhdfcbank',
      captainUpiName: 'Vikram Singh',
      estimatedCost: 90,
      status: 'COMPLETED'
    },
    paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
    actorUid: 'pass_2'
  });

  assert.equal(rec.captainUpiId, 'vikram@okhdfcbank');
  assert.equal(rec.captainUpiName, 'Vikram Singh');
  assert.equal(rec.amountInPaise, 9000);
  assert.equal(rec.paymentStatus, PAYMENT_STATES.PENDING);

  const invalidUpiRec = buildCanonicalPaymentRecord({
    bookingId: 'ride_22_pass_2',
    bookingDoc: {
      rideId: 'ride_22',
      passengerId: 'pass_2',
      driverId: 'cap_2',
      captainUpiId: 'not-valid',
      estimatedCost: 90,
      status: 'COMPLETED'
    },
    paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
    actorUid: 'pass_2'
  });
  assert.equal(invalidUpiRec.captainUpiId, null);
});

test('Stage C2: Direct UPI and Cash lifecycles never auto-confirm PAID on app return and sync cleanly to earnings', () => {
  // Cash flow: PENDING -> AWAITING_CONFIRMATION (Passenger) -> PAID (Captain manual)
  assert.equal(
    validatePaymentTransition({
      currentStatus: PAYMENT_STATES.PENDING,
      nextStatus: PAYMENT_STATES.AWAITING_CONFIRMATION,
      actorRole: 'passenger',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
      verificationType: VERIFICATION_TYPES.NONE
    }).allowed,
    true
  );

  // Direct UPI failure & retry: PROCESSING -> FAILED -> PENDING -> PROCESSING -> AWAITING_CONFIRMATION
  assert.equal(
    validatePaymentTransition({
      currentStatus: PAYMENT_STATES.PROCESSING,
      nextStatus: PAYMENT_STATES.FAILED,
      actorRole: 'passenger',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI
    }).allowed,
    true
  );
  assert.equal(
    validatePaymentTransition({
      currentStatus: PAYMENT_STATES.FAILED,
      nextStatus: PAYMENT_STATES.PENDING,
      actorRole: 'passenger',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI
    }).allowed,
    true
  );

  // Returning from UPI app cannot set PAID
  assert.equal(
    validatePaymentTransition({
      currentStatus: PAYMENT_STATES.PROCESSING,
      nextStatus: PAYMENT_STATES.PAID,
      actorRole: 'passenger',
      paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI
    }).allowed,
    false
  );

  const summary = summarizeCaptainEarningsLedger(
    [
      {
        bookingId: 'b_cash',
        captainId: 'cap_2',
        amountInPaise: 4500,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
        paymentStatus: PAYMENT_STATES.PAID,
        verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
        environment: PAYMENT_ENVIRONMENTS.PRODUCTION
      },
      {
        bookingId: 'b_upi',
        captainId: 'cap_2',
        amountInPaise: 9000,
        paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
        paymentStatus: PAYMENT_STATES.PAID,
        verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
        environment: PAYMENT_ENVIRONMENTS.PRODUCTION
      }
    ],
    'cap_2'
  );
  assert.equal(summary.actualConfirmedEarningsInPaise, 13500);
  assert.equal(summary.manuallyConfirmedEarningsInPaise, 13500);
  assert.equal(summary.gatewayVerifiedEarningsInPaise, 0);
  assert.equal(summary.eligiblePaidCount, 2);
});

test('Stage C2: upiLauncher fails safely in non-device environments and rejects malformed URIs', async () => {
  const bad = await launchUpiPaymentIntent({ uri: 'https://example.com' });
  assert.equal(bad.launched, false);
  assert.equal(bad.reason, 'INVALID_URI');

  const noWin = await launchUpiPaymentIntent({ uri: 'upi://pay?pa=test@okaxis&am=50.00&cu=INR' });
  assert.equal(noWin.launched, false);
  assert.equal(noWin.reason, 'UNSUPPORTED_ENV');
});

test('Stage C2 regression: paymentService and earningsService use object query conditions and sort descriptors', () => {
  const filesToCheck = ['src/services/paymentService.js', 'src/services/earningsService.js'];
  for (const rel of filesToCheck) {
    const content = fs.readFileSync(path.resolve(rel), 'utf8');
    assert.equal(
      /\[\s*\[\s*['"][^'"]+['"]\s*,/.test(content),
      false,
      `${rel} must not pass nested array conditions to firestoreQueryDocs/firestoreListenQuery`
    );
  }
});

test('Stage C2 regression: chat subscription guards unauthenticated state and catches permission rejections', () => {
  const ctxSource = fs.readFileSync(path.resolve('src/context/RideMeshContext.jsx'), 'utf8');
  const chatSource = fs.readFileSync(path.resolve('src/services/chatService.js'), 'utf8');
  assert.match(ctxSource, /if\s*\(!authInitialized\s*\|\|\s*!user\?\.uid\)[\s\S]{0,120}chatService\.subscribeMessages/);
  assert.match(chatSource, /try\s*\{[\s\S]*firestoreQueryDocs[\s\S]*\}\s*catch/);
});

test('Stage C2 regression: formatVehicleLabel safely serializes structured vehicle objects for React JSX', () => {
  assert.equal(formatVehicleLabel(null), 'No vehicle registered yet');
  assert.equal(formatVehicleLabel('Honda Splendor (DL01AB1234)'), 'Honda Splendor (DL01AB1234)');
  assert.equal(
    formatVehicleLabel({ category: 'bike', model: 'Honda Splendor', plate: 'DL01AB1234', seats: 1 }),
    'Honda Splendor (DL01AB1234)'
  );
  assert.equal(
    formatVehicleLabel({ brand: 'Maruti', model: 'Swift', registrationMasked: 'UP16****12' }),
    'Maruti Swift (UP16****12)'
  );
});
