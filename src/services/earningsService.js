import { isFirebaseConfigured } from '../firebase/config';
import {
  COLLECTIONS,
  firestoreAggregateQuery,
  firestoreListenQuery,
  firestoreQueryDocs,
  firestoreQueryDocsPage,
  firestoreScanCursorBounded
} from '../firebase/firestore';
import { summarizeCaptainEarningsLedger } from './paymentRules';
import {
  IST_TIMEZONE,
  buildEarningsChartSeries,
  computeCaptainEarningsDashboard,
  formatIstDateTime,
  getIstDateKey,
  getIstPeriodBounds,
  getVerificationMeta,
  isEligibleConfirmedEarning,
  istDateRangeToUtcIso
} from './earningsAnalytics';

export {
  IST_TIMEZONE,
  buildEarningsChartSeries,
  computeCaptainEarningsDashboard,
  formatIstDateTime,
  getIstDateKey,
  getIstPeriodBounds,
  getVerificationMeta,
  isEligibleConfirmedEarning,
  istDateRangeToUtcIso
};

function toSummaryResponse(ledger) {
  return {
    ...ledger,
    totalEarnings: ledger.actualConfirmedEarningsInPaise / 100,
    manuallyConfirmedEarnings: ledger.manuallyConfirmedEarningsInPaise / 100,
    gatewayVerifiedEarnings: ledger.gatewayVerifiedEarningsInPaise / 100,
    pendingSettlement: ledger.pendingSettlementInPaise / 100,
    simulatedTestVolume: ledger.simulatedTestVolumeInPaise / 100,
    ridesCompleted: ledger.eligiblePaidCount
  };
}

export const LIVE_EARNINGS_LISTENER_LIMIT = 25;
const SUMMARY_PAGE_SIZE = 250;
const SUMMARY_MAX_PAGES = 20;

const _summaryDatasetCache = new Map();

function buildSliceSignature(list = [], timeFields = ['updatedAt', 'confirmedAt', 'createdAt']) {
  const arr = Array.isArray(list) ? list : [];
  let latest = '';
  for (let i = 0; i < Math.min(arr.length, 5); i++) {
    const item = arr[i];
    if (!item) continue;
    for (const f of timeFields) {
      if (item[f]) {
        const s = `${item.id || item.bookingId || ''}:${item.status || item.paymentStatus || ''}:${item[f]}`;
        if (s > latest) latest = s;
        break;
      }
    }
  }
  return `${arr.length}|${latest}`;
}

