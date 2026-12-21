import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Calendar,
  ChevronRight,
  Clock,
  FileText,
  IndianRupee,
  RefreshCw,
  Search,
  Smartphone,
  Wallet,
  X
} from 'lucide-react';
import {
  TRANSACTION_STATUS_FILTERS,
  filterTransactions
} from '../../services/transactionRules';
import {
  PAYMENT_STATES,
  STAGE_C1_PAYMENT_METHODS,
  formatInrFromPaise
} from '../../services/paymentService';
import { getIstDateKey } from '../../services/earningsAnalytics';

const STATUS_OPTIONS = [
  { id: TRANSACTION_STATUS_FILTERS.ALL, label: 'All' },
  { id: TRANSACTION_STATUS_FILTERS.PAID, label: 'Paid' },
  { id: TRANSACTION_STATUS_FILTERS.PENDING, label: 'Pending' },
  { id: TRANSACTION_STATUS_FILTERS.PROCESSING, label: 'Processing' },
  { id: TRANSACTION_STATUS_FILTERS.AWAITING_CONFIRMATION, label: 'Awaiting' },
  { id: TRANSACTION_STATUS_FILTERS.FAILED, label: 'Failed' },
  { id: TRANSACTION_STATUS_FILTERS.CANCELLED, label: 'Cancelled' }
];

const METHOD_OPTIONS = [
  { id: 'ALL', label: 'All Methods' },
  { id: STAGE_C1_PAYMENT_METHODS.CASH, label: 'Cash' },
  { id: STAGE_C1_PAYMENT_METHODS.DIRECT_UPI, label: 'Direct UPI' },
  { id: STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST, label: 'Razorpay Test' }
];

const DATE_OPTIONS = [
  { id: 'all', label: 'All Dates' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'custom', label: 'Custom' }
];

function statusBadgeStyle(status) {
  switch (status) {
    case PAYMENT_STATES.PAID:
      return { bg: '#DCFCE7', color: '#15803D', border: '#86EFAC', label: 'Paid' };
    case PAYMENT_STATES.AWAITING_CONFIRMATION:
      return { bg: '#FEF3C7', color: '#92400E', border: '#FCD34D', label: 'Awaiting Confirm' };
    case PAYMENT_STATES.PROCESSING:
      return { bg: '#E0F2FE', color: '#0369A1', border: '#7DD3FC', label: 'Processing' };
    case PAYMENT_STATES.FAILED:
      return { bg: '#FEE2E2', color: '#B91C1C', border: '#FCA5A5', label: 'Failed' };
    case PAYMENT_STATES.CANCELLED:
      return { bg: '#F1F5F9', color: '#475569', border: '#CBD5E1', label: 'Cancelled' };
    default:
      return { bg: '#EDF8EF', color: '#235347', border: '#8EB69B', label: 'Pending' };
  }
}

