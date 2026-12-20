// ==============================================================================
// SCREEN 19: RIDE COMPLETED, RECEIPT & IMPACT SUMMARY (SECTION 13)
// Displays real journey distance, duration, fare, payment method, captain details
// and CO2 impact with seamless navigation to rating screen (Screen 20).
// ==============================================================================
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { CheckCircle2, Leaf, Car, Receipt, ArrowRight, Clock, ShieldCheck, Wallet } from 'lucide-react';
import confetti from 'canvas-confetti';
import { paymentService, PAYMENT_STATES } from '../../services/paymentService';
import { rideRequestService } from '../../services/rideRequestService';

export const Screen19_RideCompleted = () => {
  const { t } = useTranslation();
  const {
    goToScreen,
    confirmedRide,
    selectedDriver,
    activeRide,
    activePaymentBookingId,
    openPaymentForBooking,
    openTransactionDetails,
    completeActiveBooking
  } = useRideMesh();

  const ride = confirmedRide || activeRide?.driver || selectedDriver || {
    driverName: 'Captain',
    avatar: '',
    vehicle: 'RideMesh Vehicle',
    plate: '',
    cost: 0,
    distanceKm: 0,
    durationMin: 0,
    paymentMethod: 'DIRECT_UPI'
  };

  const bookingId = activePaymentBookingId || confirmedRide?.bookingId || activeRide?.id || null;
  const [paymentDoc, setPaymentDoc] = useState(null);
  const [bookingDoc, setBookingDoc] = useState(null);

  useEffect(() => {
    if (!bookingId) return undefined;
    const unsubPay = paymentService.subscribeBookingPayment(bookingId, (docData) => {
      setPaymentDoc(docData || null);
    });
    const unsubReq = rideRequestService.subscribeRequest(bookingId, (reqData) => {
      setBookingDoc(reqData || null);
    });
    return () => {
      if (typeof unsubPay === 'function') unsubPay();
      if (typeof unsubReq === 'function') unsubReq();
    };
  }, [bookingId]);

  const distanceKm = bookingDoc?.distanceKm || ride.distanceKm || activeRide?.distanceKm || 0;
  const durationMin = bookingDoc?.durationMin || ride.durationMin || activeRide?.durationMin || 0;
  const receiptFrom = bookingDoc?.pickupPoint || bookingDoc?.from || activeRide?.pickup?.name || activeRide?.from || ride.from || '';
  const receiptTo = bookingDoc?.destination || activeRide?.to || ride.to || '';
  const totalFare =
    Number.isInteger(paymentDoc?.amountInPaise) && paymentDoc.amountInPaise > 0
      ? paymentDoc.amountInPaise / 100
      : (bookingDoc?.estimatedCost || ride.cost || activeRide?.cost || 0);
  const co2SavedKg = Number((distanceKm * 0.095).toFixed(1));
  const isPaid = paymentDoc?.paymentStatus === PAYMENT_STATES.PAID;

  useEffect(() => {
    if (completeActiveBooking && (activeRide || confirmedRide)) {
      completeActiveBooking();
    }
    try {
      confetti({
        particleCount: 70,
        spread: 65,
        origin: { y: 0.6 },
        colors: ['#2864F0', '#35D6B0', '#101B35', '#F59E0B']
      });
    } catch { }
  }, []);

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--rm-bg)', justifyContent: 'space-between', overflowY: 'auto' }}>
      <div>
        <AndroidStatusBar />

        <div style={{ padding: '24px 20px 0 20px', textAlign: 'center' }}>
          <div
            style={{
              width: 78,
              height: 78,
              borderRadius: '50%',
              background: 'var(--rm-green-light, #ECFDF5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px auto',
              border: '3px solid #10B981',
              boxShadow: '0 8px 24px rgba(16, 185, 129, 0.22)'
            }}
          >
            <CheckCircle2 size={44} color="#059669" />
          </div>

          <h2 style={{ fontFamily: 'var(--rm-font-display)', fontSize: '1.6rem', fontWeight: '800', color: 'var(--rm-text-primary)', marginBottom: 4 }}>
            {t('status.rideCompleted')}
          </h2>
          <p style={{ fontSize: '0.88rem', color: 'var(--rm-text-secondary)', marginBottom: receiptFrom && receiptTo ? 6 : 20 }}>
            {distanceKm} km • ~{durationMin} min journey
          </p>
          {receiptFrom && receiptTo && (
            <p style={{ fontSize: '0.80rem', fontWeight: '700', color: 'var(--rm-text-primary)', marginBottom: 16 }}>
              {receiptFrom} → {receiptTo}
            </p>
          )}

          {/* Captain Details Card */}
          <div className="rm-card" style={{ padding: '12px 14px', marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', textAlign: 'left' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {ride.avatar ? (
                <img
                  src={ride.avatar}
                  alt={ride.driverName || 'Captain'}
                  style={{ width: 42, height: 42, borderRadius: 12, objectFit: 'cover' }}
                />
              ) : (
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 12,
                    background: 'var(--rm-primary-light, #EFF6FF)',
                    color: 'var(--rm-primary, #2864F0)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: '800',
                    fontSize: '0.9rem'
                  }}
                >
                  {(ride.driverName || 'RM').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontSize: '0.90rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
                    {ride.driverName || 'Assigned Captain'}
                  </span>
                  <ShieldCheck size={14} color="#35D6B0" />
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-secondary)' }}>
                  {ride.vehicle || 'RideMesh Vehicle'} {ride.plate ? `• ${ride.plate}` : ''}
                </div>
              </div>
            </div>
            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: isPaid ? '#059669' : 'var(--rm-primary)' }}>
              {paymentDoc?.paymentMethod || ride.paymentMethod || 'DIRECT_UPI'} • {paymentDoc?.paymentStatus || 'PENDING'}
            </span>
          </div>

          {/* Receipt & Impact Metrics Card */}
          <div className="rm-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--rm-primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--rm-primary)' }}>
                  <Receipt size={17} />
                </div>
                <span style={{ fontSize: '0.88rem', color: 'var(--rm-text-secondary)', fontWeight: '600' }}>Total Fare Receipt</span>
              </div>
              <span style={{ fontSize: '1.22rem', fontWeight: '900', color: 'var(--rm-primary)' }}>₹{totalFare}</span>
            </div>

            <div style={{ height: 1, background: 'var(--rm-border-subtle)' }} />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--rm-surface-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--rm-text-secondary)' }}>
                  <Clock size={17} />
                </div>
                <span style={{ fontSize: '0.86rem', color: 'var(--rm-text-secondary)', fontWeight: '500' }}>Duration & Distance</span>
              </div>
              <span style={{ fontSize: '0.92rem', fontWeight: '700', color: 'var(--rm-text-primary)' }}>{durationMin} min • {distanceKm} km</span>
            </div>

            <div style={{ height: 1, background: 'var(--rm-border-subtle)' }} />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--rm-green-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
                  <Leaf size={17} />
                </div>
                <span style={{ fontSize: '0.86rem', color: 'var(--rm-text-secondary)', fontWeight: '500' }}>CO₂ Saved</span>
              </div>
              <span style={{ fontSize: '1rem', fontWeight: '800', color: '#059669' }}>{co2SavedKg} kg</span>
            </div>

            <div style={{ height: 1, background: 'var(--rm-border-subtle)' }} />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--rm-green-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
                  <Car size={17} />
                </div>
                <span style={{ fontSize: '0.86rem', color: 'var(--rm-text-secondary)', fontWeight: '500' }}>Vehicles Avoided</span>
              </div>
              <span style={{ fontSize: '1rem', fontWeight: '800', color: '#059669' }}>1</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom CTA Buttons */}
      <div style={{ padding: '20px 20px calc(24px + env(safe-area-inset-bottom, 0px)) 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {isPaid && bookingId && (
          <button
            type="button"
            className="rm-btn rm-btn-primary"
            onClick={() => openTransactionDetails(bookingId, 'receipt')}
          >
            <Receipt size={18} />
            <span>View Digital Receipt &amp; PDF</span>
          </button>
        )}

        {!isPaid && bookingId && (
          <button
            type="button"
            className="rm-btn rm-btn-primary"
            onClick={() => openPaymentForBooking(bookingId)}
          >
            <Wallet size={18} />
            <span>Complete Ride Payment</span>
          </button>
        )}

        <button className={!isPaid && !bookingId ? 'rm-btn rm-btn-primary' : 'rm-btn rm-btn-secondary'} onClick={() => goToScreen(20)}>
          <span>Rate & Review Captain</span>
          <ArrowRight size={18} />
        </button>

        <button className="rm-btn rm-btn-ghost" onClick={() => goToScreen(8)}>
          Back to Home
        </button>
      </div>
    </div>
  );
};
