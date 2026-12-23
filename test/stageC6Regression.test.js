// ==============================================================================
// STAGE C6 FINAL REGRESSION TEST SUITE: LIFECYCLE, RECOVERY, TIMEOUTS & UI TOKENS
// ==============================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { callRazorpayBackend, createRazorpayTestClient } from '../src/services/razorpayApiClient.js';
import {
  PAYMENT_ENVIRONMENTS,
  PAYMENT_STATES,
  STAGE_C1_PAYMENT_METHODS,
  VERIFICATION_TYPES,
  computeAuthoritativeAmountInPaise,
  validatePaymentTransition
} from '../src/services/paymentRules.js';
import { buildDigitalReceipt, buildUnifiedTransactions } from '../src/services/transactionRules.js';
import { buildReceiptPdfDocument } from '../src/services/receiptPdfService.js';
import { createRazorpayBackendService } from '../server/src/razorpayBackendService.js';
import { computeRazorpayPaymentSignature } from '../server/src/razorpayCrypto.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

test('Stage C6 Recovery: handles slow-network timeouts, unreachable backend & checkout dismissal without fake PAID', async () => {
  const fakeAuthUser = {
    async getIdToken() {
      return 'token_pass_c6';
    }
  };

  // 1. Slow/hanging network aborts cleanly via AbortController timeout
  await assert.rejects(
    () =>
      callRazorpayBackend('/api/payments/razorpay/sync-status', {
        method: 'POST',
        body: { bookingId: 'bk_c6_timeout' },
        apiBaseUrl: 'http://127.0.0.1:8787',
        authUser: fakeAuthUser,
        timeoutMs: 30,
        fetchImpl: (_url, init) =>
          new Promise((_, reject) => {
            init.signal.addEventListener('abort', () => {
              const e = new Error('The operation was aborted');
              e.name = 'AbortError';
              reject(e);
            });
          })
      }),
    (err) => err.code === 'NETWORK_TIMEOUT' && /timed out/i.test(err.message)
  );

  // 2. Local backend unreachable fails cleanly
  await assert.rejects(
    () =>
      callRazorpayBackend('/api/payments/razorpay/create-order', {
        method: 'POST',
        body: { bookingId: 'bk_c6_down' },
        apiBaseUrl: 'http://127.0.0.1:59999',
        authUser: fakeAuthUser,
        fetchImpl: async () => {
          throw new Error('connect ECONNREFUSED 127.0.0.1:59999');
        }
      }),
    /Cannot reach payment backend/i
  );

  // 3. Checkout modal dismissal records CANCELLED and never triggers /verify
  const client = createRazorpayTestClient(() => fakeAuthUser);
  const calls = [];
  const mockFetch = async (url, opts) => {
    calls.push({ url, body: opts?.body ? JSON.parse(opts.body) : null });
    if (url.endsWith('/create-order')) {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            ok: true,
            orderId: 'order_c6_1',
            keyId: 'rzp_test_RideMeshDemo1',
            amountInPaise: 5500,
            currency: 'INR'
          };
        }
      };
    }
    if (url.endsWith('/cancel')) {
      return {
        ok: true,
        status: 200,
        async json() {
          return { ok: true, testPayment: { paymentStatus: 'CANCELLED' } };
        }
      };
    }
    throw new Error(`Unexpected endpoint call: ${url}`);
  };

  class DismissingRazorpayMock {
    constructor(opts) {
      this.opts = opts;
    }
    on() {}
    open() {
      setTimeout(() => this.opts.modal.ondismiss(), 5);
    }
  }

  const res = await client.executeCheckoutAndVerify({
    bookingId: 'bk_c6_cancel',
    user: { fullName: 'Test Passenger', email: 'test@ridemesh.local' },
    routeLabel: 'Galgotias -> Pari Chowk',
    RazorpayConstructor: DismissingRazorpayMock,
    apiBaseUrl: 'http://127.0.0.1:8787',
    fetchImpl: mockFetch,
    envObj: { VITE_ENABLE_RAZORPAY_TEST: 'true' }
  });

  assert.equal(res.status, 'CANCELLED');
  assert.equal(res.verified, false);
  assert.equal(calls.some((c) => c.url.endsWith('/verify')), false);
  assert.equal(calls.some((c) => c.url.endsWith('/cancel')), true);
});

