import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  IndianRupee,
  Lock,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Users,
  WifiOff
} from 'lucide-react';
import {
  computeCaptainEarningsDashboard,
  earningsService,
  formatIstDateTime,
  getIstDateKey,
  getIstPeriodBounds,
  getVerificationMeta,
  isEligibleConfirmedEarning
} from '../../services/earningsService';
import {
  STAGE_C1_PAYMENT_METHODS,
  formatInrFromPaise,
  rupeesToPaise
} from '../../services/paymentService';
import { firestoreAggregateQuery, COLLECTIONS } from '../../firebase/firestore';
import { CaptainPaymentConfirmationList } from './CaptainPaymentConfirmationList';
import { TransactionHistoryPanel } from '../common/TransactionHistoryPanel';
import { buildUnifiedTransactions } from '../../services/transactionRules';

const PERIOD_TABS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'custom', label: 'Custom' }
];

export const CaptainEarningsDashboard = ({
  user,
  isApprovedCaptain = false,
  driverRides = [],
  driverRequests = [],
  driverEarningsRecords = [],
  driverPayments = [],
  driverEarningsDataset = null,
  driverSummarySyncing = false,
  onRefreshSummary,
  driverEarningsLoading = false,
  driverEarningsError = '',
  driverPaymentsError = '',
  onGoToVerification,
  onOpenTransactionDetails
}) => {
  const todayIstKey = useMemo(() => getIstDateKey(new Date()), []);
  const [period, setPeriod] = useState('today');
  const [customStartDate, setCustomStartDate] = useState(todayIstKey);
  const [customEndDate, setCustomEndDate] = useState(todayIstKey);
  const [customDocs, setCustomDocs] = useState([]);
  const [customScanComplete, setCustomScanComplete] = useState(true);
  const [customServerAgg, setCustomServerAgg] = useState(null);
  const [customLoading, setCustomLoading] = useState(false);
  const [customError, setCustomError] = useState('');
  const [selectedBarKey, setSelectedBarKey] = useState(null);

  // Separated cursor-paginated Recent Confirmed Earnings history state
  const [historyDocs, setHistoryDocs] = useState([]);
  const [historyCursor, setHistoryCursor] = useState(null);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const [historyError, setHistoryError] = useState('');

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' ? navigator.onLine : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const activePeriodBounds = useMemo(() => {
    try {
      return getIstPeriodBounds(period, { customStartDate, customEndDate });
    } catch {
      return getIstPeriodBounds('today');
    }
  }, [period, customStartDate, customEndDate]);

  const fetchCustomRange = useCallback(
    async (startDate, endDate) => {
      if (!user?.uid || !isApprovedCaptain) return;
      setCustomError('');
      setCustomLoading(true);
      try {
        const bounds = earningsService.istDateRangeToUtcIso(startDate, endDate);
        const [res, agg] = await Promise.all([
          earningsService.queryCaptainEarningsByDateRange(user.uid, {
            startIso: bounds.startIso,
            endIso: bounds.endIso
          }),
          firestoreAggregateQuery(
            COLLECTIONS.EARNINGS,
            [
              { field: 'driverId', op: '==', value: user.uid },
              { field: 'confirmedAt', op: '>=', value: bounds.startIso },
              { field: 'confirmedAt', op: '<=', value: bounds.endIso }
            ],
            { includeCount: true, sumFields: ['amountInPaise'] }
          ).catch(() => null)
        ]);
        setCustomDocs(res.docs || []);
        setCustomScanComplete(Boolean(res.isComplete));
        setCustomServerAgg(
          agg
            ? {
                periodTotalInPaise: agg.sums?.amountInPaise ?? 0,
                periodCount: agg.count ?? 0
              }
            : null
        );
      } catch (err) {
        setCustomError(err?.message || 'Unable to fetch earnings for selected dates.');
        setCustomScanComplete(false);
      } finally {
        setCustomLoading(false);
      }
    },
    [user?.uid, isApprovedCaptain]
  );

  useEffect(() => {
    if (period === 'custom' && isApprovedCaptain && user?.uid) {
      fetchCustomRange(customStartDate, customEndDate);
    }
  }, [period, customStartDate, customEndDate, isApprovedCaptain, user?.uid, fetchCustomRange]);

  // Separated cursor-paginated history loader (15 rows per page)
  const loadHistoryFirstPage = useCallback(async () => {
    if (!user?.uid || !isApprovedCaptain) {
      setHistoryDocs([]);
      setHistoryCursor(null);
      setHistoryHasMore(false);
      return;
    }
    setHistoryError('');
    setHistoryLoading(true);
    try {
      const page = await earningsService.fetchEarningsHistoryPage(user.uid, {
        startIso: activePeriodBounds.startIso,
        endIso: activePeriodBounds.endIso,
        pageSize: 15,
        cursor: null
      });
      setHistoryDocs(page.docs || []);
      setHistoryCursor(page.lastCursor || null);
      setHistoryHasMore(Boolean(page.hasMore));
    } catch (err) {
      setHistoryError(err?.message || 'Unable to load recent earnings page.');
    } finally {
      setHistoryLoading(false);
    }
  }, [user?.uid, isApprovedCaptain, activePeriodBounds.startIso, activePeriodBounds.endIso]);

  const loadHistoryNextPage = useCallback(async () => {
    if (!user?.uid || !isApprovedCaptain || !historyCursor || historyLoadingMore) return;
    setHistoryLoadingMore(true);
    try {
      const page = await earningsService.fetchEarningsHistoryPage(user.uid, {
        startIso: activePeriodBounds.startIso,
        endIso: activePeriodBounds.endIso,
        pageSize: 15,
        cursor: historyCursor
      });
      setHistoryDocs((prev) => {
        const seen = new Set(prev.map((d) => d?.bookingId || d?.earningId || d?.id));
        const merged = [...prev];
        for (const item of page.docs || []) {
          const k = item?.bookingId || item?.earningId || item?.id;
          if (k && !seen.has(k)) {
            seen.add(k);
            merged.push(item);
          }
        }
        return merged;
      });
      setHistoryCursor(page.lastCursor || null);
      setHistoryHasMore(Boolean(page.hasMore));
    } catch (err) {
      setHistoryError(err?.message || 'Unable to load older earnings entries.');
    } finally {
      setHistoryLoadingMore(false);
    }
  }, [user?.uid, isApprovedCaptain, historyCursor, historyLoadingMore, activePeriodBounds.startIso, activePeriodBounds.endIso]);

  useEffect(() => {
    setSelectedBarKey(null);
    loadHistoryFirstPage();
  }, [loadHistoryFirstPage]);

  const summaryEarningsDocs = useMemo(() => {
    const base = driverEarningsDataset?.earningsDocs || driverEarningsRecords;
    if (period !== 'custom' || customDocs.length === 0) return base;
    return [...base, ...customDocs];
  }, [driverEarningsDataset?.earningsDocs, driverEarningsRecords, period, customDocs]);

  const summaryBookingDocs = driverEarningsDataset?.bookingDocs || driverRequests;
  const summaryPaymentDocs = driverEarningsDataset?.paymentDocs || driverPayments;
  const summaryRideDocs = driverEarningsDataset?.rideDocs || driverRides;

  const summaryServerAgg = useMemo(() => {
    const base = driverEarningsDataset?.serverAggregates || {};
    if (period === 'custom' && customServerAgg) {
      return { ...base, ...customServerAgg };
    }
    return driverEarningsDataset?.serverAggregates || null;
  }, [driverEarningsDataset?.serverAggregates, period, customServerAgg]);

  const summaryCompleteness = useMemo(() => {
    const base = driverEarningsDataset?.completeness || {
      earningsComplete: false,
      bookingsComplete: false,
      paymentsComplete: false,
      ridesComplete: false
    };
    if (period === 'custom') {
      return {
        ...base,
        earningsComplete: Boolean(base.earningsComplete && customScanComplete)
      };
    }
    return base;
  }, [driverEarningsDataset?.completeness, period, customScanComplete]);

  const dashboard = useMemo(
    () =>
      computeCaptainEarningsDashboard({
        captainId: user?.uid || '',
        earningsDocs: isApprovedCaptain ? summaryEarningsDocs : [],
        paymentDocs: isApprovedCaptain ? summaryPaymentDocs : [],
        bookingDocs: isApprovedCaptain ? summaryBookingDocs : [],
        rideDocs: isApprovedCaptain ? summaryRideDocs : [],
        serverAggregates: isApprovedCaptain ? summaryServerAgg : null,
        completeness: isApprovedCaptain
          ? summaryCompleteness
          : { earningsComplete: true, bookingsComplete: true, paymentsComplete: true, ridesComplete: true },
        period,
        customStartDate,
        customEndDate
      }),
    [
      user?.uid,
      isApprovedCaptain,
      summaryEarningsDocs,
      summaryPaymentDocs,
      summaryBookingDocs,
      summaryRideDocs,
      summaryServerAgg,
      summaryCompleteness,
      period,
      customStartDate,
      customEndDate
    ]
  );

  // Build paginated recent history entries decoupled from Summary totals/charts
  const paginatedHistoryEntries = useMemo(() => {
    if (!isApprovedCaptain) return [];
    const bookingMap = new Map();
    for (const b of summaryBookingDocs) {
      const id = b?.id || b?.bookingId;
      if (id) bookingMap.set(id, b);
    }
    const rideMap = new Map();
    for (const r of summaryRideDocs) {
      if (r?.id) rideMap.set(r.id, r);
    }

    // Merge fresh live records matching active bounds at top, followed by cursor-paginated docs
    const liveMatching = (driverEarningsRecords || []).filter((doc) => {
      const ts = Date.parse(doc?.confirmedAt || doc?.createdAt || '');
      return Number.isFinite(ts) && ts >= activePeriodBounds.startMs && ts <= activePeriodBounds.endMs;
    });
    const seen = new Set();
    const out = [];
    for (const list of [liveMatching, historyDocs]) {
      for (const doc of list) {
        const bookingId = doc?.bookingId || doc?.earningId || doc?.id;
        if (!bookingId || seen.has(bookingId)) continue;
        if (!isEligibleConfirmedEarning(doc, user?.uid || '')) continue;
        seen.add(bookingId);

        const amountInPaise = Number.isInteger(doc.amountInPaise)
          ? doc.amountInPaise
          : rupeesToPaise(doc.amount || 0);
        const confirmedMs = Date.parse(doc.confirmedAt || doc.createdAt);
        const booking = bookingMap.get(bookingId) || null;
        const ride = rideMap.get(doc.rideId || booking?.rideId || '') || null;
        const pickup = booking?.from || booking?.pickupPoint || doc.from || ride?.from || 'Passenger Pickup';
        const destination = booking?.destination || doc.destination || ride?.to || 'Passenger Drop';

        out.push({
          bookingId,
          shortRef: `#${String(bookingId).slice(-6).toUpperCase()}`,
          pickup,
          destination,
          confirmedMs,
          formattedDateTime: formatIstDateTime(confirmedMs),
          paymentMethod: doc.paymentMethod,
          formattedAmount: formatInrFromPaise(amountInPaise),
          verificationMeta: getVerificationMeta(doc.verificationType)
        });
      }
    }
    out.sort((a, b) => b.confirmedMs - a.confirmedMs);
    return out;
  }, [
    isApprovedCaptain,
    summaryBookingDocs,
    summaryRideDocs,
    driverEarningsRecords,
    historyDocs,
    activePeriodBounds.startMs,
    activePeriodBounds.endMs,
    user?.uid
  ]);

  const chartSeries = dashboard.chartSeries || [];
  const maxChartPaise = useMemo(
    () => Math.max(100, ...chartSeries.map((b) => b.amountInPaise || 0)),
    [chartSeries]
  );
  const activeBar = useMemo(() => {
    if (!selectedBarKey) return null;
    return chartSeries.find((b) => b.key === selectedBarKey) || null;
  }, [chartSeries, selectedBarKey]);

  const methodTotalPaise = dashboard.cashConfirmedInPaise + dashboard.directUpiConfirmedInPaise;
  const cashPct = methodTotalPaise > 0 ? Math.round((dashboard.cashConfirmedInPaise / methodTotalPaise) * 100) : 0;
  const upiPct = methodTotalPaise > 0 ? 100 - cashPct : 0;

  const combinedSyncError = customError || historyError || dashboard.rangeError || driverEarningsError || driverPaymentsError;

  const captainTxData = useMemo(() => {
    if (!isApprovedCaptain || !user?.uid) {
      return { transactions: [], summary: null };
    }
    return buildUnifiedTransactions({
      viewerRole: 'driver',
      viewerUid: user.uid,
      paymentDocs: summaryPaymentDocs,
      bookingDocs: summaryBookingDocs,
      earningDocs: summaryEarningsDocs,
      rideDocs: summaryRideDocs,
      completeness: summaryCompleteness,
      serverAggregates: summaryServerAgg
    });
  }, [
    isApprovedCaptain,
    user?.uid,
    summaryPaymentDocs,
    summaryBookingDocs,
    summaryEarningsDocs,
    summaryRideDocs,
    summaryCompleteness,
    summaryServerAgg
  ]);

  return (
    <div
      style={{
        padding: '0 16px',
        paddingBottom: 'calc(18px + env(safe-area-inset-bottom, 0px))',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        minWidth: 0
      }}
    >
      {/* Offline Banner */}
      {!isOnline && (
        <div
          role="status"
          style={{
            background: 'var(--rm-warning-bg, #FEF4DE)',
            border: '1.5px solid #F6D58E',
            color: '#92400E',
            borderRadius: 14,
            padding: '10px 12px',
            fontSize: '0.76rem',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <WifiOff size={15} style={{ flexShrink: 0 }} />
          <span>You are offline. Showing last synced earnings ledger; totals will refresh automatically once connected.</span>
        </div>
      )}

      {/* Pending Verification Gate Banner */}
      {!isApprovedCaptain && (
        <div
          role="alert"
          style={{
            background: 'var(--rm-warning-bg, #FEF4DE)',
            border: '1.5px solid #F6D58E',
            color: '#92400E',
            borderRadius: 16,
            padding: '12px 14px',
            fontSize: '0.78rem',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <Lock size={15} style={{ flexShrink: 0 }} />
            <span>Captain earnings and payment confirmations unlock after authorized verification is completed.</span>
          </span>
          <button
            type="button"
            onClick={onGoToVerification}
            style={{
              flexShrink: 0,
              background: '#235347',
              color: '#DAF1DE',
              border: 'none',
              borderRadius: 8,
              padding: '6px 10px',
              fontSize: '0.72rem',
              fontWeight: '800',
              cursor: 'pointer'
            }}
          >
            Status
          </button>
        </div>
      )}

      {/* Sync / Range Error Banner */}
      {combinedSyncError && (
        <div
          role="alert"
          style={{
            background: 'var(--rm-danger-bg, #FDECEC)',
            border: '1.5px solid var(--rm-danger-border, #F5B7B5)',
            color: 'var(--rm-danger, #C83E3B)',
            borderRadius: 14,
            padding: '10px 12px',
            fontSize: '0.76rem',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span style={{ overflowWrap: 'anywhere' }}>{combinedSyncError}</span>
          </span>
          {period === 'custom' && isApprovedCaptain && (
            <button
              type="button"
              onClick={() => fetchCustomRange(customStartDate, customEndDate, customLimit)}
              style={{
                flexShrink: 0,
                background: 'var(--rm-primary, #235347)',
                color: '#DAF1DE',
                border: 'none',
                borderRadius: 8,
                padding: '5px 10px',
                fontSize: '0.7rem',
                fontWeight: '800',
                cursor: 'pointer'
              }}
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Period Filter Tabs: Today | This Week | This Month | Custom */}
      <div
        role="tablist"
        aria-label="Earnings period filter"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: 6
        }}
      >
        {PERIOD_TABS.map((tab) => {
          const isActive = period === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setPeriod(tab.id)}
              className={`rm-chip ${isActive ? 'active' : ''}`}
              style={{
                justifyContent: 'center',
                padding: '8px 4px',
                fontSize: '0.74rem',
                fontWeight: '800',
                borderRadius: 12,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Custom Date Range Pickers (Asia/Kolkata) */}
      {period === 'custom' && (
        <div
          className="rm-card"
          style={{
            padding: '12px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--rm-text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Calendar size={14} color="var(--rm-primary, #235347)" />
              Custom Date Range (IST)
            </span>
            {customLoading && (
              <span style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--rm-text-muted)' }}>
                Loading…
              </span>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
              <span style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--rm-text-muted)' }}>From</span>
              <input
                type="date"
                aria-label="Custom start date"
                value={customStartDate}
                max={todayIstKey}
                onChange={(e) => setCustomStartDate(e.target.value || todayIstKey)}
                style={{
                  width: '100%',
                  padding: '7px 8px',
                  borderRadius: 10,
                  border: '1px solid var(--rm-border)',
                  background: 'var(--rm-surface)',
                  color: 'var(--rm-text-primary)',
                  fontSize: '0.76rem',
                  fontWeight: '700'
                }}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
              <span style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--rm-text-muted)' }}>To</span>
              <input
                type="date"
                aria-label="Custom end date"
                value={customEndDate}
                max={todayIstKey}
                onChange={(e) => setCustomEndDate(e.target.value || todayIstKey)}
                style={{
                  width: '100%',
                  padding: '7px 8px',
                  borderRadius: 10,
                  border: '1px solid var(--rm-border)',
                  background: 'var(--rm-surface)',
                  color: 'var(--rm-text-primary)',
                  fontSize: '0.76rem',
                  fontWeight: '700'
                }}
              />
            </label>
          </div>
        </div>
      )}

      {/* Hero Total Confirmed Earnings Card */}
      <div
        style={{
          borderRadius: 20,
          padding: '18px 18px 16px',
          background: 'linear-gradient(135deg, #0B2B26 0%, #163832 55%, #235347 100%)',
          color: '#DAF1DE',
          boxShadow: 'var(--rm-shadow-md)',
          border: '1px solid rgba(142, 182, 155, 0.32)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <span style={{ fontSize: '0.72rem', fontWeight: '800', letterSpacing: '0.05em', textTransform: 'uppercase', color: '#8EB69B' }}>
            Total Confirmed Earnings
          </span>
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: '800',
              background: 'rgba(218, 241, 222, 0.14)',
              color: '#DAF1DE',
              padding: '3px 9px',
              borderRadius: 999,
              border: '1px solid rgba(142, 182, 155, 0.35)'
            }}
          >
            {dashboard.activeBounds.label}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ fontSize: '2.2rem', fontWeight: '900', color: '#FFFFFF', lineHeight: 1.08 }}>
            {driverEarningsLoading || (driverSummarySyncing && !driverEarningsDataset)
              ? '…'
              : formatInrFromPaise(dashboard.totalConfirmedInPaise)}
          </div>
          <div style={{ fontSize: '0.82rem', fontWeight: '800', color: '#DAF1DE' }}>
            Selected period: {formatInrFromPaise(dashboard.periodConfirmedInPaise)}
          </div>
        </div>

        {isApprovedCaptain && dashboard.isPartialSummary && !driverSummarySyncing && (
          <div
            role="status"
            style={{
              marginTop: 8,
              padding: '6px 10px',
              borderRadius: 10,
              background: 'rgba(245, 158, 11, 0.2)',
              border: '1px solid rgba(251, 191, 36, 0.45)',
              color: '#FDE68A',
              fontSize: '0.68rem',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8
            }}
          >
            <span>{dashboard.partialNotice}</span>
            {onRefreshSummary && (
              <button
                type="button"
                onClick={() => onRefreshSummary(true)}
                style={{
                  background: '#FDE68A',
                  color: '#78350F',
                  border: 'none',
                  borderRadius: 6,
                  padding: '3px 7px',
                  fontSize: '0.66rem',
                  fontWeight: '800',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* Manual vs Gateway Verification Distinction */}
        <div
          style={{
            marginTop: 12,
            paddingTop: 10,
            borderTop: '1px solid rgba(142, 182, 155, 0.22)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            alignItems: 'center',
            justifyContent: 'space-between'
          }}
        >
          <span style={{ fontSize: '0.7rem', color: '#B7DAC1', fontWeight: '600', lineHeight: 1.35 }}>
            Manual Captain confirm: <strong style={{ color: '#FFFFFF' }}>{formatInrFromPaise(dashboard.manuallyConfirmedInPaise)}</strong>
            {' '}• Not independently bank-verified
          </span>
          {dashboard.gatewayVerifiedInPaise > 0 && (
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: '800',
                background: 'rgba(16, 185, 129, 0.22)',
                color: '#A7F3D0',
                padding: '2px 8px',
                borderRadius: 999
              }}
            >
              Gateway Verified: {formatInrFromPaise(dashboard.gatewayVerifiedInPaise)}
            </span>
          )}
        </div>
      </div>

      {/* 4 Summary Cards: Today | This Week | This Month | Pending Payment */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div className="rm-card" style={{ padding: '13px 14px', minWidth: 0 }}>
          <div style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--rm-text-muted)' }}>Today (IST)</div>
          <div style={{ fontSize: '1.35rem', fontWeight: '900', color: 'var(--rm-text-primary)', marginTop: 2 }}>
            {formatInrFromPaise(dashboard.todayConfirmedInPaise)}
          </div>
          <div style={{ fontSize: '0.66rem', color: 'var(--rm-success, #1B7A4E)', fontWeight: '700', marginTop: 2 }}>
            Confirmed ledger
          </div>
        </div>

        <div className="rm-card" style={{ padding: '13px 14px', minWidth: 0 }}>
          <div style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--rm-text-muted)' }}>This Week</div>
          <div style={{ fontSize: '1.35rem', fontWeight: '900', color: 'var(--rm-text-primary)', marginTop: 2 }}>
            {formatInrFromPaise(dashboard.weeklyConfirmedInPaise)}
          </div>
          <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)', fontWeight: '600', marginTop: 2 }}>
            Mon–Sun IST
          </div>
        </div>

        <div className="rm-card" style={{ padding: '13px 14px', minWidth: 0 }}>
          <div style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--rm-text-muted)' }}>This Month</div>
          <div style={{ fontSize: '1.35rem', fontWeight: '900', color: 'var(--rm-text-primary)', marginTop: 2 }}>
            {formatInrFromPaise(dashboard.monthlyConfirmedInPaise)}
          </div>
          <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)', fontWeight: '600', marginTop: 2 }}>
            Calendar month IST
          </div>
        </div>

        <div
          className="rm-card"
          style={{
            padding: '13px 14px',
            minWidth: 0,
            borderColor: dashboard.pendingPaymentInPaise > 0 ? '#F59E0B' : 'var(--rm-border)'
          }}
        >
          <div style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--rm-text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
            <Clock size={12} /> Pending Payment
          </div>
          <div
            style={{
              fontSize: '1.35rem',
              fontWeight: '900',
              color: dashboard.pendingPaymentInPaise > 0 ? '#D97706' : 'var(--rm-text-primary)',
              marginTop: 2
            }}
          >
            {formatInrFromPaise(dashboard.pendingPaymentInPaise)}
          </div>
          <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)', fontWeight: '600', marginTop: 2 }}>
            {dashboard.pendingBookingsCount} unpaid completed {dashboard.pendingBookingsCount === 1 ? 'booking' : 'bookings'}
          </div>
        </div>
      </div>

      {/* Payment Method Breakdown + Ride vs Booking Counts */}
      <div className="rm-card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div
            style={{
              background: 'var(--rm-surface-tint, #EDF8EF)',
              border: '1px solid var(--rm-border-subtle)',
              borderRadius: 12,
              padding: '10px 12px',
              minWidth: 0
            }}
          >
            <div style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--rm-text-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
              <Banknote size={13} color="var(--rm-success, #1B7A4E)" />
              <span>Cash Earnings</span>
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: '900', color: 'var(--rm-text-primary)', marginTop: 3 }}>
              {formatInrFromPaise(dashboard.cashConfirmedInPaise)}
            </div>
          </div>

          <div
            style={{
              background: 'var(--rm-surface-tint, #EDF8EF)',
              border: '1px solid var(--rm-border-subtle)',
              borderRadius: 12,
              padding: '10px 12px',
              minWidth: 0
            }}
          >
            <div style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--rm-text-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
              <Smartphone size={13} color="var(--rm-primary, #235347)" />
              <span>Direct UPI Earnings</span>
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: '900', color: 'var(--rm-text-primary)', marginTop: 3 }}>
              {formatInrFromPaise(dashboard.directUpiConfirmedInPaise)}
            </div>
          </div>
        </div>

        {/* Proportion Progress Bar */}
        {methodTotalPaise > 0 && (
          <div>
            <div style={{ height: 7, borderRadius: 999, overflow: 'hidden', background: 'var(--rm-border-subtle)', display: 'flex' }}>
              <div style={{ width: `${cashPct}%`, background: '#1B7A4E', transition: 'width 0.25s ease' }} />
              <div style={{ width: `${upiPct}%`, background: '#8EB69B', transition: 'width 0.25s ease' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: '0.66rem', fontWeight: '700', color: 'var(--rm-text-muted)' }}>
              <span>Cash {cashPct}%</span>
              <span>Direct UPI {upiPct}%</span>
            </div>
          </div>
        )}

        {/* Distinct Completed Bookings vs Unique Completed Rides */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 10,
            paddingTop: 10,
            borderTop: '1px solid var(--rm-border-subtle)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <Users size={16} color="var(--rm-primary, #235347)" style={{ flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '1.05rem', fontWeight: '900', color: 'var(--rm-text-primary)', lineHeight: 1.1 }}>
                {dashboard.completedBookingsCount}
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)', fontWeight: '600' }}>
                Completed Bookings
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <Car size={16} color="var(--rm-success, #1B7A4E)" style={{ flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '1.05rem', fontWeight: '900', color: 'var(--rm-text-primary)', lineHeight: 1.1 }}>
                {dashboard.uniqueCompletedRidesCount}
              </div>
              <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)', fontWeight: '600' }}>
                Unique Completed Rides
              </div>
            </div>
          </div>
        </div>

        {(dashboard.excludedTestCount > 0 || dashboard.excludedFailedOrCancelledCount > 0) && (
          <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)', fontWeight: '600' }}>
            Excluded from confirmed totals: {dashboard.excludedTestCount} test/simulated &amp; {dashboard.excludedFailedOrCancelledCount} failed/cancelled payment attempts.
          </div>
        )}
      </div>

      {/* Responsive Earnings Chart (Hourly for Today / Daily for Week, Month & Custom) */}
      <div className="rm-card" style={{ padding: '16px', minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: '0.86rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
              {period === 'today' ? 'Hourly Earnings (Today IST)' : 'Daily Earnings (IST)'}
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--rm-text-muted)', fontWeight: '600' }}>
              {activeBar
                ? `${activeBar.fullLabel}: ${formatInrFromPaise(activeBar.amountInPaise)} (${activeBar.count} ${activeBar.count === 1 ? 'booking' : 'bookings'})`
                : 'Tap any bar to inspect period breakdown'}
            </div>
          </div>
          <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--rm-success, #1B7A4E)' }}>
            {formatInrFromPaise(dashboard.periodConfirmedInPaise)}
          </span>
        </div>

        <div
          style={{
            overflowX: chartSeries.length > 14 ? 'auto' : 'hidden',
            paddingBottom: 4
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: chartSeries.length > 14 ? 4 : 6,
              height: 122,
              minWidth: chartSeries.length > 16 ? chartSeries.length * 20 : '100%',
              padding: '8px 2px 6px',
              borderBottom: '1px solid var(--rm-border)'
            }}
          >
            {chartSeries.map((bar) => {
              const hasValue = bar.amountInPaise > 0;
              const pct = hasValue ? Math.max(10, Math.round((bar.amountInPaise / maxChartPaise) * 100)) : 4;
              const isSelected = selectedBarKey === bar.key;
              return (
                <button
                  key={bar.key}
                  type="button"
                  onClick={() => setSelectedBarKey((prev) => (prev === bar.key ? null : bar.key))}
                  aria-label={`${bar.fullLabel} ${formatInrFromPaise(bar.amountInPaise)}`}
                  style={{
                    flex: 1,
                    minWidth: chartSeries.length > 16 ? 14 : 0,
                    height: '100%',
                    padding: 0,
                    background: 'transparent',
                    border: 'none',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                    gap: 5,
                    cursor: 'pointer'
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      maxWidth: chartSeries.length <= 7 ? 24 : 12,
                      height: `${pct}%`,
                      borderRadius: 6,
                      background: hasValue
                        ? isSelected
                          ? '#0B2B26'
                          : 'linear-gradient(180deg, #235347 0%, #1B7A4E 100%)'
                        : 'var(--rm-border-subtle)',
                      border: isSelected ? '1.5px solid #8EB69B' : 'none',
                      transition: 'height 0.2s ease, background 0.15s ease'
                    }}
                  />
                  <span
                    style={{
                      fontSize: '0.6rem',
                      fontWeight: isSelected ? '800' : '600',
                      color: isSelected ? 'var(--rm-text-primary)' : 'var(--rm-text-muted)',
                      height: 12,
                      lineHeight: '12px'
                    }}
                  >
                    {bar.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Pending Payment Actions (Reuses Stage C2 CaptainPaymentConfirmationList with complete booking/payment sets) */}
      {isApprovedCaptain && user?.uid && (
        <CaptainPaymentConfirmationList
          captainUid={user.uid}
          isApproved={isApprovedCaptain}
          driverRequests={summaryBookingDocs}
          showAlreadyPaid={false}
          compact={true}
          externalPayments={summaryPaymentDocs}
          externalPaymentsError={driverPaymentsError}
        />
      )}

      {/* Recent Confirmed Earnings Ledger (Cursor-Paginated Independently from Summary) */}
      <div className="rm-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <div style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
              Recent Confirmed Earnings
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--rm-text-muted)', fontWeight: '600' }}>
              Showing {paginatedHistoryEntries.length} of {dashboard.confirmedBookingsCount} confirmed {dashboard.confirmedBookingsCount === 1 ? 'entry' : 'entries'} (earnings/{'{bookingId}'})
            </div>
          </div>
          {isApprovedCaptain && (
            <button
              type="button"
              onClick={() => {
                loadHistoryFirstPage();
                if (period === 'custom') fetchCustomRange(customStartDate, customEndDate);
                else if (onRefreshSummary) onRefreshSummary(true);
              }}
              aria-label="Refresh ledger"
              style={{
                background: 'var(--rm-surface-tint)',
                border: '1px solid var(--rm-border)',
                borderRadius: 10,
                padding: '6px 8px',
                color: 'var(--rm-text-primary)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center'
              }}
            >
              <RefreshCw size={14} />
            </button>
          )}
        </div>

        {driverEarningsLoading || customLoading || historyLoading ? (
          <div style={{ padding: '20px 10px', textAlign: 'center', fontSize: '0.78rem', color: 'var(--rm-text-muted)', fontWeight: '700' }}>
            Syncing confirmed earnings ledger…
          </div>
        ) : paginatedHistoryEntries.length === 0 ? (
          <div
            style={{
              padding: '20px 12px',
              textAlign: 'center',
              background: 'var(--rm-surface-tint, #EDF8EF)',
              borderRadius: 14,
              border: '1px dashed var(--rm-border)'
            }}
          >
            <IndianRupee size={22} color="var(--rm-text-muted)" style={{ marginBottom: 6 }} />
            <div style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
              No confirmed earnings in this period
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-muted)', marginTop: 3 }}>
              {dashboard.pendingBookingsCount > 0
                ? `${dashboard.pendingBookingsCount} completed booking(s) are awaiting payment confirmation above.`
                : 'Confirmed Cash and Direct UPI settlements will appear here in real time.'}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {paginatedHistoryEntries.map((entry) => {
              const isCash = entry.paymentMethod === STAGE_C1_PAYMENT_METHODS.CASH;
              return (
                <div
                  key={entry.bookingId}
                  style={{
                    background: 'var(--rm-surface-tint, #EDF8EF)',
                    border: '1px solid var(--rm-border-subtle)',
                    borderRadius: 14,
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    minWidth: 0
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: '800',
                        background: 'var(--rm-surface)',
                        color: 'var(--rm-text-primary)',
                        border: '1px solid var(--rm-border)',
                        padding: '2px 7px',
                        borderRadius: 7
                      }}
                    >
                      Ref {entry.shortRef}
                    </span>
                    <span style={{ fontSize: '1.02rem', fontWeight: '900', color: 'var(--rm-success, #1B7A4E)' }}>
                      {entry.formattedAmount}
                    </span>
                  </div>

                  <div
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: '800',
                      color: 'var(--rm-text-primary)',
                      overflowWrap: 'anywhere'
                    }}
                  >
                    {entry.pickup} → {entry.destination}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 6,
                      fontSize: '0.68rem',
                      color: 'var(--rm-text-muted)',
                      fontWeight: '600'
                    }}
                  >
                    <span>{entry.formattedDateTime} IST</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: 'var(--rm-surface)',
                          border: '1px solid var(--rm-border)',
                          color: 'var(--rm-text-primary)',
                          fontWeight: '700'
                        }}
                      >
                        {isCash ? 'Cash' : 'Direct UPI'}
                      </span>
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: entry.verificationMeta.isManual ? '#FEF3C7' : '#DCFCE7',
                          color: entry.verificationMeta.isManual ? '#92400E' : '#15803D',
                          fontWeight: '700',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3
                        }}
                      >
                        {entry.verificationMeta.isManual ? (
                          <ShieldAlert size={11} />
                        ) : (
                          <CheckCircle2 size={11} />
                        )}
                        {entry.verificationMeta.shortLabel}
                      </span>
                    </div>
                  </div>
                  {onOpenTransactionDetails && (
                    <div style={{ display: 'flex', gap: 8, paddingTop: 6, borderTop: '1px solid var(--rm-border-subtle)' }}>
                      <button
                        type="button"
                        className="rm-btn rm-btn-secondary rm-btn-sm"
                        onClick={() => onOpenTransactionDetails(entry.bookingId, 'details')}
                        style={{ flex: 1, padding: '5px 8px', fontSize: '0.7rem' }}
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        className="rm-btn rm-btn-primary rm-btn-sm"
                        onClick={() => onOpenTransactionDetails(entry.bookingId, 'receipt')}
                        style={{ flex: 1, padding: '5px 8px', fontSize: '0.7rem' }}
                      >
                        Receipt / PDF
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {historyHasMore && (
              <button
                type="button"
                className="rm-btn rm-btn-secondary rm-btn-sm"
                disabled={historyLoadingMore}
                onClick={loadHistoryNextPage}
              >
                {historyLoadingMore ? 'Loading Older History…' : 'Load Older History'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Stage C4: Full Captain Transaction History, Filters & Digital Receipts */}
      {isApprovedCaptain && user?.uid && (
        <TransactionHistoryPanel
          viewerRole="driver"
          transactions={captainTxData.transactions}
          summary={captainTxData.summary}
          loading={driverEarningsLoading || driverSummarySyncing}
          error={combinedSyncError}
          showRoleSummaryCards={false}
          onRefresh={() => onRefreshSummary?.(true)}
          onOpenDetails={(bookingId, initialTab, txScope) => onOpenTransactionDetails?.(bookingId, initialTab, txScope)}
        />
      )}
    </div>
  );
};
