// ==============================================================================
// SCREEN 23: CREATE A RIDE (DRIVER FLOW - SCREEN 8 IN REFERENCE POSTER)
// Exactly matches reference poster:
// Header: Left back arrow + "Create a Ride"
// From: [Green Dot] "Galgotias University"
// To: [Red Pin] "Noida Sector 62"
// Date: "Mon, 13 Oct 2026" | Time: "08:30 AM"
// Available Seats: [- 3 +]
// Route Preference: (•) Shortest Route | ( ) Allow Small Detours
// Primary CTA: "Publish Ride" (Solid Blue)
// ==============================================================================
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { ScreenHeader } from '../common/ScreenHeader';
import { GoogleMapView } from '../common/GoogleMapView';
import {
  Calendar,
  Clock,
  Users,
  Navigation,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  MapPin
} from 'lucide-react';
import { rideService } from '../../services/rideService';
import { formatLocalTime12h } from '../../services/matchingEngine';
import { isCaptainApproved, getCaptainAccountState, formatVehicleLabel } from '../../services/captainService';
import { calculateRouteSummary, resolveCoordinates } from '../../services/geoUtils';

export const Screen23_CreateRide = () => {
  const { t } = useTranslation();
  const { goToScreen, user, driverRides = [], confirmedRide, setHasActiveRide, setConfirmedRide } = useRideMesh();

  const editableRide =
    driverRides.find((r) => r.status === 'SCHEDULED' || r.status === 'CONFIRMED') ||
    (confirmedRide?.id && (confirmedRide.status === 'SCHEDULED' || confirmedRide.status === 'CONFIRMED') ? confirmedRide : null);

  const [isApproved, setIsApproved] = useState(() => isCaptainApproved(user));
  const [registeredVehicle, setRegisteredVehicle] = useState(null);
  const [timingMode, setTimingMode] = useState(() => editableRide?.timingMode || 'schedule'); // 'now' | 'schedule'
  const [fromLocation, setFromLocation] = useState(() => editableRide?.from || 'Galgotias University');
  const [toLocation, setToLocation] = useState(() => editableRide?.to || 'Noida Sector 62');
  const [dateStr, setDateStr] = useState(() => editableRide?.date || 'Today');
  const [timeStr, setTimeStr] = useState(() => editableRide?.departureTime || editableRide?.time || '08:30 AM');
  const [seats, setSeats] = useState(() => Number(editableRide?.availableSeats || 3));
  const [routePreference, setRoutePreference] = useState(() => editableRide?.routePreference || 'shortest');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isPublished, setIsPublished] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  React.useEffect(() => {
    let active = true;
    if (!user?.uid) return undefined;
    getCaptainAccountState(user.uid)
      .then((state) => {
        if (!active) return;
        if (state?.accessState) {
          setIsApproved(Boolean(state.accessState.isApproved));
        }
        const veh = state?.vehicles?.[0] || null;
        if (veh) {
          setRegisteredVehicle(veh);
          if (!editableRide && veh.passengerCapacity) {
            setSeats(Math.max(1, Number(veh.passengerCapacity)));
          }
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const vehicleCategory = registeredVehicle?.category || editableRide?.vehicleCategory || user?.vehicleCategory || 'cab';
  const maxSeatsForVehicle = Number(registeredVehicle?.passengerCapacity || (vehicleCategory === 'bike' ? 1 : vehicleCategory === 'auto' ? 3 : vehicleCategory === 'cab_xl' ? 7 : 4));

  const routeSummary = React.useMemo(
    () => calculateRouteSummary(fromLocation, toLocation),
    [fromLocation, toLocation]
  );
  const computedCategoryMeta = React.useMemo(() => {
    const estimates = rideService.getVehicleCategoryEstimates(fromLocation, toLocation, []);
    return estimates.find((e) => e.id === vehicleCategory) || estimates[2];
  }, [fromLocation, toLocation, vehicleCategory]);
  const perSeatFare = computedCategoryMeta?.estimatedFare || 60;

  const handlePublishClick = () => {
    if (!isApproved) {
      setErrorMsg('Ride publishing is disabled until authorized Captain verification is completed.');
      return;
    }
    if (!fromLocation.trim() || !toLocation.trim()) {
      setErrorMsg('Please specify both pickup and destination.');
      return;
    }
    if (fromLocation.trim().toLowerCase() === toLocation.trim().toLowerCase()) {
      setErrorMsg('Pickup and destination cannot be the same location.');
      return;
    }
    setErrorMsg('');
    setShowConfirmModal(true);
  };

  const handleConfirmPublish = async () => {
    if (!isApproved) {
      setShowConfirmModal(false);
      setErrorMsg('Ride publishing is disabled until authorized Captain verification is completed.');
      return;
    }

    setLoading(true);
    setShowConfirmModal(false);
    setErrorMsg('');

    const effectiveTime = timingMode === 'now'
      ? formatLocalTime12h(new Date())
      : timeStr;
    const effectiveDate = timingMode === 'now' ? 'Today' : dateStr;

    try {
      const fromCoords = resolveCoordinates(fromLocation);
      const toCoords = resolveCoordinates(toLocation);
      const vehicleLabel = registeredVehicle
        ? `${registeredVehicle.brand || ''} ${registeredVehicle.model || ''}`.trim()
        : formatVehicleLabel(user?.vehicle, 'Registered Vehicle');

      let savedRide = null;
      if (editableRide?.id) {
        savedRide = await rideService.updateRide(
          editableRide.id,
          {
            from: fromLocation,
            to: toLocation,
            fromCoords,
            toCoords,
            date: effectiveDate,
            departureTime: effectiveTime,
            timingMode,
            availableSeats: seats,
            routePreference,
            pricePerPassenger: perSeatFare
          },
          user?.uid
        );
      } else {
        savedRide = await rideService.createRide({
          driverId: user?.uid,
          driverName: user?.name || 'Captain',
          driverAvatar: user?.avatar || '',
          from: fromLocation,
          to: toLocation,
          fromCoords,
          toCoords,
          date: effectiveDate,
          departureTime: effectiveTime,
          timingMode,
          availableSeats: seats,
          routePreference,
          pricePerPassenger: perSeatFare,
          distanceKm: routeSummary.distanceKm,
          durationMins: routeSummary.durationMin,
          vehicle: vehicleLabel,
          vehicleCategory,
          plate: registeredVehicle?.registrationNumber || ''
        });
      }

      setHasActiveRide(true);
      setConfirmedRide(savedRide);
      setIsPublished(true);
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to save ride listing right now. Please check your Captain verification.');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelActiveRide = async () => {
    if (!editableRide?.id || !user?.uid) return;
    setLoading(true);
    setErrorMsg('');
    try {
      await rideService.cancelRide(editableRide.id, user.uid, 'Cancelled by Captain');
      setHasActiveRide(false);
      setConfirmedRide(null);
      goToScreen(22);
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to cancel ride right now.');
    } finally {
      setLoading(false);
    }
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
      <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 20 }}>
        <AndroidStatusBar />
        <ScreenHeader
          title={t('captain.createRide')}
          showBack={true}
          onBack={() => goToScreen(22)} // Back to Driver Dashboard
        />

        <div style={{ padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {!isApproved && (
            <div
              role="alert"
              style={{
                background: '#FEF4DE',
                border: '1.5px solid #F6D58E',
                color: '#92400E',
                borderRadius: 14,
                padding: '12px 14px',
                fontSize: '0.80rem',
                fontWeight: '700',
                display: 'flex',
                flexDirection: 'column',
                gap: 8
              }}
            >
              <span>Verification Pending: Ride publishing is disabled until authorized verification is completed.</span>
              <button
                type="button"
                onClick={() => goToScreen(37)}
                style={{
                  alignSelf: 'flex-start',
                  background: '#235347',
                  color: '#DAF1DE',
                  border: 'none',
                  borderRadius: 8,
                  padding: '5px 10px',
                  fontSize: '0.74rem',
                  fontWeight: '800',
                  cursor: 'pointer'
                }}
              >
                View Verification Status
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              style={{
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#DC2626',
                borderRadius: 14,
                padding: '10px 14px',
                fontSize: '0.82rem',
                fontWeight: '600'
              }}
            >
              {errorMsg}
            </div>
          )}

          {/* From & To Card (Exact match to reference poster Screen 8) */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: 20,
              border: '1.5px solid #E2E8F0',
              padding: '14px 16px',
              boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)'
            }}
          >
            {/* FROM */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 12, borderBottom: '1px solid #F1F5F9' }}>
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  background: '#10B981',
                  boxShadow: '0 0 0 3px #DCFCE7',
                  flexShrink: 0
                }}
              />

              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '0.68rem', color: '#64748B', fontWeight: '800', letterSpacing: '0.04em' }}>
                  FROM:
                </div>
                <input
                  type="text"
                  value={fromLocation}
                  onChange={e => setFromLocation(e.target.value)}
                  placeholder="Pickup Area"
                  style={{
                    width: '100%',
                    background: 'none',
                    border: 'none',
                    outline: 'none',
                    fontSize: '0.96rem',
                    fontWeight: '700',
                    color: '#0F172A',
                    padding: 0,
                    marginTop: 2
                  }}
                />
              </div>
            </div>

            {/* Dotted connector */}
            <div style={{ marginLeft: 5, padding: '2px 0' }}>
              <div style={{ width: 2, height: 12, background: '#CBD5E1', borderRadius: 1 }} />
            </div>

            {/* TO */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingTop: 4 }}>
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  background: '#EF4444',
                  boxShadow: '0 0 0 3px #FEE2E2',
                  flexShrink: 0
                }}
              />

              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '0.68rem', color: '#64748B', fontWeight: '800', letterSpacing: '0.04em' }}>
                  TO:
                </div>
                <input
                  type="text"
                  value={toLocation}
                  onChange={e => setToLocation(e.target.value)}
                  placeholder="Destination"
                  style={{
                    width: '100%',
                    background: 'none',
                    border: 'none',
                    outline: 'none',
                    fontSize: '0.96rem',
                    fontWeight: '700',
                    color: '#0F172A',
                    padding: 0,
                    marginTop: 2
                  }}
                />
              </div>
            </div>
          </div>

          {/* Instant vs Scheduled Mode */}
          <div style={{ display: 'flex', gap: 8 }}>
            {[
              { id: 'now', label: 'Instant (Ride Now)' },
              { id: 'schedule', label: 'Schedule Later' }
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setTimingMode(mode.id)}
                style={{
                  flex: 1,
                  padding: '9px 10px',
                  borderRadius: 14,
                  border: timingMode === mode.id ? '1.5px solid #2563EB' : '1.5px solid #E2E8F0',
                  background: timingMode === mode.id ? '#EFF6FF' : '#FFFFFF',
                  color: timingMode === mode.id ? '#1D4ED8' : '#475569',
                  fontSize: '0.80rem',
                  fontWeight: '800',
                  cursor: 'pointer'
                }}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {/* Date & Time Row */}
          {timingMode === 'schedule' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {/* Date */}
              <div
                style={{
                  background: '#FFFFFF',
                  borderRadius: 18,
                  border: '1.5px solid #E2E8F0',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10
                }}
              >
                <Calendar size={18} color="#2563EB" />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '0.68rem', color: '#64748B', fontWeight: '700' }}>Date</div>
                  <input
                    type="text"
                    value={dateStr}
                    onChange={e => setDateStr(e.target.value)}
                    style={{
                      width: '100%',
                      background: 'none',
                      border: 'none',
                      outline: 'none',
                      fontSize: '0.86rem',
                      fontWeight: '800',
                      color: '#0F172A',
                      padding: 0,
                      marginTop: 2
                    }}
                  />
                </div>
              </div>

              {/* Time */}
              <div
                style={{
                  background: '#FFFFFF',
                  borderRadius: 18,
                  border: '1.5px solid #E2E8F0',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10
                }}
              >
                <Clock size={18} color="#2563EB" />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '0.68rem', color: '#64748B', fontWeight: '700' }}>Time</div>
                  <input
                    type="text"
                    value={timeStr}
                    onChange={e => setTimeStr(e.target.value)}
                    style={{
                      width: '100%',
                      background: 'none',
                      border: 'none',
                      outline: 'none',
                      fontSize: '0.86rem',
                      fontWeight: '800',
                      color: '#0F172A',
                      padding: 0,
                      marginTop: 2
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Available Seats Stepper */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: 18,
              border: '1.5px solid #E2E8F0',
              padding: '12px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Users size={18} color="#2563EB" />
              <div>
                <div style={{ fontSize: '0.84rem', fontWeight: '800', color: '#0F172A' }}>
                  Available Seats
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
                  Number of passenger seats in vehicle
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                onClick={() => setSeats(Math.max(1, seats - 1))}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  background: '#F1F5F9',
                  border: '1px solid #CBD5E1',
                  fontSize: '1.1rem',
                  fontWeight: '900',
                  color: '#1E293B',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                —
              </button>
              <span style={{ fontSize: '1.1rem', fontWeight: '900', color: '#0F172A', minWidth: 16, textAlign: 'center' }}>
                {seats}
              </span>
              <button
                type="button"
                onClick={() => setSeats(Math.min(maxSeatsForVehicle, seats + 1))}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  background: '#2563EB',
                  border: 'none',
                  fontSize: '1.1rem',
                  fontWeight: '900',
                  color: '#FFFFFF',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                +
              </button>
            </div>
          </div>

          {/* Route Preference Section (Exact match to reference poster Screen 8) */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: 18,
              border: '1.5px solid #E2E8F0',
              padding: '14px 16px'
            }}
          >
            <div style={{ fontSize: '0.84rem', fontWeight: '800', color: '#0F172A', marginBottom: 12 }}>
              Route Preference
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* Radio 1: Shortest Route */}
              <div
                onClick={() => setRoutePreference('shortest')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  cursor: 'pointer',
                  padding: '8px 10px',
                  borderRadius: 12,
                  background: routePreference === 'shortest' ? '#EFF6FF' : 'transparent',
                  border: `1.5px solid ${routePreference === 'shortest' ? '#BFDBFE' : 'transparent'}`
                }}
              >
                <div
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    border: `2px solid ${routePreference === 'shortest' ? '#2563EB' : '#94A3B8'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {routePreference === 'shortest' && (
                    <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#2563EB' }} />
                  )}
                </div>

                <div style={{ fontSize: '0.88rem', fontWeight: '700', color: '#0F172A' }}>
                  Shortest Route
                </div>
              </div>

              {/* Radio 2: Allow Small Detours */}
              <div
                onClick={() => setRoutePreference('detours')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  cursor: 'pointer',
                  padding: '8px 10px',
                  borderRadius: 12,
                  background: routePreference === 'detours' ? '#EFF6FF' : 'transparent',
                  border: `1.5px solid ${routePreference === 'detours' ? '#BFDBFE' : 'transparent'}`
                }}
              >
                <div
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    border: `2px solid ${routePreference === 'detours' ? '#2563EB' : '#94A3B8'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {routePreference === 'detours' && (
                    <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#2563EB' }} />
                  )}
                </div>

                <div style={{ fontSize: '0.88rem', fontWeight: '700', color: '#0F172A' }}>
                  Allow Small Detours
                </div>
              </div>
            </div>
          </div>

          {/* Route Map Preview */}
          <div
            style={{
              height: 140,
              borderRadius: 18,
              overflow: 'hidden',
              border: '1.5px solid #E2E8F0',
              position: 'relative'
            }}
          >
            <GoogleMapView
              mode="route-preview"
              origin={fromLocation}
              destination={toLocation}
              fromCoords={routeSummary.fromCoords}
              toCoords={routeSummary.toCoords}
              distanceKm={routeSummary.distanceKm}
              durationMin={routeSummary.durationMin}
              height="100%"
            />
            <div
              style={{
                position: 'absolute',
                bottom: 8,
                left: 10,
                background: 'rgba(255, 255, 255, 0.92)',
                backdropFilter: 'blur(4px)',
                padding: '3px 8px',
                borderRadius: 8,
                fontSize: '0.68rem',
                fontWeight: '700',
                color: '#0F172A',
                border: '1px solid rgba(226, 232, 240, 0.8)'
              }}
            >
              Route preview: {routeSummary.distanceKm || 18} km (~{routeSummary.durationMin || 26} min) • ₹{perSeatFare}/seat
            </div>
          </div>

          {editableRide?.id && (
            <button
              type="button"
              disabled={loading}
              onClick={handleCancelActiveRide}
              style={{
                height: 42,
                borderRadius: 14,
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#DC2626',
                fontSize: '0.84rem',
                fontWeight: '800',
                cursor: 'pointer'
              }}
            >
              Cancel Published Ride
            </button>
          )}
        </div>
      </div>

      {/* Primary CTA Button */}
      <div
        style={{
          padding: '14px 20px 24px 20px',
          background: '#FFFFFF',
          borderTop: '1px solid #E2E8F0'
        }}
      >
        <button
          className="rm-btn rm-btn-primary"
          disabled={!isApproved || loading}
          onClick={handlePublishClick}
          style={{
            height: 52,
            borderRadius: 26,
            fontSize: '1.05rem',
            fontWeight: '800',
            letterSpacing: '0.01em',
            boxShadow: '0 8px 24px rgba(37, 99, 235, 0.35)',
            opacity: isApproved ? 1 : 0.55,
            cursor: isApproved ? 'pointer' : 'not-allowed'
          }}
        >
          <span>
            {!isApproved
              ? 'Verification Required to Publish'
              : editableRide?.id
                ? 'Update Published Ride'
                : t('captain.publishRide')}
          </span>
          <ArrowRight size={18} strokeWidth={2.5} />
        </button>
      </div>

      {/* Confirmation Dialog: Publish Ride */}
      {showConfirmModal && (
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
          onClick={() => setShowConfirmModal(false)}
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
                background: '#EFF6FF',
                color: '#2563EB',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px auto',
                border: '2px solid #BFDBFE'
              }}
            >
              <Navigation size={26} />
            </div>

            <h3 style={{ fontSize: '1.25rem', fontWeight: '800', color: '#0F172A', marginBottom: 6 }}>
              Publish this ride?
            </h3>
            <p style={{ fontSize: '0.84rem', color: '#64748B', lineHeight: 1.45, marginBottom: 16 }}>
              Route: <strong>{fromLocation} → {toLocation}</strong> on <strong>{dateStr}</strong> at <strong>{timeStr}</strong> for {seats} passengers.
            </p>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="rm-btn rm-btn-secondary"
                onClick={() => setShowConfirmModal(false)}
                style={{ flex: 1, height: 46, fontSize: '0.9rem', fontWeight: '700' }}
              >
                Cancel
              </button>
              <button
                className="rm-btn rm-btn-primary"
                onClick={handleConfirmPublish}
                disabled={loading}
                style={{ flex: 1.4, height: 46, fontSize: '0.94rem', fontWeight: '800' }}
              >
                {loading ? 'Publishing...' : 'Publish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Dialog */}
      {isPublished && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(5px)',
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
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)'
            }}
          >
            <div
              style={{
                width: 60,
                height: 60,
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
              <CheckCircle2 size={36} />
            </div>

            <h3 style={{ fontSize: '1.25rem', fontWeight: '900', color: '#0F172A', marginBottom: 4 }}>
              Ride Published Successfully!
            </h3>
            <p style={{ fontSize: '0.84rem', color: '#64748B', marginBottom: 20 }}>
              Your ride is live. Commuters traveling between {fromLocation} and {toLocation} will be matched.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="rm-btn rm-btn-primary"
                onClick={() => {
                  setIsPublished(false);
                  goToScreen(14); // Screen 14: View Ride Requests (Screen 9 in reference poster)
                }}
                style={{ height: 46, borderRadius: 23, fontSize: '0.92rem', fontWeight: '800' }}
              >
                View Incoming Requests
              </button>

              <button
                className="rm-btn rm-btn-secondary"
                onClick={() => {
                  setIsPublished(false);
                  goToScreen(22); // Screen 22: Driver Dashboard
                }}
                style={{ height: 46, borderRadius: 23, fontSize: '0.9rem', fontWeight: '700' }}
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
