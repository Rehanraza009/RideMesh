import { auth, isFirebaseConfigured } from '../firebase/config';
import {
  COLLECTIONS,
  firestoreDocRef,
  firestoreGetDoc,
  firestoreListenDoc,
  firestoreListenQuery,
  firestoreQueryDocs,
  firestoreRunTransaction,
  firestoreSetDoc
} from '../firebase/firestore';
import {
  ALLOWED_C1_METHODS,
  PAYMENT_ENVIRONMENTS,
  PAYMENT_STATES,
  STAGE_C1_PAYMENT_METHODS,
  VERIFICATION_TYPES,
  buildCanonicalPaymentRecord,
  buildUpiPaymentUri,
  canPassengerSwitchPaymentMethod,
  computeAuthoritativeAmountInPaise,
  formatInrFromPaise,
  isBookingEligibleForPayment,
  isRazorpayTestEnabled,
  isValidUpiId,
  rupeesToPaise,
  validatePaymentTransition
} from './paymentRules';

export {
  ALLOWED_C1_METHODS,
  PAYMENT_ENVIRONMENTS,
  PAYMENT_STATES,
  STAGE_C1_PAYMENT_METHODS,
  VERIFICATION_TYPES,
  buildCanonicalPaymentRecord,
  buildUpiPaymentUri,
  canPassengerSwitchPaymentMethod,
  computeAuthoritativeAmountInPaise,
  formatInrFromPaise,
  isBookingEligibleForPayment,
  isRazorpayTestEnabled,
  isValidUpiId,
  rupeesToPaise,
  validatePaymentTransition
};

// Stage C1 canonical methods + legacy UI key aliases (non-breaking for existing payment UI)
export const PAYMENT_METHODS = {
  CASH: STAGE_C1_PAYMENT_METHODS.CASH,
  DIRECT_UPI: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI,
  RAZORPAY_TEST: STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST,
  UPI: 'upi',
  CARD: 'card',
  WALLET: 'wallet',
  NETBANKING: 'netbanking'
};

export const PAYMENT_STATUS = {
  ...PAYMENT_STATES,
  SUCCESS: PAYMENT_STATES.PAID,
  REFUNDED: 'REFUNDED'
};

function requireAuthenticatedUid() {
  const uid = auth?.currentUser?.uid;
  if (!uid) {
    throw new Error('Authentication required for payment operations.');
  }
  return uid;
}

function normalizeMethodInput(method) {
  if (!method) return STAGE_C1_PAYMENT_METHODS.CASH;
  const upper = String(method).trim().toUpperCase();
  if (upper === 'CASH') return STAGE_C1_PAYMENT_METHODS.CASH;
  if (upper === 'UPI' || upper === 'DIRECT_UPI') return STAGE_C1_PAYMENT_METHODS.DIRECT_UPI;
  if (upper === 'RAZORPAY' || upper === 'RAZORPAY_TEST') return STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST;
  return method;
}

