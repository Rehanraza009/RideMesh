// ==============================================================================
// STAGE C4: FIRESTORE TRANSACTION HISTORY & AUTHORIZED RECEIPT FETCHER
// Reuses existing Firestore rules & composite indexes with session caching,
// bounded live listeners, and cursor-paginated backfill beyond 50 records.
// ==============================================================================

import { isFirebaseConfigured } from '../firebase/config';
import {
  COLLECTIONS,
  firestoreAggregateQuery,
  firestoreGetDoc,
  firestoreScanCursorBounded
} from '../firebase/firestore';
import {
  buildDigitalReceipt,
  buildUnifiedTransactions,
  filterTransactions
} from './transactionRules';

export * from './transactionRules';

const TX_PAGE_SIZE = 250;
const TX_MAX_PAGES = 20;
const _passengerTxCache = new Map();

function buildSliceSig(list = []) {
  const arr = Array.isArray(list) ? list : [];
  let latest = '';
  for (let i = 0; i < Math.min(arr.length, 5); i++) {
    const d = arr[i];
    if (!d) continue;
    const stamp = d.confirmedAt || d.updatedAt || d.createdAt || '';
    const candidate = `${d.id || d.bookingId || ''}:${d.paymentStatus || d.status || ''}:${stamp}`;
    if (candidate > latest) latest = candidate;
  }
  return `${arr.length}|${latest}`;
}

function mergeUniqueDocs(primary = [], secondary = [], keyFn = (d) => d?.id || d?.bookingId) {
  const seen = new Set();
  const out = [];
  for (const list of [primary, secondary]) {
    for (const item of Array.isArray(list) ? list : []) {
      const k = keyFn(item);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.push(item);
    }
  }
  return out;
}

export function clearPassengerTransactionCache(passengerId = null) {
  if (passengerId) {
    _passengerTxCache.delete(passengerId);
  } else {
    _passengerTxCache.clear();
  }
}