test('Stage C6 Integrity: historical paid amount stays immutable & malformed records are rejected safely', () => {
  const historicalPayment = {
    paymentId: 'bk_c6_hist',
    bookingId: 'bk_c6_hist',
    rideId: 'ride_c6_hist',
    passengerId: 'pass_c6',
    captainId: 'cap_c6',
    amountInPaise: 14550,
    currency: 'INR',
    paymentMethod: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
    paymentStatus: PAYMENT_STATES.PAID,
    verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
    environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
    confirmedAt: '2026-12-20T10:00:00.000Z'
  };

  // Even if booking estimatedCost mutates later, paid historical amount (14550) remains immutable
  const mutatedBooking = {
    id: 'bk_c6_hist',
    rideId: 'ride_c6_hist',
    passengerId: 'pass_c6',
    driverId: 'cap_c6',
    passengerName: 'Meera Nair',
    driverName: 'Captain Arvind',
    pickupPoint: 'Jamia Millia Islamia',
    destination: 'Noida Sector 62',
    estimatedCost: 999,
    status: 'COMPLETED',
    completedAt: '2026-12-20T09:50:00.000Z'
  };

  const unified = buildUnifiedTransactions({
    viewerRole: 'passenger',
    viewerUid: 'pass_c6',
    paymentDocs: [historicalPayment],
    bookingDocs: [mutatedBooking]
  });
  assert.equal(unified.transactions[0].amountInPaise, 14550);
  assert.equal(unified.summary.totalConfirmedInPaise, 14550);

  const rcp = buildDigitalReceipt({
    bookingId: 'bk_c6_hist',
    viewerUid: 'pass_c6',
    paymentDoc: historicalPayment,
    bookingDoc: mutatedBooking
  });
  assert.equal(rcp.eligible, true);
  assert.equal(rcp.receipt.amountInPaise, 14550);
  assert.equal(buildReceiptPdfDocument(rcp.receipt).output().includes('INR 145.50'), true);

  // Paid settlements cannot transition back to FAILED/CANCELLED/PENDING
  for (const nextState of [PAYMENT_STATES.PENDING, PAYMENT_STATES.FAILED, PAYMENT_STATES.CANCELLED]) {
    assert.equal(
      validatePaymentTransition({
        currentStatus: PAYMENT_STATES.PAID,
        nextStatus: nextState,
        actorRole: 'captain',
        paymentMethod: STAGE_C1_PAYMENT_METHODS.CASH
      }).allowed,
      false
    );
  }

  // Malformed negative or zero booking fares throw cleanly
  assert.throws(() =>
    computeAuthoritativeAmountInPaise({
      rideId: 'r_bad',
      passengerId: 'p1',
      driverId: 'd1',
      estimatedCost: -40,
      status: 'COMPLETED'
    })
  );
  assert.equal(
    buildDigitalReceipt({
      bookingId: 'bk_malformed',
      viewerUid: 'pass_c6',
      paymentDoc: { ...historicalPayment, bookingId: 'bk_malformed', amountInPaise: -100 },
      bookingDoc: mutatedBooking
    }).eligible,
    false
  );
});

test('Stage C6 UI & Guards: dark theme contrast, safe-area padding & double-tap locks across payment screens', () => {
  const screen30 = fs.readFileSync(path.join(rootDir, 'src/components/screens/Screen30_Payment.jsx'), 'utf8');
  const confirmList = fs.readFileSync(
    path.join(rootDir, 'src/components/captain/CaptainPaymentConfirmationList.jsx'),
    'utf8'
  );
  const manifestMain = fs.readFileSync(
    path.join(rootDir, 'android/app/src/main/AndroidManifest.xml'),
    'utf8'
  );

  // High-contrast theme variable used in Light/Dark modes & safe-area footer inset present
  assert.equal(screen30.includes("color: 'var(--rm-green-text, #235347)'"), true);
  assert.equal(screen30.includes("env(safe-area-inset-bottom, 12px)"), true);

  // Double-tap re-entrancy guards (synchronous useRef locks + React state) in payment handlers
  assert.equal(screen30.includes('const actionLockRef = useRef(false);'), true);
  assert.equal(screen30.includes('const rzpLockRef = useRef(false);'), true);
  assert.equal(screen30.includes('actionLockRef.current = true;'), true);
  assert.equal(screen30.includes('rzpLockRef.current = true;'), true);
  assert.equal(screen30.includes('testPaymentDoc?.razorpayOrderId && testPaymentDoc?.paymentStatus !== PAYMENT_STATES.PAID'), true);
  assert.equal(screen30.includes('if (!resolvedBookingId || !isCompletedBooking || isBusy || actionLockRef.current) return;'), true);
  assert.equal(screen30.includes('if (!resolvedBookingId || isBusy || actionLockRef.current) return;'), true);
  assert.equal(screen30.includes('if (!resolvedBookingId || !isCompletedBooking || rzpBusy || rzpLockRef.current) return;'), true);
  assert.equal(confirmList.includes('const submittingLockRef = useRef(false);'), true);
  assert.equal(confirmList.includes('if (!confirmTarget || !isApproved || submittingId || submittingLockRef.current) return;'), true);
  assert.equal(confirmList.includes('if (!rejectTarget || !isApproved || submittingId || submittingLockRef.current) return;'), true);

  // Android main manifest stays locked down (no broad storage or release cleartext)
  assert.equal(manifestMain.includes('WRITE_EXTERNAL_STORAGE'), false);
  assert.equal(manifestMain.includes('READ_EXTERNAL_STORAGE'), false);
  assert.equal(manifestMain.includes('usesCleartextTraffic'), false);
});

