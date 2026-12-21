// ==============================================================================
// STAGE C5 AUTOMATED TEST SUITE: RAZORPAY TEST MODE BACKEND, SECURITY & ISOLATION
// Tests mocked Razorpay SDK, real Express HTTP server, real HMAC-SHA256 crypto,
// strict isolation from production payments/earnings, receipts & bundle hygiene.
// Note: Uses mocked Razorpay gateway client unless live test keys are supplied.
// ==============================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createPaymentApp } from '../server/src/app.js';
import { loadBackendConfig } from '../server/src/config.js';
import {
  assertRazorpayTestModeConfig,
  computeRazorpayPaymentSignature,
  computeRazorpayWebhookSignature
} from '../server/src/razorpayCrypto.js';
import {
  PAYMENT_ENVIRONMENTS,
  PAYMENT_STATES,
  STAGE_C1_PAYMENT_METHODS,
  VERIFICATION_TYPES,
  isRazorpayTestEnabled,
  summarizeCaptainEarningsLedger
} from '../src/services/paymentRules.js';
import { computeCaptainEarningsDashboard } from '../src/services/earningsAnalytics.js';
import {
  TEST_RECEIPT_WATERMARK,
  buildDigitalReceipt,
  buildUnifiedTransactions
} from '../src/services/transactionRules.js';
import { buildReceiptPdfDocument } from '../src/services/receiptPdfService.js';
import { callRazorpayBackend, createRazorpayTestClient } from '../src/services/razorpayApiClient.js';

const razorpayTestService = createRazorpayTestClient(() => null);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

/**
 * Lightweight transactional in-memory Firestore mock faithfully simulating Admin SDK collections.
 */
function createInMemoryAdminDb(seed = {}) {
  const store = new Map();
  for (const [colName, docs] of Object.entries(seed)) {
    const colMap = new Map();
    for (const [id, data] of Object.entries(docs || {})) {
      colMap.set(id, structuredClone(data));
    }
    store.set(colName, colMap);
  }
  const getColMap = (name) => {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name);
  };

  const makeDocRef = (colName, id) => ({
    id,
    path: `${colName}/${id}`,
    async get() {
      const m = getColMap(colName);
      const exists = m.has(id);
      return {
        id,
        exists,
        data: () => (exists ? structuredClone(m.get(id)) : undefined)
      };
    },
    async set(data, opts = {}) {
      const m = getColMap(colName);
      const next = opts?.merge && m.has(id) ? { ...m.get(id), ...structuredClone(data) } : structuredClone(data);
      m.set(id, next);
    }
  });

  return {
    store,
    collection(name) {
      return {
        doc: (id) => makeDocRef(name, id),
        where(field, op, val) {
          return {
            limit(n) {
              return {
                async get() {
                  const m = getColMap(name);
                  const matched = [];
                  for (const [id, d] of m.entries()) {
                    if (op === '==' && d?.[field] === val) {
                      matched.push({ id, exists: true, data: () => structuredClone(d) });
                      if (matched.length >= n) break;
                    }
                  }
                  return { empty: matched.length === 0, docs: matched };
                }
              };
            }
          };
        }
      };
    },
    async runTransaction(fn) {
      const tx = {
        get: (ref) => ref.get(),
        set: (ref, data, opts) => ref.set(data, opts)
      };
      return fn(tx);
    }
  };
}

