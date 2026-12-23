// ==============================================================================
// STAGE C5: RAZORPAY TEST MODE BACKEND ORCHESTRATION (ISOLATED testPayments)
// Strictly isolates test orders, captures, webhooks & receipts from production
// payments/{bookingId} and earnings/{bookingId}. Never modifies ride fares.
// ==============================================================================
import {
  assertRazorpayTestModeConfig,
  isValidWebhookSecret,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature
} from './razorpayCrypto.js';

export const TEST_PAYMENTS_COLLECTION = 'testPayments';
export const TEST_GATEWAY_ID_COLLECTION = 'testPaymentByGatewayId';
export const BOOKINGS_COLLECTION = 'rideRequests';
export const RIDES_COLLECTION = 'rides';

export class HttpApiError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function rupeesToPaise(amountInr) {
  const numeric = Number(amountInr);
  if (!Number.isFinite(numeric) || numeric < 0) return NaN;
  return Math.round(numeric * 100);
}

export function computeAuthoritativeAmountInPaise(bookingDoc, rideDoc = null) {
  if (!bookingDoc || typeof bookingDoc !== 'object') {
    throw new HttpApiError(404, 'BOOKING_NOT_FOUND', 'Authoritative booking record not found.');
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
    throw new HttpApiError(
      400,
      'INVALID_BOOKING_FARE',
      'Unable to derive valid positive INR fare from persisted booking.'
    );
  }
  return paise;
}

function sanitizeGatewayMethodLabel(method) {
  const clean = String(method || '').trim().toLowerCase();
  if (['upi', 'card', 'netbanking', 'wallet', 'emi', 'paylater'].includes(clean)) {
    return clean;
  }
  return 'gateway_test';
}

function toSafePublicTestPayment(doc) {
  if (!doc) return null;
  return {
    testPaymentId: doc.testPaymentId || doc.bookingId,
    bookingId: doc.bookingId,
    rideId: doc.rideId,
    passengerId: doc.passengerId,
    captainId: doc.captainId,
    amountInPaise: doc.amountInPaise,
    currency: doc.currency || 'INR',
    paymentMethod: 'RAZORPAY_TEST',
    paymentStatus: doc.paymentStatus,
    subStatus: doc.subStatus || null,
    verificationType: doc.verificationType,
    environment: 'TEST',
    isSimulated: true,
    countsTowardActualEarnings: false,
    razorpayOrderId: doc.razorpayOrderId || null,
    razorpayPaymentId: doc.razorpayPaymentId || null,
    gatewayMethod: doc.gatewayMethod || null,
    failureReason: doc.failureReason || null,
    confirmedAt: doc.confirmedAt || null,
    updatedAt: doc.updatedAt || null
  };
}