export const paymentService = {
  /**
   * Authoritative integer-paise fare breakdown (10% GST + ₹5 platform fee when explicit breakdown requested).
   */
  calculateFareBreakdown(baseFare, distanceKm = 0) {
    const basePaise = rupeesToPaise(baseFare);
    if (!Number.isInteger(basePaise) || basePaise < 0) {
      throw new Error('Base fare must be a valid non-negative number.');
    }
    const gstPaise = Math.round(basePaise * 0.1);
    const platformFeePaise = 500;
    const totalPaise = basePaise + gstPaise + platformFeePaise;
    return {
      baseFare: basePaise / 100,
      gstTax: gstPaise / 100,
      platformFee: platformFeePaise / 100,
      totalAmount: totalPaise / 100,
      amountInPaise: totalPaise,
      currency: 'INR',
      distanceKm
    };
  },

  /**
   * Ensure only approved Captains can confirm manual settlements.
   */
  assertCaptainSettlementAllowed(captainUser) {
    const status = String(captainUser?.captainVerificationStatus || '').toUpperCase();
    const isApproved =
      captainUser?.role === 'driver' &&
      captainUser?.verified === true &&
      status === 'APPROVED';
    if (!isApproved) {
      throw new Error('Only verified and approved Captains can settle payments.');
    }
  },

  /**
   * Create canonical 1:1 payment record for a COMPLETED booking.
   * Uses integer paise computed strictly from rideRequests/{bookingId}.estimatedCost.
   */
  async initializePaymentForBooking({ bookingId, paymentMethod, environment = null }) {
    if (!isFirebaseConfigured) {
      throw new Error('Firebase is not configured.');
    }
    const actorUid = requireAuthenticatedUid();
    const normalizedMethod = normalizeMethodInput(paymentMethod);

    if (!ALLOWED_C1_METHODS.includes(normalizedMethod)) {
      throw new Error(`Payment method ${paymentMethod} is not enabled in Stage C1.`);
    }

    return firestoreRunTransaction(async (tx) => {
      const paymentRef = firestoreDocRef(COLLECTIONS.PAYMENTS, bookingId);
      const existingSnap = await tx.get(paymentRef);
      if (existingSnap.exists()) {
        throw new Error('A canonical payment record already exists for this booking.');
      }

      const bookingRef = firestoreDocRef(COLLECTIONS.RIDE_REQUESTS, bookingId);
      const bookingSnap = await tx.get(bookingRef);
      if (!bookingSnap.exists()) {
        throw new Error('Booking record not found.');
      }
      const bookingDoc = { id: bookingSnap.id, ...bookingSnap.data() };

      let rideDoc = null;
      if (bookingDoc.rideId) {
        const rideSnap = await tx.get(firestoreDocRef(COLLECTIONS.RIDES, bookingDoc.rideId));
        if (rideSnap.exists()) {
          rideDoc = { id: rideSnap.id, ...rideSnap.data() };
        }
      }

      const record = buildCanonicalPaymentRecord({
        bookingId,
        bookingDoc,
        rideDoc,
        paymentMethod: normalizedMethod,
        actorUid,
        environment,
        nowIso: new Date().toISOString()
      });

      tx.set(paymentRef, record);
      return record;
    });
  },

  /**
   * Idempotent initializer: safely fetches canonical payment if already created, or creates it.
   */
  async getOrInitializePaymentForBooking({ bookingId, paymentMethod, environment = null }) {
    const existing = await this.getPaymentByBookingId(bookingId);
    if (existing) {
      return { payment: existing, created: false };
    }
    const created = await this.initializePaymentForBooking({ bookingId, paymentMethod, environment });
    return { payment: created, created: true };
  },

  /**
   * Transition payment PENDING -> PROCESSING while Passenger initiates Cash/Direct UPI flow.
   * Binds payee UPI ID and authoritative amountInPaise to the launched payment attempt.
   */
  async markPaymentProcessing(bookingId) {
    const actorUid = requireAuthenticatedUid();
    return firestoreRunTransaction(async (tx) => {
      const paymentRef = firestoreDocRef(COLLECTIONS.PAYMENTS, bookingId);
      const snap = await tx.get(paymentRef);
      if (!snap.exists()) {
        throw new Error('Payment record not found.');
      }
      const current = snap.data();
      if (current.passengerId !== actorUid) {
        throw new Error('Only the booking Passenger can start payment processing.');
      }
      if (
        current.paymentMethod === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI &&
        !isValidUpiId(current.captainUpiId)
      ) {
        throw new Error('Captain UPI ID is missing or invalid for Direct UPI.');
      }
      const check = validatePaymentTransition({
        currentStatus: current.paymentStatus,
        nextStatus: PAYMENT_STATES.PROCESSING,
        actorRole: 'passenger',
        paymentMethod: current.paymentMethod,
        verificationType: VERIFICATION_TYPES.NONE,
        environment: current.environment
      });
      if (!check.allowed) {
        throw new Error(check.reason);
      }

      const nowIso = new Date().toISOString();
      const patch = {
        paymentStatus: PAYMENT_STATES.PROCESSING,
        verificationType: VERIFICATION_TYPES.NONE,
        countsTowardActualEarnings: false,
        launchedUpiId: current.paymentMethod === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI ? current.captainUpiId : null,
        launchedAmountInPaise: current.amountInPaise,
        upiAppReturned: false,
        attemptStartedAt: nowIso,
        updatedAt: nowIso
      };
      tx.update(paymentRef, patch);
      return { ...current, ...patch };
    });
  },

  /**
   * Record that Passenger returned from external UPI app while keeping status in PROCESSING
   * so user can explicitly mark Cancelled/Failed OR Awaiting Captain Confirmation.
   * Returning from a UPI app NEVER marks payment PAID or traps user in AWAITING_CONFIRMATION.
   */
  async markUpiAppReturned(bookingId) {
    const actorUid = requireAuthenticatedUid();
    return firestoreRunTransaction(async (tx) => {
      const paymentRef = firestoreDocRef(COLLECTIONS.PAYMENTS, bookingId);
      const snap = await tx.get(paymentRef);
      if (!snap.exists()) return null;
      const current = snap.data();
      if (current.passengerId !== actorUid || current.paymentStatus !== PAYMENT_STATES.PROCESSING) {
        return current;
      }
      const patch = {
        upiAppReturned: true,
        updatedAt: new Date().toISOString()
      };
      tx.update(paymentRef, patch);
      return { ...current, ...patch };
    });
  },

  /**
   * Mark Cash or Direct UPI payment as AWAITING_CONFIRMATION.
   * Returning from a UPI app NEVER auto-marks a payment as PAID.
   */
  async markUpiOrCashAwaitingConfirmation(bookingId, { upiAppReturned = false, note = '' } = {}) {
    const actorUid = requireAuthenticatedUid();
    return firestoreRunTransaction(async (tx) => {
      const paymentRef = firestoreDocRef(COLLECTIONS.PAYMENTS, bookingId);
      const snap = await tx.get(paymentRef);
      if (!snap.exists()) {
        throw new Error('Payment record not found.');
      }
      const current = snap.data();
      if (current.passengerId !== actorUid) {
        throw new Error('Only the booking Passenger can mark payment awaiting Captain confirmation.');
      }
      if (![STAGE_C1_PAYMENT_METHODS.CASH, STAGE_C1_PAYMENT_METHODS.DIRECT_UPI].includes(current.paymentMethod)) {
        throw new Error('Only Cash or Direct UPI payments use awaiting Captain confirmation.');
      }

      const check = validatePaymentTransition({
        currentStatus: current.paymentStatus,
        nextStatus: PAYMENT_STATES.AWAITING_CONFIRMATION,
        actorRole: 'passenger',
        paymentMethod: current.paymentMethod,
        verificationType: VERIFICATION_TYPES.NONE,
        environment: current.environment
      });
      if (!check.allowed) {
        throw new Error(check.reason);
      }

      const nowIso = new Date().toISOString();
      const patch = {
        paymentStatus: PAYMENT_STATES.AWAITING_CONFIRMATION,
        verificationType: VERIFICATION_TYPES.NONE,
        countsTowardActualEarnings: false,
        upiAppReturned: Boolean(upiAppReturned),
        updatedAt: nowIso
      };
      if (note) patch.passengerNote = String(note).slice(0, 140);
      tx.update(paymentRef, patch);
      return { ...current, ...patch };
    });
  },

  /**
   * Record failed payment attempt so Passenger can safely retry without duplicating records.
   */
  async markPaymentFailed(bookingId, { failureReason = 'Payment attempt failed.' } = {}) {
    const actorUid = requireAuthenticatedUid();
    return firestoreRunTransaction(async (tx) => {
      const paymentRef = firestoreDocRef(COLLECTIONS.PAYMENTS, bookingId);
      const snap = await tx.get(paymentRef);
      if (!snap.exists()) {
        throw new Error('Payment record not found.');
      }
      const current = snap.data();
      const actorRole =
        current.passengerId === actorUid ? 'passenger' : current.captainId === actorUid ? 'captain' : null;
      if (!actorRole) {
        throw new Error('Unauthorized payment failure update.');
      }
      const check = validatePaymentTransition({
        currentStatus: current.paymentStatus,
        nextStatus: PAYMENT_STATES.FAILED,
        actorRole,
        paymentMethod: current.paymentMethod,
        verificationType: VERIFICATION_TYPES.NONE,
        environment: current.environment
      });
      if (!check.allowed) {
        throw new Error(check.reason);
      }

      const nowIso = new Date().toISOString();
      const patch = {
        paymentStatus: PAYMENT_STATES.FAILED,
        verificationType: VERIFICATION_TYPES.NONE,
        countsTowardActualEarnings: false,
        failureReason: String(failureReason || 'Payment failed').slice(0, 200),
        updatedAt: nowIso
      };
      tx.update(paymentRef, patch);
      return { ...current, ...patch };
    });
  },

  /**
   * Safe retry on canonical payment record: FAILED -> PENDING.
   */
  async retryPaymentAttempt(bookingId) {
    const actorUid = requireAuthenticatedUid();
    return firestoreRunTransaction(async (tx) => {
      const paymentRef = firestoreDocRef(COLLECTIONS.PAYMENTS, bookingId);
      const snap = await tx.get(paymentRef);
      if (!snap.exists()) {
        throw new Error('Payment record not found.');
      }
      const current = snap.data();
      if (current.passengerId !== actorUid) {
        throw new Error('Only the booking Passenger can retry payment.');
      }
      const check = validatePaymentTransition({
        currentStatus: current.paymentStatus,
        nextStatus: PAYMENT_STATES.PENDING,
        actorRole: 'passenger',
        paymentMethod: current.paymentMethod,
        verificationType: VERIFICATION_TYPES.NONE,
        environment: current.environment
      });
      if (!check.allowed) {
        throw new Error(check.reason);
      }

      const nowIso = new Date().toISOString();
      const patch = {
        paymentStatus: PAYMENT_STATES.PENDING,
        verificationType: VERIFICATION_TYPES.NONE,
        countsTowardActualEarnings: false,
        updatedAt: nowIso
      };
      tx.update(paymentRef, patch);
      return { ...current, ...patch };
    });
  },

  async cancelPaymentAttempt(bookingId) {
    const actorUid = requireAuthenticatedUid();
    return firestoreRunTransaction(async (tx) => {
      const paymentRef = firestoreDocRef(COLLECTIONS.PAYMENTS, bookingId);
      const snap = await tx.get(paymentRef);
      if (!snap.exists()) {
        throw new Error('Payment record not found.');
      }
      const current = snap.data();
      const actorRole =
        current.passengerId === actorUid ? 'passenger' : current.captainId === actorUid ? 'captain' : null;
      if (!actorRole) {
        throw new Error('Unauthorized payment cancellation.');
      }
      const check = validatePaymentTransition({
        currentStatus: current.paymentStatus,
        nextStatus: PAYMENT_STATES.CANCELLED,
        actorRole,
        paymentMethod: current.paymentMethod,
        verificationType: VERIFICATION_TYPES.NONE,
        environment: current.environment
      });
      if (!check.allowed) {
        throw new Error(check.reason);
      }

      const nowIso = new Date().toISOString();
      const patch = {
        paymentStatus: PAYMENT_STATES.CANCELLED,
        verificationType: VERIFICATION_TYPES.NONE,
        countsTowardActualEarnings: false,
        updatedAt: nowIso
      };
      tx.update(paymentRef, patch);
      return { ...current, ...patch };
    });
  },

  /**
   * Authorized Captain manually confirms receipt of CASH or DIRECT_UPI for a COMPLETED ride.
   * Atomically marks payments/{bookingId} as PAID (CAPTAIN_MANUAL_CONFIRMATION)
   * and writes canonical 1:1 earnings/{bookingId} ledger entry.
   */
  async confirmManualPaymentByCaptain(bookingId, { note = '' } = {}) {
    if (!isFirebaseConfigured) {
      throw new Error('Firebase is not configured.');
    }
    const actorUid = requireAuthenticatedUid();

    return firestoreRunTransaction(async (tx) => {
      const paymentRef = firestoreDocRef(COLLECTIONS.PAYMENTS, bookingId);
      const bookingRef = firestoreDocRef(COLLECTIONS.RIDE_REQUESTS, bookingId);
      const captainRef = firestoreDocRef(COLLECTIONS.USERS, actorUid);
      const earningRef = firestoreDocRef(COLLECTIONS.EARNINGS, bookingId);

      const [paymentSnap, bookingSnap, captainSnap, earningSnap] = await Promise.all([
        tx.get(paymentRef),
        tx.get(bookingRef),
        tx.get(captainRef),
        tx.get(earningRef)
      ]);

      if (!paymentSnap.exists()) {
        throw new Error('Payment record not found.');
      }
      if (!bookingSnap.exists()) {
        throw new Error('Authoritative booking record not found.');
      }
      if (!captainSnap.exists()) {
        throw new Error('Captain profile not found.');
      }
      if (earningSnap.exists()) {
        throw new Error('Earnings have already been recorded for this booking.');
      }

      const captainDoc = captainSnap.data();
      this.assertCaptainSettlementAllowed(captainDoc);

      const current = paymentSnap.data();
      const bookingDoc = bookingSnap.data();

      if (current.captainId !== actorUid || bookingDoc.driverId !== actorUid) {
        throw new Error('Unauthorized: only the assigned Captain can confirm payment receipt.');
      }
      const eligibility = isBookingEligibleForPayment(bookingDoc);
      if (!eligibility.eligible) {
        throw new Error(eligibility.reason);
      }
      if (current.environment !== PAYMENT_ENVIRONMENTS.PRODUCTION) {
        throw new Error('Simulated or test payments cannot be settled into Captain earnings.');
      }

      const check = validatePaymentTransition({
        currentStatus: current.paymentStatus,
        nextStatus: PAYMENT_STATES.PAID,
        actorRole: 'captain',
        paymentMethod: current.paymentMethod,
        verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
        environment: current.environment
      });
      if (!check.allowed) {
        throw new Error(check.reason);
      }

      const nowIso = new Date().toISOString();
      const paymentPatch = {
        paymentStatus: PAYMENT_STATES.PAID,
        verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
        countsTowardActualEarnings: true,
        confirmedByCaptainId: actorUid,
        confirmedAt: nowIso,
        updatedAt: nowIso
      };
      if (note) paymentPatch.captainNote = String(note).slice(0, 140);

      const earningDoc = {
        earningId: bookingId,
        bookingId,
        paymentId: bookingId,
        rideId: current.rideId,
        driverId: actorUid,
        captainId: actorUid,
        passengerId: current.passengerId,
        amountInPaise: current.amountInPaise,
        currency: 'INR',
        paymentMethod: current.paymentMethod,
        verificationType: VERIFICATION_TYPES.CAPTAIN_MANUAL_CONFIRMATION,
        environment: PAYMENT_ENVIRONMENTS.PRODUCTION,
        isSimulated: false,
        confirmedAt: nowIso,
        createdAt: nowIso
      };

      tx.update(paymentRef, paymentPatch);
      tx.set(earningRef, earningDoc);

      return {
        payment: { ...current, ...paymentPatch },
        earning: earningDoc
      };
    });
  },

  /**
   * Captain reconciliation: if Passenger claimed payment (AWAITING_CONFIRMATION)
   * but Captain checked bank/UPI/cash and did not receive funds, move to FAILED
   * so Passenger can safely retry or switch to Cash without double-payment ambiguity.
   */
  async markPaymentNotReceivedByCaptain(bookingId, { reason = 'Captain checked and did not receive payment yet.' } = {}) {
    if (!isFirebaseConfigured) {
      throw new Error('Firebase is not configured.');
    }
    const actorUid = requireAuthenticatedUid();
    return firestoreRunTransaction(async (tx) => {
      const paymentRef = firestoreDocRef(COLLECTIONS.PAYMENTS, bookingId);
      const captainRef = firestoreDocRef(COLLECTIONS.USERS, actorUid);
      const [paymentSnap, captainSnap] = await Promise.all([tx.get(paymentRef), tx.get(captainRef)]);
      if (!paymentSnap.exists()) {
        throw new Error('Payment record not found.');
      }
      if (!captainSnap.exists()) {
        throw new Error('Captain profile not found.');
      }
      this.assertCaptainSettlementAllowed(captainSnap.data());

      const current = paymentSnap.data();
      if (current.captainId !== actorUid) {
        throw new Error('Unauthorized: only the assigned Captain can reconcile this payment.');
      }
      const check = validatePaymentTransition({
        currentStatus: current.paymentStatus,
        nextStatus: PAYMENT_STATES.FAILED,
        actorRole: 'captain',
        paymentMethod: current.paymentMethod,
        verificationType: VERIFICATION_TYPES.NONE,
        environment: current.environment
      });
      if (!check.allowed) {
        throw new Error(check.reason);
      }

      const nowIso = new Date().toISOString();
      const patch = {
        paymentStatus: PAYMENT_STATES.FAILED,
        verificationType: VERIFICATION_TYPES.NONE,
        countsTowardActualEarnings: false,
        failureReason: String(reason).slice(0, 200),
        updatedAt: nowIso
      };
      tx.update(paymentRef, patch);
      return { ...current, ...patch };
    });
  },

  async getPaymentByBookingId(bookingId) {
    if (!bookingId || !isFirebaseConfigured) return null;
    return firestoreGetDoc(COLLECTIONS.PAYMENTS, bookingId);
  },

  subscribeBookingPayment(bookingId, callback, onError = null) {
    if (!bookingId || !isFirebaseConfigured) return () => {};
    return firestoreListenDoc(COLLECTIONS.PAYMENTS, bookingId, callback, onError);
  },

  async getPaymentHistory(userId, role = 'passenger') {
    if (!userId || !isFirebaseConfigured) return [];
    const field = role === 'driver' || role === 'captain' ? 'captainId' : 'passengerId';
    return firestoreQueryDocs(
      COLLECTIONS.PAYMENTS,
      [{ field, op: '==', value: userId }],
      { field: 'createdAt', dir: 'desc' },
      50
    );
  },

  subscribeCaptainPayments(captainId, callback, onError = null) {
    if (!captainId || !isFirebaseConfigured) {
      callback?.([]);
      return () => {};
    }
    return firestoreListenQuery(
      COLLECTIONS.PAYMENTS,
      [{ field: 'captainId', op: '==', value: captainId }],
      callback,
      onError,
      { field: 'createdAt', dir: 'desc' },
      50
    );
  },

  subscribePassengerPayments(passengerId, callback, onError = null, limitCount = 50) {
    if (!passengerId || !isFirebaseConfigured) {
      callback?.([]);
      return () => {};
    }
    return firestoreListenQuery(
      COLLECTIONS.PAYMENTS,
      [{ field: 'passengerId', op: '==', value: passengerId }],
      callback,
      onError,
      { field: 'createdAt', dir: 'desc' },
      limitCount
    );
  },

  /**
   * Securely switch Passenger payment method between CASH and DIRECT_UPI
   * ONLY while payment is PENDING or FAILED and unverified (no deletion).
   */
  async switchPaymentMethodForBooking(bookingId, nextMethod) {
    const actorUid = requireAuthenticatedUid();
    const normalizedMethod = normalizeMethodInput(nextMethod);
    if (![STAGE_C1_PAYMENT_METHODS.CASH, STAGE_C1_PAYMENT_METHODS.DIRECT_UPI].includes(normalizedMethod)) {
      throw new Error('Only Cash or Direct UPI can be selected.');
    }

    return firestoreRunTransaction(async (tx) => {
      const paymentRef = firestoreDocRef(COLLECTIONS.PAYMENTS, bookingId);
      const snap = await tx.get(paymentRef);
      if (!snap.exists()) {
        throw new Error('Payment record has not been initialized yet.');
      }
      const current = snap.data();
      if (current.passengerId !== actorUid) {
        throw new Error('Only the booking Passenger can change payment method.');
      }
      if (!canPassengerSwitchPaymentMethod(current)) {
        throw new Error(`Payment method cannot be changed while status is ${current.paymentStatus}.`);
      }
      const nowIsoRaw = new Date().toISOString();
      const nowIso = nowIsoRaw === current.updatedAt ? new Date(Date.now() + 1).toISOString() : nowIsoRaw;
      const patch = {
        paymentMethod: normalizedMethod,
        updatedAt: nowIso
      };
      tx.update(paymentRef, patch);
      return { ...current, ...patch };
    });
  },

  /**
   * Save Captain-owned UPI ID & payee name in private users/{captainUid} profile
   * and sync to any non-PAID Captain bookings/payments without public exposure.
   */
  async updateCaptainUpiSettings({ upiId = '', upiPayeeName = '' }) {
    if (!isFirebaseConfigured) {
      throw new Error('Firebase is not configured.');
    }
    const captainUid = requireAuthenticatedUid();
    const trimmed = String(upiId || '').trim();
    if (trimmed && !isValidUpiId(trimmed)) {
      throw new Error('Enter a valid UPI ID (e.g., name@okaxis or 9876543210@ybl).');
    }

    const userDoc = await firestoreGetDoc(COLLECTIONS.USERS, captainUid);
    if (!userDoc || userDoc.role !== 'driver') {
      throw new Error('Only Captain accounts can configure Direct UPI payout IDs.');
    }

    const cleanName = String(upiPayeeName || userDoc.fullName || userDoc.name || 'RideMesh Captain').trim();
    const nowIso = new Date().toISOString();
    await firestoreSetDoc(COLLECTIONS.USERS, captainUid, {
      upiId: trimmed || null,
      upiPayeeName: trimmed ? cleanName : null,
      updatedAt: nowIso
    });

    // Propagate safely to Captain's own unpaid rideRequests/payments if Captain is approved
    try {
      const [reqs, pays] = await Promise.all([
        firestoreQueryDocs(COLLECTIONS.RIDE_REQUESTS, [{ field: 'driverId', op: '==', value: captainUid }], null, 25),
        firestoreQueryDocs(
          COLLECTIONS.PAYMENTS,
          [{ field: 'captainId', op: '==', value: captainUid }],
          { field: 'createdAt', dir: 'desc' },
          25
        )
      ]);
      const upiVal = trimmed || null;
      const payeeVal = trimmed ? cleanName : null;

      await Promise.all([
        ...reqs
          .filter((r) => ['ACCEPTED', 'ARRIVING', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED'].includes(r.status))
          .map((r) =>
            firestoreSetDoc(COLLECTIONS.RIDE_REQUESTS, r.id, {
              captainUpiId: upiVal,
              captainUpiName: payeeVal,
              updatedAt: nowIso
            }).catch(() => {})
          ),
        ...pays
          .filter((p) => [PAYMENT_STATES.PENDING, PAYMENT_STATES.FAILED].includes(p.paymentStatus))
          .map((p) =>
            firestoreSetDoc(COLLECTIONS.PAYMENTS, p.id, {
              captainUpiId: upiVal,
              captainUpiName: payeeVal,
              updatedAt: nowIso
            }).catch(() => {})
          )
      ]);
    } catch {
      // Non-fatal if pending Captain has no rides/payments yet
    }

    return {
      upiId: trimmed || null,
      upiPayeeName: trimmed ? cleanName : null
    };
  },

  // ---------------------------------------------------------------------------
  // Backwards-compatible wrappers (preserve existing screen signatures without fake success)
  // ---------------------------------------------------------------------------
  async createPaymentOrder(rideDetails) {
    const bookingId = rideDetails?.bookingId;
    const method = normalizeMethodInput(rideDetails?.method || rideDetails?.paymentMethod);
    if (bookingId && isFirebaseConfigured && auth?.currentUser?.uid) {
      const result = await this.getOrInitializePaymentForBooking({
        bookingId,
        paymentMethod: method
      });
      return {
        orderId: result.payment.paymentId,
        paymentId: result.payment.paymentId,
        bookingId: result.payment.bookingId,
        amountInPaise: result.payment.amountInPaise,
        amount: result.payment.amountInPaise / 100,
        currency: 'INR',
        paymentStatus: result.payment.paymentStatus,
        verificationType: result.payment.verificationType,
        createdAt: result.payment.createdAt
      };
    }

    throw new Error('Payment initialization requires a persisted COMPLETED booking.');
  },

  async processPayment(order) {
    const bookingId = order?.bookingId || order?.orderId;
    const method = normalizeMethodInput(order?.method || order?.paymentMethod);
    if (method === STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST) {
      throw new Error('Razorpay Test Mode is disabled in Stage C1 until Stage C2 server verification.');
    }
    if (!bookingId || !isFirebaseConfigured || !auth?.currentUser?.uid) {
      throw new Error('Real payment settlement requires an authenticated session and valid booking.');
    }
    await this.getOrInitializePaymentForBooking({
      bookingId,
      paymentMethod: method
    });
    const updated = await this.markUpiOrCashAwaitingConfirmation(bookingId, {
      upiAppReturned: method === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI
    });
    return {
      success: false,
      status: updated.paymentStatus,
      paymentStatus: updated.paymentStatus,
      verificationType: updated.verificationType,
      awaitingCaptainConfirmation: true,
      transactionId: updated.paymentId
    };
  },

  async verifyPayment() {
    return {
      verified: false,
      verificationType: VERIFICATION_TYPES.NONE,
      reason: 'Gateway payment verification requires Stage C2 trusted server verification.'
    };
  },

  async recordTransaction() {
    throw new Error('Client-side direct transaction writes are disabled; use canonical booking payments.');
  }
};

export default paymentService;
