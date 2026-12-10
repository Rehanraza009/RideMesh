// ==============================================================================
// TRIP PLANNING SHEET (SECTION 5 - UBER-INSPIRED TRIP SETUP)
// - Pickup & Destination summary + Add Stop option
// - Route Distance & Estimated Duration
// - Ride Now vs Schedule Ride (date/time picker)
// - Passenger count selector
// - Dedicated SmartShare entry card (kept separate from regular vehicles)
// - Primary CTA: Choose Vehicle
// ==============================================================================
import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Calendar,
  Plus,
  X,
  Users,
  Sparkles,
  MapPin,
  Edit3
} from 'lucide-react';

export const TripPlanningSheet = ({
  fromLocation,
  toLocation,
  stopLocation,
  setStopLocation,
  routeMetrics,
  rideTimingMode,
  setRideTimingMode,
  scheduledDate,
  setScheduledDate,
  scheduledTime,
  setScheduledTime,
  passengerCount,
  setPassengerCount,
  maxSeats = 6,
  selectedVehicleName = '',
  ctaLabel = 'Find Best Ride',
  onEditLocations,
  onOpenSmartShare,
  onContinueToVehicles
}) => {
  const [showStopInput, setShowStopInput] = useState(Boolean(stopLocation));

  const timeSlots = ['08:30 AM', '09:00 AM', '09:30 AM', '05:30 PM', '06:30 PM'];
  const dateOptions = ['Today', 'Tomorrow'];
  const cappedPassengers = Math.min(passengerCount, maxSeats);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Scrollable Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '4px 16px 12px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={onEditLocations}
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                background: 'var(--rm-surface-subtle, #F1F5F9)',
                border: '1px solid var(--rm-border, #E2E8F0)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--rm-text-primary, #0F172A)',
                cursor: 'pointer'
              }}
              aria-label="Back to search"
            >
              <ArrowLeft size={16} />
            </button>
            <h3 style={{ fontSize: '1rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F172A)', margin: 0 }}>
              Plan your trip
            </h3>
          </div>

          <span
            style={{
              background: 'var(--rm-primary-light, #EFF6FF)',
              color: 'var(--rm-primary, #2563EB)',
              border: '1px solid var(--rm-primary-border, #BFDBFE)',
              borderRadius: 12,
              padding: '3px 10px',
              fontSize: '0.72rem',
              fontWeight: '800'
            }}
          >
            {routeMetrics.distanceKm} km • ~{routeMetrics.durationMin} min
          </span>
        </div>

        {/* Route Summary & Optional Add Stop */}
        <div
          style={{
            background: 'var(--rm-surface-subtle, #F8FAFC)',
            borderRadius: 16,
            border: '1px solid var(--rm-border, #E2E8F0)',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 8
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 9, height: 9, borderRadius: '50%', background: '#10B981', flexShrink: 0 }} />
                <span style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--rm-text-primary, #0F172A)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {fromLocation}
                </span>
              </div>

              {showStopInput && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 9, height: 9, borderRadius: 2, background: '#F59E0B', flexShrink: 0 }} />
                  <input
                    type="text"
                    value={stopLocation}
                    onChange={(e) => setStopLocation(e.target.value)}
                    placeholder="Add intermediate stop (e.g. Pari Chowk)"
                    style={{
                      flex: 1,
                      border: 'none',
                      borderBottom: '1px dashed var(--rm-border, #CBD5E1)',
                      background: 'transparent',
                      fontSize: '0.80rem',
                      fontWeight: '600',
                      color: 'var(--rm-text-primary, #0F172A)',
                      outline: 'none',
                      padding: '2px 0'
                    }}
                  />
                  <button
                    onClick={() => {
                      setStopLocation('');
                      setShowStopInput(false);
                    }}
                    style={{ background: 'none', border: 'none', color: 'var(--rm-text-muted, #94A3B8)', cursor: 'pointer', padding: 2 }}
                    aria-label="Remove stop"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 9, height: 9, borderRadius: 2, background: '#EF4444', flexShrink: 0 }} />
                <span style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--rm-text-primary, #0F172A)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {toLocation}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
              <button
                onClick={onEditLocations}
                style={{
                  background: 'var(--rm-surface, #FFFFFF)',
                  border: '1px solid var(--rm-border, #CBD5E1)',
                  borderRadius: 8,
                  padding: '4px 8px',
                  fontSize: '0.70rem',
                  fontWeight: '700',
                  color: 'var(--rm-text-primary, #0F172A)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                <Edit3 size={11} />
                <span>Edit</span>
              </button>

              {!showStopInput && (
                <button
                  onClick={() => setShowStopInput(true)}
                  style={{
                    background: 'var(--rm-primary-light, #EFF6FF)',
                    border: '1px solid var(--rm-primary-border, #BFDBFE)',
                    borderRadius: 8,
                    padding: '4px 8px',
                    fontSize: '0.70rem',
                    fontWeight: '700',
                    color: 'var(--rm-primary, #2563EB)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3
                  }}
                >
                  <Plus size={11} />
                  <span>Add stop</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Ride Now vs Schedule Ride */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--rm-text-muted, #64748B)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Pickup Timing
          </span>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              onClick={() => setRideTimingMode('now')}
              style={{
                padding: '10px 12px',
                borderRadius: 14,
                background: rideTimingMode === 'now' ? 'var(--rm-primary-light, #EFF6FF)' : 'var(--rm-surface, #FFFFFF)',
                border: rideTimingMode === 'now' ? '2px solid var(--rm-primary, #2563EB)' : '1px solid var(--rm-border, #E2E8F0)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
                textAlign: 'left'
              }}
            >
              <Clock size={18} color={rideTimingMode === 'now' ? '#2563EB' : '#64748B'} />
              <div>
                <div style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>Ride Now</div>
                <div style={{ fontSize: '0.68rem', color: 'var(--rm-text-secondary, #64748B)' }}>Pickup in 2–5 min</div>
              </div>
            </button>

            <button
              onClick={() => setRideTimingMode('schedule')}
              style={{
                padding: '10px 12px',
                borderRadius: 14,
                background: rideTimingMode === 'schedule' ? 'var(--rm-primary-light, #EFF6FF)' : 'var(--rm-surface, #FFFFFF)',
                border: rideTimingMode === 'schedule' ? '2px solid var(--rm-primary, #2563EB)' : '1px solid var(--rm-border, #E2E8F0)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
                textAlign: 'left'
              }}
            >
              <Calendar size={18} color={rideTimingMode === 'schedule' ? '#2563EB' : '#64748B'} />
              <div>
                <div style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>Schedule Ride</div>
                <div style={{ fontSize: '0.68rem', color: 'var(--rm-text-secondary, #64748B)' }}>
                  {scheduledDate}, {scheduledTime}
                </div>
              </div>
            </button>
          </div>

          {rideTimingMode === 'schedule' && (
            <div
              style={{
                background: 'var(--rm-surface-subtle, #F8FAFC)',
                borderRadius: 14,
                border: '1px solid var(--rm-border, #E2E8F0)',
                padding: '10px',
                display: 'flex',
                flexDirection: 'column',
                gap: 8
              }}
            >
              <div style={{ display: 'flex', gap: 6 }}>
                {dateOptions.map((d) => (
                  <button
                    key={d}
                    onClick={() => setScheduledDate(d)}
                    className={`rm-chip ${scheduledDate === d ? 'active' : ''}`}
                    style={{ padding: '4px 12px', minHeight: 30, fontSize: '0.74rem' }}
                  >
                    {d}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', scrollbarWidth: 'none' }}>
                {timeSlots.map((t) => (
                  <button
                    key={t}
                    onClick={() => setScheduledTime(t)}
                    className={`rm-chip ${scheduledTime === t ? 'active' : ''}`}
                    style={{ padding: '4px 10px', minHeight: 30, fontSize: '0.72rem', whiteSpace: 'nowrap' }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Passenger Count Selector */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--rm-surface, #FFFFFF)',
            borderRadius: 14,
            border: '1px solid var(--rm-border, #E2E8F0)',
            padding: '10px 14px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={17} color="#2563EB" />
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>Passengers</div>
              <div style={{ fontSize: '0.68rem', color: 'var(--rm-text-secondary, #64748B)' }}>Seats needed for this trip</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--rm-surface-subtle, #F1F5F9)', borderRadius: 10, padding: '2px 4px', border: '1px solid var(--rm-border, #CBD5E1)' }}>
            <button
              onClick={() => setPassengerCount(Math.max(1, passengerCount - 1))}
              style={{ width: 28, height: 28, border: 'none', background: 'none', fontWeight: '900', fontSize: '1rem', color: 'var(--rm-text-primary, #0F172A)', cursor: 'pointer' }}
              aria-label="Decrease passengers"
            >
              -
            </button>
            <span style={{ minWidth: 18, textAlign: 'center', fontWeight: '900', fontSize: '0.88rem', color: 'var(--rm-text-primary, #0F172A)' }}>
              {passengerCount}
            </span>
            <button
              onClick={() => setPassengerCount(Math.min(4, passengerCount + 1))}
              style={{ width: 28, height: 28, border: 'none', background: 'none', fontWeight: '900', fontSize: '1rem', color: 'var(--rm-text-primary, #0F172A)', cursor: 'pointer' }}
              aria-label="Increase passengers"
            >
              +
            </button>
          </div>
        </div>

        {/* Dedicated SmartShare Entry Card (Kept separate from normal Bike/Auto/Cab selection) */}
        <button
          onClick={onOpenSmartShare}
          style={{
            background: 'var(--rm-green-light, #ECFDF5)',
            border: '1.5px solid var(--rm-green-border, #86EFAC)',
            borderRadius: 16,
            padding: '12px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            textAlign: 'left',
            gap: 10
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                background: '#10B981',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <Sparkles size={18} />
            </div>
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: '900', color: 'var(--rm-green-text, #059669)' }}>
                RideMesh SmartShare Carpool
              </div>
              <div style={{ fontSize: '0.70rem', color: 'var(--rm-text-secondary, #475569)', fontWeight: '600' }}>
                Share along this corridor & save up to 50%
              </div>
            </div>
          </div>

          <ArrowRight size={17} color="#059669" style={{ flexShrink: 0 }} />
        </button>
      </div>

      {/* Bottom Sticky CTA */}
      <div
        style={{
          padding: '10px 16px 12px 16px',
          background: 'var(--rm-surface, #FFFFFF)',
          borderTop: '1px solid var(--rm-border, #E2E8F0)',
          flexShrink: 0
        }}
      >
        <button
          onClick={onContinueToVehicles}
          className="rm-btn rm-btn-primary"
          style={{ borderRadius: 14, fontWeight: '800' }}
        >
          <span>{selectedVehicleName ? `${ctaLabel} (${selectedVehicleName})` : ctaLabel}</span>
          <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
};
