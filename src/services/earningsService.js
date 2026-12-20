import { isFirebaseConfigured } from '../firebase/config';
import {
  COLLECTIONS,
  firestoreListenQuery,
  firestoreQueryDocs
} from '../firebase/firestore';
import { summarizeCaptainEarningsLedger } from './paymentRules';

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