function createHarness({ seed = {}, razorpayOverrides = {}, configOverrides = {} } = {}) {
  const keyId = 'rzp_test_RideMeshDemo1';
  const keySecret = 'test_secret_not_real_123456';
  const webhookSecret = 'whsec_test_not_real_654321';

  const db = createInMemoryAdminDb({
    rideRequests: {
      bk_done_1: {
        rideId: 'ride_1',
        passengerId: 'pass_1',
        driverId: 'cap_1',
        passengerName: 'Ayaan Khan',
        driverName: 'Captain Rohit',
        pickupPoint: 'Jamia Millia Islamia',
        destination: 'Noida Sector 62',
        vehicle: 'Maruti Swift • UP16CD4321',
        estimatedCost: 145.5,
        status: 'COMPLETED',
        completedAt: '2026-12-20T12:00:00.000Z'
      },
      bk_done_2: {
        rideId: 'ride_2',
        passengerId: 'pass_1',
        driverId: 'cap_1',
        estimatedCost: 99,
        status: 'COMPLETED',
        completedAt: '2026-12-20T12:05:00.000Z'
      },
      bk_incomplete: {
        rideId: 'ride_3',
        passengerId: 'pass_1',
        driverId: 'cap_1',
        estimatedCost: 50,
        status: 'ACCEPTED'
      }
    },
    payments: {
      bk_done_1: {
        paymentId: 'bk_done_1',
        bookingId: 'bk_done_1',
        rideId: 'ride_1',
        passengerId: 'pass_1',
        captainId: 'cap_1',
        amountInPaise: 14550,
        currency: 'INR',
        paymentMethod: 'CASH',
        paymentStatus: 'PENDING',
        verificationType: 'NONE',
        environment: 'PRODUCTION'
      }
    },
    ...seed
  });

  const gatewayPayments = new Map();
  let orderCounter = 0;

  const razorpayClient = {
    orders: {
      createCalls: 0,
      async create(payload) {
        razorpayClient.orders.createCalls += 1;
        orderCounter += 1;
        return {
          id: `order_test_${orderCounter}`,
          amount: payload.amount,
          currency: payload.currency,
          receipt: payload.receipt,
          status: 'created'
        };
      },
      async fetchPayments(orderId) {
        const items = [...gatewayPayments.values()].filter((p) => p.order_id === orderId);
        return { items };
      },
      ...razorpayOverrides.orders
    },
    payments: {
      async fetch(paymentId) {
        if (!gatewayPayments.has(paymentId)) {
          throw new Error(`Payment ${paymentId} not found`);
        }
        return gatewayPayments.get(paymentId);
      },
      ...razorpayOverrides.payments
    }
  };

  const config = {
    port: 0,
    razorpayTestMode: true,
    razorpayKeyId: keyId,
    razorpayKeySecret: keySecret,
    razorpayWebhookSecret: webhookSecret,
    isRazorpayConfigured: true,
    isWebhookConfigured: true,
    allowedOrigins: ['http://localhost:5173'],
    rateLimitWindowMs: 60000,
    rateLimitMaxRequests: 100,
    ...configOverrides
  };

  const adminAuth = {
    async verifyIdToken(token) {
      if (token === 'token_pass_1') return { uid: 'pass_1', email: 'pass1@test.local' };
      if (token === 'token_pass_2') return { uid: 'pass_2', email: 'pass2@test.local' };
      if (token === 'token_cap_1') return { uid: 'cap_1', email: 'cap1@test.local' };
      if (token === 'token_expired') {
        const err = new Error('Firebase ID token has expired');
        err.code = 'auth/id-token-expired';
        throw err;
      }
      throw new Error('Invalid token');
    }
  };

  const app = createPaymentApp({ config, adminAuth, db, razorpayClient });
  return { app, db, razorpayClient, gatewayPayments, config, keyId, keySecret, webhookSecret };
}

async function withServer(app, fn) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(() => resolve()));
  }
}