test('Stage C6 Concurrency: backend single-flight locks, verify-vs-cancel race protection & pre-retry sync', async () => {
  const store = new Map([
    [
      'rideRequests',
      new Map([
        [
          'bk_conc_1',
          {
            rideId: 'ride_c6',
            passengerId: 'pass_c6',
            driverId: 'cap_c6',
            estimatedCost: 120,
            status: 'COMPLETED',
            completedAt: '2026-12-23T10:00:00.000Z'
          }
        ]
      ])
    ],
    ['payments', new Map()],
    ['earnings', new Map()]
  ]);

  const getCol = (name) => {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name);
  };
  const db = {
    collection(name) {
      return {
        doc: (id) => ({
          id,
          async get() {
            const m = getCol(name);
            const exists = m.has(id);
            return { id, exists, data: () => (exists ? structuredClone(m.get(id)) : undefined) };
          },
          async set(data, opts = {}) {
            const m = getCol(name);
            m.set(id, opts?.merge && m.has(id) ? { ...m.get(id), ...structuredClone(data) } : structuredClone(data));
          }
        })
      };
    },
    async runTransaction(fn) {
      const tx = { get: (r) => r.get(), set: (r, d, o) => r.set(d, o) };
      return fn(tx);
    }
  };

  let orderCalls = 0;
  let releaseSlowFetch;
  const slowFetchGate = new Promise((r) => {
    releaseSlowFetch = r;
  });

  const keyId = 'rzp_test_RideMeshDemo1';
  const keySecret = 'test_secret_not_real_123456';
  const gatewayPayment = {
    id: 'pay_conc_1',
    order_id: 'order_conc_1',
    amount: 12000,
    currency: 'INR',
    status: 'captured',
    method: 'upi'
  };

  const service = createRazorpayBackendService({
    db,
    config: {
      razorpayTestMode: true,
      razorpayKeyId: keyId,
      razorpayKeySecret: keySecret
    },
    razorpayClient: {
      orders: {
        async create(payload) {
          orderCalls += 1;
          await new Promise((r) => setTimeout(r, 15));
          return { id: `order_conc_${orderCalls}`, amount: payload.amount, currency: 'INR', status: 'created' };
        },
        async fetchPayments(orderId) {
          return { items: orderId === 'order_conc_1' ? [gatewayPayment] : [] };
        }
      },
      payments: {
        async fetch(paymentId) {
          await slowFetchGate;
          return paymentId === 'pay_conc_1' ? gatewayPayment : null;
        }
      }
    }
  });

  // 1. Concurrent createOrder requests reuse one gateway order
  const [o1, o2, o3] = await Promise.all([
    service.createOrder({ bookingId: 'bk_conc_1', actorUid: 'pass_c6' }),
    service.createOrder({ bookingId: 'bk_conc_1', actorUid: 'pass_c6' }),
    service.createOrder({ bookingId: 'bk_conc_1', actorUid: 'pass_c6' })
  ]);
  assert.equal(orderCalls, 1);
  assert.equal(o1.orderId, 'order_conc_1');
  assert.equal(o2.orderId, 'order_conc_1');
  assert.equal(o3.orderId, 'order_conc_1');

  // 2. While verifyPayment is in-flight (e.g. client timed out), cancel cannot overwrite state
  const sig = computeRazorpayPaymentSignature({
    orderId: 'order_conc_1',
    paymentId: 'pay_conc_1',
    keySecret
  });
  const verifyPromise = service.verifyPayment({
    bookingId: 'bk_conc_1',
    actorUid: 'pass_c6',
    razorpayOrderId: 'order_conc_1',
    razorpayPaymentId: 'pay_conc_1',
    razorpaySignature: sig
  });
  await new Promise((r) => setTimeout(r, 10));

  await assert.rejects(
    () => service.markCancelledOrFailed({ bookingId: 'bk_conc_1', actorUid: 'pass_c6', outcome: 'CANCELLED' }),
    (err) => err.code === 'VERIFICATION_IN_PROGRESS' && err.status === 409
  );

  releaseSlowFetch();
  const verifyRes = await verifyPromise;
  assert.equal(verifyRes.verified, true);
  assert.equal(verifyRes.testPayment.paymentStatus, 'PAID');

  // 3. After settlement, late cancel/fail attempts are blocked and syncPaymentStatus confirms PAID
  await assert.rejects(
    () => service.markCancelledOrFailed({ bookingId: 'bk_conc_1', actorUid: 'pass_c6', outcome: 'FAILED' }),
    (err) => err.code === 'ALREADY_PAID_TEST' && err.status === 409
  );
  const synced = await service.syncPaymentStatus({ bookingId: 'bk_conc_1', actorUid: 'pass_c6' });
  assert.equal(synced.verified, true);
  assert.equal(synced.testPayment.paymentStatus, 'PAID');

  // 4. Production collections untouched by Razorpay Test settlement
  assert.equal(getCol('payments').size, 0);
  assert.equal(getCol('earnings').size, 0);
});
