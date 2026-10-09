// ==============================================================================
// SCREEN 30: PAYMENT GATEWAY (PASSENGER FLOW - SCREEN 5 IN REFERENCE POSTER)
// Exactly matches reference mockup:
// Top: Back arrow + "Payment"
// Card: "Ride Fare" | "₹60" | "Per seat"
// Section: "Select Payment Method"
// Methods:
// 1. UPI (GPay, PhonePe, Paytm) [Selected]
// 2. Credit / Debit Card (VISA, Mastercard)
// 3. Wallet (PhonePe, Paytm)
// 4. Net Banking
// Primary CTA: "Pay ₹60"
// Subtext: "🔒 Secured by Razorpay"
// ==============================================================================
import React, { useState } from 'react';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { ScreenHeader } from '../common/ScreenHeader';
import {
  ShieldCheck,
  Lock,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  Smartphone,
  Wallet,
  Building,
  ArrowRight,
  Sparkles
} from 'lucide-react';
import { paymentService, PAYMENT_METHODS, PAYMENT_STATUS } from '../../services/paymentService';

export const Screen30_Payment = () => {
  const {
    selectedDriver,
    searchParams,
    user,
    goToScreen,
    setConfirmedRide,
    setHasActiveRide
  } = useRideMesh();

  const driver = selectedDriver || {
    id: 'ride_1',
    driverName: 'Rahul Sharma',
    avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150',
    cost: 60,
    vehicle: 'Hyundai i20',
    plate: 'UP16AB1234',
    rating: 4.8
  };

  const fareAmount = driver.cost || 60;
  const seats = searchParams?.passengers || 1;
  const totalAmount = fareAmount * seats;

  const [selectedMethod, setSelectedMethod] = useState(PAYMENT_METHODS.UPI);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentSuccessData, setPaymentSuccessData] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const handlePay = async () => {
    setIsProcessing(true);
    setErrorMsg('');

    try {
      // 1. Create order
      const order = await paymentService.createPaymentOrder({
        rideId: driver.id || 'ride_1',
        amount: totalAmount,
        passengerId: user?.uid || 'passenger_default',
        driverId: driver.driverId || driver.id || 'driver_default',
        passengerName: user?.name || 'Mohd Rehan'
      });

      // 2. Process via Razorpay architecture
      await paymentService.processPayment({
        order,
        method: selectedMethod,
        user,
        onSuccess: (verified) => {
          setIsProcessing(false);
          setPaymentSuccessData(verified);

          // Update active confirmed ride in context
          setHasActiveRide(true);
          setConfirmedRide({
            id: verified.bookingId,
            rideId: driver.id || 'ride_1',
            driverName: driver.driverName || 'Rahul Sharma',
            driverAvatar: driver.avatar || 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150',
            driverRating: driver.rating || 4.8,
            vehicle: driver.vehicle || 'Hyundai i20',
            plate: driver.plate || 'UP16AB1234',
            from: searchParams?.from || 'Galgotias University',
            to: searchParams?.to || 'Noida Sector 62',
            time: driver.time || '08:30 AM',
            cost: totalAmount,
            seats,
            paymentStatus: PAYMENT_STATUS.SUCCESS,
            paymentId: verified.paymentId,
            bookingId: verified.bookingId
          });
        },
        onFailure: (err) => {
          setIsProcessing(false);
          setErrorMsg(err?.error || 'Payment could not be completed. Please try again.');
        }
      });
    } catch (err) {
      setIsProcessing(false);
      setErrorMsg('Payment gateway error. Please verify your connection.');
    }
  };

  const handleProceedToTracking = () => {
    setPaymentSuccessData(null);
    goToScreen(15); // Screen 15: Live Tracking
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#F8FAFC',
        justifyContent: 'space-between',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <div style={{ flex: 1, overflowY: 'auto' }}>
        <AndroidStatusBar />
        <ScreenHeader
          title="Payment"
          showBack={true}
          onBack={() => goToScreen(11)} // Return to Ride Details
        />

        <div style={{ padding: '16px 20px 24px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Top Fare Summary Card (Exact match to reference poster) */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: 20,
              padding: '20px',
              border: '1px solid #E2E8F0',
              boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div>
              <div style={{ fontSize: '0.94rem', fontWeight: '700', color: '#1E293B' }}>
                Ride Fare
              </div>
              <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: 2 }}>
                Per seat
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '2rem', fontWeight: '900', color: '#0F172A', lineHeight: 1 }}>
                ₹{fareAmount}
              </div>
              {seats > 1 && (
                <div style={{ fontSize: '0.74rem', color: '#2563EB', fontWeight: '700', marginTop: 4 }}>
                  Total: ₹{totalAmount} ({seats} seats)
                </div>
              )}
            </div>
          </div>

          {/* Error Message */}
          {errorMsg && (
            <div
              style={{
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#DC2626',
                borderRadius: 14,
                padding: '10px 14px',
                fontSize: '0.82rem',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <AlertCircle size={18} flexShrink={0} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Section: Select Payment Method */}
          <div>
            <h3
              style={{
                fontFamily: 'var(--rm-font-display)',
                fontSize: '1.05rem',
                fontWeight: '800',
                color: '#0F172A',
                margin: '6px 0 14px 2px'
              }}
            >
              Select Payment Method
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Option 1: UPI (GPay, PhonePe, Paytm) */}
              <div
                onClick={() => setSelectedMethod(PAYMENT_METHODS.UPI)}
                style={{
                  background: '#FFFFFF',
                  border: `2px solid ${selectedMethod === PAYMENT_METHODS.UPI ? '#2563EB' : '#E2E8F0'}`,
                  borderRadius: 18,
                  padding: '16px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  boxShadow: selectedMethod === PAYMENT_METHODS.UPI ? '0 4px 16px rgba(37, 99, 235, 0.1)' : 'none'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {/* Custom Radio Button */}
                  <div
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      border: `2px solid ${selectedMethod === PAYMENT_METHODS.UPI ? '#2563EB' : '#CBD5E1'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    {selectedMethod === PAYMENT_METHODS.UPI && (
                      <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#2563EB' }} />
                    )}
                  </div>

                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '0.94rem', fontWeight: '800', color: '#0F172A' }}>
                      UPI (GPay, PhonePe, Paytm)
                    </div>
                  </div>
                </div>

                {/* Sub-logos: GPay, PhonePe, Paytm */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, marginLeft: 34 }}>
                  <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '4px 10px', fontSize: '0.72rem', fontWeight: '800', color: '#1E293B', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ color: '#4285F4' }}>G</span>Pay
                  </div>
                  <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '4px 10px', fontSize: '0.72rem', fontWeight: '800', color: '#5F259F' }}>
                    PhonePe
                  </div>
                  <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '4px 10px', fontSize: '0.72rem', fontWeight: '800', color: '#00BAF2' }}>
                    Paytm
                  </div>
                </div>
              </div>

              {/* Option 2: Credit / Debit Card (VISA, Mastercard) */}
              <div
                onClick={() => setSelectedMethod(PAYMENT_METHODS.CARD)}
                style={{
                  background: '#FFFFFF',
                  border: `2px solid ${selectedMethod === PAYMENT_METHODS.CARD ? '#2563EB' : '#E2E8F0'}`,
                  borderRadius: 18,
                  padding: '16px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  boxShadow: selectedMethod === PAYMENT_METHODS.CARD ? '0 4px 16px rgba(37, 99, 235, 0.1)' : 'none'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      border: `2px solid ${selectedMethod === PAYMENT_METHODS.CARD ? '#2563EB' : '#CBD5E1'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    {selectedMethod === PAYMENT_METHODS.CARD && (
                      <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#2563EB' }} />
                    )}
                  </div>

                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '0.94rem', fontWeight: '800', color: '#0F172A' }}>
                      Credit / Debit Card
                    </div>
                  </div>
                </div>

                {/* Sub-logos: VISA, Mastercard */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, marginLeft: 34 }}>
                  <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '4px 10px', fontSize: '0.72rem', fontWeight: '900', color: '#1A1F71', letterSpacing: '0.05em' }}>
                    VISA
                  </div>
                  <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '4px 10px', fontSize: '0.72rem', fontWeight: '800', color: '#EB001B', display: 'flex', alignItems: 'center', gap: 2 }}>
                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#EB001B', display: 'inline-block' }} />
                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#F79E1B', display: 'inline-block', marginLeft: -6 }} />
                    Mastercard
                  </div>
                </div>
              </div>

              {/* Option 3: Wallet */}
              <div
                onClick={() => setSelectedMethod(PAYMENT_METHODS.WALLET)}
                style={{
                  background: '#FFFFFF',
                  border: `2px solid ${selectedMethod === PAYMENT_METHODS.WALLET ? '#2563EB' : '#E2E8F0'}`,
                  borderRadius: 18,
                  padding: '16px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  boxShadow: selectedMethod === PAYMENT_METHODS.WALLET ? '0 4px 16px rgba(37, 99, 235, 0.1)' : 'none'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      border: `2px solid ${selectedMethod === PAYMENT_METHODS.WALLET ? '#2563EB' : '#CBD5E1'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    {selectedMethod === PAYMENT_METHODS.WALLET && (
                      <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#2563EB' }} />
                    )}
                  </div>

                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '0.94rem', fontWeight: '800', color: '#0F172A' }}>
                      Wallet
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, marginLeft: 34 }}>
                  <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '4px 10px', fontSize: '0.72rem', fontWeight: '800', color: '#5F259F' }}>
                    PhonePe
                  </div>
                  <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '4px 10px', fontSize: '0.72rem', fontWeight: '800', color: '#00BAF2' }}>
                    Paytm
                  </div>
                </div>
              </div>

              {/* Option 4: Net Banking */}
              <div
                onClick={() => setSelectedMethod(PAYMENT_METHODS.NETBANKING)}
                style={{
                  background: '#FFFFFF',
                  border: `2px solid ${selectedMethod === PAYMENT_METHODS.NETBANKING ? '#2563EB' : '#E2E8F0'}`,
                  borderRadius: 18,
                  padding: '16px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  boxShadow: selectedMethod === PAYMENT_METHODS.NETBANKING ? '0 4px 16px rgba(37, 99, 235, 0.1)' : 'none'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      border: `2px solid ${selectedMethod === PAYMENT_METHODS.NETBANKING ? '#2563EB' : '#CBD5E1'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    {selectedMethod === PAYMENT_METHODS.NETBANKING && (
                      <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#2563EB' }} />
                    )}
                  </div>

                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '0.94rem', fontWeight: '800', color: '#0F172A' }}>
                      Net Banking
                    </div>
                  </div>

                  <Building size={18} color="#64748B" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Action Footer: Primary Pay Button + Razorpay Security Badge */}
      <div
        style={{
          padding: '14px 20px 24px 20px',
          background: '#FFFFFF',
          borderTop: '1px solid #E2E8F0',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10
        }}
      >
        <button
          className="rm-btn rm-btn-primary"
          onClick={handlePay}
          disabled={isProcessing}
          style={{
            height: 52,
            borderRadius: 26,
            fontSize: '1.05rem',
            fontWeight: '800',
            letterSpacing: '0.01em',
            boxShadow: '0 8px 24px rgba(37, 99, 235, 0.35)'
          }}
        >
          {isProcessing ? 'Processing Payment...' : `Pay ₹${totalAmount}`}
        </button>

        {/* Secured by Razorpay badge from poster */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: '#64748B', fontWeight: '600' }}>
          <Lock size={13} color="#2563EB" />
          <span>Secured by Razorpay</span>
        </div>
      </div>

      {/* Payment Success Confirmation Modal */}
      {paymentSuccessData && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            zIndex: 100
          }}
        >
          <div
            style={{
              width: '100%',
              background: '#FFFFFF',
              borderRadius: 26,
              padding: '28px 20px',
              textAlign: 'center',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)',
              border: '1px solid #E2E8F0'
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: '#DCFCE7',
                color: '#16A34A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px auto',
                border: '2px solid #86EFAC'
              }}
            >
              <CheckCircle2 size={38} />
            </div>

            <h3 style={{ fontSize: '1.35rem', fontWeight: '900', color: '#0F172A', marginBottom: 4 }}>
              Payment Successful!
            </h3>
            <p style={{ fontSize: '0.84rem', color: '#64748B', marginBottom: 16 }}>
              Your seat with <strong>{driver.driverName || 'Rahul Sharma'}</strong> is confirmed.
            </p>

            {/* Receipt Summary Strip */}
            <div
              style={{
                background: '#F8FAFC',
                borderRadius: 14,
                padding: '14px',
                border: '1px solid #E2E8F0',
                marginBottom: 20,
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                gap: 6
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                <span style={{ color: '#64748B' }}>Booking ID:</span>
                <strong style={{ color: '#0F172A', fontFamily: 'monospace' }}>{paymentSuccessData.bookingId}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                <span style={{ color: '#64748B' }}>Payment ID:</span>
                <strong style={{ color: '#0F172A', fontFamily: 'monospace' }}>{paymentSuccessData.paymentId}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                <span style={{ color: '#64748B' }}>Amount Paid:</span>
                <strong style={{ color: '#16A34A', fontSize: '0.92rem' }}>₹{paymentSuccessData.amount}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                <span style={{ color: '#64748B' }}>Method:</span>
                <strong style={{ color: '#0F172A' }}>{paymentSuccessData.method}</strong>
              </div>
            </div>

            <button
              className="rm-btn rm-btn-primary"
              onClick={handleProceedToTracking}
              style={{ height: 48, borderRadius: 24, fontSize: '0.96rem', fontWeight: '800' }}
            >
              <span>View Live Ride Tracking</span>
              <ArrowRight size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