test('Stage C5 Backend Security: enforces test-only keys, auth, ownership, fare derivation & concurrency', async () => {
  // 1. Live keys and disabled flag are blocked cleanly
  assert.throws(
    () => assertRazorpayTestModeConfig({ razorpayTestMode: false, keyId: 'rzp_test_123456', keySecret: 'sec' }),
    /disabled/i
  );
  assert.throws(
    () => assertRazorpayTestModeConfig({ razorpayTestMode: true, keyId: 'rzp_live_123456', keySecret: 'sec' }),
    /strictly blocked/i
  );

  const harness = createHarness();
  await withServer(harness.app, async (baseUrl) => {
    // 2. Unauthenticated order creation rejected
    const unauthRes = await fetch(`${baseUrl}/api/payments/razorpay/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookingId: 'bk_done_1' })
    });
    assert.equal(unauthRes.status, 401);

    // 3. Another user cannot create an order for Passenger 1's booking
    const intruderRes = await fetch(`${baseUrl}/api/payments/razorpay/create-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token_pass_2'
      },
      body: JSON.stringify({ bookingId: 'bk_done_1' })
    });
    assert.equal(intruderRes.status, 403);

    // 4. Incomplete booking cannot create a Razorpay order
    const incRes = await fetch(`${baseUrl}/api/payments/razorpay/create-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token_pass_1'
      },
      body: JSON.stringify({ bookingId: 'bk_incomplete' })
    });
    assert.equal(incRes.status, 400);

    // 5. Fare manipulation rejected (145.50 INR = 14550 paise, client tries 100 paise)
    const manipRes = await fetch(`${baseUrl}/api/payments/razorpay/create-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token_pass_1'
      },
      body: JSON.stringify({ bookingId: 'bk_done_1', amountInPaise: 100 })
    });
    assert.equal(manipRes.status, 400);
    const manipJson = await manipRes.json();
    assert.equal(manipJson.code, 'FARE_MANIPULATION_REJECTED');

    // 6. Concurrent order creation deduplicates safely into 1 Razorpay order
    const [r1, r2] = await Promise.all([
      fetch(`${baseUrl}/api/payments/razorpay/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
        body: JSON.stringify({ bookingId: 'bk_done_1' })
      }),
      fetch(`${baseUrl}/api/payments/razorpay/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
        body: JSON.stringify({ bookingId: 'bk_done_1' })
      })
    ]);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    const j1 = await r1.json();
    const j2 = await r2.json();
    assert.equal(j1.orderId, j2.orderId);
    assert.equal(j1.amountInPaise, 14550);
    assert.equal(harness.razorpayClient.orders.createCalls, 1);

    // Secret must NEVER appear in response JSON
    const serialized = JSON.stringify(j1);
    assert.equal(serialized.includes(harness.keySecret), false);
    assert.equal(serialized.includes(harness.webhookSecret), false);
  });
});

