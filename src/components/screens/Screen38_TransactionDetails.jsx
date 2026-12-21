// ==============================================================================
// SCREEN 38: TRANSACTION DETAILS & AUTHORITATIVE DIGITAL RIDE RECEIPT
// Accessible to authorized Passenger or Captain participant ONLY.
// Generates PDF receipts locally via jsPDF + Capacitor Filesystem/Share.
// ==============================================================================
import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Lock,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Wallet
} from 'lucide-react';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { ScreenHeader } from '../common/ScreenHeader';
import { RideMeshLogo } from '../common/RideMeshLogo';
import { paymentService, PAYMENT_STATES, STAGE_C1_PAYMENT_METHODS } from '../../services/paymentService';
import { razorpayTestService } from '../../services/razorpayTestService';
import { rideRequestService } from '../../services/rideRequestService';
import { transactionService } from '../../services/transactionService';
import { downloadReceiptPdf, shareReceiptPdf } from '../../services/receiptPdfService';

export const Screen38_TransactionDetails = () => {
  const {
    user,
    activeMode,
    goBack,
    goToScreen,
    selectedTransactionId,
    selectedTransactionScope = 'production',
    selectedTransactionInitialTab = 'details',
    openPaymentForBooking
  } = useRideMesh();

  const bookingId = selectedTransactionId;
  const [activeTab, setActiveTab] = useState(selectedTransactionInitialTab || 'details');
  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfAction, setPdfAction] = useState('');
  const [pdfFeedback, setPdfFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    setActiveTab(selectedTransactionInitialTab || 'details');
    setPdfFeedback({ type: '', text: '' });
  }, [selectedTransactionInitialTab, bookingId]);

  const handleSelectTab = (nextTab) => {
    setPdfFeedback({ type: '', text: '' });
    setActiveTab(nextTab);
  };

  const loadAuthorizedBundle = useCallback(async () => {
    if (!bookingId || !user?.uid) {
      setBundle(null);
      setLoading(false);
      setLoadError(!bookingId ? 'No transaction selected.' : 'Authentication required.');
      return;
    }
    setLoading(true);
    setLoadError('');
    setPdfFeedback({ type: '', text: '' });
    try {
      const res = await transactionService.fetchAuthorizedTransactionBundle(
        bookingId,
        user.uid,
        activeMode === 'driver' ? 'driver' : 'passenger',
        selectedTransactionScope
      );
      setBundle(res);
    } catch (err) {
      setBundle(null);
      setLoadError(err?.message || 'Unable to load authorized transaction details.');
    } finally {
      setLoading(false);
    }
  }, [bookingId, user?.uid, activeMode, selectedTransactionScope]);

  useEffect(() => {
    loadAuthorizedBundle();
  }, [loadAuthorizedBundle]);

  // Real-time payment & booking updates for open Transaction Details
  useEffect(() => {
    if (!bookingId || !user?.uid) return undefined;
    const unsubPay =
      selectedTransactionScope === 'test'
        ? razorpayTestService.subscribeBookingTestPayment(bookingId, () => {
            loadAuthorizedBundle();
          })
        : paymentService.subscribeBookingPayment(bookingId, () => {
            loadAuthorizedBundle();
          });
    const unsubReq = rideRequestService.subscribeRequest(bookingId, () => {
      loadAuthorizedBundle();
    });
    return () => {
      if (typeof unsubPay === 'function') unsubPay();
      if (typeof unsubReq === 'function') unsubReq();
    };
  }, [bookingId, user?.uid, loadAuthorizedBundle]);

  const tx = bundle?.transaction || null;
  const receiptCheck = bundle?.receiptCheck || { eligible: false, reason: 'Receipt not ready.', receipt: null };
  const receipt = receiptCheck.eligible ? receiptCheck.receipt : null;
  const isDriver = activeMode === 'driver';

  const handleDownloadPdf = async () => {
    if (!receipt || pdfBusy) return;
    setPdfBusy(true);
    setPdfAction('download');
    setPdfFeedback({ type: '', text: '' });
    try {
      const res = await downloadReceiptPdf(receipt);
      if (res?.cancelled) {
        setPdfFeedback({
          type: 'info',
          text: res?.message || 'Receipt download cancelled.'
        });
      } else {
        setPdfFeedback({
          type: 'success',
          text: res?.message || `Saved ${receipt.filename}`
        });
      }
    } catch (err) {
      setPdfFeedback({
        type: 'error',
        text: err?.message || 'Unable to generate or save PDF receipt.'
      });
    } finally {
      setPdfBusy(false);
      setPdfAction('');
    }
  };

  const handleSharePdf = async () => {
    if (!receipt || pdfBusy) return;
    setPdfBusy(true);
    setPdfAction('share');
    setPdfFeedback({ type: '', text: '' });
    try {
      const res = await shareReceiptPdf(receipt);
      if (res?.cancelled) {
        setPdfFeedback({
          type: 'info',
          text: res?.message || 'Share cancelled.'
        });
      } else {
        setPdfFeedback({
          type: res?.success === false ? 'error' : 'success',
          text: res?.message || 'Receipt shared.'
        });
      }
    } catch (err) {
      setPdfFeedback({
        type: 'error',
        text: err?.message || 'Unable to share receipt PDF.'
      });
    } finally {
      setPdfBusy(false);
      setPdfAction('');
    }
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--rm-bg)',
        overflow: 'hidden'
      }}
    >
      <AndroidStatusBar />
      <ScreenHeader
        title={activeTab === 'receipt' ? 'Digital Ride Receipt' : 'Transaction Details'}
        showBack={true}
        onBack={goBack}
      />

      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          overflowX: 'hidden',
          WebkitOverflowScrolling: 'touch',
          overscrollBehaviorY: 'contain',
          padding: '12px 16px',
          paddingBottom:
            activeTab === 'receipt' && receipt
              ? '20px'
              : 'calc(28px + env(safe-area-inset-bottom, 12px))',
          display: 'flex',
          flexDirection: 'column',
          gap: 12
        }}
      >
        {/* Tab Selector: Details | Digital Receipt */}
        {!loading && tx && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              type="button"
              onClick={() => handleSelectTab('details')}
              className={`rm-chip ${activeTab === 'details' ? 'active' : ''}`}
              style={{ justifyContent: 'center', padding: '8px 6px', fontSize: '0.78rem', fontWeight: '800', borderRadius: 12 }}
            >
              Details
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('receipt')}
              className={`rm-chip ${activeTab === 'receipt' ? 'active' : ''}`}
              style={{
                justifyContent: 'center',
                padding: '8px 6px',
                fontSize: '0.78rem',
                fontWeight: '800',
                borderRadius: 12,
                opacity: receipt ? 1 : 0.72
              }}
            >
              {receipt ? <FileText size={14} /> : <Lock size={13} />}
              <span>Digital Receipt</span>
            </button>
          </div>
        )}

        {loading && (
          <div className="rm-card" style={{ padding: '28px 16px', textAlign: 'center', fontSize: '0.82rem', fontWeight: '700', color: 'var(--rm-text-muted)' }}>
            Verifying authoritative payment &amp; booking records…
          </div>
        )}

        {!loading && loadError && (
          <div
            role="alert"
            className="rm-card"
            style={{
              padding: '18px 16px',
              borderColor: 'var(--rm-danger-border, #F5B7B5)',
              background: 'var(--rm-danger-bg, #FDECEC)',
              color: 'var(--rm-danger, #C83E3B)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: '800', fontSize: '0.86rem' }}>
              <AlertCircle size={18} />
              <span>{loadError}</span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="rm-btn rm-btn-secondary rm-btn-sm" onClick={loadAuthorizedBundle}>
                <RefreshCw size={14} />
                <span>Retry</span>
              </button>
              <button type="button" className="rm-btn rm-btn-primary rm-btn-sm" onClick={() => goToScreen(isDriver ? 25 : 21)}>
                Back to History
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: TRANSACTION DETAILS */}
        {!loading && !loadError && tx && activeTab === 'details' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              style={{
                borderRadius: 18,
                padding: '18px',
                background: 'linear-gradient(135deg, #0B2B26 0%, #235347 100%)',
                color: '#DAF1DE',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap'
              }}
            >
              <div>
                <div style={{ fontSize: '0.7rem', fontWeight: '800', color: '#8EB69B', textTransform: 'uppercase' }}>
                  Authoritative Fare
                </div>
                <div style={{ fontSize: '2rem', fontWeight: '900', color: '#FFFFFF', lineHeight: 1.1 }}>
                  {tx.formattedAmount}
                </div>
              </div>
              <span
                style={{
                  fontSize: '0.74rem',
                  fontWeight: '800',
                  padding: '5px 11px',
                  borderRadius: 999,
                  background: tx.paymentStatus === PAYMENT_STATES.PAID ? '#DCFCE7' : 'rgba(255,255,255,0.16)',
                  color: tx.paymentStatus === PAYMENT_STATES.PAID ? '#15803D' : '#FFFFFF'
                }}
              >
                {tx.paymentStatus}
              </span>
            </div>

            <div className="rm-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[
                ['Booking Ref', `#${tx.shortRef} (${tx.bookingId})`],
                ['Payment Ref', tx.paymentId || 'Not initialized yet'],
                ['Ride Ref', tx.rideId || '—'],
                ['Pickup', tx.pickup],
                ['Destination', tx.destination],
                ['Passenger', tx.passengerName],
                ['Captain', tx.captainName],
                ['Vehicle', tx.vehicleLabel],
                ['Payment Method', tx.paymentMethod === STAGE_C1_PAYMENT_METHODS.CASH ? 'Cash' : tx.paymentMethod === STAGE_C1_PAYMENT_METHODS.RAZORPAY_TEST ? 'Razorpay Test (Simulated)' : 'Direct UPI'],
                ['Payment Status', tx.paymentStatus],
                ['Verification Type', tx.verificationMeta.label],
                ['Ride Completed (IST)', tx.completedAt ? `${tx.formattedDateTime} IST` : '—'],
                ['Confirmed At (IST)', tx.confirmedAt ? `${tx.formattedConfirmedDateTime} IST` : 'Not yet confirmed']
              ].map(([label, val]) => (
                <div
                  key={label}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 12,
                    paddingBottom: 8,
                    borderBottom: '1px solid var(--rm-border-subtle)'
                  }}
                >
                  <span style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--rm-text-muted)', flexShrink: 0 }}>
                    {label}
                  </span>
                  <span
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: '800',
                      color: 'var(--rm-text-primary)',
                      textAlign: 'right',
                      overflowWrap: 'anywhere'
                    }}
                  >
                    {val}
                  </span>
                </div>
              ))}
            </div>

            {/* Action / Recovery CTAs */}
            {receipt ? (
              <button
                type="button"
                className="rm-btn rm-btn-primary"
                onClick={() => handleSelectTab('receipt')}
              >
                <FileText size={18} />
                <span>View Official Digital Receipt &amp; PDF</span>
              </button>
            ) : !isDriver && tx.paymentStatus !== PAYMENT_STATES.CANCELLED ? (
              <button
                type="button"
                className="rm-btn rm-btn-primary"
                onClick={() => openPaymentForBooking(tx.bookingId)}
              >
                <Wallet size={18} />
                <span>Settle / Recover Payment</span>
              </button>
            ) : null}
          </div>
        )}

        {/* TAB 2: DIGITAL RIDE RECEIPT */}
        {!loading && !loadError && tx && activeTab === 'receipt' && (
          !receipt ? (
            <div
              className="rm-card"
              style={{
                padding: '22px 16px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10
              }}
            >
              <Lock size={28} color="#D97706" />
              <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
                Digital Receipt Not Available Yet
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--rm-text-muted)', maxWidth: 320 }}>
                {receiptCheck.reason}
              </div>
              {!isDriver && tx.paymentStatus !== PAYMENT_STATES.CANCELLED && (
                <button
                  type="button"
                  className="rm-btn rm-btn-primary rm-btn-sm"
                  onClick={() => openPaymentForBooking(tx.bookingId)}
                >
                  <Wallet size={14} />
                  <span>Go to Payment Settlement</span>
                </button>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Printable Digital Receipt Card */}
              <div
                className="rm-card"
                style={{
                  padding: 0,
                  overflow: 'hidden',
                  border: '1.5px solid var(--rm-border)',
                  position: 'relative'
                }}
              >
                <div
                  style={{
                    background: 'linear-gradient(135deg, #0B2B26 0%, #235347 100%)',
                    padding: '16px',
                    color: '#DAF1DE',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <RideMeshLogo variant="emblem" size="sm" />
                    <div>
                      <div style={{ fontSize: '0.98rem', fontWeight: '900', color: '#FFFFFF' }}>
                        {receipt.heading}
                      </div>
                      <div style={{ fontSize: '0.68rem', color: '#8EB69B', fontWeight: '700' }}>
                        {receipt.receiptNumber}
                      </div>
                    </div>
                  </div>
                  <span
                    style={{
                      background: '#DCFCE7',
                      color: '#15803D',
                      fontSize: '0.68rem',
                      fontWeight: '900',
                      padding: '3px 9px',
                      borderRadius: 999
                    }}
                  >
                    PAID
                  </span>
                </div>

                {receipt.isSimulated && (
                  <div
                    style={{
                      background: '#FEE2E2',
                      color: '#B91C1C',
                      borderBottom: '1px solid #FCA5A5',
                      padding: '8px 14px',
                      textAlign: 'center',
                      fontSize: '0.74rem',
                      fontWeight: '900',
                      letterSpacing: '0.04em'
                    }}
                  >
                    {receipt.watermarkText}
                  </div>
                )}

                <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--rm-text-muted)' }}>
                      Authoritative Confirmed Fare
                    </span>
                    <span style={{ fontSize: '1.65rem', fontWeight: '900', color: 'var(--rm-success, #1B7A4E)' }}>
                      {receipt.formattedAmount}
                    </span>
                  </div>

                  <div style={{ height: 1, background: 'var(--rm-border-subtle)' }} />

                  {[
                    ['Receipt Ref', receipt.receiptNumber],
                    ['Booking Ref', `#${receipt.bookingShortRef}`],
                    ['Confirmed At', receipt.confirmedAtIst],
                    ['Passenger', receipt.passengerName],
                    ['Captain', receipt.captainName],
                    ['Vehicle', receipt.vehicleLabel],
                    ['Pickup', receipt.pickup],
                    ['Destination', receipt.destination],
                    ['Method', receipt.paymentMethodLabel],
                    ['Status', receipt.paymentStatus],
                    ['Verification', receipt.verificationLabel]
                  ].map(([k, v]) => (
                    <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: '0.76rem' }}>
                      <span style={{ color: 'var(--rm-text-muted)', fontWeight: '700', flexShrink: 0 }}>{k}</span>
                      <span style={{ color: 'var(--rm-text-primary)', fontWeight: '800', textAlign: 'right', overflowWrap: 'anywhere' }}>
                        {v}
                      </span>
                    </div>
                  ))}

                  <div
                    style={{
                      marginTop: 4,
                      background: '#FEF3C7',
                      border: '1px solid #FCD34D',
                      borderRadius: 12,
                      padding: '10px 12px',
                      color: '#92400E',
                      fontSize: '0.72rem',
                      fontWeight: '700',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8
                    }}
                  >
                    {receipt.verificationType === 'SERVER_VERIFIED' ? (
                      <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                    ) : (
                      <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                    )}
                    <span>{receipt.disclosure}</span>
                  </div>
                </div>
              </div>
            </div>
          )
        )}
      </div>

      {/* Dedicated Non-Overlapping Receipt Action Dock with Android System Nav Safe-Area Padding */}
      {!loading && !loadError && tx && activeTab === 'receipt' && receipt && (
        <div
          data-testid="receipt-action-dock"
          style={{
            flexShrink: 0,
            background: 'var(--rm-surface)',
            borderTop: '1px solid var(--rm-border)',
            boxShadow: '0 -6px 20px rgba(0, 0, 0, 0.06)',
            padding: '12px 16px calc(22px + env(safe-area-inset-bottom, 12px)) 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            zIndex: 10
          }}
        >
          {pdfFeedback.text && (
            <div
              role="status"
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                fontSize: '0.74rem',
                fontWeight: '700',
                background:
                  pdfFeedback.type === 'error'
                    ? 'var(--rm-danger-bg, #FDECEC)'
                    : pdfFeedback.type === 'info'
                      ? 'var(--rm-surface-subtle)'
                      : '#DCFCE7',
                color:
                  pdfFeedback.type === 'error'
                    ? 'var(--rm-danger, #C83E3B)'
                    : pdfFeedback.type === 'info'
                      ? 'var(--rm-text-secondary)'
                      : '#15803D',
                border: `1px solid ${
                  pdfFeedback.type === 'error'
                    ? 'var(--rm-danger-border, #F5B7B5)'
                    : pdfFeedback.type === 'info'
                      ? 'var(--rm-border)'
                      : '#86EFAC'
                }`,
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              {pdfFeedback.type === 'error' ? (
                <AlertCircle size={15} style={{ flexShrink: 0 }} />
              ) : pdfFeedback.type === 'info' ? (
                <FileText size={15} style={{ flexShrink: 0 }} />
              ) : (
                <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
              )}
              <span style={{ overflowWrap: 'anywhere' }}>{pdfFeedback.text}</span>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button
              type="button"
              className="rm-btn rm-btn-primary"
              disabled={pdfBusy}
              onClick={handleDownloadPdf}
              style={{ height: 46, fontSize: '0.84rem' }}
            >
              {pdfBusy && pdfAction === 'download' ? (
                <Loader2 size={17} style={{ animation: 'rmSpin 0.85s linear infinite' }} />
              ) : (
                <Download size={17} />
              )}
              <span>{pdfBusy && pdfAction === 'download' ? 'Saving PDF…' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              className="rm-btn rm-btn-secondary"
              disabled={pdfBusy}
              onClick={handleSharePdf}
              style={{ height: 46, fontSize: '0.84rem' }}
            >
              {pdfBusy && pdfAction === 'share' ? (
                <Loader2 size={17} style={{ animation: 'rmSpin 0.85s linear infinite' }} />
              ) : (
                <Share2 size={17} />
              )}
              <span>{pdfBusy && pdfAction === 'share' ? 'Sharing…' : 'Share Receipt'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
