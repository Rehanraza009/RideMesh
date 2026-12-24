// ==============================================================================
// SCREEN 22: DRIVER DASHBOARD (DRIVER FLOW - SCREEN 7 IN REFERENCE POSTER)
// Exactly matches reference poster:
// Header: Driver photo + "Hello, Rahul" + Online toggle switch
// Banner: "Go Online to receive ride requests" + "Go Online" [Green toggle ON]
// Stats Row:
//   Card 1: 12 Rides Completed
//   Card 2: ₹1,250 Total Earnings
// Menu List:
//   - My Rides: View upcoming & past
//   - Earnings: View your earnings
//   - Profile: Manage your profile
// Quick Actions: "Create Ride" & "View Requests"
// Bottom Navigation: Home | Rides | Earnings | Profile
// ==============================================================================
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { AndroidBottomNav } from '../common/AndroidBottomNav';
import { GoogleMapView } from '../common/GoogleMapView';
import { RideMeshLogo } from '../common/RideMeshLogo';
import {
  getCaptainAccountState,
  getCaptainAccessState,
  setCaptainOnlineStatus,
  formatVehicleLabel,
  CAPTAIN_VERIFICATION_STATES
} from '../../services/captainService';
import { CaptainPaymentConfirmationList } from '../captain/CaptainPaymentConfirmationList';
import { formatInrFromPaise } from '../../services/paymentService';
import {
  Bell,
  Wallet,
  User,
  PlusCircle,
  ChevronRight,
  Car,
  Navigation,
  Inbox,
  Sun,
  Moon,
  Lock,
  Clock,
  ShieldCheck,
  Settings,
  HelpCircle
} from 'lucide-react';