test('Stage C5 Verification: HMAC checks, amount/currency mismatch, uncaptured rejection, replay & concurrent verify', async () => {
  const harness = createHarness();
  await withServer(harness.app, async (baseUrl) => {
    const createResp = await fetch(`${baseUrl}/api/payments/razorpay/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
      body: JSON.stringify({ bookingId: 'bk_done_1' })
    }).then((r) => r.json());

    const orderId = createResp.orderId;
    const validPayId = 'pay_test_captured_1';
    const validSig = computeRazorpayPaymentSignature({
      orderId,
      paymentId: validPayId,
      keySecret: harness.keySecret
    });

    // Reject client-supplied SERVER_VERIFIED / PAID spoofing
    const spoofRes = await fetch(`${baseUrl}/api/payments/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
      body: JSON.stringify({
        bookingId: 'bk_done_1',
        razorpay_order_id: orderId,
        razorpay_payment_id: validPayId,
        razorpay_signature: validSig,
        verificationType: 'SERVER_VERIFIED',
        paymentStatus: 'PAID'
      })
    });
    assert.equal(spoofRes.status, 400);

    // Reject invalid HMAC signature
    const badSigRes = await fetch(`${baseUrl}/api/payments/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
      body: JSON.stringify({
        bookingId: 'bk_done_1',
        razorpay_order_id: orderId,
        razorpay_payment_id: validPayId,
        razorpay_signature: 'deadbeef'.repeat(8)
      })
    });
    assert.equal(badSigRes.status, 400);
    assert.equal((await badSigRes.json()).code, 'INVALID_SIGNATURE');

    // Reject authorized-but-uncaptured payment
    const uncapturedId = 'pay_test_auth_only';
    harness.gatewayPayments.set(uncapturedId, {
      id: uncapturedId,
      order_id: orderId,
      amount: 14550,
      currency: 'INR',
      status: 'authorized',
      method: 'upi'
    });
    const uncapRes = await fetch(`${baseUrl}/api/payments/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
      body: JSON.stringify({
        bookingId: 'bk_done_1',
        razorpay_order_id: orderId,
        razorpay_payment_id: uncapturedId,
        razorpay_signature: computeRazorpayPaymentSignature({
          orderId,
          paymentId: uncapturedId,
          keySecret: harness.keySecret
        })
      })
    });
    assert.equal(uncapRes.status, 409);
    assert.equal((await uncapRes.json()).code, 'PAYMENT_AUTHORIZED_UNCAPTURED');

    // Reject amount mismatch
    const wrongAmtId = 'pay_test_wrong_amt';
    harness.gatewayPayments.set(wrongAmtId, {
      id: wrongAmtId,
      order_id: orderId,
      amount: 500,
      currency: 'INR',
      status: 'captured',
      method: 'card'
    });
    const wrongAmtRes = await fetch(`${baseUrl}/api/payments/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
      body: JSON.stringify({
        bookingId: 'bk_done_1',
        razorpay_order_id: orderId,
        razorpay_payment_id: wrongAmtId,
        razorpay_signature: computeRazorpayPaymentSignature({
          orderId,
          paymentId: wrongAmtId,
          keySecret: harness.keySecret
        })
      })
    });
    assert.equal(wrongAmtRes.status, 400);
    assert.equal((await wrongAmtRes.json()).code, 'AMOUNT_MISMATCH');

    // Reject currency mismatch
    const wrongCurrId = 'pay_test_usd';
    harness.gatewayPayments.set(wrongCurrId, {
      id: wrongCurrId,
      order_id: orderId,
      amount: 14550,
      currency: 'USD',
      status: 'captured',
      method: 'card'
    });
    const wrongCurrRes = await fetch(`${baseUrl}/api/payments/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
      body: JSON.stringify({
        bookingId: 'bk_done_1',
        razorpay_order_id: orderId,
        razorpay_payment_id: wrongCurrId,
        razorpay_signature: computeRazorpayPaymentSignature({
          orderId,
          paymentId: wrongCurrId,
          keySecret: harness.keySecret
        })
      })
    });
    assert.equal(wrongCurrRes.status, 400);
    assert.equal((await wrongCurrRes.json()).code, 'CURRENCY_MISMATCH');

    // Valid captured payment + concurrent idempotent verify succeeds
    harness.gatewayPayments.set(validPayId, {
      id: validPayId,
      order_id: orderId,
      amount: 14550,
      currency: 'INR',
      status: 'captured',
      method: 'upi'
    });
    const [v1, v2] = await Promise.all([
      fetch(`${baseUrl}/api/payments/razorpay/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
        body: JSON.stringify({
          bookingId: 'bk_done_1',
          razorpay_order_id: orderId,
          razorpay_payment_id: validPayId,
          razorpay_signature: validSig
        })
      }),
      fetch(`${baseUrl}/api/payments/razorpay/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
        body: JSON.stringify({
          bookingId: 'bk_done_1',
          razorpay_order_id: orderId,
          razorpay_payment_id: validPayId,
          razorpay_signature: validSig
        })
      })
    ]);
    assert.equal(v1.status, 200);
    assert.equal(v2.status, 200);
    const vj1 = await v1.json();
    assert.equal(vj1.verified, true);
    assert.equal(vj1.testPayment.paymentStatus, 'PAID');
    assert.equal(vj1.testPayment.verificationType, VERIFICATION_TYPES.GATEWAY_TEST_SERVER_VERIFIED);
    assert.equal(vj1.testPayment.countsTowardActualEarnings, false);

    // Replay attack against Booking 2 with Booking 1's Razorpay payment ID fails!
    const order2 = await fetch(`${baseUrl}/api/payments/razorpay/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
      body: JSON.stringify({ bookingId: 'bk_done_2' })
    }).then((r) => r.json());
    const replayRes = await fetch(`${baseUrl}/api/payments/razorpay/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
      body: JSON.stringify({
        bookingId: 'bk_done_2',
        razorpay_order_id: order2.orderId,
        razorpay_payment_id: validPayId,
        razorpay_signature: computeRazorpayPaymentSignature({
          orderId: order2.orderId,
          paymentId: validPayId,
          keySecret: harness.keySecret
        })
      })
    });
    assert.equal(replayRes.status, 409);
    assert.equal((await replayRes.json()).code, 'REPLAY_ATTACK_REJECTED');
  });
});

