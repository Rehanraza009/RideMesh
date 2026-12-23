import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldCheck,
  Wallet,
  Smartphone,
  Banknote,
  Loader2,
  X
} from 'lucide-react';
import {
  paymentService,
  PAYMENT_STATES,
  STAGE_C1_PAYMENT_METHODS,
  VERIFICATION_TYPES,
  formatInrFromPaise
} from '../../services/paymentService';
import { REQUEST_STATUS } from '../../services/rideRequestService';

function methodLabel(method) {
  if (method === STAGE_C1_PAYMENT_METHODS.CASH) return 'Cash';
  if (method === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI) return 'Direct UPI';
  return method || 'Direct UPI';
}

function statusPillStyle(status) {
  switch (status) {
    case PAYMENT_STATES.PAID:
      return { bg: '#DCFCE7', border: '#86EFAC', color: '#15803D', label: 'Paid & Confirmed' };
    case PAYMENT_STATES.AWAITING_CONFIRMATION:
      return { bg: '#FEF3C7', border: '#FCD34D', color: '#92400E', label: 'Awaiting Your Confirmation' };
    case PAYMENT_STATES.PROCESSING:
      return { bg: '#E0F2FE', border: '#7DD3FC', color: '#0369A1', label: 'Passenger Paying' };
    case PAYMENT_STATES.FAILED:
      return { bg: '#FEE2E2', border: '#FCA5A5', color: '#B91C1C', label: 'Payment Failed' };
    case PAYMENT_STATES.CANCELLED:
      return { bg: '#F1F5F9', border: '#CBD5E1', color: '#475569', label: 'Cancelled' };
    default:
      return { bg: '#EDF8EF', border: '#8EB69B', color: '#235347', label: 'Pending Settlement' };
  }
}