export const TransactionHistoryPanel = ({
  viewerRole = 'passenger',
  transactions = [],
  summary = null,
  loading = false,
  error = '',
  showRoleSummaryCards = true,
  hideDateFilter = false,
  externalDatePeriod = null,
  externalCustomStartDate = '',
  externalCustomEndDate = '',
  onRefresh,
  onOpenDetails,
  onPayNow
}) => {
  const todayIstKey = useMemo(() => getIstDateKey(new Date()), []);
  const [statusFilter, setStatusFilter] = useState(TRANSACTION_STATUS_FILTERS.ALL);
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [datePeriod, setDatePeriod] = useState('all');
  const [customStartDate, setCustomStartDate] = useState(todayIstKey);
  const [customEndDate, setCustomEndDate] = useState(todayIstKey);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(15);

  const effectiveDatePeriod = hideDateFilter && externalDatePeriod ? externalDatePeriod : datePeriod;
  const effectiveStartDate = hideDateFilter ? externalCustomStartDate : customStartDate;
  const effectiveEndDate = hideDateFilter ? externalCustomEndDate : customEndDate;

  const filteredResult = useMemo(
    () =>
      filterTransactions(transactions, {
        statusFilter,
        methodFilter,
        datePeriod: effectiveDatePeriod,
        customStartDate: effectiveStartDate,
        customEndDate: effectiveEndDate,
        searchQuery
      }),
    [
      transactions,
      statusFilter,
      methodFilter,
      effectiveDatePeriod,
      effectiveStartDate,
      effectiveEndDate,
      searchQuery
    ]
  );

  const visibleItems = filteredResult.items.slice(0, visibleCount);
  const isDriver = viewerRole === 'driver' || viewerRole === 'captain';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
      {/* Role Summary Cards (shown on Passenger Transaction History; Captain summary already leads Screen 25) */}
      {showRoleSummaryCards && summary && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div className="rm-card" style={{ padding: '13px 14px', minWidth: 0 }}>
            <div style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--rm-text-muted)' }}>
              {isDriver ? 'Confirmed Earnings' : 'Total Confirmed Paid'}
            </div>
            <div style={{ fontSize: '1.3rem', fontWeight: '900', color: 'var(--rm-success, #1B7A4E)', marginTop: 2 }}>
              {formatInrFromPaise(summary.totalConfirmedInPaise || 0)}
            </div>
            <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)', fontWeight: '600', marginTop: 2 }}>
              {summary.confirmedCount || 0} confirmed {summary.confirmedCount === 1 ? 'receipt' : 'receipts'}
            </div>
          </div>

          <div
            className="rm-card"
            style={{
              padding: '13px 14px',
              minWidth: 0,
              borderColor: (summary.pendingPaymentInPaise || 0) > 0 ? '#F59E0B' : 'var(--rm-border)'
            }}
          >
            <div style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--rm-text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
              <Clock size={12} /> Pending Payment
            </div>
            <div
              style={{
                fontSize: '1.3rem',
                fontWeight: '900',
                color: (summary.pendingPaymentInPaise || 0) > 0 ? '#D97706' : 'var(--rm-text-primary)',
                marginTop: 2
              }}
            >
              {formatInrFromPaise(summary.pendingPaymentInPaise || 0)}
            </div>
            <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)', fontWeight: '600', marginTop: 2 }}>
              {summary.pendingCount || 0} pending {summary.pendingCount === 1 ? 'booking' : 'bookings'}
            </div>
          </div>
        </div>
      )}

      {/* Partial Dataset Disclosure */}
      {summary?.isPartialDataset && (
        <div
          role="status"
          style={{
            background: 'var(--rm-warning-bg, #FEF4DE)',
            border: '1.5px solid #F6D58E',
            color: '#92400E',
            borderRadius: 12,
            padding: '9px 12px',
            fontSize: '0.72rem',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8
          }}
        >
          <span>{summary.partialNotice}</span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              style={{
                flexShrink: 0,
                background: '#235347',
                color: '#DAF1DE',
                border: 'none',
                borderRadius: 8,
                padding: '4px 8px',
                fontSize: '0.68rem',
                fontWeight: '800',
                cursor: 'pointer'
              }}
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Sync / Range Error */}
      {(error || filteredResult.rangeError) && (
        <div
          role="alert"
          style={{
            background: 'var(--rm-danger-bg, #FDECEC)',
            border: '1.5px solid var(--rm-danger-border, #F5B7B5)',
            color: 'var(--rm-danger, #C83E3B)',
            borderRadius: 12,
            padding: '10px 12px',
            fontSize: '0.74rem',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span style={{ overflowWrap: 'anywhere' }}>{error || filteredResult.rangeError}</span>
          </span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              style={{
                flexShrink: 0,
                background: 'var(--rm-primary, #235347)',
                color: '#DAF1DE',
                border: 'none',
                borderRadius: 8,
                padding: '4px 8px',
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

      {/* Search & Filters Card */}
      <div className="rm-card" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ fontSize: '0.86rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
            {isDriver ? 'Captain Transactions & Receipts' : 'Transaction History & Receipts'}
          </span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh transactions"
              style={{
                background: 'var(--rm-surface-tint)',
                border: '1px solid var(--rm-border)',
                borderRadius: 9,
                padding: '5px 7px',
                color: 'var(--rm-text-primary)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center'
              }}
            >
              <RefreshCw size={13} />
            </button>
          )}
        </div>

        {/* Search Input */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'var(--rm-surface)',
            border: '1.5px solid var(--rm-border)',
            borderRadius: 12,
            padding: '7px 10px'
          }}
        >
          <Search size={15} color="var(--rm-text-muted)" style={{ flexShrink: 0 }} />
          <input
            type="text"
            aria-label="Search transactions"
            placeholder="Search booking ref, pickup, drop, or name"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setVisibleCount(15);
            }}
            style={{
              flex: 1,
              minWidth: 0,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              color: 'var(--rm-text-primary)',
              fontSize: '0.78rem',
              fontWeight: '600'
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              style={{ background: 'none', border: 'none', padding: 0, color: 'var(--rm-text-muted)', cursor: 'pointer' }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Status Filter Strip */}
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', scrollbarWidth: 'none', paddingBottom: 2 }}>
          {STATUS_OPTIONS.map((opt) => {
            const active = statusFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setStatusFilter(opt.id);
                  setVisibleCount(15);
                }}
                className={`rm-chip ${active ? 'active' : ''}`}
                style={{
                  flexShrink: 0,
                  padding: '5px 10px',
                  fontSize: '0.7rem',
                  fontWeight: '800',
                  borderRadius: 999
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Payment Method Filter Strip */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {METHOD_OPTIONS.map((opt) => {
            const active = methodFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setMethodFilter(opt.id);
                  setVisibleCount(15);
                }}
                className={`rm-chip ${active ? 'active' : ''}`}
                style={{
                  padding: '4px 10px',
                  fontSize: '0.68rem',
                  fontWeight: '700',
                  borderRadius: 10
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Date Filter Strip (IST) */}
        {!hideDateFilter && (
          <>
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto', scrollbarWidth: 'none' }}>
              {DATE_OPTIONS.map((opt) => {
                const active = datePeriod === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setDatePeriod(opt.id);
                      setVisibleCount(15);
                    }}
                    className={`rm-chip ${active ? 'active' : ''}`}
                    style={{
                      flexShrink: 0,
                      padding: '4px 10px',
                      fontSize: '0.68rem',
                      fontWeight: '700',
                      borderRadius: 10
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {datePeriod === 'custom' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                  <span style={{ fontSize: '0.66rem', fontWeight: '700', color: 'var(--rm-text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Calendar size={11} /> From (IST)
                  </span>
                  <input
                    type="date"
                    aria-label="Transaction start date"
                    value={customStartDate}
                    max={todayIstKey}
                    onChange={(e) => setCustomStartDate(e.target.value || todayIstKey)}
                    style={{
                      width: '100%',
                      padding: '6px 8px',
                      borderRadius: 9,
                      border: '1px solid var(--rm-border)',
                      background: 'var(--rm-surface)',
                      color: 'var(--rm-text-primary)',
                      fontSize: '0.72rem',
                      fontWeight: '700'
                    }}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                  <span style={{ fontSize: '0.66rem', fontWeight: '700', color: 'var(--rm-text-muted)' }}>To (IST)</span>
                  <input
                    type="date"
                    aria-label="Transaction end date"
                    value={customEndDate}
                    max={todayIstKey}
                    onChange={(e) => setCustomEndDate(e.target.value || todayIstKey)}
                    style={{
                      width: '100%',
                      padding: '6px 8px',
                      borderRadius: 9,
                      border: '1px solid var(--rm-border)',
                      background: 'var(--rm-surface)',
                      color: 'var(--rm-text-primary)',
                      fontSize: '0.72rem',
                      fontWeight: '700'
                    }}
                  />
                </label>
              </div>
            )}
          </>
        )}

        {/* Filtered Results Summary Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 6,
            paddingTop: 6,
            borderTop: '1px solid var(--rm-border-subtle)',
            fontSize: '0.68rem',
            fontWeight: '700',
            color: 'var(--rm-text-muted)'
          }}
        >
          <span>
            Showing {visibleItems.length} of {filteredResult.totalCount} matching {filteredResult.totalCount === 1 ? 'transaction' : 'transactions'}
          </span>
          <span>
            Paid: <strong style={{ color: 'var(--rm-success, #1B7A4E)' }}>{formatInrFromPaise(filteredResult.filteredConfirmedInPaise)}</strong>
            {filteredResult.filteredPendingInPaise > 0 && (
              <> • Pending: <strong style={{ color: '#D97706' }}>{formatInrFromPaise(filteredResult.filteredPendingInPaise)}</strong></>
            )}
          </span>
        </div>
      </div>

      {/* Transaction List */}
      {loading && transactions.length === 0 ? (
        <div className="rm-card" style={{ padding: '22px 14px', textAlign: 'center', fontSize: '0.78rem', fontWeight: '700', color: 'var(--rm-text-muted)' }}>
          Loading real-time transactions…
        </div>
      ) : visibleItems.length === 0 ? (
        <div
          className="rm-card"
          style={{
            padding: '24px 14px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6
          }}
        >
          <IndianRupee size={22} color="var(--rm-text-muted)" />
          <div style={{ fontSize: '0.86rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
            No matching transactions found
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-muted)' }}>
            Try adjusting your status, method, date range, or search filter.
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {visibleItems.map((tx) => {
            const st = statusBadgeStyle(tx.paymentStatus);
            const isCash = tx.paymentMethod === STAGE_C1_PAYMENT_METHODS.CASH;
            const isRazorpayTest = tx.paymentMethod === STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST;
            return (
              <div
                key={tx.txKey || tx.bookingId}
                className="rm-card"
                style={{
                  padding: '13px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  minWidth: 0
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0 }}>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: '800',
                        background: 'var(--rm-surface-tint)',
                        color: 'var(--rm-text-primary)',
                        border: '1px solid var(--rm-border)',
                        padding: '2px 7px',
                        borderRadius: 7
                      }}
                    >
                      Ref #{tx.shortRef}
                    </span>
                    <span
                      style={{
                        fontSize: '0.66rem',
                        fontWeight: '800',
                        background: st.bg,
                        color: st.color,
                        border: `1px solid ${st.border}`,
                        padding: '2px 8px',
                        borderRadius: 999
                      }}
                    >
                      {st.label}
                    </span>
                    {tx.isSimulated && (
                      <span
                        style={{
                          fontSize: '0.62rem',
                          fontWeight: '800',
                          background: '#FEE2E2',
                          color: '#B91C1C',
                          padding: '2px 6px',
                          borderRadius: 6
                        }}
                      >
                        TEST — NOT REAL MONEY
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: '1.05rem', fontWeight: '900', color: tx.paymentStatus === PAYMENT_STATES.PAID ? 'var(--rm-success, #1B7A4E)' : 'var(--rm-text-primary)', flexShrink: 0 }}>
                    {tx.formattedAmount}
                  </span>
                </div>

                <div style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--rm-text-primary)', overflowWrap: 'anywhere' }}>
                  {tx.pickup} → {tx.destination}
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 6,
                    fontSize: '0.7rem',
                    color: 'var(--rm-text-muted)',
                    fontWeight: '600'
                  }}
                >
                  <span>
                    {isDriver ? `Passenger: ${tx.passengerName}` : `Captain: ${tx.captainName}`} • {tx.vehicleLabel}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    {isCash ? <Banknote size={12} /> : <Smartphone size={12} />}
                    {isCash ? 'Cash' : isRazorpayTest ? 'Razorpay Test' : 'Direct UPI'} • {tx.formattedDateTime} IST
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: 8,
                    paddingTop: 8,
                    borderTop: '1px solid var(--rm-border-subtle)',
                    flexWrap: 'wrap'
                  }}
                >
                  <button
                    type="button"
                    className="rm-btn rm-btn-secondary rm-btn-sm"
                    onClick={() => onOpenDetails?.(tx.bookingId, 'details', tx.txScope || 'production')}
                    style={{ flex: 1, minWidth: 100, padding: '6px 10px', fontSize: '0.74rem' }}
                  >
                    <span>View Details</span>
                    <ChevronRight size={14} />
                  </button>

                  {tx.receiptEligible && (
                    <button
                      type="button"
                      className="rm-btn rm-btn-primary rm-btn-sm"
                      onClick={() => onOpenDetails?.(tx.bookingId, 'receipt', tx.txScope || 'production')}
                      style={{ flex: 1, minWidth: 100, padding: '6px 10px', fontSize: '0.74rem' }}
                    >
                      <FileText size={14} />
                      <span>{tx.isSimulated ? 'View Test Receipt' : 'View Receipt'}</span>
                    </button>
                  )}

                  {!isDriver && !tx.isIsolatedTestTransaction && !tx.receiptEligible && tx.paymentStatus !== PAYMENT_STATES.CANCELLED && onPayNow && (
                    <button
                      type="button"
                      className="rm-btn rm-btn-primary rm-btn-sm"
                      onClick={() => onPayNow(tx.bookingId)}
                      style={{ flex: 1, minWidth: 100, padding: '6px 10px', fontSize: '0.74rem' }}
                    >
                      <Wallet size={14} />
                      <span>{tx.paymentStatus === PAYMENT_STATES.FAILED ? 'Retry Payment' : 'Settle Fare'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {visibleCount < filteredResult.items.length && (
            <button
              type="button"
              className="rm-btn rm-btn-secondary rm-btn-sm"
              onClick={() => setVisibleCount((c) => c + 15)}
            >
              Show More ({filteredResult.items.length - visibleCount} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  );
};