export const Screen22_DriverDashboard = () => {
  const { t } = useTranslation();
  const {
    user,
    theme,
    toggleTheme,
    goToScreen,
    setIsNotificationOpen,
    hasActiveRide,
    confirmedRide,
    driverRides = [],
    driverRequests = [],
    driverPayments = [],
    driverEarningsDataset = null,
    driverPaymentsError = '',
    driverEarningsSummary = null,
    realtimeError,
    updateUserPersonalInfo,
    captainTracking
  } = useRideMesh();

  const [accountState, setAccountState] = useState(null);
  const [isOnline, setIsOnline] = useState(false);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [lockNotice, setLockNotice] = useState('');
  const [showHelpDialog, setShowHelpDialog] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user?.uid) return undefined;
    getCaptainAccountState(user.uid)
      .then((state) => {
        if (!active || !state) return;
        setAccountState(state);
        const approvedNow = state.accessState?.isApproved;
        setIsOnline(Boolean(approvedNow && state.profile?.isOnline));
        if (state.profile) {
          updateUserPersonalInfo({
            verified: Boolean(state.profile.verified),
            captainVerificationStatus: state.profile.captainVerificationStatus || state.verificationStatus,
            vehicle: state.profile.vehicle || undefined
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const effectiveProfile = accountState?.profile || user;
  const accessState = getCaptainAccessState(effectiveProfile, accountState?.verificationStatus);
  const isApproved = accessState.isApproved;

  const statusBadgeLabel =
    accessState.verificationStatus === CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE
      ? 'Registration Incomplete'
      : accessState.verificationStatus === CAPTAIN_VERIFICATION_STATES.REJECTED
        ? 'Verification Action Needed'
        : accessState.verificationStatus === CAPTAIN_VERIFICATION_STATES.INFO_REQUIRED
          ? 'Additional Info Required'
          : 'Verification Pending';

  const registeredVehicle = accountState?.vehicles?.[0];
  const vehicleSummary = registeredVehicle
    ? formatVehicleLabel(registeredVehicle, 'Registered Vehicle')
    : formatVehicleLabel(effectiveProfile?.vehicle, 'No vehicle registered yet');

  const realCompletedRides = driverRides.filter((r) => r.status === 'COMPLETED');
  const realCompletedCount =
    driverEarningsSummary?.uniqueCompletedRidesCount > 0
      ? driverEarningsSummary.uniqueCompletedRidesCount
      : realCompletedRides.length > 0
        ? realCompletedRides.length
        : Number(effectiveProfile?.totalRides || 0);
  const confirmedEarningsPaise = Number(driverEarningsSummary?.totalConfirmedInPaise || 0);
  const pendingSettlementPaise = Number(driverEarningsSummary?.pendingPaymentInPaise || 0);
  const isPartialHomeEarnings = Boolean(driverEarningsSummary && !driverEarningsSummary.isLifetimeExact);
  const pendingRequestsCount = driverRequests.filter((r) => r.status === 'PENDING').length;

  const completedRidesCount = isApproved ? realCompletedCount : 0;
  const earningsDisplay = isApproved
    ? (isPartialHomeEarnings ? `${formatInrFromPaise(confirmedEarningsPaise)}+` : formatInrFromPaise(confirmedEarningsPaise))
    : '₹0';

  const handleToggleOnline = async () => {
    if (!isApproved) {
      setLockNotice('Go Online is disabled until authorized Captain verification is completed.');
      return;
    }
    if (onlineBusy || !user?.uid) return;
    setLockNotice('');
    setOnlineBusy(true);
    try {
      const res = await setCaptainOnlineStatus(user.uid, !isOnline);
      setIsOnline(Boolean(res.isOnline));
    } catch (err) {
      setLockNotice(err?.message || 'Unable to update online status.');
      setIsOnline(false);
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleLockedAction = (featureLabel) => {
    setLockNotice(`${featureLabel} is disabled until your Captain verification is approved.`);
  };

  const driverName = user?.name ? (user.name.split(' ')[1] || user.name.split(' ')[0]) : 'Captain';
  const displayAvatar = user?.avatar || 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150';

  return (
    <div
      className="rm-page-enter"
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--rm-bg, #F3FAF4)',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <AndroidStatusBar />

      {/* Top Header Bar */}
      <div
        style={{
          padding: '12px 16px',
          background: 'var(--rm-surface, #FFFFFF)',
          borderBottom: '1px solid var(--rm-border, #C8E2CF)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexShrink: 0,
          zIndex: 30
        }}
      >
        {/* RideMesh Emblem + Driver Photo & Greeting */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <RideMeshLogo variant="emblem" size="sm" />
          <button
            onClick={() => goToScreen(26)}
            className="rm-interactive-card"
            style={{
              width: 40,
              height: 40,
              borderRadius: 14,
              border: '2px solid var(--rm-primary, #235347)',
              padding: 0,
              overflow: 'hidden',
              cursor: 'pointer',
              background: 'none',
              flexShrink: 0
            }}
            aria-label="Profile"
          >
            <img
              src={displayAvatar}
              alt={driverName}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </button>

          <div style={{ minWidth: 0 }}>
            <h2
              className="text-truncate"
              style={{
                fontFamily: 'var(--rm-font-display)',
                fontSize: '1.12rem',
                fontWeight: '900',
                color: 'var(--rm-text-primary, #051F20)',
                margin: 0,
                lineHeight: 1.15
              }}
            >
              {t('home.greeting', { name: driverName })}
            </h2>
            <span
              style={{
                fontSize: '0.72rem',
                color: !isApproved
                  ? '#B45309'
                  : isOnline
                    ? 'var(--rm-success, #1B7A4E)'
                    : 'var(--rm-text-muted, #527366)',
                fontWeight: '700'
              }}
            >
              {!isApproved
                ? `● ${statusBadgeLabel}`
                : isOnline
                  ? `● ${t('captain.goOnline')}`
                  : `○ ${t('captain.offline')}`}
            </span>
          </div>
        </div>

        {/* Right Actions: Theme Toggle + Notifications */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <button
            type="button"
            onClick={toggleTheme}
            className="rm-theme-toggle-btn"
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'var(--rm-surface-tint, #EDF8EF)',
              border: '1.5px solid var(--rm-border, #C8E2CF)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--rm-text-primary, #051F20)',
              cursor: 'pointer'
            }}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            <span key={theme} className="d-inline-flex align-items-center justify-content-center rm-theme-icon-swap">
              {theme === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsNotificationOpen(true)}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'var(--rm-surface-tint, #EDF8EF)',
              border: '1.5px solid var(--rm-border, #C8E2CF)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--rm-text-primary, #051F20)',
              cursor: 'pointer',
              position: 'relative'
            }}
            aria-label="Notifications"
          >
            <Bell size={18} />
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--rm-primary, #235347)', position: 'absolute', top: 8, right: 8 }} />
          </button>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px 20px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Verification Pending Banner for Unverified Captains */}
        {!isApproved && (
          <div
            role="status"
            style={{
              background: '#FEF4DE',
              border: '1.5px solid #F6D58E',
              borderRadius: 18,
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Clock size={18} color="#92400E" />
                <span style={{ fontSize: '0.90rem', fontWeight: '900', color: '#92400E' }}>
                  {statusBadgeLabel}
                </span>
              </div>
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: '800',
                  background: '#FFFFFF',
                  color: '#92400E',
                  padding: '2px 8px',
                  borderRadius: 999,
                  border: '1px solid #F6D58E'
                }}
              >
                Limited Access
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.76rem', color: '#78350F', lineHeight: 1.4 }}>
              You can access your Profile, Vehicle Details, Settings, Help, and Verification Status. Go Online, ride publishing, booking acceptance, and settlements unlock after authorized approval.
            </p>
            <button
              type="button"
              onClick={() => goToScreen(37)}
              style={{
                alignSelf: 'flex-start',
                background: '#235347',
                color: '#DAF1DE',
                border: 'none',
                borderRadius: 10,
                padding: '6px 12px',
                fontSize: '0.76rem',
                fontWeight: '800',
                cursor: 'pointer'
              }}
            >
              View Verification Status
            </button>
          </div>
        )}

        {realtimeError && (
          <div
            role="status"
            style={{
              background: '#FEF4DE',
              border: '1px solid #F6D58E',
              color: '#92400E',
              borderRadius: 12,
              padding: '8px 12px',
              fontSize: '0.74rem',
              fontWeight: '700'
            }}
          >
            {realtimeError}
          </div>
        )}

        {lockNotice && (
          <div
            role="alert"
            style={{
              background: '#FDECEC',
              border: '1px solid #F5B7B5',
              color: '#991B1B',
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
            <span>{lockNotice}</span>
            <button
              type="button"
              onClick={() => setLockNotice('')}
              style={{ background: 'none', border: 'none', color: '#991B1B', fontWeight: '900', cursor: 'pointer' }}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}

        {/* Go Online Banner Card */}
        <div
          className="rm-card rm-interactive-card"
          style={{
            background: 'var(--rm-surface-card, #FFFFFF)',
            borderRadius: 20,
            border: '1.5px solid var(--rm-border, #C8E2CF)',
            padding: '16px 18px',
            boxShadow: 'var(--rm-shadow-sm)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            opacity: isApproved ? 1 : 0.78
          }}
        >
          <div>
            <div style={{ fontSize: '0.96rem', fontWeight: '800', color: 'var(--rm-text-primary, #051F20)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>{t('captain.goOnline')}</span>
              {!isApproved && <Lock size={14} color="#92400E" />}
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--rm-text-muted, #527366)', marginTop: 2 }}>
              {isApproved
                ? 'Receive carpool ride requests along your route'
                : 'Disabled until authorized verification is completed'}
            </div>
          </div>

          {/* Interactive Toggle Switch (Disabled while unverified) */}
          <button
            type="button"
            onClick={handleToggleOnline}
            aria-disabled={!isApproved || onlineBusy}
            aria-label={isApproved ? 'Toggle Online Status' : 'Go Online Locked Until Verified'}
            style={{
              width: 54,
              height: 30,
              borderRadius: 15,
              border: 'none',
              background: isApproved && isOnline ? '#10B981' : 'var(--rm-border, #CBD5E1)',
              padding: 3,
              cursor: isApproved ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              justifyContent: isApproved && isOnline ? 'flex-end' : 'flex-start',
              transition: 'all 0.2s ease',
              flexShrink: 0,
              opacity: isApproved ? 1 : 0.6
            }}
          >
            <div
              style={{
                width: 24,
                height: 24,
                borderRadius: '50%',
                background: '#FFFFFF',
                boxShadow: '0 2px 6px rgba(0,0,0,0.2)'
              }}
            />
          </button>
        </div>

        {/* Stats Row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div
            className="rm-card rm-interactive-card"
            style={{
              background: 'var(--rm-surface-card, #FFFFFF)',
              borderRadius: 18,
              border: '1.5px solid var(--rm-border, #C8E2CF)',
              padding: '16px',
              boxShadow: 'var(--rm-shadow-sm)',
              textAlign: 'center'
            }}
          >
            <div style={{ fontSize: '1.9rem', fontWeight: '900', color: 'var(--rm-text-primary, #051F20)', lineHeight: 1 }}>
              {completedRidesCount}
            </div>
            <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--rm-text-muted, #527366)', marginTop: 6 }}>
              Rides Completed
            </div>
          </div>

          <div
            className="rm-card rm-interactive-card"
            onClick={() => (isApproved ? goToScreen(25) : handleLockedAction('Payment & settlement operations'))}
            style={{
              background: 'var(--rm-surface-card, #FFFFFF)',
              borderRadius: 18,
              border: '1.5px solid var(--rm-border, #C8E2CF)',
              padding: '16px',
              boxShadow: 'var(--rm-shadow-sm)',
              textAlign: 'center',
              cursor: isApproved ? 'pointer' : 'not-allowed'
            }}
          >
            <div style={{ fontSize: '1.9rem', fontWeight: '900', color: isApproved ? 'var(--rm-success, #16A34A)' : 'var(--rm-text-muted, #527366)', lineHeight: 1 }}>
              {earningsDisplay}
            </div>
            <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--rm-text-muted, #527366)', marginTop: 6 }}>
              {isApproved ? 'Confirmed Earnings' : 'Settlements Locked'}
            </div>
            {isApproved && pendingSettlementPaise > 0 && (
              <div style={{ fontSize: '0.68rem', fontWeight: '700', color: '#B45309', marginTop: 3 }}>
                {formatInrFromPaise(pendingSettlementPaise)} pending
              </div>
            )}
          </div>
        </div>

        {/* Quick Actions Strip: Create Ride & View Requests (Disabled until approved) */}
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="rm-btn rm-btn-primary"
            disabled={!isApproved}
            onClick={() => (isApproved ? goToScreen(23) : handleLockedAction('Ride publishing'))}
            style={{
              flex: 1,
              height: 48,
              borderRadius: 24,
              fontSize: '0.94rem',
              fontWeight: '800',
              gap: 6,
              opacity: isApproved ? 1 : 0.55,
              cursor: isApproved ? 'pointer' : 'not-allowed'
            }}
          >
            {isApproved ? <PlusCircle size={18} /> : <Lock size={16} />}
            <span>{t('captain.createRide')}</span>
          </button>

          <button
            type="button"
            disabled={!isApproved}
            onClick={() => (isApproved ? goToScreen(14) : handleLockedAction('Accepting bookings'))}
            style={{
              flex: 1,
              height: 48,
              borderRadius: 24,
              background: isApproved ? '#EFF6FF' : 'var(--rm-surface-tint, #EDF8EF)',
              border: isApproved ? '1.5px solid #BFDBFE' : '1.5px solid var(--rm-border, #C8E2CF)',
              color: isApproved ? '#2563EB' : 'var(--rm-text-muted, #527366)',
              fontSize: '0.94rem',
              fontWeight: '800',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              cursor: isApproved ? 'pointer' : 'not-allowed',
              opacity: isApproved ? 1 : 0.6
            }}
          >
            {isApproved ? <Inbox size={18} /> : <Lock size={16} />}
            <span>
              {t('captain.requests')}
              {isApproved && pendingRequestsCount > 0 ? ` (${pendingRequestsCount})` : ''}
            </span>
          </button>
        </div>

        {/* Pending Captain Payment Confirmations (Stage C2) */}
        {isApproved && effectiveProfile?.uid && (
          <CaptainPaymentConfirmationList
            captainUid={effectiveProfile.uid}
            isApproved={isApproved}
            driverRequests={driverEarningsDataset?.bookingDocs || driverRequests}
            compact={false}
            externalPayments={driverEarningsDataset?.paymentDocs || driverPayments}
            externalPaymentsError={driverPaymentsError}
          />
        )}

        {/* Confirmed / Active Ride Banner (only when verified Captain has an active ride) */}
        {isApproved && hasActiveRide && confirmedRide && (
          <div
            style={{
              background: 'linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%)',
              borderRadius: 18,
              padding: '16px',
              color: '#FFFFFF',
              boxShadow: '0 8px 24px rgba(37, 99, 235, 0.25)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: '0.74rem', fontWeight: '800', color: '#BFDBFE', textTransform: 'uppercase' }}>
                {confirmedRide.status || 'SCHEDULED'} • {confirmedRide.availableSeats ?? 0} SEATS LEFT
              </span>
              <span style={{ fontSize: '0.78rem', fontWeight: '800', color: '#93C5FD' }}>
                {confirmedRide.date || 'Today'} • {confirmedRide.departureTime || confirmedRide.time || ''}
              </span>
            </div>

            <div style={{ fontSize: '1.02rem', fontWeight: '800', marginBottom: 8 }}>
              {confirmedRide.from} → {confirmedRide.to}
            </div>
            {captainTracking?.enabled && (
              <div style={{ fontSize: '0.72rem', fontWeight: '700', color: captainTracking?.gpsError ? '#FEF08A' : '#BBF7D0', marginBottom: 10 }}>
                {captainTracking?.gpsError
                  ? `GPS Attention: ${captainTracking.gpsError.message}`
                  : captainTracking?.latestSample
                    ? `Foreground GPS active (±${captainTracking.latestSample.accuracy ?? '?'} m)`
                    : 'Acquiring foreground GPS fix...'}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => goToScreen(15)}
                style={{
                  flex: 1.4,
                  height: 40,
                  borderRadius: 20,
                  background: '#FFFFFF',
                  color: '#1E3A8A',
                  border: 'none',
                  fontSize: '0.84rem',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
              >
                <Navigation size={15} />
                <span>Navigate &amp; Manage</span>
              </button>
              <button
                onClick={() => goToScreen(23)}
                style={{
                  flex: 0.9,
                  height: 40,
                  borderRadius: 20,
                  background: 'rgba(255,255,255,0.18)',
                  color: '#FFFFFF',
                  border: '1px solid rgba(255,255,255,0.45)',
                  fontSize: '0.82rem',
                  fontWeight: '800',
                  cursor: 'pointer'
                }}
              >
                Edit / Cancel
              </button>
            </div>
          </div>
        )}

        {/* Live Route Corridor Map Card (Section 14 & 18) */}
        <div
          style={{
            height: 135,
            borderRadius: 18,
            overflow: 'hidden',
            border: '1.5px solid #E2E8F0',
            position: 'relative',
            boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)'
          }}
        >
          <GoogleMapView
            mode="home-driver"
            height="100%"
          />
          <div
            style={{
              position: 'absolute',
              bottom: 8,
              left: 10,
              background: 'rgba(255, 255, 255, 0.94)',
              backdropFilter: 'blur(4px)',
              padding: '3px 9px',
              borderRadius: 8,
              fontSize: '0.68rem',
              fontWeight: '700',
              color: '#0F2E5C',
              border: '1px solid rgba(226, 232, 240, 0.9)'
            }}
          >
            Corridor Route: Galgotias ↔ Noida Sec 62
          </div>
        </div>

        {/* Menu Items */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* 1. My Rides */}
          <div
            className="rm-interactive-card"
            onClick={() => goToScreen(21)} // Screen 21: Ride History / My Rides
            style={{
              background: 'var(--rm-surface-card, #FFFFFF)',
              borderRadius: 18,
              border: '1px solid var(--rm-border, #C8E2CF)',
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              boxShadow: 'var(--rm-shadow-sm)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background: 'var(--rm-surface-tint, #EDF8EF)',
                  color: 'var(--rm-primary, #235347)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Car size={20} />
              </div>

              <div>
                <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary, #051F20)' }}>
                  {t('nav.rides')}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted, #527366)' }}>
                  View upcoming & past
                </div>
              </div>
            </div>

            <ChevronRight size={18} color="var(--rm-text-muted, #94A3B8)" />
          </div>

          {/* 2. Verification Status */}
          <div
            className="rm-interactive-card"
            onClick={() => goToScreen(37)}
            style={{
              background: 'var(--rm-surface-card, #FFFFFF)',
              borderRadius: 18,
              border: '1px solid var(--rm-border, #C8E2CF)',
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              boxShadow: 'var(--rm-shadow-sm)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background: isApproved ? '#DAF1DE' : '#FEF4DE',
                  color: isApproved ? '#1B7A4E' : '#92400E',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <ShieldCheck size={20} />
              </div>

              <div>
                <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary, #051F20)' }}>
                  Verification Status
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted, #527366)' }}>
                  {isApproved ? 'Approved & active' : statusBadgeLabel}
                </div>
              </div>
            </div>

            <ChevronRight size={18} color="var(--rm-text-muted, #94A3B8)" />
          </div>

          {/* 3. Vehicle Details */}
          <div
            className="rm-interactive-card"
            onClick={() => goToScreen(registeredVehicle ? 26 : 35)}
            style={{
              background: 'var(--rm-surface-card, #FFFFFF)',
              borderRadius: 18,
              border: '1px solid var(--rm-border, #C8E2CF)',
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              boxShadow: 'var(--rm-shadow-sm)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background: 'var(--rm-surface-tint, #EDF8EF)',
                  color: 'var(--rm-primary, #235347)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                <Car size={20} />
              </div>

              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary, #051F20)' }}>
                  Vehicle Details
                </div>
                <div className="text-truncate" style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted, #527366)' }}>
                  {vehicleSummary}
                </div>
              </div>
            </div>

            <ChevronRight size={18} color="var(--rm-text-muted, #94A3B8)" />
          </div>

          {/* 4. Earnings & Payouts */}
          <div
            className="rm-interactive-card"
            onClick={() => (isApproved ? goToScreen(25) : handleLockedAction('Payment & settlement operations'))}
            style={{
              background: 'var(--rm-surface-card, #FFFFFF)',
              borderRadius: 18,
              border: '1px solid var(--rm-border, #C8E2CF)',
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: isApproved ? 'pointer' : 'not-allowed',
              opacity: isApproved ? 1 : 0.72,
              boxShadow: 'var(--rm-shadow-sm)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background: 'var(--rm-warning-bg, #FEF3C7)',
                  color: 'var(--rm-warning, #D97706)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {isApproved ? <Wallet size={20} /> : <Lock size={18} />}
              </div>

              <div>
                <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary, #051F20)' }}>
                  Earnings &amp; Payments
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted, #527366)' }}>
                  {isApproved ? 'View your earnings' : 'Unlocks after Captain approval'}
                </div>
              </div>
            </div>

            <ChevronRight size={18} color="var(--rm-text-muted, #94A3B8)" />
          </div>

          {/* 5. Profile */}
          <div
            className="rm-interactive-card"
            onClick={() => goToScreen(26)}
            style={{
              background: 'var(--rm-surface-card, #FFFFFF)',
              borderRadius: 18,
              border: '1px solid var(--rm-border, #C8E2CF)',
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              boxShadow: 'var(--rm-shadow-sm)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background: 'var(--rm-surface-tint, #EDF8EF)',
                  color: 'var(--rm-primary, #235347)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <User size={20} />
              </div>

              <div>
                <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary, #051F20)' }}>
                  Profile
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted, #527366)' }}>
                  Manage your profile
                </div>
              </div>
            </div>

            <ChevronRight size={18} color="var(--rm-text-muted, #94A3B8)" />
          </div>

          {/* 6. Settings */}
          <div
            className="rm-interactive-card"
            onClick={() => goToScreen(27)}
            style={{
              background: 'var(--rm-surface-card, #FFFFFF)',
              borderRadius: 18,
              border: '1px solid var(--rm-border, #C8E2CF)',
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              boxShadow: 'var(--rm-shadow-sm)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background: 'var(--rm-surface-tint, #EDF8EF)',
                  color: 'var(--rm-primary, #235347)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Settings size={20} />
              </div>

              <div>
                <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary, #051F20)' }}>
                  Settings
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted, #527366)' }}>
                  Theme, language &amp; preferences
                </div>
              </div>
            </div>

            <ChevronRight size={18} color="var(--rm-text-muted, #94A3B8)" />
          </div>

          {/* 7. Help */}
          <div
            className="rm-interactive-card"
            onClick={() => setShowHelpDialog(true)}
            style={{
              background: 'var(--rm-surface-card, #FFFFFF)',
              borderRadius: 18,
              border: '1px solid var(--rm-border, #C8E2CF)',
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              boxShadow: 'var(--rm-shadow-sm)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background: 'var(--rm-surface-tint, #EDF8EF)',
                  color: 'var(--rm-primary, #235347)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <HelpCircle size={20} />
              </div>

              <div>
                <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary, #051F20)' }}>
                  Help &amp; Support
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted, #527366)' }}>
                  Onboarding guide &amp; support details
                </div>
              </div>
            </div>

            <ChevronRight size={18} color="var(--rm-text-muted, #94A3B8)" />
          </div>
        </div>
      </div>

      {showHelpDialog && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(5, 31, 32, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            zIndex: 80
          }}
          onClick={() => setShowHelpDialog(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              background: 'var(--rm-surface-card, #FFFFFF)',
              color: 'var(--rm-text-primary, #051F20)',
              borderRadius: 20,
              border: '1px solid var(--rm-border, #C8E2CF)',
              padding: '20px'
            }}
          >
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.05rem', fontWeight: 900 }}>
              RideMesh Captain Support
            </h3>
            <p style={{ margin: '0 0 12px 0', fontSize: '0.82rem', color: 'var(--rm-text-secondary)', lineHeight: 1.45 }}>
              While your verification is pending, you can review your Profile, Vehicle Details, Settings, and Verification Status. Once an authorized RideMesh administrator approves your profile, Go Online, ride publishing, booking requests, and payouts unlock automatically.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  setShowHelpDialog(false);
                  goToScreen(37);
                }}
                className="rm-btn rm-btn-primary"
                style={{ flex: 1, height: 40, borderRadius: 12, fontSize: '0.82rem' }}
              >
                Verification Status
              </button>
              <button
                type="button"
                onClick={() => setShowHelpDialog(false)}
                className="rm-btn rm-btn-secondary"
                style={{ height: 40, borderRadius: 12, padding: '0 14px', fontSize: '0.82rem' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Driver 4-Tab Bottom Navigation */}
      <AndroidBottomNav />
    </div>
  );
};