test('Stage C5 Webhooks, Lost Callback Sync & Cancellation Recovery', async () => {
  const harness = createHarness();
  await withServer(harness.app, async (baseUrl) => {
    const order = await fetch(`${baseUrl}/api/payments/razorpay/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
      body: JSON.stringify({ bookingId: 'bk_done_2' })
    }).then((r) => r.json());

    // Invalid webhook signature rejected
    const badWhBody = JSON.stringify({ event: 'payment.captured', payload: {} });
    const badWhRes = await fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': '00'.repeat(32)
      },
      body: badWhBody
    });
    assert.equal(badWhRes.status, 400);

    // Cancel recovery flow -> CANCELLED -> re-create reuses/recovers -> PAID via webhook
    const cancelRes = await fetch(`${baseUrl}/api/payments/razorpay/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token_pass_1' },
      body: JSON.stringify({ bookingId: 'bk_done_2', outcome: 'CANCELLED', reason: 'User dismissed modal' })
    });
    assert.equal(cancelRes.status, 200);
    assert.equal((await cancelRes.json()).testPayment.paymentStatus, 'CANCELLED');

    // Valid captured webhook settles testPayments/{bookingId}
    const whPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_wh_captured_2',
            order_id: order.orderId,
            amount: 9900,
            currency: 'INR',
            status: 'captured',
            method: 'card',
            notes: { bookingId: 'bk_done_2' }
          }
        }
      }
    });
    const whSig = computeRazorpayWebhookSignature({
      rawBody: whPayload,
      webhookSecret: harness.webhookSecret
    });

    const whOk = await fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': whSig,
        'x-razorpay-event-id': 'evt_cap_2'
      },
      body: whPayload
    });
    assert.equal(whOk.status, 200);
    const whOkJson = await whOk.json();
    assert.equal(whOkJson.settled, true);

    // Duplicate webhook event is safely idempotent
    const whDup = await fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': whSig,
        'x-razorpay-event-id': 'evt_cap_2'
      },
      body: whPayload
    }).then((r) => r.json());
    assert.equal(whDup.duplicate, true);

    // Out-of-order payment.failed webhook never downgrades PAID test payment
    const failPayload = JSON.stringify({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_wh_failed_old',
            order_id: order.orderId,
            amount: 9900,
            currency: 'INR',
            status: 'failed',
            error_description: 'Old attempt timed out'
          }
        }
      }
    });
    const failRes = await fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': computeRazorpayWebhookSignature({
          rawBody: failPayload,
          webhookSecret: harness.webhookSecret
        }),
        'x-razorpay-event-id': 'evt_fail_late'
      },
      body: failPayload
    }).then((r) => r.json());
    assert.equal(failRes.alreadyPaidPreserved, true);

    // Token expiry triggers automatic force-refresh retry in client wrapper
    let tokenCalls = 0;
    const fakeAuthUser = {
      async getIdToken(forceRefresh) {
        tokenCalls += 1;
        return forceRefresh ? 'token_pass_1' : 'token_expired';
      }
    };
    const syncRecovered = await callRazorpayBackend('/api/payments/razorpay/sync-status', {
      method: 'POST',
      body: { bookingId: 'bk_done_2' },
      apiBaseUrl: baseUrl,
      authUser: fakeAuthUser,
      fetchImpl: fetch
    });
    assert.equal(tokenCalls, 2);
    assert.equal(syncRecovered.verified, true);
  });
});