export const transactionService = {
  /**
   * Resolve complete Passenger transaction dataset across >50 payments & rideRequests
   * using existing (passengerId, createdAt) composite indexes without duplicate listeners.
   */
  async fetchPassengerTransactionsDataset(
    passengerId,
    {
      livePayments = [],
      liveTestPayments = [],
      liveRequests = [],
      forceRefresh = false,
      pageSize = TX_PAGE_SIZE,
      maxPages = TX_MAX_PAGES
    } = {}
  ) {
    if (!passengerId || !isFirebaseConfigured) {
      return {
        paymentDocs: livePayments,
        testPaymentDocs: liveTestPayments,
        bookingDocs: liveRequests,
        completeness: {
          paymentsComplete: false,
          bookingsComplete: false
        }
      };
    }

    const paymentsSig = buildSliceSig(livePayments);
    const bookingsSig = buildSliceSig(liveRequests);
    const cached = _passengerTxCache.get(passengerId) || {};

    let paymentsTotalCount = null;
    let requestsTotalCount = null;
    try {
      const [payAgg, reqAgg] = await Promise.all([
        firestoreAggregateQuery(
          COLLECTIONS.PAYMENTS,
          [{ field: 'passengerId', op: '==', value: passengerId }],
          { includeCount: true, sumFields: [] }
        ),
        firestoreAggregateQuery(
          COLLECTIONS.RIDE_REQUESTS,
          [{ field: 'passengerId', op: '==', value: passengerId }],
          { includeCount: true, sumFields: [] }
        )
      ]);
      paymentsTotalCount = payAgg?.count ?? null;
      requestsTotalCount = reqAgg?.count ?? null;
    } catch {
      // Safe fallback below via bounded slice inspection
    }

    const liveCoversAllPayments =
      livePayments.length < 50 &&
      (paymentsTotalCount === null || paymentsTotalCount <= livePayments.length);

    let paymentsScan;
    if (liveCoversAllPayments) {
      paymentsScan = { docs: livePayments, isComplete: true };
    } else if (!forceRefresh && cached.paymentsSig === paymentsSig && cached.paymentsScan) {
      paymentsScan = cached.paymentsScan;
    } else {
      try {
        const scanned = await firestoreScanCursorBounded(
          COLLECTIONS.PAYMENTS,
          [{ field: 'passengerId', op: '==', value: passengerId }],
          { field: 'createdAt', dir: 'desc' },
          { pageSize, maxPages }
        );
        paymentsScan = {
          docs: mergeUniqueDocs(livePayments, scanned.docs, (d) => d?.bookingId || d?.paymentId || d?.id),
          isComplete: scanned.isComplete
        };
      } catch {
        paymentsScan = { docs: livePayments, isComplete: false };
      }
    }

    const liveCoversAllRequests =
      liveRequests.length < 50 &&
      (requestsTotalCount === null || requestsTotalCount <= liveRequests.length);

    let bookingsScan;
    if (liveCoversAllRequests) {
      bookingsScan = { docs: liveRequests, isComplete: true };
    } else if (!forceRefresh && cached.bookingsSig === bookingsSig && cached.bookingsScan) {
      bookingsScan = cached.bookingsScan;
    } else {
      try {
        const scanned = await firestoreScanCursorBounded(
          COLLECTIONS.RIDE_REQUESTS,
          [{ field: 'passengerId', op: '==', value: passengerId }],
          { field: 'createdAt', dir: 'desc' },
          { pageSize, maxPages }
        );
        bookingsScan = {
          docs: mergeUniqueDocs(liveRequests, scanned.docs, (d) => d?.id || d?.bookingId),
          isComplete: scanned.isComplete
        };
      } catch {
        bookingsScan = { docs: liveRequests, isComplete: false };
      }
    }

    let testPaymentDocs = Array.isArray(liveTestPayments) ? liveTestPayments : [];
    try {
      const testScanned = await firestoreScanCursorBounded(
        COLLECTIONS.TEST_PAYMENTS,
        [{ field: 'passengerId', op: '==', value: passengerId }],
        { field: 'createdAt', dir: 'desc' },
        { pageSize, maxPages: 4 }
      );
      testPaymentDocs = mergeUniqueDocs(
        liveTestPayments,
        testScanned.docs,
        (d) => d?.bookingId || d?.testPaymentId || d?.id
      );
    } catch {
      testPaymentDocs = Array.isArray(liveTestPayments) ? liveTestPayments : [];
    }

    _passengerTxCache.set(passengerId, {
      paymentsSig,
      bookingsSig,
      paymentsScan,
      bookingsScan,
      updatedAtMs: Date.now()
    });

    return {
      paymentDocs: paymentsScan.docs,
      testPaymentDocs,
      bookingDocs: bookingsScan.docs,
      completeness: {
        paymentsComplete: Boolean(paymentsScan.isComplete),
        bookingsComplete: Boolean(bookingsScan.isComplete)
      }
    };
  },

  /**
   * Authoritatively load & verify a single transaction bundle directly from Firestore
   * before rendering Transaction Details or generating a Digital Receipt.
   */
  async fetchAuthorizedTransactionBundle(bookingId, viewerUid, viewerRole = 'passenger', txScope = 'production') {
    if (!bookingId || !viewerUid) {
      throw new Error('Authentication and booking reference are required.');
    }

    const isTestScope = txScope === 'test';
    const [bookingDoc, paymentDoc, testPaymentDoc, earningDoc] = await Promise.all([
      firestoreGetDoc(COLLECTIONS.RIDE_REQUESTS, bookingId).catch(() => null),
      isTestScope ? Promise.resolve(null) : firestoreGetDoc(COLLECTIONS.PAYMENTS, bookingId).catch(() => null),
      isTestScope ? firestoreGetDoc(COLLECTIONS.TEST_PAYMENTS, bookingId).catch(() => null) : Promise.resolve(null),
      !isTestScope && viewerRole === 'driver'
        ? firestoreGetDoc(COLLECTIONS.EARNINGS, bookingId).catch(() => null)
        : Promise.resolve(null)
    ]);

    const activePayDoc = isTestScope ? testPaymentDoc : paymentDoc;
    const rideId = bookingDoc?.rideId || activePayDoc?.rideId || earningDoc?.rideId || null;
    const rideDoc = rideId ? await firestoreGetDoc(COLLECTIONS.RIDES, rideId).catch(() => null) : null;

    // Verify viewer is actually an authorized participant on the stored documents
    const ownerMatches =
      (bookingDoc && (bookingDoc.passengerId === viewerUid || bookingDoc.driverId === viewerUid)) ||
      (activePayDoc && (activePayDoc.passengerId === viewerUid || activePayDoc.captainId === viewerUid)) ||
      (earningDoc && (earningDoc.captainId === viewerUid || earningDoc.driverId === viewerUid));

    if (!ownerMatches) {
      throw new Error('Unauthorized or missing transaction record.');
    }

    const { transactions } = buildUnifiedTransactions({
      viewerRole,
      viewerUid,
      paymentDocs: !isTestScope && paymentDoc ? [paymentDoc] : [],
      testPaymentDocs: isTestScope && testPaymentDoc ? [testPaymentDoc] : [],
      bookingDocs: bookingDoc ? [bookingDoc] : [],
      earningDocs: earningDoc ? [earningDoc] : [],
      rideDocs: rideDoc ? [rideDoc] : []
    });

    const transaction = transactions[0] || null;
    const receiptCheck = buildDigitalReceipt({
      bookingId,
      viewerUid,
      paymentDoc: activePayDoc,
      bookingDoc,
      earningDoc,
      rideDoc,
      txScope: isTestScope ? 'test' : 'production'
    });

    return {
      transaction,
      paymentDoc: activePayDoc,
      bookingDoc,
      earningDoc,
      rideDoc,
      receiptCheck
    };
  },

  buildUnifiedTransactions,
  filterTransactions,
  buildDigitalReceipt
};

export default transactionService;