export const CaptainPaymentConfirmationList = ({
  captainUid,
  isApproved = false,
  driverRequests = [],
  rideIdFilter = null,
  showAlreadyPaid = false,
  compact = false,
  externalPayments = null,
  externalPaymentsError = ''
}) => {
  const [paymentsByBooking, setPaymentsByBooking] = useState({});
  const [listenerError, setListenerError] = useState('');
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [submittingId, setSubmittingId] = useState('');
  const submittingLockRef = useRef(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  useEffect(() => {
    if (Array.isArray(externalPayments)) {
      const nextMap = {};
      externalPayments.forEach((docItem) => {
        if (docItem?.bookingId) {
          nextMap[docItem.bookingId] = docItem;
        }
      });
      setPaymentsByBooking(nextMap);
      setListenerError(externalPaymentsError || '');
      return undefined;
    }

    if (!captainUid) return undefined;
    let unsub = null;
    try {
      unsub = paymentService.subscribeCaptainPayments(
        captainUid,
        (docs) => {
          const nextMap = {};
          (docs || []).forEach((docItem) => {
            if (docItem?.bookingId) {
              nextMap[docItem.bookingId] = docItem;
            }
          });
          setPaymentsByBooking(nextMap);
          setListenerError('');
        },
        (err) => {
          setListenerError(err?.message || 'Unable to sync live payment updates.');
        }
      );
    } catch (err) {
      setListenerError(err?.message || 'Unable to sync live payment updates.');
    }
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [captainUid, externalPayments, externalPaymentsError]);

  const items = useMemo(() => {
    const completedReqs = (driverRequests || []).filter((req) => {
      if (req.status !== REQUEST_STATUS.COMPLETED) return false;
      if (rideIdFilter && req.rideId !== rideIdFilter) return false;
      return true;
    });

    const list = completedReqs.map((req) => {
      const payment = paymentsByBooking[req.id] || null;
      const effectiveMethod = payment?.paymentMethod || req.paymentMethod || STAGE_C1_PAYMENT_METHODS.DIRECT_UPI;
      const amountInPaise =
        payment?.amountInPaise ?? Math.round(Number(req.estimatedCost || 0) * 100);
      return {
        bookingId: req.id,
        rideId: req.rideId,
        passengerName: req.passengerName || 'Passenger',
        routeLabel: `${req.from || req.pickupPoint || 'Pickup'} → ${req.destination || 'Drop'}`,
        paymentMethod: effectiveMethod,
        paymentStatus: payment?.paymentStatus || PAYMENT_STATES.PENDING,
        verificationType: payment?.verificationType || VERIFICATION_TYPES.NONE,
        amountInPaise,
        hasPaymentDoc: Boolean(payment)
      };
    });

    return showAlreadyPaid
      ? list
      : list.filter((item) => item.paymentStatus !== PAYMENT_STATES.PAID);
  }, [driverRequests, paymentsByBooking, rideIdFilter, showAlreadyPaid]);

  const handleConfirmPayment = async () => {
    if (!confirmTarget || !isApproved || submittingId || submittingLockRef.current) return;
    submittingLockRef.current = true;
    const { bookingId, paymentMethod } = confirmTarget;
    setSubmittingId(bookingId);
    setActionError('');
    setActionSuccess('');
    try {
      await paymentService.getOrInitializePaymentForBooking({
        bookingId,
        paymentMethod
      });
      await paymentService.confirmManualPaymentByCaptain(bookingId);
      setActionSuccess(`Payment confirmed for booking #${String(bookingId).slice(-6).toUpperCase()}.`);
      setConfirmTarget(null);
    } catch (err) {
      setActionError(err?.message || 'Unable to confirm payment receipt.');
    } finally {
      submittingLockRef.current = false;
      setSubmittingId('');
    }
  };

  const handleMarkNotReceived = async () => {
    if (!rejectTarget || !isApproved || submittingId || submittingLockRef.current) return;
    submittingLockRef.current = true;
    const { bookingId } = rejectTarget;
    setSubmittingId(bookingId);
    setActionError('');
    setActionSuccess('');
    try {
      await paymentService.markPaymentNotReceivedByCaptain(bookingId, {
        reason: 'Captain verified non-receipt and unlocked retry / Cash switching.'
      });
      setActionSuccess(
        `Marked booking #${String(bookingId).slice(-6).toUpperCase()} as not received. Passenger can now retry or switch to Cash.`
      );
      setRejectTarget(null);
    } catch (err) {
      setActionError(err?.message || 'Unable to update reconciliation status.');
    } finally {
      submittingLockRef.current = false;
      setSubmittingId('');
    }
  };

  if (items.length === 0 && !listenerError && !actionSuccess) {
    return null;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {!compact && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--rm-text-primary, #051F20)' }}>
            Payment Settlements ({items.length})
          </span>
          <span style={{ fontSize: '0.70rem', fontWeight: 700, color: 'var(--rm-text-muted, #527366)' }}>
            Manual Captain Confirmation
          </span>
        </div>
      )}

      {listenerError && (
        <div
          role="status"
          style={{
            background: '#FEF4DE',
            border: '1px solid #F6D58E',
            color: '#92400E',
            borderRadius: 12,
            padding: '8px 12px',
            fontSize: '0.74rem',
            fontWeight: 700
          }}
        >
          {listenerError}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          style={{
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#B91C1C',
            borderRadius: 12,
            padding: '8px 12px',
            fontSize: '0.74rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <AlertCircle size={15} />
          <span>{actionError}</span>
        </div>
      )}

      {actionSuccess && (
        <div
          role="status"
          style={{
            background: '#ECFDF5',
            border: '1px solid #A7F3D0',
            color: '#047857',
            borderRadius: 12,
            padding: '8px 12px',
            fontSize: '0.74rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <CheckCircle2 size={15} />
          <span>{actionSuccess}</span>
        </div>
      )}

      {items.map((item) => {
        const pill = statusPillStyle(item.paymentStatus);
        const isPaid = item.paymentStatus === PAYMENT_STATES.PAID;
        const canConfirm =
          isApproved &&
          !isPaid &&
          submittingId !== item.bookingId &&
          [PAYMENT_STATES.PENDING, PAYMENT_STATES.AWAITING_CONFIRMATION].includes(item.paymentStatus);

        return (
          <div
            key={item.bookingId}
            className="rm-card"
            style={{
              padding: compact ? '12px' : '14px',
              borderRadius: 16,
              border: '1.5px solid var(--rm-border, #C8E2CF)',
              background: 'var(--rm-surface-card, #FFFFFF)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--rm-text-primary, #051F20)' }}>
                  {item.passengerName}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-muted, #527366)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {item.routeLabel}
                </div>
                <div style={{ fontSize: '0.68rem', fontFamily: 'monospace', color: 'var(--rm-text-muted, #527366)', marginTop: 2 }}>
                  Booking #{String(item.bookingId).slice(-8).toUpperCase()}
                </div>
              </div>

              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#235347' }}>
                  {formatInrFromPaise(item.amountInPaise)}
                </div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.70rem', fontWeight: 700, color: 'var(--rm-text-secondary, #527366)', marginTop: 2 }}>
                  {item.paymentMethod === STAGE_C1_PAYMENT_METHODS.CASH ? <Banknote size={13} /> : <Smartphone size={13} />}
                  <span>{methodLabel(item.paymentMethod)}</span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '0.70rem',
                  fontWeight: 800,
                  padding: '4px 10px',
                  borderRadius: 10,
                  background: pill.bg,
                  border: `1px solid ${pill.border}`,
                  color: pill.color,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                {isPaid ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                <span>{pill.label}</span>
              </span>

              {isPaid ? (
                <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#15803D', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <ShieldCheck size={13} />
                  <span>Captain Manual Confirmation</span>
                </span>
              ) : (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {item.paymentStatus === PAYMENT_STATES.AWAITING_CONFIRMATION && isApproved && (
                    <button
                      type="button"
                      disabled={submittingId === item.bookingId}
                      onClick={() => {
                        setActionError('');
                        setRejectTarget(item);
                      }}
                      style={{
                        height: 36,
                        padding: '0 10px',
                        borderRadius: 12,
                        border: '1px solid #FCA5A5',
                        background: '#FEF2F2',
                        color: '#B91C1C',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      Not Received
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!canConfirm}
                    onClick={() => {
                      setActionError('');
                      setConfirmTarget(item);
                    }}
                    style={{
                      height: 36,
                      padding: '0 14px',
                      borderRadius: 12,
                      border: 'none',
                      background: canConfirm ? '#235347' : '#CBD5E1',
                      color: canConfirm ? '#DAF1DE' : '#64748B',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      cursor: canConfirm ? 'pointer' : 'not-allowed',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    {submittingId === item.bookingId ? <Loader2 size={14} className="spin" /> : <Wallet size={14} />}
                    <span>
                      {item.paymentStatus === PAYMENT_STATES.PROCESSING
                        ? 'Passenger Paying...'
                        : 'Confirm Payment Received'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Confirmation Dialog */}
      {confirmTarget && (
        <div
          onClick={() => !submittingId && setConfirmTarget(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 31, 32, 0.72)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 380,
              background: 'var(--rm-surface, #FFFFFF)',
              borderRadius: 22,
              padding: 20,
              border: '1px solid var(--rm-border, #C8E2CF)',
              boxShadow: '0 20px 40px rgba(0,0,0,0.25)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900, color: 'var(--rm-text-primary, #051F20)' }}>
                Confirm Payment Received
              </h4>
              <button
                type="button"
                disabled={Boolean(submittingId)}
                onClick={() => setConfirmTarget(null)}
                style={{ background: 'none', border: 'none', color: 'var(--rm-text-muted)', cursor: 'pointer' }}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.80rem', color: 'var(--rm-text-secondary, #527366)', lineHeight: 1.45, marginBottom: 14 }}>
              Confirm only after verifying actual {methodLabel(confirmTarget.paymentMethod)} receipt of{' '}
              <strong>{formatInrFromPaise(confirmTarget.amountInPaise)}</strong> from{' '}
              <strong>{confirmTarget.passengerName}</strong>.
              {confirmTarget.paymentMethod === STAGE_C1_PAYMENT_METHODS.DIRECT_UPI &&
                ' Please check your bank or UPI app before confirming — manual confirmation is not bank/gateway verification.'}
            </p>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                disabled={Boolean(submittingId)}
                onClick={() => setConfirmTarget(null)}
                className="btn btn-outline-secondary flex-fill fw-bold"
                style={{ borderRadius: 12, minHeight: 42 }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(submittingId)}
                onClick={handleConfirmPayment}
                className="btn flex-fill fw-bold d-flex align-items-center justify-content-center gap-2"
                style={{ background: '#235347', color: '#DAF1DE', borderRadius: 12, minHeight: 42 }}
              >
                {submittingId ? <Loader2 size={15} className="spin" /> : <CheckCircle2 size={15} />}
                <span>{submittingId ? 'Confirming...' : 'Yes, Received'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reconciliation Dialog: Not Received */}
      {rejectTarget && (
        <div
          onClick={() => !submittingId && setRejectTarget(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 31, 32, 0.72)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 380,
              background: 'var(--rm-surface, #FFFFFF)',
              borderRadius: 22,
              padding: 20,
              border: '1px solid var(--rm-border, #C8E2CF)',
              boxShadow: '0 20px 40px rgba(0,0,0,0.25)'
            }}
          >
            <h4 style={{ margin: '0 0 8px 0', fontSize: '1.05rem', fontWeight: 900, color: '#B91C1C' }}>
              Payment Not Received?
            </h4>
            <p style={{ fontSize: '0.80rem', color: 'var(--rm-text-secondary, #527366)', lineHeight: 1.45, marginBottom: 14 }}>
              Check your bank/UPI app or cash first. Marking{' '}
              <strong>{formatInrFromPaise(rejectTarget.amountInPaise)}</strong> from{' '}
              <strong>{rejectTarget.passengerName}</strong> as not received will allow the passenger to retry UPI or switch to Cash.
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                disabled={Boolean(submittingId)}
                onClick={() => setRejectTarget(null)}
                className="btn btn-outline-secondary flex-fill fw-bold"
                style={{ borderRadius: 12, minHeight: 42 }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(submittingId)}
                onClick={handleMarkNotReceived}
                className="btn btn-danger flex-fill fw-bold"
                style={{ borderRadius: 12, minHeight: 42 }}
              >
                {submittingId ? 'Updating...' : 'Allow Retry / Cash'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