test('Stage C5 Strict Isolation: production earnings, pending fare & watermarked test receipts stay separate', () => {
  // Feature flag disabled by default & blocks client order creation
  assert.equal(isRazorpayTestEnabled({}), false);

  const prodPayment = {
    paymentId: 'bk_iso_1',
    bookingId: 'bk_iso_1',
    rideId: 'ride_iso',
    passengerId: 'pass_iso',
    captainId: 'cap_iso',
    amountInPaise: 25000,
    currency: 'INR',
    paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH,
    paymentStatus: PAYMENT_STATES.PENDING,
    verificationType: VERIFICATION_TYPES.NONE,
    environment: PAYMENT_ENVIRONMENTS.PRODUCTION
  };

  const verifiedTestPayment = {
    testPaymentId: 'bk_iso_1',
    bookingId: 'bk_iso_1',
    rideId: 'ride_iso',
    passengerId: 'pass_iso',
    captainId: 'cap_iso',
    amountInPaise: 25000,
    currency: 'INR',
    paymentMethod: STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST,
    paymentStatus: PAYMENT_STATES.PAID,
    verificationType: VERIFICATION_TYPES.GATEWAY_TEST_SERVER_VERIFIED,
    environment: PAYMENT_ENVIRONMENTS.TEST,
    isSimulated: true,
    countsTowardActualEarnings: false,
    sourceCollection: 'testPayments',
    razorpayOrderId: 'order_test_iso',
    razorpayPaymentId: 'pay_test_iso',
    confirmedAt: '2026-12-20T12:15:00.000Z'
  };

  const completedBooking = {
    id: 'bk_iso_1',
    rideId: 'ride_iso',
    passengerId: 'pass_iso',
    driverId: 'cap_iso',
    passengerName: 'Zara Ali',
    driverName: 'Captain Kabir',
    pickupPoint: 'Botanical Garden',
    destination: 'Pari Chowk',
    vehicle: 'Honda City • DL01XX1111',
    estimatedCost: 250,
    status: 'COMPLETED',
    completedAt: '2026-12-20T12:00:00.000Z'
  };

  // 1. Captain earnings completely exclude verified test payments & preserve 25000 paise pending fare
  const capLedger = summarizeCaptainEarningsLedger([prodPayment, verifiedTestPayment], 'cap_iso');
  assert.equal(capLedger.actualConfirmedEarningsInPaise, 0);
  assert.equal(capLedger.pendingSettlementInPaise, 25000);
  assert.equal(capLedger.simulatedTestVolumeInPaise, 25000);

  const capDash = computeCaptainEarningsDashboard({
    captainId: 'cap_iso',
    earningsDocs: [verifiedTestPayment], // Even if mistakenly passed into earningsDocs!
    paymentDocs: [prodPayment, verifiedTestPayment],
    bookingDocs: [completedBooking],
    rideDocs: []
  });
  assert.equal(capDash.totalConfirmedInPaise, 0);
  assert.equal(capDash.pendingPaymentInPaise, 25000);
  assert.equal(capDash.excludedTestCount >= 1, true);

  // 2. Unified transaction history shows BOTH unpaid production row (25000 pending) & isolated TEST row
  const txList = buildUnifiedTransactions({
    viewerRole: 'passenger',
    viewerUid: 'pass_iso',
    paymentDocs: [prodPayment],
    testPaymentDocs: [verifiedTestPayment],
    bookingDocs: [completedBooking]
  });
  assert.equal(txList.transactions.length, 2);
  assert.equal(txList.summary.totalConfirmedInPaise, 0);
  assert.equal(txList.summary.pendingPaymentInPaise, 25000);
  assert.equal(txList.summary.testCount, 1);

  const prodRow = txList.transactions.find((t) => t.txScope === 'production');
  const testRow = txList.transactions.find((t) => t.txScope === 'test');
  assert.equal(prodRow.paymentStatus, PAYMENT_STATES.PENDING);
  assert.equal(testRow.paymentStatus, PAYMENT_STATES.PAID);
  assert.equal(testRow.isIsolatedTestTransaction, true);
  assert.equal(testRow.receiptEligible, true);

  // 3. Test receipt rejected unless server-verified (GATEWAY_TEST_SERVER_VERIFIED), and carries watermark
  const unverifiedTestRcp = buildDigitalReceipt({
    bookingId: 'bk_iso_1',
    viewerUid: 'pass_iso',
    paymentDoc: {
      ...verifiedTestPayment,
      verificationType: VERIFICATION_TYPES.GATEWAY_TEST_UNVERIFIED
    },
    bookingDoc: completedBooking,
    txScope: 'test'
  });
  assert.equal(unverifiedTestRcp.eligible, false);

  const verifiedTestRcp = buildDigitalReceipt({
    bookingId: 'bk_iso_1',
    viewerUid: 'pass_iso',
    paymentDoc: verifiedTestPayment,
    bookingDoc: completedBooking,
    txScope: 'test'
  });
  assert.equal(verifiedTestRcp.eligible, true);
  assert.equal(verifiedTestRcp.receipt.watermarkText, TEST_RECEIPT_WATERMARK);
  assert.match(verifiedTestRcp.receipt.receiptNumber, /^RM-TEST-/);
  assert.match(verifiedTestRcp.receipt.filename, /^RideMesh-Test-Receipt-RM-TEST-/);

  const pdfOut = buildReceiptPdfDocument(verifiedTestRcp.receipt).output();
  assert.equal(pdfOut.includes('TEST - NOT A REAL PAYMENT'), true);
});

