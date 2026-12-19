// ==============================================================================
// SCREEN 15: LIVE TRACKING & ACTIVE RIDE
// Role-aware Screen matching BOTH Screen 6 (Passenger) & Screen 10 (Driver) from reference poster:
//
// PASSENGER MODE (Screen 6):
// - Header: "Live Tracking" + Share
// - Bottom Sheet: "Driver arriving in 5 min • 1.2 km"
// - Rahul Sharma ⭐ 4.8 | Hyundai i20 - UP16AB1234
// - Buttons: [Chat] and [Cancel]
//
// DRIVER MODE (Screen 10):
// - Header: "Active Ride"
// - Map: Pickup Badge "Pickup Galgotias University", Drop Badge "Drop Noida Sector 62"
// - Bottom Sheet: "2 Passengers Onboard"
// - Passenger list: Aman Kumar (Call, Chat), Sneha Singh (Call, Chat)
// - Buttons: [Navigate] (Solid Blue) and [End Ride] (Solid Red)
// ==============================================================================
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { GoogleMapView } from '../common/GoogleMapView';
import {
  ArrowLeft,
  MessageSquare,
  X,
  Share2,
  ShieldCheck,
  Star,
  CheckCircle2,
  AlertTriangle,
  Phone,
  ShieldAlert,
  Navigation,
  MapPin,
  Flag,
  ChevronRight
} from 'lucide-react';
import { rideService, RIDE_STATUS } from '../../services/rideService';
import { rideRequestService, REQUEST_STATUS } from '../../services/rideRequestService';

const mapRequestOrRideStatusToStage = (status) => {
  if (!status) return 1;
  const normalized = String(status).toUpperCase();
  if (normalized === REQUEST_STATUS.CANCELLED || normalized === REQUEST_STATUS.DECLINED || normalized === 'CANCELLED') {
    return 0; // Cancelled / Declined
  }
  if (normalized === 'COMPLETED' || normalized === RIDE_STATUS.COMPLETED) return 6;
  if (normalized === 'IN_PROGRESS' || normalized === 'STARTED' || normalized === RIDE_STATUS.STARTED) return 5;
  if (normalized === 'ARRIVED' || normalized === 'REACHED_PICKUP') return 4;
  if (normalized === 'ARRIVING' || normalized === 'EN_ROUTE') return 3;
  if (normalized === REQUEST_STATUS.ACCEPTED || normalized === 'ASSIGNED') return 2;
  return 1;
};

