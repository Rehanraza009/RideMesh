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

export const Screen15_ActiveRideTracking = () => {
  const {
    selectedDriver,
    goToScreen,
    activeMode,
    setHasActiveRide,
    confirmedRide,
    user
  } = useRideMesh();

  const isDriver = activeMode === 'driver';

  const driver = confirmedRide || selectedDriver || {
    driverName: 'Rahul Sharma',
    avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150',
    rating: 4.8,
    vehicle: 'Hyundai i20',
    plate: 'UP16AB1234',
    cost: 60
  };

  const [etaMins, setEtaMins] = useState(5);
  const [distanceKm, setDistanceKm] = useState(1.2);
  const [carProgress, setCarProgress] = useState(32);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showEndRideModal, setShowEndRideModal] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  // 6-Stage Ride Status Progression (Requirement 8)
  // 1: Finding Captain, 2: Captain Assigned, 3: Captain Arriving,
  // 4: Captain Reached Pickup, 5: Ride Started, 6: Ride Completed
  const [rideStage, setRideStage] = useState(3);

  // Driver onboard passengers (from reference poster Screen 10)
  const [passengersOnboard] = useState([
    {
      id: 'p1',
      name: 'Aman Kumar',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
      phone: '+91 98765 43210'
    },
    {
      id: 'p2',
      name: 'Sneha Singh',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150',
      phone: '+91 98765 88214'
    }
  ]);

  // Smooth realistic GPS telemetry
  useEffect(() => {
    const timer = setInterval(() => {
      setEtaMins(prev => (prev > 1 ? prev - 1 : 1));
      setDistanceKm(prev => (prev > 0.3 ? Number((prev - 0.2).toFixed(1)) : 0.2));
      setCarProgress(prev => (prev < 90 ? prev + 5 : 90));
    }, 14000);
    return () => clearInterval(timer);
  }, []);

  const handleShareTrip = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'RideMesh Live Ride',
          text: `Tracking live ride on RideMesh. ETA: ${etaMins} mins.`,
          url: window.location.href
        });
      } catch { }
    } else {
      alert('Live tracking link copied to clipboard.');
    }
  };

  const handleConfirmCancel = () => {
    setShowCancelModal(false);
    setHasActiveRide(false);
    goToScreen(8); // Return to Passenger Home
  };

  const handleConfirmEndRide = async () => {
    setShowEndRideModal(false);
    setHasActiveRide(false);
    try {
      await rideService.updateRideStatus(driver.id || 'ride_1', RIDE_STATUS.COMPLETED);
    } catch { }
    goToScreen(19); // Screen 19: Ride Completed -> Rating
  };

  const handleOpenNavigation = () => {
    setIsNavigating(true);
    // In Android webview / native, this can launch Google Maps intent
    const url = `https://www.google.com/maps/dir/?api=1&origin=Galgotias+University&destination=Noida+Sector+62`;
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
              {isDriver ? 'Active Ride' : 'Live Tracking'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#10B981' }} className="rm-pulse-anim" />
              <span style={{ fontSize: '0.68rem', color: '#16A34A', fontWeight: '700' }}>
                {isDriver ? 'Navigating Corridor' : 'GPS Telemetry Active'}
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

          {/* Heading: "2 Passengers Onboard" (Exact match to reference poster Screen 10) */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: '900', color: '#0F172A', margin: 0 }}>
              2 Passengers Onboard
            </h3>
            <span style={{ fontSize: '0.76rem', color: '#16A34A', fontWeight: '800', background: '#DCFCE7', padding: '3px 8px', borderRadius: 8 }}>
              Fare Split: ₹120
            </span>
          </div>

          {/* Passenger List: Aman Kumar & Sneha Singh */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
            {passengersOnboard.map((passenger) => (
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
                      Pickup confirmed • Galgotias Ramp
                    </div>
                  </div>
                </div>

                {/* Call & Chat Icons */}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    onClick={() => alert(`Calling passenger ${passenger.name} at ${passenger.phone}`)}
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
                    aria-label="Call passenger"
                  >
                    <Phone size={16} />
                  </button>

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
            background: '#FFFFFF',
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            boxShadow: '0 -10px 30px rgba(0, 0, 0, 0.14)',
            padding: '14px 18px 20px 18px',
            zIndex: 30,
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            flexDirection: 'column',
            gap: 10
          }}
        >
          {/* Drag Handle */}
          <div style={{ width: 36, height: 4, borderRadius: 2, background: '#CBD5E1', margin: '0 auto 4px auto' }} />

          {/* 6-Stage Live Status Stepper (Requirement 8) */}
          <div
            style={{
              background: '#F8FAFC',
              borderRadius: 14,
              padding: '8px 10px',
              border: '1px solid #E2E8F0'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: '0.70rem', fontWeight: '800', color: '#2563EB', textTransform: 'uppercase' }}>
                STAGE {rideStage} OF 6 • {
                  rideStage === 1 ? 'FINDING CAPTAIN' :
                  rideStage === 2 ? 'CAPTAIN ASSIGNED' :
                  rideStage === 3 ? 'CAPTAIN ARRIVING' :
                  rideStage === 4 ? 'REACHED PICKUP' :
                  rideStage === 5 ? 'RIDE STARTED' : 'RIDE COMPLETED'
                }
              </span>
              <span style={{ fontSize: '0.70rem', fontWeight: '800', color: rideStage >= 5 ? '#059669' : '#16A34A' }}>
                {rideStage < 4 ? `ETA ~${etaMins}m` : rideStage === 4 ? 'At Doorstep' : rideStage === 5 ? 'In Transit' : 'Completed'}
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
                  background: '#E2E8F0',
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
                  background: '#2563EB',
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
                    onClick={() => setRideStage(st.id)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      zIndex: 3,
                      gap: 2,
                      cursor: 'pointer'
                    }}
                    title={`Stage ${st.id}: ${st.label}`}
                  >
                    <div
                      style={{
                        width: isActive ? 14 : 10,
                        height: isActive ? 14 : 10,
                        borderRadius: '50%',
                        background: isDone ? '#2563EB' : isActive ? '#10B981' : '#CBD5E1',
                        border: isActive ? '3px solid #D1FAE5' : 'none',
                        boxShadow: isActive ? '0 0 0 2px #10B981' : 'none',
                        transition: 'all 0.2s ease'
                      }}
                    />
                    <span
                      style={{
                        fontSize: '0.55rem',
                        fontWeight: isActive ? '800' : '600',
                        color: isActive ? '#0F172A' : '#64748B'
                      }}
                    >
                      {st.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Contextual Status Heading Banner */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981' }} className="rm-pulse-anim" />
              <span style={{ fontSize: '0.94rem', fontWeight: '900', color: '#0F172A' }}>
                {rideStage === 1 && 'Finding nearby captain...'}
                {rideStage === 2 && 'Captain Assigned • Preparing'}
                {rideStage === 3 && `Driver is on the way (~${etaMins} min)`}
                {rideStage === 4 && 'Captain reached pickup point!'}
                {rideStage === 5 && 'Ride in progress • Safe trip active'}
                {rideStage === 6 && 'Ride Completed! 🎉'}
              </span>
              <span style={{ fontSize: '0.80rem', color: '#64748B', fontWeight: '700' }}>
                • {distanceKm} km
              </span>
            </div>

            {/* Security OTP Badge */}
            <div
              style={{
                background: '#EFF6FF',
                border: '1.5px solid #BFDBFE',
                borderRadius: 10,
                padding: '3px 8px',
                display: 'flex',
                alignItems: 'center',
                gap: 4
              }}
            >
              <span style={{ fontSize: '0.64rem', color: '#64748B', fontWeight: '700' }}>OTP</span>
              <span style={{ fontSize: '0.84rem', fontWeight: '900', color: '#2563EB', letterSpacing: '0.05em' }}>4829</span>
            </div>
          </div>

          {/* Driver Card */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: '#F8FAFC',
              borderRadius: 16,
              padding: '10px 12px',
              border: '1px solid #E2E8F0'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img
                src={driver.avatar || 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150'}
                alt={driver.driverName || 'Driver'}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  objectFit: 'cover',
                  border: '2px solid #2563EB'
                }}
              />

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: '0.92rem', fontWeight: '800', color: '#0F172A' }}>
                    {driver.driverName || 'Rohit Kumar'}
                  </span>
                  <ShieldCheck size={15} color="#10B981" />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 1 }}>
                  <Star size={11} fill="#F59E0B" color="#F59E0B" />
                  <span style={{ fontSize: '0.74rem', fontWeight: '800', color: '#B45309' }}>
                    {driver.rating || '4.8'}
                  </span>
                  <span style={{ color: '#94A3B8', fontSize: '0.70rem' }}>•</span>
                  <span style={{ fontSize: '0.74rem', color: '#64748B', fontWeight: '600' }}>
                    {driver.vehicle || 'Hero Splendor Plus'}
                  </span>
                </div>
              </div>
            </div>

            {/* Vehicle Plate & Fare */}
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.74rem', color: '#0F172A', fontWeight: '800', background: '#FFFFFF', padding: '2px 6px', borderRadius: 6, border: '1px solid #CBD5E1', fontFamily: 'monospace' }}>
                {driver.plate || 'UP16AB1234'}
              </div>
              <div style={{ fontSize: '0.76rem', color: '#059669', fontWeight: '800', marginTop: 3 }}>
                ₹{driver.cost || 82}
              </div>
            </div>
          </div>

          {/* 4 Clean Action Buttons: Call | Chat | SOS | Cancel */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            {/* 1. Call */}
            <a
              href={`tel:${driver.phone || '+919876543210'}`}
              style={{
                height: 42,
                borderRadius: 14,
                background: '#EFF6FF',
                border: '1px solid #BFDBFE',
                color: '#2563EB',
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

            {/* 2. Chat */}
            <button
              onClick={() => goToScreen(18)} // In-App Chat
              style={{
                height: 42,
                borderRadius: 14,
                background: '#FFFFFF',
                border: '1.5px solid #CBD5E1',
                color: '#0F172A',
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

            {/* 3. SOS */}
            <button
              onClick={() => goToScreen(17)} // Emergency SOS
              style={{
                height: 42,
                borderRadius: 14,
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#DC2626',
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

            {/* 4. Cancel */}
            <button
              onClick={() => setShowCancelModal(true)}
              style={{
                height: 42,
                borderRadius: 14,
                background: '#FFFFFF',
                border: '1.5px solid #FCA5A5',
                color: '#DC2626',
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

          {/* Stage Progression & Complete Trip Actions */}
          <div style={{ display: 'flex', gap: 8 }}>
            {rideStage < 6 ? (
              <button
                onClick={() => setRideStage(prev => Math.min(6, prev + 1))}
                style={{
                  flex: 1,
                  height: 38,
                  borderRadius: 12,
                  background: '#EFF6FF',
                  border: '1px solid #BFDBFE',
                  color: '#2563EB',
                  fontSize: '0.74rem',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4
                }}
              >
                <span>Stage {rideStage + 1}: {
                  rideStage + 1 === 2 ? 'Assigned' :
                  rideStage + 1 === 3 ? 'Arriving' :
                  rideStage + 1 === 4 ? 'Reached Pickup' :
                  rideStage + 1 === 5 ? 'Start Ride' : 'Complete'
                }</span>
                <ChevronRight size={14} />
              </button>
            ) : null}

            <button
              onClick={() => setShowEndRideModal(true)}
              style={{
                flex: 1,
                height: 38,
                borderRadius: 12,
                background: '#ECFDF5',
                border: '1px solid #A7F3D0',
                color: '#059669',
                fontSize: '0.74rem',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4
              }}
            >
              <CheckCircle2 size={14} />
              <span>Complete Ride (Screen 19)</span>
            </button>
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