test('Stage C5 Hygiene: client feature flag blocks disabled mode & zero secrets exist in examples/src', async () => {
  await assert.rejects(
    () =>
      razorpayTestService.createOrder({
        bookingId: 'bk_disabled',
        envObj: { VITE_ENABLE_RAZORPAY_TEST: 'false' }
      }),
    /disabled/i
  );

  const rootEnvEx = fs.readFileSync(path.join(rootDir, '.env.example'), 'utf8');
  const serverEnvEx = fs.readFileSync(path.join(rootDir, 'server/.env.example'), 'utf8');
  const paymentSvcSrc = fs.readFileSync(path.join(rootDir, 'src/services/razorpayTestService.js'), 'utf8');
  const apiClientSrc = fs.readFileSync(path.join(rootDir, 'src/services/razorpayApiClient.js'), 'utf8');
  const screen30Src = fs.readFileSync(path.join(rootDir, 'src/components/screens/Screen30_Payment.jsx'), 'utf8');

  assert.equal(rootEnvEx.includes('VITE_ENABLE_RAZORPAY_TEST=false'), true);
  assert.equal(serverEnvEx.includes('RAZORPAY_KEY_SECRET=replace_with_your_test_key_secret'), true);
  assert.equal(paymentSvcSrc.includes('RAZORPAY_KEY_SECRET'), false);
  assert.equal(apiClientSrc.includes('RAZORPAY_KEY_SECRET'), false);
  assert.equal(apiClientSrc.includes('RAZORPAY_WEBHOOK_SECRET'), false);
  assert.equal(screen30Src.includes('RAZORPAY_KEY_SECRET'), false);
  assert.equal(screen30Src.includes('rzp_live_'), false);
  assert.equal(screen30Src.includes('VITE_ENABLE_RAZORPAY_TEST'), false);
  assert.match(screen30Src, /\{razorpayTestUiEnabled && \(/);
  assert.match(paymentSvcSrc, /firestoreListenQuery\([\s\S]*onUpdate,\s*onError/);

  // Placeholder webhook secret must report isWebhookConfigured=false and reject webhook calls (503)
  const phCfg = loadBackendConfig({
    RAZORPAY_TEST_MODE: 'true',
    RAZORPAY_KEY_ID: 'rzp_test_RideMeshDemo1',
    RAZORPAY_KEY_SECRET: 'secret_123',
    RAZORPAY_WEBHOOK_SECRET: 'replace_with_your_webhook_secret'
  });
  assert.equal(phCfg.isWebhookConfigured, false);
  const phHarness = createHarness({
    configOverrides: { razorpayWebhookSecret: 'replace_with_your_webhook_secret', isWebhookConfigured: false }
  });
  await withServer(phHarness.app, async (baseUrl) => {
    const whRes = await fetch(`${baseUrl}/api/payments/razorpay/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'abcd' },
      body: JSON.stringify({ event: 'payment.captured' })
    });
    assert.equal(whRes.status, 503);
    assert.equal((await whRes.json()).code, 'WEBHOOK_NOT_CONFIGURED');
  });
});