export function createRazorpayBackendService({
  db,
  razorpayClient,
  config,
  now = () => Date.now()
}) {
  const inFlightOrderLocks = new Map();
  const inFlightVerifyLocks = new Map();

  async function withSingleFlight(map, key, fn) {
    const existing = map.get(key);
    if (existing) return existing;
    const promise = Promise.resolve().then(fn);
    map.set(key, promise);
    try {
      return await promise;
    } finally {
      map.delete(key);
    }
  }

  function ensureReady() {
    const creds = assertRazorpayTestModeConfig({
      razorpayTestMode: Boolean(config?.razorpayTestMode),
      keyId: config?.razorpayKeyId,
      keySecret: config?.razorpayKeySecret
    });
    if (!db) {
      throw new HttpApiError(
        503,
        'FIREBASE_ADMIN_UNAVAILABLE',
        'Firebase Admin Firestore is not initialized on the payment backend.'
      );
    }
    if (!razorpayClient || !razorpayClient.orders || !razorpayClient.payments) {
      throw new HttpApiError(
        503,
        'RAZORPAY_SDK_UNAVAILABLE',
        'Razorpay SDK client is not configured on the payment backend.'
      );
    }
    return creds;
  }

  async function createOrder({ bookingId, actorUid, requestedAmountInPaise = null }) {
    const cleanBookingId = String(bookingId || '').trim();
    if (!cleanBookingId || !actorUid) {
      throw new HttpApiError(400, 'INVALID_INPUT', 'bookingId and authenticated user are required.');
    }

    let creds;
    try {
      creds = ensureReady();
    } catch (err) {
      if (err instanceof HttpApiError) throw err;
      throw new HttpApiError(503, 'RAZORPAY_NOT_CONFIGURED', err?.message || 'Razorpay Test Mode unavailable.');
    }

    return withSingleFlight(inFlightOrderLocks, cleanBookingId, async () => {
      const bookingRef = db.collection(BOOKINGS_COLLECTION).doc(cleanBookingId);
      const testPaymentRef = db.collection(TEST_PAYMENTS_COLLECTION).doc(cleanBookingId);
      const nowMs = now();
      const nowIso = new Date(nowMs).toISOString();

      const lockOutcome = await db.runTransaction(async (tx) => {
        const bookingSnap = await tx.get(bookingRef);
        if (!bookingSnap.exists) {
          throw new HttpApiError(404, 'BOOKING_NOT_FOUND', 'Booking record not found.');
        }
        const bookingDoc = { id: bookingSnap.id, ...bookingSnap.data() };

        if (bookingDoc.passengerId !== actorUid) {
          throw new HttpApiError(
            403,
            'FORBIDDEN_BOOKING_OWNER',
            'Unauthorized: only the Passenger who owns this booking can create a test order.'
          );
        }
        if (bookingDoc.status !== 'COMPLETED') {
          throw new HttpApiError(
            400,
            'BOOKING_NOT_COMPLETED',
            `Booking must be COMPLETED by the Captain before test payment (current status: ${bookingDoc.status || 'UNKNOWN'}).`
          );
        }

        let rideDoc = null;
        if (bookingDoc.rideId) {
          const rideSnap = await tx.get(db.collection(RIDES_COLLECTION).doc(bookingDoc.rideId));
          if (rideSnap.exists) rideDoc = { id: rideSnap.id, ...rideSnap.data() };
        }

        const authoritativePaise = computeAuthoritativeAmountInPaise(bookingDoc, rideDoc);
        if (
          requestedAmountInPaise !== null &&
          requestedAmountInPaise !== undefined &&
          Number(requestedAmountInPaise) !== authoritativePaise
        ) {
          throw new HttpApiError(
            400,
            'FARE_MANIPULATION_REJECTED',
            'Client amount does not match authoritative persisted booking fare.'
          );
        }

        const existingTestSnap = await tx.get(testPaymentRef);
        const existingTest = existingTestSnap.exists ? existingTestSnap.data() : null;

        if (existingTest?.paymentStatus === 'PAID') {
          throw new HttpApiError(
            409,
            'ALREADY_PAID_TEST',
            'This booking already has a verified Razorpay Test payment.'
          );
        }

        if (
          existingTest?.razorpayOrderId &&
          existingTest?.amountInPaise === authoritativePaise &&
          ['PENDING', 'PROCESSING', 'AUTHORIZED_UNCAPTURED'].includes(existingTest?.paymentStatus)
        ) {
          return {
            action: 'REUSE',
            testPayment: existingTest,
            bookingDoc,
            authoritativePaise
          };
        }

        if (existingTest?.creatingOrderLockUntilMs && existingTest.creatingOrderLockUntilMs > nowMs) {
          throw new HttpApiError(
            409,
            'ORDER_CREATION_IN_PROGRESS',
            'An order creation request is already in progress for this booking.'
          );
        }

        const baseRecord = {
          testPaymentId: cleanBookingId,
          bookingId: cleanBookingId,
          rideId: bookingDoc.rideId || '',
          passengerId: bookingDoc.passengerId,
          captainId: bookingDoc.driverId || '',
          amountInPaise: authoritativePaise,
          currency: 'INR',
          paymentMethod: 'RAZORPAY_TEST',
          paymentStatus: existingTest?.paymentStatus || 'PENDING',
          subStatus: 'CREATING_ORDER',
          verificationType: 'NONE',
          environment: 'TEST',
          isSimulated: true,
          countsTowardActualEarnings: false,
          sourceCollection: TEST_PAYMENTS_COLLECTION,
          razorpayOrderId: existingTest?.razorpayOrderId || null,
          razorpayPaymentId: null,
          creatingOrderLockUntilMs: nowMs + 15000,
          createdAt: existingTest?.createdAt || nowIso,
          updatedAt: nowIso,
          confirmedAt: null
        };
        tx.set(testPaymentRef, baseRecord, { merge: true });

        return {
          action: 'CREATE',
          bookingDoc,
          authoritativePaise,
          existingCreatedAt: baseRecord.createdAt
        };
      });

      if (lockOutcome.action === 'REUSE') {
        return {
          reused: true,
          keyId: creds.keyId,
          orderId: lockOutcome.testPayment.razorpayOrderId,
          amountInPaise: lockOutcome.authoritativePaise,
          currency: 'INR',
          bookingId: cleanBookingId,
          testPayment: toSafePublicTestPayment(lockOutcome.testPayment)
        };
      }

      const shortRef = cleanBookingId.replace(/[^a-zA-Z0-9]/g, '').slice(-12) || 'booking';
      const receiptRef = `rm_test_${shortRef}_${nowMs.toString(36).slice(-6)}`.slice(0, 40);

      let createdOrder;
      try {
        createdOrder = await razorpayClient.orders.create({
          amount: lockOutcome.authoritativePaise,
          currency: 'INR',
          receipt: receiptRef,
          payment_capture: 1,
          notes: {
            bookingId: cleanBookingId,
            rideId: lockOutcome.bookingDoc.rideId || '',
            passengerId: actorUid,
            environment: 'TEST',
            isolated: 'true'
          }
        });
      } catch (err) {
        await testPaymentRef
          .set(
            {
              creatingOrderLockUntilMs: null,
              subStatus: 'ORDER_CREATE_FAILED',
              updatedAt: new Date(now()).toISOString()
            },
            { merge: true }
          )
          .catch(() => {});
        throw new HttpApiError(
          502,
          'RAZORPAY_ORDER_CREATE_FAILED',
          err?.error?.description || err?.message || 'Unable to create Razorpay Test order.'
        );
      }

      if (!createdOrder?.id || Number(createdOrder.amount) !== lockOutcome.authoritativePaise) {
        await testPaymentRef
          .set({ creatingOrderLockUntilMs: null, subStatus: 'ORDER_MISMATCH' }, { merge: true })
          .catch(() => {});
        throw new HttpApiError(
          502,
          'RAZORPAY_ORDER_INVALID',
          'Razorpay Test order response did not match authoritative booking amount.'
        );
      }

      const updatedAt = new Date(now()).toISOString();
      const persistedDoc = {
        testPaymentId: cleanBookingId,
        bookingId: cleanBookingId,
        rideId: lockOutcome.bookingDoc.rideId || '',
        passengerId: lockOutcome.bookingDoc.passengerId,
        captainId: lockOutcome.bookingDoc.driverId || '',
        amountInPaise: lockOutcome.authoritativePaise,
        currency: 'INR',
        paymentMethod: 'RAZORPAY_TEST',
        paymentStatus: 'PENDING',
        subStatus: 'ORDER_CREATED',
        verificationType: 'NONE',
        environment: 'TEST',
        isSimulated: true,
        countsTowardActualEarnings: false,
        sourceCollection: TEST_PAYMENTS_COLLECTION,
        razorpayOrderId: createdOrder.id,
        razorpayKeyId: creds.keyId,
        razorpayPaymentId: null,
        failureReason: null,
        creatingOrderLockUntilMs: null,
        createdAt: lockOutcome.existingCreatedAt,
        updatedAt,
        confirmedAt: null
      };

      await testPaymentRef.set(persistedDoc, { merge: true });

      return {
        reused: false,
        keyId: creds.keyId,
        orderId: createdOrder.id,
        amountInPaise: lockOutcome.authoritativePaise,
        currency: 'INR',
        bookingId: cleanBookingId,
        testPayment: toSafePublicTestPayment(persistedDoc)
      };
    });
  }

  async function settleCapturedPaymentInTransaction({
    bookingId,
    orderId,
    gatewayPayment,
    source = 'VERIFY_ENDPOINT',
    eventId = null
  }) {
    const testPaymentRef = db.collection(TEST_PAYMENTS_COLLECTION).doc(bookingId);
    const gwLockRef = db.collection(TEST_GATEWAY_ID_COLLECTION).doc(gatewayPayment.id);
    const nowIso = new Date(now()).toISOString();

    return db.runTransaction(async (tx) => {
      const [tpSnap, gwSnap] = await Promise.all([tx.get(testPaymentRef), tx.get(gwLockRef)]);
      if (!tpSnap.exists) {
        throw new HttpApiError(404, 'TEST_PAYMENT_NOT_FOUND', 'Test payment order record not found.');
      }
      const current = tpSnap.data();

      if (current.environment !== 'TEST' || current.paymentMethod !== 'RAZORPAY_TEST') {
        throw new HttpApiError(400, 'INVALID_TEST_ENVIRONMENT', 'Record is not a Razorpay Test transaction.');
      }
      if (current.razorpayOrderId !== orderId) {
        throw new HttpApiError(400, 'ORDER_MISMATCH', 'Order ID does not belong to this booking test record.');
      }
      if (Number(gatewayPayment.amount) !== current.amountInPaise) {
        throw new HttpApiError(400, 'AMOUNT_MISMATCH', 'Gateway payment amount does not match authoritative fare.');
      }
      if (String(gatewayPayment.currency || '').toUpperCase() !== 'INR') {
        throw new HttpApiError(400, 'CURRENCY_MISMATCH', 'Gateway payment currency must be INR.');
      }

      if (gwSnap.exists) {
        const existingClaim = gwSnap.data();
        if (existingClaim.bookingId !== bookingId) {
          throw new HttpApiError(
            409,
            'REPLAY_ATTACK_REJECTED',
            'This Razorpay payment ID has already been claimed by another booking.'
          );
        }
      }

      const existingEvents = Array.isArray(current.processedWebhookEventIds)
        ? current.processedWebhookEventIds
        : [];
      if (eventId && existingEvents.includes(eventId)) {
        return { alreadyVerified: true, duplicateEvent: true, testPayment: current };
      }

      if (current.paymentStatus === 'PAID') {
        if (current.razorpayPaymentId && current.razorpayPaymentId !== gatewayPayment.id) {
          throw new HttpApiError(
            409,
            'REPLAY_ATTACK_REJECTED',
            'Booking is already verified with a different Razorpay payment ID.'
          );
        }
        if (eventId) {
          tx.set(
            testPaymentRef,
            {
              processedWebhookEventIds: [...existingEvents, eventId].slice(-25),
              updatedAt: nowIso
            },
            { merge: true }
          );
        }
        return { alreadyVerified: true, duplicateEvent: false, testPayment: current };
      }

      tx.set(
        gwLockRef,
        {
          razorpayPaymentId: gatewayPayment.id,
          razorpayOrderId: orderId,
          bookingId,
          passengerId: current.passengerId,
          amountInPaise: current.amountInPaise,
          environment: 'TEST',
          claimedAt: nowIso
        },
        { merge: true }
      );

      const nextEvents = eventId ? [...existingEvents, eventId].slice(-25) : existingEvents;
      const updated = {
        ...current,
        paymentStatus: 'PAID',
        subStatus: 'CAPTURED',
        verificationType: 'GATEWAY_TEST_SERVER_VERIFIED',
        environment: 'TEST',
        isSimulated: true,
        countsTowardActualEarnings: false,
        sourceCollection: TEST_PAYMENTS_COLLECTION,
        razorpayPaymentId: gatewayPayment.id,
        gatewayMethod: sanitizeGatewayMethodLabel(gatewayPayment.method),
        failureReason: null,
        verificationSource: source,
        confirmedAt: current.confirmedAt || nowIso,
        serverVerifiedAt: nowIso,
        updatedAt: nowIso,
        processedWebhookEventIds: nextEvents
      };

      tx.set(testPaymentRef, updated, { merge: true });
      return { alreadyVerified: false, duplicateEvent: false, testPayment: updated };
    });
  }

  async function verifyPayment({
    bookingId,
    actorUid,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    clientBody = {}
  }) {
    if (
      clientBody?.verificationType === 'SERVER_VERIFIED' ||
      clientBody?.paymentStatus === 'PAID' ||
      clientBody?.countsTowardActualEarnings === true
    ) {
      throw new HttpApiError(
        400,
        'CLIENT_VERIFICATION_REJECTED',
        'Clients cannot supply trusted verification or PAID status.'
      );
    }

    const cleanBookingId = String(bookingId || '').trim();
    const orderId = String(razorpayOrderId || '').trim();
    const paymentId = String(razorpayPaymentId || '').trim();
    const signature = String(razorpaySignature || '').trim();

    if (!cleanBookingId || !actorUid || !orderId || !paymentId || !signature) {
      throw new HttpApiError(
        400,
        'MISSING_VERIFICATION_FIELDS',
        'bookingId, razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.'
      );
    }

    let creds;
    try {
      creds = ensureReady();
    } catch (err) {
      if (err instanceof HttpApiError) throw err;
      throw new HttpApiError(503, 'RAZORPAY_NOT_CONFIGURED', err?.message || 'Razorpay Test Mode unavailable.');
    }

    return withSingleFlight(inFlightVerifyLocks, `${cleanBookingId}:${paymentId}`, async () => {
      const testPaymentRef = db.collection(TEST_PAYMENTS_COLLECTION).doc(cleanBookingId);
      const snap = await testPaymentRef.get();
      if (!snap.exists) {
        throw new HttpApiError(404, 'TEST_PAYMENT_NOT_FOUND', 'No Razorpay Test order exists for this booking.');
      }
      const record = snap.data();

      if (record.passengerId !== actorUid) {
        throw new HttpApiError(403, 'FORBIDDEN_BOOKING_OWNER', 'Only the booking Passenger can verify this payment.');
      }
      if (record.environment !== 'TEST' || record.paymentMethod !== 'RAZORPAY_TEST') {
        throw new HttpApiError(400, 'INVALID_TEST_ENVIRONMENT', 'Only TEST Razorpay records are verified here.');
      }
      if (record.razorpayOrderId !== orderId) {
        throw new HttpApiError(400, 'ORDER_MISMATCH', 'Submitted order ID does not match the booking order.');
      }

      if (record.paymentStatus === 'PAID' && record.razorpayPaymentId === paymentId) {
        return {
          verified: true,
          alreadyVerified: true,
          testPayment: toSafePublicTestPayment(record)
        };
      }

      const sigValid = verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature,
        keySecret: creds.keySecret
      });
      if (!sigValid) {
        throw new HttpApiError(400, 'INVALID_SIGNATURE', 'Razorpay payment signature verification failed.');
      }

      // Check gateway payment replay lock before trusting gateway callback/fetch
      const gwClaimSnap = await db.collection(TEST_GATEWAY_ID_COLLECTION).doc(paymentId).get();
      if (gwClaimSnap.exists && gwClaimSnap.data()?.bookingId !== cleanBookingId) {
        throw new HttpApiError(
          409,
          'REPLAY_ATTACK_REJECTED',
          'This Razorpay payment ID has already been claimed by another booking.'
        );
      }

      let gatewayPayment;
      try {
        gatewayPayment = await razorpayClient.payments.fetch(paymentId);
      } catch (err) {
        throw new HttpApiError(
          502,
          'RAZORPAY_FETCH_FAILED',
          err?.error?.description || err?.message || 'Unable to verify payment status with Razorpay API.'
        );
      }

      if (!gatewayPayment || gatewayPayment.id !== paymentId) {
        throw new HttpApiError(400, 'GATEWAY_PAYMENT_MISMATCH', 'Gateway payment lookup returned mismatched ID.');
      }
      if (gatewayPayment.order_id !== orderId) {
        throw new HttpApiError(400, 'GATEWAY_ORDER_MISMATCH', 'Razorpay payment does not belong to this order.');
      }
      if (Number(gatewayPayment.amount) !== record.amountInPaise) {
        throw new HttpApiError(
          400,
          'AMOUNT_MISMATCH',
          'Razorpay payment amount does not match authoritative fare.'
        );
      }
      if (String(gatewayPayment.currency || '').toUpperCase() !== 'INR') {
        throw new HttpApiError(400, 'CURRENCY_MISMATCH', 'Razorpay payment currency must be INR.');
      }

      const nowIso = new Date(now()).toISOString();
      if (gatewayPayment.status === 'authorized') {
        await testPaymentRef.set(
          {
            paymentStatus: 'PROCESSING',
            subStatus: 'AUTHORIZED_UNCAPTURED',
            razorpayPaymentId: paymentId,
            failureReason: null,
            updatedAt: nowIso
          },
          { merge: true }
        );
        throw new HttpApiError(
          409,
          'PAYMENT_AUTHORIZED_UNCAPTURED',
          'Test payment is authorized but not yet captured by Razorpay. Please sync status before issuing a test receipt.'
        );
      }

      if (gatewayPayment.status === 'failed') {
        const desc =
          String(gatewayPayment.error_description || 'Razorpay test payment failed.').slice(0, 180);
        await testPaymentRef.set(
          {
            paymentStatus: 'FAILED',
            subStatus: 'GATEWAY_FAILED',
            razorpayPaymentId: paymentId,
            failureReason: desc,
            updatedAt: nowIso
          },
          { merge: true }
        );
        throw new HttpApiError(400, 'GATEWAY_PAYMENT_FAILED', desc);
      }

      if (gatewayPayment.status !== 'captured') {
        await testPaymentRef.set(
          {
            paymentStatus: 'PROCESSING',
            subStatus: 'PENDING_AUTHORIZATION',
            razorpayPaymentId: paymentId,
            updatedAt: nowIso
          },
          { merge: true }
        );
        throw new HttpApiError(
          202,
          'PAYMENT_PENDING_AUTHORIZATION',
          `Payment is currently '${gatewayPayment.status}' and awaiting capture.`
        );
      }

      const settlement = await settleCapturedPaymentInTransaction({
        bookingId: cleanBookingId,
        orderId,
        gatewayPayment,
        source: 'VERIFY_ENDPOINT'
      });

      return {
        verified: true,
        alreadyVerified: settlement.alreadyVerified,
        testPayment: toSafePublicTestPayment(settlement.testPayment)
      };
    });
  }

  async function syncPaymentStatus({ bookingId, actorUid }) {
    const cleanBookingId = String(bookingId || '').trim();
    if (!cleanBookingId || !actorUid) {
      throw new HttpApiError(400, 'INVALID_INPUT', 'bookingId and authenticated user are required.');
    }
    ensureReady();

    const testPaymentRef = db.collection(TEST_PAYMENTS_COLLECTION).doc(cleanBookingId);
    const snap = await testPaymentRef.get();
    if (!snap.exists) {
      return { exists: false, verified: false, testPayment: null };
    }
    const record = snap.data();
    if (record.passengerId !== actorUid && record.captainId !== actorUid) {
      throw new HttpApiError(403, 'FORBIDDEN_BOOKING_OWNER', 'Unauthorized to inspect this test payment.');
    }
    if (record.paymentStatus === 'PAID') {
      return { exists: true, verified: true, testPayment: toSafePublicTestPayment(record) };
    }
    if (!record.razorpayOrderId || typeof razorpayClient.orders?.fetchPayments !== 'function') {
      return { exists: true, verified: false, testPayment: toSafePublicTestPayment(record) };
    }

    let paymentsResp;
    try {
      paymentsResp = await razorpayClient.orders.fetchPayments(record.razorpayOrderId);
    } catch (err) {
      throw new HttpApiError(
        502,
        'RAZORPAY_SYNC_FAILED',
        err?.error?.description || err?.message || 'Unable to fetch order payment status from Razorpay.'
      );
    }

    const items = Array.isArray(paymentsResp?.items) ? paymentsResp.items : [];
    const captured = items.find(
      (p) =>
        p?.status === 'captured' &&
        p?.order_id === record.razorpayOrderId &&
        Number(p?.amount) === record.amountInPaise &&
        String(p?.currency || '').toUpperCase() === 'INR'
    );

    if (captured) {
      const settlement = await settleCapturedPaymentInTransaction({
        bookingId: cleanBookingId,
        orderId: record.razorpayOrderId,
        gatewayPayment: captured,
        source: 'ORDER_STATUS_SYNC'
      });
      return {
        exists: true,
        verified: true,
        recovered: true,
        testPayment: toSafePublicTestPayment(settlement.testPayment)
      };
    }

    const authorized = items.find((p) => p?.status === 'authorized');
    const nowIso = new Date(now()).toISOString();
    if (authorized) {
      const next = {
        ...record,
        paymentStatus: 'PROCESSING',
        subStatus: 'AUTHORIZED_UNCAPTURED',
        razorpayPaymentId: authorized.id,
        updatedAt: nowIso
      };
      await testPaymentRef.set(next, { merge: true });
      return { exists: true, verified: false, testPayment: toSafePublicTestPayment(next) };
    }

    const failed = items.find((p) => p?.status === 'failed');
    if (failed && record.paymentStatus !== 'CANCELLED') {
      const next = {
        ...record,
        paymentStatus: 'FAILED',
        subStatus: 'GATEWAY_FAILED',
        razorpayPaymentId: failed.id,
        failureReason: String(failed.error_description || 'Razorpay test payment failed.').slice(0, 180),
        updatedAt: nowIso
      };
      await testPaymentRef.set(next, { merge: true });
      return { exists: true, verified: false, testPayment: toSafePublicTestPayment(next) };
    }

    return { exists: true, verified: false, testPayment: toSafePublicTestPayment(record) };
  }

  async function markCancelledOrFailed({ bookingId, actorUid, outcome = 'CANCELLED', reason = '' }) {
    const cleanBookingId = String(bookingId || '').trim();
    if (!cleanBookingId || !actorUid) {
      throw new HttpApiError(400, 'INVALID_INPUT', 'bookingId and authenticated user are required.');
    }
    const hasVerifyInFlight = Array.from(inFlightVerifyLocks.keys()).some((k) =>
      k.startsWith(`${cleanBookingId}:`)
    );
    if (hasVerifyInFlight) {
      throw new HttpApiError(
        409,
        'VERIFICATION_IN_PROGRESS',
        'Payment verification is currently in progress. Please sync status before cancelling.'
      );
    }
    const targetStatus = outcome === 'FAILED' ? 'FAILED' : 'CANCELLED';
    const testPaymentRef = db.collection(TEST_PAYMENTS_COLLECTION).doc(cleanBookingId);
    const nowIso = new Date(now()).toISOString();

    const updated = await db.runTransaction(async (tx) => {
      const snap = await tx.get(testPaymentRef);
      if (!snap.exists) {
        throw new HttpApiError(404, 'TEST_PAYMENT_NOT_FOUND', 'Test payment record not found.');
      }
      const current = snap.data();
      if (current.passengerId !== actorUid) {
        throw new HttpApiError(403, 'FORBIDDEN_BOOKING_OWNER', 'Only the Passenger can cancel this test attempt.');
      }
      if (current.paymentStatus === 'PAID') {
        throw new HttpApiError(409, 'ALREADY_PAID_TEST', 'Completed test payments cannot be cancelled.');
      }
      if (current.subStatus === 'AUTHORIZED_UNCAPTURED') {
        throw new HttpApiError(
          409,
          'PAYMENT_AUTHORIZED_UNCAPTURED',
          'Payment is authorized in sandbox. Sync status instead of cancelling.'
        );
      }
      const next = {
        ...current,
        paymentStatus: targetStatus,
        subStatus: targetStatus === 'CANCELLED' ? 'USER_CANCELLED' : 'CHECKOUT_FAILED',
        failureReason:
          String(reason || '').trim().slice(0, 180) ||
          (targetStatus === 'CANCELLED'
            ? 'Checkout dismissed before completion.'
            : 'Checkout payment did not complete.'),
        updatedAt: nowIso
      };
      tx.set(testPaymentRef, next, { merge: true });
      return next;
    });

    return { updated: true, testPayment: toSafePublicTestPayment(updated) };
  }

  async function handleWebhook({ rawBody, signatureHeader, eventIdHeader = '' }) {
    if (!config?.razorpayTestMode) {
      throw new HttpApiError(503, 'TEST_MODE_DISABLED', 'Razorpay Test Mode is disabled.');
    }
    if (!isValidWebhookSecret(config?.razorpayWebhookSecret)) {
      throw new HttpApiError(503, 'WEBHOOK_NOT_CONFIGURED', 'RAZORPAY_WEBHOOK_SECRET is not configured.');
    }
    if (
      !verifyRazorpayWebhookSignature({
        rawBody,
        signatureHeader,
        webhookSecret: config.razorpayWebhookSecret
      })
    ) {
      throw new HttpApiError(400, 'INVALID_WEBHOOK_SIGNATURE', 'Razorpay webhook signature check failed.');
    }

    let payload;
    try {
      const text = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody || '');
      payload = JSON.parse(text);
    } catch {
      throw new HttpApiError(400, 'INVALID_WEBHOOK_JSON', 'Invalid JSON webhook body.');
    }

    const eventName = String(payload?.event || '').trim();
    const paymentEntity = payload?.payload?.payment?.entity || null;
    const orderEntity = payload?.payload?.order?.entity || null;
    const orderId = paymentEntity?.order_id || orderEntity?.id || '';
    const paymentId = paymentEntity?.id || '';
    const eventId =
      String(eventIdHeader || '').trim() || `${eventName || 'unknown'}:${orderId || 'no_order'}:${paymentId || 'no_pay'}`;

    if (!['payment.captured', 'order.paid', 'payment.failed'].includes(eventName)) {
      return { ok: true, ignored: true, event: eventName };
    }

    if (!orderId) {
      return { ok: true, ignored: true, reason: 'No order_id present in webhook event.' };
    }

    let bookingId = String(paymentEntity?.notes?.bookingId || orderEntity?.notes?.bookingId || '').trim();
    if (!bookingId && db) {
      const querySnap = await db
        .collection(TEST_PAYMENTS_COLLECTION)
        .where('razorpayOrderId', '==', orderId)
        .limit(1)
        .get();
      if (!querySnap.empty) {
        bookingId = querySnap.docs[0].id;
      }
    }

    if (!bookingId) {
      return { ok: true, ignored: true, reason: 'No matching test payment order found.' };
    }

    if (eventName === 'payment.captured' || eventName === 'order.paid') {
      if (!paymentEntity?.id) {
        return { ok: true, ignored: true, reason: 'Captured payment entity missing.' };
      }
      const res = await settleCapturedPaymentInTransaction({
        bookingId,
        orderId,
        gatewayPayment: paymentEntity,
        source: `WEBHOOK:${eventName}`,
        eventId
      });
      return {
        ok: true,
        settled: !res.duplicateEvent,
        duplicate: res.duplicateEvent,
        alreadyVerified: res.alreadyVerified,
        bookingId
      };
    }

    // Handle payment.failed cleanly without ever downgrading an already PAID test record (out-of-order safety)
    const testPaymentRef = db.collection(TEST_PAYMENTS_COLLECTION).doc(bookingId);
    const nowIso = new Date(now()).toISOString();
    const failOutcome = await db.runTransaction(async (tx) => {
      const snap = await tx.get(testPaymentRef);
      if (!snap.exists) return { ignored: true };
      const current = snap.data();
      if (current.razorpayOrderId !== orderId) return { ignored: true };
      const existingEvents = Array.isArray(current.processedWebhookEventIds)
        ? current.processedWebhookEventIds
        : [];
      if (existingEvents.includes(eventId)) return { duplicate: true };
      const nextEvents = [...existingEvents, eventId].slice(-25);

      if (current.paymentStatus === 'PAID') {
        tx.set(testPaymentRef, { processedWebhookEventIds: nextEvents, updatedAt: nowIso }, { merge: true });
        return { alreadyPaidPreserved: true };
      }

      tx.set(
        testPaymentRef,
        {
          paymentStatus: 'FAILED',
          subStatus: 'WEBHOOK_FAILED',
          razorpayPaymentId: paymentEntity?.id || current.razorpayPaymentId || null,
          failureReason: String(paymentEntity?.error_description || 'Payment failed at gateway.').slice(0, 180),
          processedWebhookEventIds: nextEvents,
          updatedAt: nowIso
        },
        { merge: true }
      );
      return { markedFailed: true };
    });

    return { ok: true, bookingId, ...failOutcome };
  }

  return {
    createOrder,
    verifyPayment,
    syncPaymentStatus,
    markCancelledOrFailed,
    handleWebhook
  };
}