function mergeDocsById(primary = [], secondary = [], keyFn = (d) => d?.bookingId || d?.earningId || d?.id) {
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

export function clearCaptainEarningsCache(captainId = null) {
  if (captainId) {
    _summaryDatasetCache.delete(captainId);
  } else {
    _summaryDatasetCache.clear();
  }
}

export const earningsService = {
  /**
   * Fetch Stage C1 Captain earnings ledger strictly from persisted payments & earnings records.
   * Distinguishes actual confirmed earnings, manual Captain confirmations, pending settlements,
   * and isolated test transactions (never counted toward actual earnings).
   */
  async getCaptainEarningsLedger(captainId) {
    if (!captainId || !isFirebaseConfigured) {
      return toSummaryResponse(summarizeCaptainEarningsLedger([], captainId || ''));
    }

    const [paymentRecords, earningRecords] = await Promise.all([
      firestoreQueryDocs(
        COLLECTIONS.PAYMENTS,
        [{ field: 'captainId', op: '==', value: captainId }],
        { field: 'createdAt', dir: 'desc' },
        100
      ),
      firestoreQueryDocs(
        COLLECTIONS.EARNINGS,
        [{ field: 'driverId', op: '==', value: captainId }],
        { field: 'confirmedAt', dir: 'desc' },
        100
      )
    ]);

    // Merge confirmed earnings docs first so deduplication never double-counts 1:1 bookings
    const merged = [...earningRecords.map((e) => ({ ...e, paymentStatus: 'PAID' })), ...paymentRecords];
    return toSummaryResponse(summarizeCaptainEarningsLedger(merged, captainId));
  },

  /**
   * Real-time subscription to Captain payment & earnings updates.
   */
  subscribeCaptainEarnings(captainId, callback, onError = null) {
    if (!captainId || !isFirebaseConfigured) {
      callback?.(toSummaryResponse(summarizeCaptainEarningsLedger([], captainId || '')));
      return () => { };
    }

    let latestPayments = [];
    let latestEarnings = [];
    const emit = () => {
      const merged = [
        ...latestEarnings.map((e) => ({ ...e, paymentStatus: 'PAID' })),
        ...latestPayments
      ];
      callback?.(toSummaryResponse(summarizeCaptainEarningsLedger(merged, captainId)));
    };

    const unsubPayments = firestoreListenQuery(
      COLLECTIONS.PAYMENTS,
      [{ field: 'captainId', op: '==', value: captainId }],
      (docs) => {
        latestPayments = docs;
        emit();
      },
      onError,
      { field: 'createdAt', dir: 'desc' },
      100
    );

    const unsubEarnings = firestoreListenQuery(
      COLLECTIONS.EARNINGS,
      [{ field: 'driverId', op: '==', value: captainId }],
      (docs) => {
        latestEarnings = docs;
        emit();
      },
      onError,
      { field: 'confirmedAt', dir: 'desc' },
      100
    );

    return () => {
      unsubPayments?.();
      unsubEarnings?.();
    };
  },

  /**
   * Bounded real-time listener to latest canonical earnings/{bookingId} entries for instant updates.
   * Reuses composite index (driverId ASC, confirmedAt DESC); decoupled from full-history aggregation.
   */
  subscribeCaptainEarningsRecords(captainId, callback, onError = null, limitCount = LIVE_EARNINGS_LISTENER_LIMIT) {
    if (!captainId || !isFirebaseConfigured) {
      callback?.([]);
      return () => {};
    }
    return firestoreListenQuery(
      COLLECTIONS.EARNINGS,
      [{ field: 'driverId', op: '==', value: captainId }],
      callback,
      onError,
      { field: 'confirmedAt', dir: 'desc' },
      limitCount
    );
  },

  /**
   * Cursor-paginated recent earnings history reader (separated from summary aggregations).
   */
  async fetchEarningsHistoryPage(
    captainId,
    { startIso = null, endIso = null, pageSize = 15, cursor = null } = {}
  ) {
    if (!captainId || !isFirebaseConfigured) {
      return { docs: [], lastCursor: null, hasMore: false };
    }
    const conditions = [{ field: 'driverId', op: '==', value: captainId }];
    if (startIso) conditions.push({ field: 'confirmedAt', op: '>=', value: startIso });
    if (endIso) conditions.push({ field: 'confirmedAt', op: '<=', value: endIso });
    return firestoreQueryDocsPage(
      COLLECTIONS.EARNINGS,
      conditions,
      { field: 'confirmedAt', dir: 'desc' },
      pageSize,
      cursor
    );
  },

  /**
   * Complete summary dataset resolver combining:
   * - Server-side Firestore getAggregateFromServer (count + sum) over existing indexes
   * - On-demand cursor-paginated backfill ONLY when live bounded slices do not cover all records
   * - Session cache invalidated automatically when live listener signatures change
   * - Explicit completeness metadata so partial totals are never silently represented as complete
   */
  async fetchCaptainEarningsSummaryDataset(
    captainId,
    {
      liveEarnings = [],
      livePayments = [],
      liveRequests = [],
      liveRides = [],
      periodBounds = null,
      forceRefresh = false,
      pageSize = SUMMARY_PAGE_SIZE,
      maxPages = SUMMARY_MAX_PAGES
    } = {}
  ) {
    if (!captainId || !isFirebaseConfigured) {
      return {
        earningsDocs: liveEarnings,
        paymentDocs: livePayments,
        bookingDocs: liveRequests,
        rideDocs: liveRides,
        serverAggregates: null,
        completeness: {
          earningsComplete: false,
          bookingsComplete: false,
          paymentsComplete: false,
          ridesComplete: false
        }
      };
    }

    const earningsSig = buildSliceSignature(liveEarnings, ['confirmedAt', 'createdAt']);
    const paymentsSig = buildSliceSignature(livePayments, ['updatedAt', 'confirmedAt', 'createdAt']);
    const bookingsSig = buildSliceSignature(liveRequests, ['updatedAt', 'createdAt']);
    const ridesSig = buildSliceSignature(liveRides, ['updatedAt', 'createdAt']);

    const cached = _summaryDatasetCache.get(captainId) || {};

    // 1. Authoritative server-side aggregations (count + sum) using existing indexes
    let serverAggregates = {
      lifetimeTotalInPaise: null,
      lifetimeCount: null,
      periodTotalInPaise: null,
      periodCount: null,
      completedBookingsCount: null,
      paymentsCount: null
    };

    try {
      const periodStartIso = periodBounds?.startIso || null;
      const periodEndIso = periodBounds?.endIso || null;
      const aggCalls = [
        firestoreAggregateQuery(
          COLLECTIONS.EARNINGS,
          [{ field: 'driverId', op: '==', value: captainId }],
          { includeCount: true, sumFields: ['amountInPaise'] }
        ),
        firestoreAggregateQuery(
          COLLECTIONS.RIDE_REQUESTS,
          [
            { field: 'driverId', op: '==', value: captainId },
            { field: 'status', op: '==', value: 'COMPLETED' }
          ],
          { includeCount: true, sumFields: [] }
        ),
        firestoreAggregateQuery(
          COLLECTIONS.PAYMENTS,
          [{ field: 'captainId', op: '==', value: captainId }],
          { includeCount: true, sumFields: [] }
        )
      ];
      if (periodStartIso && periodEndIso) {
        aggCalls.push(
          firestoreAggregateQuery(
            COLLECTIONS.EARNINGS,
            [
              { field: 'driverId', op: '==', value: captainId },
              { field: 'confirmedAt', op: '>=', value: periodStartIso },
              { field: 'confirmedAt', op: '<=', value: periodEndIso }
            ],
            { includeCount: true, sumFields: ['amountInPaise'] }
          )
        );
      }
      const [lifeAgg, compReqAgg, payAgg, perAgg] = await Promise.all(aggCalls);
      serverAggregates = {
        lifetimeTotalInPaise: lifeAgg?.sums?.amountInPaise ?? null,
        lifetimeCount: lifeAgg?.count ?? null,
        completedBookingsCount: compReqAgg?.count ?? null,
        paymentsCount: payAgg?.count ?? null,
        periodTotalInPaise: perAgg ? (perAgg.sums?.amountInPaise ?? 0) : null,
        periodCount: perAgg ? (perAgg.count ?? 0) : null
      };
    } catch {
      // Fallback safely: missing server aggregates keep completeness flags accurate below
    }

    // 2. Earnings backfill only if live window does not already hold every record
    const serverEarningsCount = serverAggregates.lifetimeCount;
    const liveCoversAllEarnings =
      liveEarnings.length < LIVE_EARNINGS_LISTENER_LIMIT &&
      (serverEarningsCount === null || serverEarningsCount <= liveEarnings.length);

    let earningsScan;
    if (liveCoversAllEarnings) {
      earningsScan = { docs: liveEarnings, isComplete: true, pagesRead: 0 };
    } else if (!forceRefresh && cached.earningsSig === earningsSig && cached.earningsScan) {
      earningsScan = cached.earningsScan;
    } else {
      try {
        const scanned = await firestoreScanCursorBounded(
          COLLECTIONS.EARNINGS,
          [{ field: 'driverId', op: '==', value: captainId }],
          { field: 'confirmedAt', dir: 'desc' },
          { pageSize, maxPages }
        );
        earningsScan = {
          docs: mergeDocsById(liveEarnings, scanned.docs, (d) => d?.bookingId || d?.earningId || d?.id),
          isComplete: scanned.isComplete,
          pagesRead: scanned.pagesRead
        };
      } catch {
        earningsScan = { docs: liveEarnings, isComplete: false, pagesRead: 0 };
      }
    }

    // 3. Completed bookings backfill ONLY on status == 'COMPLETED' (uses driverId+status+createdAt index)
    const liveCompletedRequests = liveRequests.filter((r) => r?.status === 'COMPLETED');
    const serverCompletedCount = serverAggregates.completedBookingsCount;
    const liveCoversAllCompleted =
      liveRequests.length < 50 &&
      (serverCompletedCount === null || serverCompletedCount <= liveCompletedRequests.length);

    let bookingsScan;
    if (liveCoversAllCompleted) {
      bookingsScan = { docs: liveRequests, isComplete: true, pagesRead: 0 };
    } else if (!forceRefresh && cached.bookingsSig === bookingsSig && cached.bookingsScan) {
      bookingsScan = cached.bookingsScan;
    } else {
      try {
        const scanned = await firestoreScanCursorBounded(
          COLLECTIONS.RIDE_REQUESTS,
          [
            { field: 'driverId', op: '==', value: captainId },
            { field: 'status', op: '==', value: 'COMPLETED' }
          ],
          { field: 'createdAt', dir: 'desc' },
          { pageSize, maxPages }
        );
        bookingsScan = {
          docs: mergeDocsById(liveRequests, scanned.docs, (d) => d?.id || d?.bookingId),
          isComplete: scanned.isComplete,
          pagesRead: scanned.pagesRead
        };
      } catch {
        bookingsScan = { docs: liveRequests, isComplete: false, pagesRead: 0 };
      }
    }

    // 4. Payments backfill if Captain payments exceed bounded live window (50)
    const serverPaymentsCount = serverAggregates.paymentsCount;
    const liveCoversAllPayments =
      livePayments.length < 50 &&
      (serverPaymentsCount === null || serverPaymentsCount <= livePayments.length);

    let paymentsScan;
    if (liveCoversAllPayments) {
      paymentsScan = { docs: livePayments, isComplete: true, pagesRead: 0 };
    } else if (!forceRefresh && cached.paymentsSig === paymentsSig && cached.paymentsScan) {
      paymentsScan = cached.paymentsScan;
    } else {
      try {
        const scanned = await firestoreScanCursorBounded(
          COLLECTIONS.PAYMENTS,
          [{ field: 'captainId', op: '==', value: captainId }],
          { field: 'createdAt', dir: 'desc' },
          { pageSize, maxPages }
        );
        paymentsScan = {
          docs: mergeDocsById(livePayments, scanned.docs, (d) => d?.bookingId || d?.paymentId || d?.id),
          isComplete: scanned.isComplete,
          pagesRead: scanned.pagesRead
        };
      } catch {
        paymentsScan = { docs: livePayments, isComplete: false, pagesRead: 0 };
      }
    }

    // 5. Rides backfill if Captain rides exceed bounded live window (50)
    const liveCoversAllRides = liveRides.length < 50;
    let ridesScan;
    if (liveCoversAllRides) {
      ridesScan = { docs: liveRides, isComplete: true, pagesRead: 0 };
    } else if (!forceRefresh && cached.ridesSig === ridesSig && cached.ridesScan) {
      ridesScan = cached.ridesScan;
    } else {
      try {
        const scanned = await firestoreScanCursorBounded(
          COLLECTIONS.RIDES,
          [{ field: 'driverId', op: '==', value: captainId }],
          { field: 'createdAt', dir: 'desc' },
          { pageSize, maxPages }
        );
        ridesScan = {
          docs: mergeDocsById(liveRides, scanned.docs, (d) => d?.id),
          isComplete: scanned.isComplete,
          pagesRead: scanned.pagesRead
        };
      } catch {
        ridesScan = { docs: liveRides, isComplete: false, pagesRead: 0 };
      }
    }

    _summaryDatasetCache.set(captainId, {
      earningsSig,
      paymentsSig,
      bookingsSig,
      ridesSig,
      earningsScan,
      bookingsScan,
      paymentsScan,
      ridesScan,
      updatedAtMs: Date.now()
    });

    return {
      earningsDocs: earningsScan.docs,
      paymentDocs: paymentsScan.docs,
      bookingDocs: bookingsScan.docs,
      rideDocs: ridesScan.docs,
      serverAggregates,
      completeness: {
        earningsComplete: Boolean(earningsScan.isComplete),
        bookingsComplete: Boolean(bookingsScan.isComplete),
        paymentsComplete: Boolean(paymentsScan.isComplete),
        ridesComplete: Boolean(ridesScan.isComplete)
      }
    };
  },

  /**
   * Bounded date-range query against canonical earnings/{bookingId} ledger.
   * Reuses composite index (driverId ASC, confirmedAt DESC) for [startIso, endIso].
   */
  async queryCaptainEarningsByDateRange(captainId, { startIso, endIso, limitCount = 250, maxPages = 20 } = {}) {
    if (!captainId || !isFirebaseConfigured || !startIso || !endIso) {
      return { docs: [], hasMore: false, isComplete: true };
    }
    const scanned = await firestoreScanCursorBounded(
      COLLECTIONS.EARNINGS,
      [
        { field: 'driverId', op: '==', value: captainId },
        { field: 'confirmedAt', op: '>=', value: startIso },
        { field: 'confirmedAt', op: '<=', value: endIso }
      ],
      { field: 'confirmedAt', dir: 'desc' },
      { pageSize: limitCount, maxPages }
    );
    return {
      docs: scanned.docs,
      hasMore: !scanned.isComplete,
      isComplete: scanned.isComplete
    };
  },

  /**
   * Legacy compatibility helper now backed by real Firestore records (zero fake hardcoded numbers).
   */
  async getDriverEarnings(driverId, period = 'weekly') {
    const ledger = await this.getCaptainEarningsLedger(driverId);
    return {
      period,
      ...ledger
    };
  }
};

export default earningsService;