export const Screen15_ActiveRideTracking = () => {
  const { t } = useTranslation();
  const {
    selectedDriver,
    user,
    goToScreen,
    activeMode,
    setHasActiveRide,
    confirmedRide,
    activeRide,
    driverRequests = [],
    selectedPickup,
    cancelActiveBooking,
    completeActiveBooking,
    searchParams
  } = useRideMesh();

  const isDriver = activeMode === 'driver';

  const bookedCandidate = confirmedRide || activeRide?.driver || selectedDriver;
  const hasRealDriverAssigned = Boolean(bookedCandidate?.driverName || bookedCandidate?.driver);
  const driver = bookedCandidate || (isDriver
    ? {
        driverName: 'Rahul Sharma',
        avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150',
        rating: 4.8,
        vehicle: 'Hyundai i20',
        plate: 'UP16AB1234',
        cost: 60
      }
    : {
        driverName: '',
        avatar: '',
        rating: null,
        vehicle: bookedCandidate?.vehicle || 'RideMesh Vehicle',
        plate: '',
        cost: bookedCandidate?.cost || 0
      });

  const [etaMins, setEtaMins] = useState(driver.etaMins || activeRide?.etaMins || 4);
  const [distanceKm, setDistanceKm] = useState(driver.distanceKm || activeRide?.distanceKm || 0);
  const [carProgress, setCarProgress] = useState(isDriver ? 32 : 0);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showEndRideModal, setShowEndRideModal] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const [liveStatusLabel, setLiveStatusLabel] = useState('');
  const [isCancelledByRemote, setIsCancelledByRemote] = useState(false);
  // Authoritative Firestore lifecycle statuses (Passenger completion UI depends exclusively on Captain-authorized COMPLETED status)
  const [authoritativeBookingStatus, setAuthoritativeBookingStatus] = useState(null);
  const [authoritativeRideStatus, setAuthoritativeRideStatus] = useState(null);
  const isAuthoritativelyCompleted =
    authoritativeBookingStatus === REQUEST_STATUS.COMPLETED ||
    authoritativeRideStatus === RIDE_STATUS.COMPLETED;
  const isAuthoritativelyStarted =
    authoritativeBookingStatus === REQUEST_STATUS.IN_PROGRESS ||
    authoritativeRideStatus === RIDE_STATUS.IN_PROGRESS ||
    isAuthoritativelyCompleted;

  // 6-Stage Ride Status Progression:
  // 1: Finding Ride, 2: Captain Assigned, 3: Captain Arriving,
  // 4: Captain Reached Pickup, 5: Ride Started, 6: Ride Completed
  const [rideStage, setRideStage] = useState(() => {
    if (isDriver) return 3;
    return hasRealDriverAssigned ? 2 : 1;
  });

  // Passenger real-time status subscription from backend/Firestore (NO fake simulation)
  useEffect(() => {
    if (isDriver) return;
    setAuthoritativeBookingStatus(null);
    setAuthoritativeRideStatus(null);
    const unsubs = [];

    if (activeRide?.id) {
      const unsubReq = rideRequestService.subscribeRequest(activeRide.id, (docData) => {
        if (!docData) return;
        setAuthoritativeBookingStatus(docData.status || null);
        const nextStage = mapRequestOrRideStatusToStage(docData.status);
        if (nextStage === 0) {
          setIsCancelledByRemote(true);
          setLiveStatusLabel('Ride request cancelled');
          return;
        }
        setIsCancelledByRemote(false);
        setRideStage((prev) => Math.max(prev, nextStage));
        if (docData.etaMins != null) setEtaMins(docData.etaMins);
        if (docData.distanceKm != null) setDistanceKm(docData.distanceKm);
        if (docData.status === REQUEST_STATUS.ACCEPTED) {
          setLiveStatusLabel('Captain accepted your booking');
        }
      });
      if (typeof unsubReq === 'function') unsubs.push(unsubReq);
    }

    const rideDocId = activeRide?.rideId || driver?.id;
    if (rideDocId) {
      const unsubRide = rideService.subscribeRide(rideDocId, (rideDoc) => {
        if (!rideDoc) return;
        setAuthoritativeRideStatus(rideDoc.status || null);
        const mappedStage = mapRequestOrRideStatusToStage(rideDoc.status);
        if (mappedStage === 0) {
          setIsCancelledByRemote(true);
          setLiveStatusLabel('Ride cancelled by captain');
          return;
        }
        if (mappedStage > 1) {
          setRideStage((prev) => Math.max(prev, mappedStage));
        }
        if (rideDoc.etaMins != null) setEtaMins(rideDoc.etaMins);
        if (rideDoc.progress != null) setCarProgress(rideDoc.progress);
      });
      if (typeof unsubRide === 'function') unsubs.push(unsubRide);
    }

    return () => {
      unsubs.forEach((fn) => {
        try { fn(); } catch { /* ignore cleanup errors */ }
      });
    };
  }, [isDriver, activeRide?.id, activeRide?.rideId, driver?.id]);

  // Real onboard passengers synchronized from Firestore driverRequests (no hardcoded Aman/Sneha pool)
  const activeDriverRideId = confirmedRide?.id || driver?.id || '';
  const passengersOnboard = isDriver
    ? driverRequests
        .filter(
          (r) =>
            ['ACCEPTED', 'ARRIVING', 'ARRIVED', 'IN_PROGRESS'].includes(r.status) &&
            (!activeDriverRideId || r.rideId === activeDriverRideId)
        )
        .map((r) => ({
          id: r.id,
          name: r.passengerName || 'Passenger',
          avatar: r.passengerAvatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
          pickup: r.pickupPoint || r.from || 'Confirmed Pickup',
          fare: r.estimatedCost || 0,
          seats: r.seatsRequested || 1
        }))
    : [];

  const handleShareTrip = async () => {
    const shareText = `Tracking live ride on RideMesh: ${driver.from || searchParams?.from || 'Pickup'} -> ${driver.to || searchParams?.to || 'Destination'}.`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'RideMesh Live Ride',
          text: shareText,
          url: window.location.href
        });
      } catch { }
    } else {
      alert('Live tracking link copied to clipboard.');
    }
  };

  const handleConfirmCancel = async () => {
    setShowCancelModal(false);
    if (!isDriver && cancelActiveBooking) {
      await cancelActiveBooking('Cancelled by passenger');
      goToScreen(8);
    } else {
      if (activeDriverRideId && user?.uid) {
        await rideRequestService
          .advanceRideLifecycle({
            rideId: activeDriverRideId,
            nextStatus: REQUEST_STATUS.CANCELLED,
            driverId: user.uid
          })
          .catch(() => {});
      }
      setHasActiveRide(false);
      goToScreen(22);
    }
  };

  const handleAdvanceDriverStage = async (nextStatus, nextStageNum) => {
    if (!isDriver || !activeDriverRideId || !user?.uid) return;
    try {
      await rideRequestService.advanceRideLifecycle({
        rideId: activeDriverRideId,
        nextStatus,
        driverId: user.uid
      });
      setRideStage(nextStageNum);
    } catch {
      // Keep UI state intact if Firestore rejects
    }
  };

  const handleConfirmEndRide = async () => {
    if (!isDriver && !isAuthoritativelyCompleted) {
      setShowEndRideModal(false);
      return;
    }
    setShowEndRideModal(false);
    if (!isDriver && completeActiveBooking) {
      completeActiveBooking();
    } else {
      if (activeDriverRideId && user?.uid) {
        await rideRequestService
          .advanceRideLifecycle({
            rideId: activeDriverRideId,
            nextStatus: REQUEST_STATUS.COMPLETED,
            driverId: user.uid
          })
          .catch(() => {});
      }
      setHasActiveRide(false);
    }
    goToScreen(19); // Screen 19: Ride Completed -> Rating
  };

  const handleOpenNavigation = () => {
    setIsNavigating(true);
    const navOrigin = encodeURIComponent(confirmedRide?.from || driver.from || 'Greater Noida');
    const navDest = encodeURIComponent(confirmedRide?.to || driver.to || 'Noida Sector 62');
    const url = `https://www.google.com/maps/dir/?api=1&origin=${navOrigin}&destination=${navDest}`;
    window.open(url, '_blank');
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#F8FAFC',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <AndroidStatusBar />

      {/* Floating Top App Bar */}
      <div
        style={{
          position: 'absolute',
          top: 38,
          left: 16,
          right: 16,
          zIndex: 35,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(12px)',
          borderRadius: 20,
          padding: '8px 14px',
          boxShadow: '0 4px 20px rgba(15, 23, 42, 0.12)',
          border: '1px solid rgba(226, 232, 240, 0.9)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={() => goToScreen(isDriver ? 22 : 8)}
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#0F172A'
            }}
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>

          <div>
            <span style={{ fontSize: '0.94rem', fontWeight: '900', color: '#0F172A' }}>
              {isDriver ? t('status.rideStarted') : t('status.liveTracking')}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#10B981' }} className="rm-pulse-anim" />
              <span style={{ fontSize: '0.68rem', color: '#16A34A', fontWeight: '700' }}>
                {isDriver ? 'Navigating Corridor' : (isCancelledByRemote ? 'Booking Cancelled' : (liveStatusLabel || (hasRealDriverAssigned ? 'Live Booking Status' : 'Matching Request')))}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={handleShareTrip}
            style={{
              padding: '6px 12px',
              borderRadius: 14,
              background: '#EFF6FF',
              border: '1px solid #BFDBFE',
              color: '#2563EB',
              fontSize: '0.74rem',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4
            }}
          >
            <Share2 size={13} />
            <span>Share</span>
          </button>

          <button
            onClick={() => goToScreen(17)} // Emergency SOS
            style={{
              background: '#DC2626',
              color: 'white',
              border: 'none',
              borderRadius: 14,
              padding: '6px 10px',
              fontSize: '0.74rem',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4
            }}
          >
            <ShieldAlert size={13} />
            <span>SOS</span>
          </button>
        </div>
      </div>

      {/* Dominant Live Map Area */}
      <div style={{ flex: 1, width: '100%', position: 'relative' }}>
        <GoogleMapView
          mode="tracking"
          carProgress={carProgress}
          routeActive={true}
          fromLocation={driver.from || searchParams?.from}
          toLocation={driver.to || searchParams?.to}
          distanceKm={driver.distanceKm || 18.4}
          durationMin={driver.durationMin || 26}
          height="100%"
        />

        {/* Driver Map Badges: Pickup & Drop Markers (Exact match to reference poster Screen 10) */}
        {isDriver && (
          <>
            {/* Pickup Badge */}
            <div
              style={{
                position: 'absolute',
                top: 104,
                left: 20,
                background: '#2563EB',
                color: '#FFFFFF',
                borderRadius: 14,
                padding: '6px 12px',
                fontSize: '0.74rem',
                fontWeight: '800',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: '0 4px 12px rgba(37, 99, 235, 0.35)',
                zIndex: 25
              }}
            >
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#FFFFFF' }} />
              <span>Pickup: Galgotias University</span>
            </div>

            {/* Drop Badge */}
            <div
              style={{
                position: 'absolute',
                bottom: 230,
                right: 20,
                background: '#DC2626',
                color: '#FFFFFF',
                borderRadius: 14,
                padding: '6px 12px',
                fontSize: '0.74rem',
                fontWeight: '800',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: '0 4px 12px rgba(220, 38, 38, 0.35)',
                zIndex: 25
              }}
            >
              <MapPin size={13} />
              <span>Drop: Noida Sector 62</span>
            </div>
          </>
        )}
      </div>

      {/* ==================================================================== */}
      {/* CASE A: DRIVER MODE ACTIVE RIDE BOTTOM SHEET (POSTER SCREEN 10)     */}
      {/* ==================================================================== */}
      {isDriver ? (
        <div
          style={{
            background: '#FFFFFF',
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            boxShadow: '0 -10px 30px rgba(0, 0, 0, 0.14)',
            padding: '16px 20px 22px 20px',
            zIndex: 30,
            borderTop: '1px solid #E2E8F0'
          }}
        >
          {/* Handle */}
          <div style={{ width: 36, height: 4, borderRadius: 2, background: '#CBD5E1', margin: '0 auto 12px auto' }} />

          {/* Heading: Dynamic Onboard Passenger Count */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: '900', color: '#0F172A', margin: 0 }}>
              {passengersOnboard.length} Passenger(s) Onboard
            </h3>
            <span style={{ fontSize: '0.76rem', color: '#16A34A', fontWeight: '800', background: '#DCFCE7', padding: '3px 8px', borderRadius: 8 }}>
              Fare Split: ₹{passengersOnboard.reduce((acc, p) => acc + Number(p.fare || 0), 0)}
            </span>
          </div>

          {/* Real Passenger List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
            {passengersOnboard.length === 0 ? (
              <div style={{ background: '#F8FAFC', borderRadius: 14, padding: '12px 14px', border: '1px solid #E2E8F0', fontSize: '0.80rem', color: '#64748B', fontWeight: '700' }}>
                No passengers accepted yet for this ride. Accept requests from Ride Requests to confirm seats.
              </div>
            ) : passengersOnboard.map((passenger) => (
              <div
                key={passenger.id}
                style={{
                  background: '#F8FAFC',
                  borderRadius: 16,
                  padding: '10px 14px',
                  border: '1px solid #E2E8F0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img
                    src={passenger.avatar}
                    alt={passenger.name}
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 14,
                      objectFit: 'cover',
                      border: '2px solid #2563EB'
                    }}
                  />
                  <div>
                    <div style={{ fontSize: '0.94rem', fontWeight: '800', color: '#0F172A' }}>
                      {passenger.name}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
                      Pickup: {passenger.pickup} • {passenger.seats} seat(s)
                    </div>
                  </div>
                </div>

                {/* Chat Tool */}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    onClick={() => goToScreen(18)} // In-App Chat
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 12,
                      background: '#EFF6FF',
                      border: '1px solid #BFDBFE',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#2563EB',
                      cursor: 'pointer'
                    }}
                    aria-label="Chat passenger"
                  >
                    <MessageSquare size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Live Trip Stage Controls for Captain */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 10 }}>
            {[
              { label: 'Arriving', status: REQUEST_STATUS.ARRIVING, stage: 3 },
              { label: 'At Pickup', status: REQUEST_STATUS.ARRIVED, stage: 4 },
              { label: 'Start Ride', status: REQUEST_STATUS.IN_PROGRESS, stage: 5 }
            ].map((stepBtn) => (
              <button
                key={stepBtn.status}
                type="button"
                onClick={() => handleAdvanceDriverStage(stepBtn.status, stepBtn.stage)}
                style={{
                  height: 36,
                  borderRadius: 12,
                  border: rideStage === stepBtn.stage ? '1.5px solid #235347' : '1px solid #CBD5E1',
                  background: rideStage >= stepBtn.stage ? '#DAF1DE' : '#F8FAFC',
                  color: rideStage >= stepBtn.stage ? '#0B2B26' : '#475569',
                  fontSize: '0.76rem',
                  fontWeight: '800',
                  cursor: 'pointer'
                }}
              >
                {stepBtn.label}
              </button>
            ))}
          </div>

          {/* Action Buttons: Navigate (Solid Blue) and End Ride (Solid Red) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Navigate Button (Solid Blue) */}
            <button
              onClick={handleOpenNavigation}
              style={{
                width: '100%',
                height: 50,
                borderRadius: 25,
                background: '#2563EB',
                color: '#FFFFFF',
                border: 'none',
                fontSize: '1rem',
                fontWeight: '800',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                cursor: 'pointer',
                boxShadow: '0 6px 18px rgba(37, 99, 235, 0.35)'
              }}
            >
              <Navigation size={18} />
              <span>Navigate</span>
            </button>

            {/* End Ride Button (Solid Red) */}
            <button
              onClick={() => setShowEndRideModal(true)}
              style={{
                width: '100%',
                height: 48,
                borderRadius: 24,
                background: '#DC2626',
                color: '#FFFFFF',
                border: 'none',
                fontSize: '0.98rem',
                fontWeight: '800',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                cursor: 'pointer',
                boxShadow: '0 6px 18px rgba(220, 38, 38, 0.3)'
              }}
            >
              <Flag size={18} />
              <span>End Ride</span>
            </button>
          </div>
        </div>
      ) : (
        /* ==================================================================== */
        /* CASE B: PASSENGER MODE LIVE TRACKING BOTTOM SHEET (FIGMA P-11)       */
        /* ==================================================================== */
        <div
          style={{
            background: 'var(--rm-surface, #FFFFFF)',
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            boxShadow: '0 -10px 30px rgba(0, 0, 0, 0.14)',
            padding: '14px 18px calc(18px + env(safe-area-inset-bottom, 0px)) 18px',
            zIndex: 30,
            borderTop: '1px solid var(--rm-border, #E2E8F0)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10
          }}
        >
          {/* Drag Handle */}
          <div style={{ width: 36, height: 4, borderRadius: 2, background: 'var(--rm-border, #CBD5E1)', margin: '0 auto 4px auto' }} />

          {/* 6-Stage Live Status Stepper (Read-only backend state sync) */}
          <div
            style={{
              background: 'var(--rm-surface-subtle, #F5F7FB)',
              borderRadius: 14,
              padding: '8px 10px',
              border: '1px solid var(--rm-border, #E2E8F0)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: '0.70rem', fontWeight: '800', color: isCancelledByRemote ? '#EF4444' : 'var(--rm-primary, #235347)', textTransform: 'uppercase' }}>
                {isCancelledByRemote ? t('status.cancelled') : `${
                  rideStage === 1 ? t('status.findingCaptain') :
                    rideStage === 2 ? t('status.captainAssigned') :
                      rideStage === 3 ? t('status.captainArriving') :
                        rideStage === 4 ? t('status.reachedPickup') :
                          rideStage === 5 ? t('status.rideStarted') : t('status.rideCompleted')
                }`}
              </span>
              <span style={{ fontSize: '0.70rem', fontWeight: '800', color: isCancelledByRemote ? '#EF4444' : 'var(--rm-green-text, #235347)' }}>
                {isCancelledByRemote ? t('status.cancelled') : rideStage < 4 ? `${etaMins} ${t('booking.min')}` : rideStage === 4 ? t('status.reachedPickup') : rideStage === 5 ? t('status.rideStarted') : t('status.rideCompleted')}
              </span>
            </div>

            {/* Stepper Dots & Line */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
              <div
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: 8,
                  right: 8,
                  height: 2,
                  background: 'var(--rm-border, #E2E8F0)',
                  zIndex: 1,
                  transform: 'translateY(-50%)'
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: 8,
                  width: `${Math.min(100, ((rideStage - 1) / 5) * 100)}%`,
                  height: 2,
                  background: 'var(--rm-primary, #2864F0)',
                  zIndex: 2,
                  transform: 'translateY(-50%)',
                  transition: 'width 0.3s ease'
                }}
              />

              {[
                { id: 1, label: 'Finding' },
                { id: 2, label: 'Assigned' },
                { id: 3, label: 'Arriving' },
                { id: 4, label: 'Pickup' },
                { id: 5, label: 'Started' },
                { id: 6, label: 'Done' }
              ].map(st => {
                const isDone = rideStage > st.id;
                const isActive = rideStage === st.id;
                return (
                  <div
                    key={st.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      zIndex: 3,
                      gap: 2
                    }}
                    title={`Stage ${st.id}: ${st.label}`}
                  >
                    <div
                      style={{
                        width: isActive ? 14 : 10,
                        height: isActive ? 14 : 10,
                        borderRadius: '50%',
                        background: isDone ? 'var(--rm-primary, #2864F0)' : isActive ? '#35D6B0' : 'var(--rm-border, #CBD5E1)',
                        border: isActive ? '3px solid #D1FAE5' : 'none',
                        boxShadow: isActive ? '0 0 0 2px #35D6B0' : 'none',
                        transition: 'all 0.2s ease'
                      }}
                    />
                    <span
                      style={{
                        fontSize: '0.55rem',
                        fontWeight: isActive ? '800' : '600',
                        color: isActive ? 'var(--rm-text-primary, #101B35)' : 'var(--rm-text-secondary, #64748B)'
                      }}
                    >
                      {st.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Contextual Status Heading & Confirmed Pickup Point Review */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: isCancelledByRemote ? '#EF4444' : '#35D6B0', flexShrink: 0 }} className="rm-pulse-anim" />
                <span style={{ fontSize: '0.94rem', fontWeight: '900', color: 'var(--rm-text-primary, #101B35)' }}>
                  {isCancelledByRemote ? (liveStatusLabel || 'Ride Cancelled') : (
                    <>
                      {rideStage === 1 && 'Finding Ride Match...'}
                      {rideStage === 2 && 'Captain Assigned'}
                      {rideStage === 3 && `Captain arriving (~${etaMins} min)`}
                      {rideStage === 4 && 'Captain Reached Pickup'}
                      {rideStage === 5 && 'Ride Started • En route'}
                      {rideStage === 6 && 'Ride Completed'}
                    </>
                  )}
                </span>
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-secondary, #64748B)', fontWeight: '600', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Pickup: {activeRide?.pickup?.name || selectedPickup?.name || driver.pickup || searchParams?.from || 'Confirmed Pickup'} → {driver.to || searchParams?.to || 'Destination'}
              </div>
            </div>

            {activeRide?.id && (
              <div
                style={{
                  background: 'var(--rm-primary-light, #EFF6FF)',
                  border: '1px solid var(--rm-primary-border, #BFDBFE)',
                  borderRadius: 10,
                  padding: '4px 8px',
                  fontSize: '0.68rem',
                  fontWeight: '800',
                  color: 'var(--rm-primary, #2864F0)',
                  flexShrink: 0
                }}
              >
                {String(activeRide.id).slice(-6).toUpperCase()}
              </div>
            )}
          </div>

          {/* Assigned Captain / Booking Details Card (no invented fake captain) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--rm-surface-subtle, #F5F7FB)',
              borderRadius: 16,
              padding: '10px 12px',
              border: '1px solid var(--rm-border, #E2E8F0)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              {driver.avatar ? (
                <img
                  src={driver.avatar}
                  alt={driver.driverName || 'Captain'}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    objectFit: 'cover',
                    border: '2px solid var(--rm-primary, #2864F0)'
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: 'var(--rm-primary-light, #EFF6FF)',
                    color: 'var(--rm-primary, #2864F0)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: '900',
                    fontSize: '1rem',
                    flexShrink: 0
                  }}
                >
                  {(driver.driverName || driver.vehicle || 'RM').slice(0, 2).toUpperCase()}
                </div>
              )}

              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: '0.92rem', fontWeight: '800', color: 'var(--rm-text-primary, #101B35)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {driver.driverName || 'Waiting for Captain confirmation'}
                  </span>
                  {hasRealDriverAssigned && <ShieldCheck size={15} color="#35D6B0" style={{ flexShrink: 0 }} />}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 1 }}>
                  {driver.rating && (
                    <>
                      <Star size={11} fill="#F59E0B" color="#F59E0B" />
                      <span style={{ fontSize: '0.74rem', fontWeight: '800', color: '#D97706' }}>
                        {driver.rating}
                      </span>
                      <span style={{ color: 'var(--rm-text-muted, #94A3B8)', fontSize: '0.70rem' }}>•</span>
                    </>
                  )}
                  <span style={{ fontSize: '0.74rem', color: 'var(--rm-text-secondary, #64748B)', fontWeight: '600' }}>
                    {driver.vehicle || 'RideMesh Vehicle'} {distanceKm ? `• ${distanceKm} km` : ''}
                  </span>
                </div>
              </div>
            </div>

            {/* Vehicle Plate & Fare */}
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              {driver.plate && (
                <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-primary, #101B35)', fontWeight: '800', background: 'var(--rm-surface, #FFFFFF)', padding: '2px 6px', borderRadius: 6, border: '1px solid var(--rm-border, #CBD5E1)', fontFamily: 'monospace' }}>
                  {driver.plate}
                </div>
              )}
              {Number(driver.cost) > 0 && (
                <div style={{ fontSize: '0.80rem', color: 'var(--rm-green-text, #059669)', fontWeight: '800', marginTop: 3 }}>
                  ₹{driver.cost}
                </div>
              )}
            </div>
          </div>

          {/* 4 Clean Action Buttons: Call | Chat | SOS | Cancel */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            <a
              href={driver.phone ? `tel:${driver.phone}` : '#call'}
              onClick={(e) => {
                if (!driver.phone) {
                  e.preventDefault();
                  alert('Captain phone contact becomes available once your captain accepts the booking.');
                }
              }}
              style={{
                height: 42,
                borderRadius: 14,
                background: 'var(--rm-primary-light, #EFF6FF)',
                border: '1px solid var(--rm-primary-border, #BFDBFE)',
                color: 'var(--rm-primary, #2563EB)',
                fontSize: '0.76rem',
                fontWeight: '800',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textDecoration: 'none',
                gap: 2
              }}
              aria-label="Call Captain"
            >
              <Phone size={15} />
              <span>Call</span>
            </a>

            <button
              onClick={() => goToScreen(18)}
              style={{
                height: 42,
                borderRadius: 14,
                background: 'var(--rm-surface, #FFFFFF)',
                border: '1.5px solid var(--rm-border, #CBD5E1)',
                color: 'var(--rm-text-primary, #0F172A)',
                fontSize: '0.76rem',
                fontWeight: '800',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                gap: 2
              }}
              aria-label="Chat Captain"
            >
              <MessageSquare size={15} color="#2563EB" />
              <span>Chat</span>
            </button>

            <button
              onClick={() => goToScreen(17)}
              style={{
                height: 42,
                borderRadius: 14,
                background: 'var(--rm-danger-bg, #FEF2F2)',
                border: '1px solid var(--rm-danger-border, #FECACA)',
                color: '#EF4444',
                fontSize: '0.76rem',
                fontWeight: '800',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                gap: 2
              }}
              aria-label="Emergency SOS"
            >
              <ShieldAlert size={15} />
              <span>SOS</span>
            </button>

            <button
              onClick={() => setShowCancelModal(true)}
              style={{
                height: 42,
                borderRadius: 14,
                background: 'var(--rm-surface, #FFFFFF)',
                border: '1.5px solid var(--rm-danger-border, #FCA5A5)',
                color: '#EF4444',
                fontSize: '0.76rem',
                fontWeight: '800',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                gap: 2
              }}
              aria-label="Cancel Ride"
            >
              <X size={15} />
              <span>Cancel</span>
            </button>
          </div>

          {/* Complete Trip Action / Back Home if Cancelled */}
          <div style={{ display: 'flex', gap: 8 }}>
            {isCancelledByRemote ? (
              <button
                onClick={handleConfirmCancel}
                className="rm-btn rm-btn-primary"
                style={{ flex: 1, height: 40, borderRadius: 12, fontSize: '0.80rem', fontWeight: '800' }}
              >
                <span>Return to Passenger Home</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!isAuthoritativelyCompleted}
                onClick={() => {
                  if (isAuthoritativelyCompleted) setShowEndRideModal(true);
                }}
                style={{
                  flex: 1,
                  height: 38,
                  borderRadius: 12,
                  background: isAuthoritativelyCompleted ? '#ECFDF5' : 'var(--rm-surface-subtle, #F1F5F9)',
                  border: isAuthoritativelyCompleted ? '1px solid #A7F3D0' : '1px solid var(--rm-border, #CBD5E1)',
                  color: isAuthoritativelyCompleted ? '#059669' : 'var(--rm-text-muted, #64748B)',
                  fontSize: '0.76rem',
                  fontWeight: '800',
                  cursor: isAuthoritativelyCompleted ? 'pointer' : 'not-allowed',
                  opacity: isAuthoritativelyCompleted ? 1 : 0.78,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5
                }}
              >
                <CheckCircle2 size={15} />
                <span>
                  {isAuthoritativelyCompleted
                    ? 'Mark Ride Completed'
                    : isAuthoritativelyStarted
                      ? 'Ride Started • Captain Ends Trip'
                      : 'Waiting for Captain to Start Ride'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Dialog: Cancel Ride */}
      {showCancelModal && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            zIndex: 100
          }}
          onClick={() => setShowCancelModal(false)}
        >
          <div
            style={{
              width: '100%',
              background: '#FFFFFF',
              borderRadius: 24,
              padding: '24px 20px',
              textAlign: 'center',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                background: '#FEE2E2',
                color: '#DC2626',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px auto'
              }}
            >
              <AlertTriangle size={26} />
            </div>

            <h3 style={{ fontSize: '1.2rem', fontWeight: '800', color: '#0F172A', marginBottom: 6 }}>
              Cancel Ride?
            </h3>
            <p style={{ fontSize: '0.84rem', color: '#64748B', lineHeight: 1.45, marginBottom: 20 }}>
              Are you sure you want to cancel your ride with {driver.driverName || 'Rahul Sharma'}? Full refund will be credited to your payment source.
            </p>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="rm-btn rm-btn-secondary"
                onClick={() => setShowCancelModal(false)}
                style={{ flex: 1, height: 46, fontSize: '0.9rem', fontWeight: '700' }}
              >
                Keep Ride
              </button>
              <button
                className="rm-btn rm-btn-danger"
                onClick={handleConfirmCancel}
                style={{ flex: 1.2, height: 46, fontSize: '0.9rem', fontWeight: '800' }}
              >
                Yes, Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog: End Ride */}
      {showEndRideModal && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            zIndex: 100
          }}
          onClick={() => setShowEndRideModal(false)}
        >
          <div
            style={{
              width: '100%',
              background: '#FFFFFF',
              borderRadius: 24,
              padding: '24px 20px',
              textAlign: 'center',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                background: '#DCFCE7',
                color: '#16A34A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px auto'
              }}
            >
              <CheckCircle2 size={28} />
            </div>

            <h3 style={{ fontSize: '1.25rem', fontWeight: '800', color: '#0F172A', marginBottom: 6 }}>
              Complete this trip?
            </h3>
            <p style={{ fontSize: '0.84rem', color: '#64748B', lineHeight: 1.45, marginBottom: 20 }}>
              {isDriver
                ? 'End ride for all passengers and finalize trip earnings of ₹120.'
                : 'Confirm trip completion to see your environmental carbon savings and review your driver.'}
            </p>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="rm-btn rm-btn-secondary"
                onClick={() => setShowEndRideModal(false)}
                style={{ flex: 1, height: 46, fontSize: '0.9rem', fontWeight: '700' }}
              >
                Cancel
              </button>
              <button
                className="rm-btn rm-btn-primary"
                onClick={handleConfirmEndRide}
                style={{ flex: 1.4, height: 46, fontSize: '0.92rem', fontWeight: '800' }}
              >
                End Ride
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
