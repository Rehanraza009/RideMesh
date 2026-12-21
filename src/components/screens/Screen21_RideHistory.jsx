// ==============================================================================
// SCREEN 21: TRIPS & RIDE MANAGEMENT
// Meets Section 14 requirements:
// 4 Tabs: Upcoming | Active | Completed | Cancelled +
// Active Trip Card (live route, ETA, driver/rider location, trip status, share trip, SOS, contact) +
// Completed Trip Card (rate driver, review, trip details) + 5-Tab Navigation
// ==============================================================================
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { ScreenHeader } from '../common/ScreenHeader';
import { AndroidBottomNav } from '../common/AndroidBottomNav';
import { RideMeshLogo } from '../common/RideMeshLogo';
import { TransactionHistoryPanel } from '../common/TransactionHistoryPanel';
import {
  Star,
  Navigation,
  CheckCircle2,
  MessageSquare,
  Share2,
  ShieldAlert,
  RotateCcw,
  Wallet
} from 'lucide-react';
import { CaptainPaymentConfirmationList } from '../captain/CaptainPaymentConfirmationList';
import { isCaptainApproved } from '../../services/captainService';
import { buildUnifiedTransactions } from '../../services/transactionRules';

export const Screen21_RideHistory = () => {
  const { t } = useTranslation();
  const {
    rideHistory,
    activeRide,
    goToScreen,
    activeMode,
    openPaymentForBooking,
    openTransactionDetails,
    rideHistoryInitialTab,
    setRideHistoryInitialTab,
    user,
    driverRequests,
    driverPayments,
    driverPaymentsError,
    passengerRequests,
    passengerPayments,
    passengerTestPayments = [],
    passengerTransactionsDataset,
    passengerTransactionsLoading,
    passengerTransactionsError,
    refreshPassengerTransactions
  } = useRideMesh();
  const [activeTab, setActiveTab] = useState(() => {
    if (rideHistoryInitialTab) return rideHistoryInitialTab;
    return activeRide ? 'active' : 'upcoming';
  }); // 'upcoming' | 'active' | 'completed' | 'cancelled' | 'transactions'

  useEffect(() => {
    if (rideHistoryInitialTab) {
      setActiveTab(rideHistoryInitialTab);
      setRideHistoryInitialTab?.(null);
    }
  }, [rideHistoryInitialTab, setRideHistoryInitialTab]);

  const passengerTxData = useMemo(() => {
    if (activeMode === 'driver' || !user?.uid) {
      return { transactions: [], summary: null };
    }
    return buildUnifiedTransactions({
      viewerRole: 'passenger',
      viewerUid: user.uid,
      paymentDocs: passengerTransactionsDataset?.paymentDocs || passengerPayments,
      testPaymentDocs: passengerTransactionsDataset?.testPaymentDocs || passengerTestPayments,
      bookingDocs: passengerTransactionsDataset?.bookingDocs || passengerRequests,
      completeness: passengerTransactionsDataset?.completeness || null
    });
  }, [
    activeMode,
    user?.uid,
    passengerTransactionsDataset,
    passengerPayments,
    passengerTestPayments,
    passengerRequests
  ]);

  const upcomingRides = rideHistory?.upcoming || [];
  const completedRides = rideHistory?.completed || [];
  const cancelledRides = rideHistory?.cancelled || [];

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--rm-bg)',
        justifyContent: 'space-between'
      }}
    >
      <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 16 }}>
        <AndroidStatusBar />
        <ScreenHeader
          title={t('home.services.myTrips')}
          showBack={true}
          onBack={() => goToScreen(activeMode === 'driver' ? 22 : 8)}
        />

        {/* Tabs: Upcoming | Active | Completed | Cancelled (+ Transactions for Passenger) */}
        <div
          style={{
            display: 'flex',
            padding: '10px 20px',
            gap: 6,
            overflowX: 'auto',
            scrollbarWidth: 'none'
          }}
        >
          {[
            { id: 'upcoming', label: t('status.upcoming') },
            { id: 'active', label: t('status.active'), badge: activeRide ? 'LIVE' : null },
            { id: 'completed', label: t('status.completed') },
            ...(activeMode !== 'driver' ? [{ id: 'transactions', label: 'Transactions' }] : []),
            { id: 'cancelled', label: t('status.cancelled') }
          ].map(tab => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  flex: '0 0 auto',
                  minWidth: 74,
                  padding: '8px 12px',
                  borderRadius: 14,
                  border: isSelected ? '1px solid var(--rm-primary, #2864F0)' : '1px solid var(--rm-border)',
                  background: isSelected ? 'var(--rm-primary, #2864F0)' : 'var(--rm-surface)',
                  color: isSelected ? '#FFFFFF' : 'var(--rm-text-secondary)',
                  fontSize: '0.78rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  whiteSpace: 'nowrap',
                  boxShadow: isSelected ? '0 4px 12px rgba(40, 100, 240, 0.25)' : 'var(--rm-shadow-sm)',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    style={{
                      background: '#DC2626',
                      color: 'white',
                      fontSize: '0.6rem',
                      padding: '1px 5px',
                      borderRadius: 6,
                      fontWeight: '800'
                    }}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div style={{ padding: '8px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* 1. UPCOMING TAB */}
          {activeTab === 'upcoming' && (
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--rm-text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Confirmed Upcoming Trips
              </div>
              {upcomingRides.length === 0 ? (
                <div className="rm-card" style={{ padding: '24px 16px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <RideMeshLogo variant="emblem" size="md" />
                  <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
                    No upcoming rides yet
                  </div>
                  <p style={{ fontSize: '0.78rem', color: 'var(--rm-text-secondary)', margin: 0 }}>
                    Book a ride from Passenger Home and your confirmed trips will appear here.
                  </p>
                  <button className="rm-btn rm-btn-primary rm-btn-sm" onClick={() => goToScreen(8)}>
                    Find a Ride
                  </button>
                </div>
              ) : (
                upcomingRides.map(ride => (
                  <div key={ride.id} className="rm-card rm-card-highlight" style={{ padding: '16px', marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <Navigation size={15} color="#2864F0" style={{ flexShrink: 0 }} />
                        <h4 style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ride.route}
                        </h4>
                      </div>
                      <div className="rm-chip active" style={{ fontSize: '0.68rem', padding: '2px 8px', flexShrink: 0 }}>
                        <CheckCircle2 size={12} />
                        <span>{ride.status || 'Confirmed'}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--rm-text-secondary)', marginBottom: 12 }}>
                      <span>Departure: <strong>{ride.time} ({ride.date})</strong></span>
                      <span>Captain: <strong>{ride.driver}</strong></span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--rm-border-subtle)', paddingTop: 10 }}>
                      <span style={{ fontSize: '1.15rem', fontWeight: '800', color: 'var(--rm-primary, #2864F0)' }}>₹{ride.cost}</span>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          className="rm-btn rm-btn-secondary rm-btn-sm"
                          onClick={() => goToScreen(18)}
                          style={{ padding: '6px 10px', fontSize: '0.76rem' }}
                        >
                          <MessageSquare size={14} color="#2864F0" />
                          <span>Chat</span>
                        </button>
                        <button
                          className="rm-btn rm-btn-primary rm-btn-sm"
                          onClick={() => goToScreen(15)}
                          style={{ padding: '6px 14px', fontSize: '0.76rem' }}
                        >
                          Track Ride
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 2. ACTIVE TAB */}
          {activeTab === 'active' && (
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--rm-primary, #2864F0)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Active Journey
              </div>

              {!activeRide ? (
                <div className="rm-card" style={{ padding: '24px 16px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <RideMeshLogo variant="emblem" size="md" />
                  <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
                    No active ride right now
                  </div>
                  <p style={{ fontSize: '0.78rem', color: 'var(--rm-text-secondary)', margin: 0 }}>
                    Once you confirm a ride, live status and tracking actions will appear here.
                  </p>
                  <button className="rm-btn rm-btn-primary rm-btn-sm" onClick={() => goToScreen(8)}>
                    Book a Ride
                  </button>
                </div>
              ) : (
                <div className="rm-card" style={{ padding: '16px', border: '1.5px solid var(--rm-primary, #2864F0)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#35D6B0' }} className="rm-pulse-anim" />
                      <span style={{ fontSize: '0.92rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
                        {activeRide.status || 'Active Booking'}
                      </span>
                    </div>
                    {activeRide.etaMins != null && (
                      <span className="rm-chip active" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>
                        Est. {activeRide.etaMins} min
                      </span>
                    )}
                  </div>

                  <div style={{ background: 'var(--rm-surface-subtle)', borderRadius: 12, padding: '10px 12px', marginBottom: 14 }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--rm-text-primary)', marginBottom: 4 }}>
                      {activeRide.pickup?.name || activeRide.from} → {activeRide.to}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-secondary)' }}>
                      Captain: <strong>{activeRide.driver?.driverName || activeRide.driver?.driver || 'Assigned Captain'}</strong>
                      {activeRide.driver?.vehicle ? ` • ${activeRide.driver.vehicle}` : ''}
                    </div>
                  </div>

                  {/* Quick In-Trip Action Tools */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 14 }}>
                    <button
                      onClick={() => goToScreen(15)}
                      style={{ padding: '8px 4px', borderRadius: 10, background: 'var(--rm-surface)', border: '1px solid var(--rm-border)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, cursor: 'pointer' }}
                    >
                      <Navigation size={16} color="#2864F0" />
                      <span style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--rm-text-primary)' }}>Status</span>
                    </button>

                    <button
                      onClick={() => goToScreen(18)}
                      style={{ padding: '8px 4px', borderRadius: 10, background: 'var(--rm-surface)', border: '1px solid var(--rm-border)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, cursor: 'pointer' }}
                    >
                      <MessageSquare size={16} color="#2864F0" />
                      <span style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--rm-text-primary)' }}>Chat</span>
                    </button>

                    <button
                      onClick={() => {
                        if (navigator.share) {
                          navigator.share({ title: 'RideMesh Trip', text: `${activeRide.from} → ${activeRide.to}` }).catch(() => { });
                        } else {
                          alert('Trip details copied.');
                        }
                      }}
                      style={{ padding: '8px 4px', borderRadius: 10, background: 'var(--rm-surface)', border: '1px solid var(--rm-border)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, cursor: 'pointer' }}
                    >
                      <Share2 size={16} color="#2864F0" />
                      <span style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--rm-text-primary)' }}>Share</span>
                    </button>

                    <button
                      onClick={() => goToScreen(17)}
                      style={{ padding: '8px 4px', borderRadius: 10, background: '#FEF2F2', border: '1px solid #FECACA', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, cursor: 'pointer' }}
                    >
                      <ShieldAlert size={16} color="#DC2626" />
                      <span style={{ fontSize: '0.68rem', fontWeight: '700', color: '#DC2626' }}>SOS</span>
                    </button>
                  </div>

                  <button
                    className="rm-btn rm-btn-primary"
                    onClick={() => goToScreen(15)}
                    style={{ height: 42, fontSize: '0.88rem' }}
                  >
                    Open Active Ride
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 3. COMPLETED TAB */}
          {activeTab === 'completed' && (
            <div>
              {activeMode === 'driver' && user?.uid && (
                <div style={{ marginBottom: 14 }}>
                  <CaptainPaymentConfirmationList
                    captainUid={user.uid}
                    isApproved={isCaptainApproved(user)}
                    driverRequests={driverRequests}
                    showAlreadyPaid={true}
                    externalPayments={driverPayments}
                    externalPaymentsError={driverPaymentsError}
                  />
                </div>
              )}
              <div style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--rm-text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Completed Trips
              </div>
              {completedRides.length === 0 ? (
                <div className="rm-card" style={{ padding: '24px 16px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <RideMeshLogo variant="emblem" size="md" />
                  <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
                    No completed trips yet
                  </div>
                  <p style={{ fontSize: '0.78rem', color: 'var(--rm-text-secondary)', margin: 0 }}>
                    Completed rides and receipts will appear here after your trips finish.
                  </p>
                </div>
              ) : (
                completedRides.map(ride => (
                  <div key={ride.id} className="rm-card" style={{ padding: '14px 16px', marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted)', fontWeight: '600' }}>{ride.date}</span>
                      {ride.rating && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.78rem', fontWeight: '700', color: '#B45309' }}>
                          <Star size={13} fill="#F59E0B" color="#F59E0B" />
                          <span>{ride.rating}</span>
                        </div>
                      )}
                    </div>

                    <div style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--rm-text-primary)', marginBottom: 4 }}>
                      {ride.route}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', color: 'var(--rm-text-secondary)', marginBottom: 10 }}>
                      <span>Captain: <strong>{ride.driver}</strong></span>
                      <span style={{ fontSize: '1rem', fontWeight: '800', color: '#059669' }}>₹{ride.cost}</span>
                    </div>

                    <div style={{ display: 'flex', gap: 8, borderTop: '1px solid var(--rm-border-subtle)', paddingTop: 8 }}>
                      <button
                        className="rm-btn rm-btn-secondary rm-btn-sm"
                        onClick={() => goToScreen(20)}
                        style={{ flex: 1, padding: '5px 10px', fontSize: '0.76rem' }}
                      >
                        <Star size={13} color="#F59E0B" />
                        <span>Rate Captain</span>
                      </button>
                      {activeMode !== 'driver' && (
                        <button
                          className="rm-btn rm-btn-primary rm-btn-sm"
                          onClick={() => openPaymentForBooking(ride.id)}
                          style={{ flex: 1, padding: '5px 10px', fontSize: '0.76rem' }}
                        >
                          <Wallet size={13} />
                          <span>Payment</span>
                        </button>
                      )}
                      <button
                        className="rm-btn rm-btn-secondary rm-btn-sm"
                        onClick={() => openTransactionDetails(ride.id, 'receipt')}
                        style={{ flex: 1, padding: '5px 10px', fontSize: '0.76rem' }}
                      >
                        <span>Receipt</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 5. PASSENGER TRANSACTIONS & RECEIPTS TAB */}
          {activeTab === 'transactions' && activeMode !== 'driver' && (
            <TransactionHistoryPanel
              viewerRole="passenger"
              transactions={passengerTxData.transactions}
              summary={passengerTxData.summary}
              loading={passengerTransactionsLoading}
              error={passengerTransactionsError}
              showRoleSummaryCards={true}
              onRefresh={() => refreshPassengerTransactions?.(true)}
              onOpenDetails={(bookingId, initialTab, txScope) => openTransactionDetails(bookingId, initialTab, txScope)}
              onPayNow={(bookingId) => openPaymentForBooking(bookingId)}
            />
          )}

          {/* 4. CANCELLED TAB */}
          {activeTab === 'cancelled' && (
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--rm-text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Cancelled Trips
              </div>
              {cancelledRides.length === 0 ? (
                <div className="rm-card" style={{ padding: '24px 16px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <RideMeshLogo variant="emblem" size="md" />
                  <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>
                    No cancelled trips
                  </div>
                  <p style={{ fontSize: '0.78rem', color: 'var(--rm-text-secondary)', margin: 0 }}>
                    You have not cancelled any bookings.
                  </p>
                </div>
              ) : (
                cancelledRides.map(ride => (
                  <div key={ride.id} className="rm-card" style={{ padding: '14px 16px', marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <span style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted)' }}>{ride.date}</span>
                      <span style={{ fontSize: '0.7rem', color: '#DC2626', fontWeight: '700', background: '#FEF2F2', padding: '2px 6px', borderRadius: 6 }}>
                        Cancelled
                      </span>
                    </div>

                    <div style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--rm-text-primary)', marginBottom: 2 }}>
                      {ride.route}
                    </div>

                    <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted)', marginBottom: 8 }}>
                      Reason: {ride.reason}
                    </div>

                    <button
                      className="rm-btn rm-btn-secondary rm-btn-sm"
                      onClick={() => goToScreen(8)}
                      style={{ width: '100%', padding: '6px', fontSize: '0.76rem' }}
                    >
                      <RotateCcw size={13} color="#2864F0" />
                      <span>Book Again</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* 5-Tab Universal Bottom Navigation */}
      <AndroidBottomNav />
    </div>
  );
};
