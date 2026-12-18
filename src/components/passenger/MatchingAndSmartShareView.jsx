// ==============================================================================
// RIDEMESH SMART MATCHING, SMARTSHARE, PICKUP OPTIMIZATION & CONFIRMATION PANELS
// Covers Sections 8, 9, 10 & 11 cleanly while preserving all backend algorithms.
// ==============================================================================
import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  Star,
  MapPin,
  Clock,
  Footprints,
  CheckCircle2,
  CreditCard,
  AlertCircle,
  Car,
  Info,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

// ------------------------------------------------------------------------------
// SECTION 8: BEST RIDE MATCHING RESULTS PANEL
// ------------------------------------------------------------------------------
export const BestMatchResultsPanel = ({
  categoryName,
  rides = [],
  isSearching = false,
  searchError = '',
  onRetrySearch,
  selectedPickup,
  routeMetrics,
  onBackToVehicles,
  onSelectRide,
  onOpenPickupOptimizer,
  onOpenSmartShare,
  onSwitchCategory
}) => {
  const [expandedId, setExpandedId] = useState(null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Header */}
      <div
        style={{
          padding: '4px 16px 8px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid var(--rm-border-subtle, #E2E8F0)',
          flexShrink: 0
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={onBackToVehicles}
            style={{
              width: 30,
              height: 30,
              borderRadius: 10,
              background: 'var(--rm-surface-subtle, #F1F5F9)',
              border: '1px solid var(--rm-border, #E2E8F0)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--rm-text-primary, #0F172A)',
              cursor: 'pointer'
            }}
            aria-label="Back to vehicles"
          >
            <ArrowLeft size={15} />
          </button>
          <div>
            <h3 style={{ fontSize: '0.96rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F172A)', margin: 0 }}>
              Best {categoryName} Matches
            </h3>
            <span style={{ fontSize: '0.68rem', color: 'var(--rm-text-secondary, #64748B)', fontWeight: '600' }}>
              Ranked by compatibility, pickup distance, ETA & fare
            </span>
          </div>
        </div>

        <button
          onClick={onOpenPickupOptimizer}
          style={{
            background: 'var(--rm-green-light, #ECFDF5)',
            border: '1px solid var(--rm-green-border, #86EFAC)',
            color: 'var(--rm-green-text, #059669)',
            borderRadius: 10,
            padding: '4px 8px',
            fontSize: '0.68rem',
            fontWeight: '800',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 4
          }}
        >
          <Footprints size={12} />
          <span>Optimize Pickup</span>
        </button>
      </div>

      {/* Results List */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '10px 16px 14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Pickup Optimizer Bar */}
        {selectedPickup?.name && (
          <div
            onClick={onOpenPickupOptimizer}
            style={{
              background: 'var(--rm-surface-subtle, #F8FAFC)',
              border: '1px solid var(--rm-border, #E2E8F0)',
              borderRadius: 12,
              padding: '8px 10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <MapPin size={15} color="#10B981" style={{ flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  Pickup: {selectedPickup.name}
                </div>
                <div style={{ fontSize: '0.64rem', color: 'var(--rm-text-secondary, #64748B)' }}>
                  {selectedPickup.passengerWalk || '350 m'} walk • {selectedPickup.driverDetour || '0.2 km'} detour
                </div>
              </div>
            </div>
            <span style={{ fontSize: '0.68rem', fontWeight: '800', color: 'var(--rm-primary, #2563EB)', flexShrink: 0 }}>
              Change
            </span>
          </div>
        )}

        {searchError ? (
          <div
            role="alert"
            style={{
              background: 'var(--rm-danger-bg, #FEF2F2)',
              border: '1px solid var(--rm-danger-border, #FECACA)',
              borderRadius: 16,
              padding: '18px 14px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 8
            }}
          >
            <AlertCircle size={24} color="#EF4444" />
            <div style={{ fontSize: '0.86rem', fontWeight: '800', color: '#991B1B' }}>
              {searchError}
            </div>
            {onRetrySearch && (
              <button type="button" onClick={onRetrySearch} className="rm-btn rm-btn-sm rm-btn-primary">
                Retry Search
              </button>
            )}
          </div>
        ) : isSearching ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--rm-primary, #2563EB)', textAlign: 'center' }}>
              Matching route compatibility & pickup distance...
            </div>
            {[1, 2].map((i) => (
              <div
                key={i}
                style={{
                  padding: '14px',
                  borderRadius: 16,
                  border: '1px solid var(--rm-border, #E2E8F0)',
                  background: 'var(--rm-surface, #FFFFFF)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <div className="rm-skeleton" style={{ width: 90, height: 18 }} />
                  <div className="rm-skeleton" style={{ width: 64, height: 18 }} />
                </div>
                <div className="rm-skeleton" style={{ width: '100%', height: 42 }} />
              </div>
            ))}
          </div>
        ) : rides.length === 0 ? (
          /* Clean Empty State with helpful actions */
          <div
            style={{
              background: 'var(--rm-surface, #FFFFFF)',
              border: '1px solid var(--rm-border, #E2E8F0)',
              borderRadius: 16,
              padding: '20px 14px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 8
            }}
          >
            <Car size={30} color="#94A3B8" />
            <div style={{ fontSize: '0.90rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>
              No {categoryName} rides matched on this route
            </div>
            <p style={{ fontSize: '0.74rem', color: 'var(--rm-text-secondary, #64748B)', margin: 0, maxWidth: 270 }}>
              No active captains matched your {categoryName} corridor constraints right now. Try another vehicle category or check SmartShare carpools.
            </p>
            <div style={{ display: 'flex', gap: 8, marginTop: 6, width: '100%' }}>
              <button
                onClick={onSwitchCategory}
                className="rm-btn rm-btn-sm rm-btn-outline-primary"
                style={{ flex: 1 }}
              >
                Change Vehicle
              </button>
              <button
                onClick={onOpenSmartShare}
                className="rm-btn rm-btn-sm rm-btn-primary"
                style={{ flex: 1 }}
              >
                Try SmartShare
              </button>
            </div>
          </div>
        ) : (
          rides.map((ride, idx) => {
            const isBest = idx === 0;
            const isExpanded = expandedId === ride.id;
            const hasCalculatedMatch = typeof ride.matchScore === 'number' && ride.matchScore > 0;

            return (
              <div
                key={ride.id || idx}
                style={{
                  background: 'var(--rm-surface, #FFFFFF)',
                  borderRadius: 16,
                  border: isBest ? '2px solid #10B981' : '1px solid var(--rm-border, #E2E8F0)',
                  padding: '12px 14px',
                  boxShadow: isBest ? '0 4px 16px rgba(16, 185, 129, 0.12)' : 'var(--rm-shadow-sm)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8
                }}
              >
                {/* Top Row: Subtle "Best Match" + Real Match Score */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  {isBest ? (
                    <span
                      style={{
                        background: 'var(--rm-green-light, #ECFDF5)',
                        color: 'var(--rm-green-text, #059669)',
                        border: '1px solid var(--rm-green-border, #86EFAC)',
                        borderRadius: 12,
                        padding: '2px 8px',
                        fontSize: '0.68rem',
                        fontWeight: '800',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4
                      }}
                    >
                      <Sparkles size={11} />
                      <span>Best Match</span>
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--rm-text-muted, #64748B)' }}>
                      Option #{idx + 1}
                    </span>
                  )}

                  {hasCalculatedMatch && (
                    <span
                      style={{
                        fontSize: '0.70rem',
                        fontWeight: '800',
                        color: 'var(--rm-primary, #2563EB)',
                        background: 'var(--rm-primary-light, #EFF6FF)',
                        padding: '2px 8px',
                        borderRadius: 10
                      }}
                    >
                      {ride.matchScore}% Match
                    </span>
                  )}
                </div>

                {/* Captain + Vehicle + Fare */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <img
                      src={ride.avatar || 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150'}
                      alt={ride.driverName}
                      style={{ width: 42, height: 42, borderRadius: 12, objectFit: 'cover', border: '1.5px solid #10B981', flexShrink: 0 }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span style={{ fontSize: '0.90rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ride.driverName}
                        </span>
                        {ride.verified && <ShieldCheck size={14} color="#10B981" style={{ flexShrink: 0 }} />}
                      </div>
                      <div style={{ fontSize: '0.70rem', color: 'var(--rm-text-secondary, #64748B)', fontWeight: '600' }}>
                        {ride.rating ? `★ ${ride.rating} • ` : ''}{ride.vehicle} {ride.plate ? `(${ride.plate})` : ''}
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--rm-green-text, #059669)', fontWeight: '700', marginTop: 1 }}>
                        ETA {ride.etaMins || 3} min • {ride.pickupDistanceKm ?? ride.detourKm ?? 0.4} km pickup
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: '1.12rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F2E5C)' }}>
                      ₹{ride.cost}
                    </div>
                    <div style={{ fontSize: '0.62rem', color: 'var(--rm-text-muted, #94A3B8)' }}>
                      {routeMetrics.distanceKm} km
                    </div>
                  </div>
                </div>

                {/* Expandable Matching Explanation */}
                {ride.explanation && (
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : ride.id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'var(--rm-primary, #2563EB)',
                      fontSize: '0.70rem',
                      fontWeight: '700',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      cursor: 'pointer',
                      alignSelf: 'flex-start'
                    }}
                  >
                    <Info size={12} />
                    <span>{isExpanded ? 'Hide match details' : 'Why this match?'}</span>
                    {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  </button>
                )}

                {isExpanded && ride.explanation && (
                  <div
                    style={{
                      background: 'var(--rm-surface-subtle, #F8FAFC)',
                      borderRadius: 10,
                      padding: '8px 10px',
                      fontSize: '0.70rem',
                      color: 'var(--rm-text-secondary, #475569)',
                      lineHeight: 1.4
                    }}
                  >
                    {ride.explanation}
                  </div>
                )}

                {/* Select Ride Action */}
                <button
                  type="button"
                  onClick={() => onSelectRide(ride)}
                  className={`rm-btn ${isBest ? 'rm-btn-primary' : 'rm-btn-secondary'}`}
                  style={{ minHeight: 40, padding: '8px 14px', fontSize: '0.84rem', borderRadius: 12 }}
                >
                  <span>Select {ride.driverName.split(' ')[0]} • ₹{ride.cost}</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

// ------------------------------------------------------------------------------
// SECTION 9: DEDICATED SMARTSHARE CARPOOL EXPERIENCE
// ------------------------------------------------------------------------------
export const SmartSharePanel = ({
  fromLocation,
  toLocation,
  rideTimingMode,
  scheduledDate,
  scheduledTime,
  sharedRides = [],
  selectedPickup,
  routeMetrics,
  onBack,
  onSelectSharedRide
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Header */}
      <div
        style={{
          padding: '4px 16px 10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid var(--rm-border-subtle, #E2E8F0)',
          flexShrink: 0
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={onBack}
            style={{
              width: 30,
              height: 30,
              borderRadius: 10,
              background: 'var(--rm-surface-subtle, #F1F5F9)',
              border: '1px solid var(--rm-border, #E2E8F0)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--rm-text-primary, #0F172A)',
              cursor: 'pointer'
            }}
            aria-label="Back"
          >
            <ArrowLeft size={15} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={15} color="#10B981" />
              <h3 style={{ fontSize: '0.96rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F172A)', margin: 0 }}>
                RideMesh SmartShare
              </h3>
            </div>
            <span style={{ fontSize: '0.68rem', color: 'var(--rm-text-secondary, #64748B)', fontWeight: '600' }}>
              {rideTimingMode === 'schedule' ? `${scheduledDate}, ${scheduledTime}` : 'Departing Now'} • {routeMetrics.distanceKm} km
            </span>
          </div>
        </div>

        <span
          style={{
            background: 'var(--rm-green-light, #ECFDF5)',
            color: 'var(--rm-green-text, #059669)',
            border: '1px solid var(--rm-green-border, #86EFAC)',
            borderRadius: 10,
            padding: '2px 8px',
            fontSize: '0.68rem',
            fontWeight: '800'
          }}
        >
          Save up to 50%
        </span>
      </div>

      {/* Scrollable Shared Rides */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '10px 16px 14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Corridor & Shared Pickup Summary */}
        <div
          style={{
            background: 'var(--rm-surface-subtle, #F8FAFC)',
            borderRadius: 14,
            border: '1px solid var(--rm-border, #E2E8F0)',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 4
          }}
        >
          <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>
            {fromLocation} → {toLocation}
          </div>
          {selectedPickup?.name && (
            <div style={{ fontSize: '0.68rem', color: 'var(--rm-green-text, #059669)', fontWeight: '700' }}>
              Shared Pickup Suggestion: {selectedPickup.name} ({selectedPickup.passengerWalk || '350 m'} walk)
            </div>
          )}
        </div>

        {sharedRides.length === 0 ? (
          <div
            style={{
              background: 'var(--rm-surface, #FFFFFF)',
              borderRadius: 14,
              border: '1px solid var(--rm-border, #E2E8F0)',
              padding: '20px 14px',
              textAlign: 'center'
            }}
          >
            <div style={{ fontSize: '0.86rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>
              No active SmartShare carpools on this route
            </div>
            <p style={{ fontSize: '0.72rem', color: 'var(--rm-text-secondary, #64748B)', marginTop: 4 }}>
              Go back to book a regular Bike, Auto, or Cab ride.
            </p>
          </div>
        ) : (
          sharedRides.map((ride, idx) => {
            const soloEstimate = Math.round((ride.cost || 82) * 1.65);
            const savings = Math.max(0, soloEstimate - (ride.cost || 82));
            return (
              <div
                key={ride.id || idx}
                style={{
                  background: 'var(--rm-surface, #FFFFFF)',
                  borderRadius: 16,
                  border: idx === 0 ? '2px solid #10B981' : '1px solid var(--rm-border, #E2E8F0)',
                  padding: '12px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: '800', color: 'var(--rm-green-text, #059669)' }}>
                    {ride.routeMatch || ride.matchScore || 92}% Route Compatibility
                  </span>
                  <span style={{ fontSize: '0.68rem', fontWeight: '800', color: '#D97706' }}>
                    Save ₹{savings} vs solo
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <img
                      src={ride.avatar || 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150'}
                      alt={ride.driverName}
                      style={{ width: 40, height: 40, borderRadius: 12, objectFit: 'cover' }}
                    />
                    <div>
                      <div style={{ fontSize: '0.88rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>
                        {ride.driverName} • ★ {ride.rating}
                      </div>
                      <div style={{ fontSize: '0.70rem', color: 'var(--rm-text-secondary, #64748B)' }}>
                        {ride.vehicle} • Departs {ride.time || '08:30 AM'}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '1.08rem', fontWeight: '900', color: 'var(--rm-green-text, #059669)' }}>
                      ₹{ride.cost}
                    </div>
                    <div style={{ fontSize: '0.64rem', color: 'var(--rm-text-muted, #94A3B8)', textDecoration: 'line-through' }}>
                      ₹{soloEstimate}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectSharedRide(ride)}
                  className="rm-btn rm-btn-accept"
                  style={{ minHeight: 40, padding: '8px 12px', fontSize: '0.84rem' }}
                >
                  <span>Join SmartShare • ₹{ride.cost}</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

// ------------------------------------------------------------------------------
// SECTION 10: PICKUP POINT OPTIMISATION PANEL
// ------------------------------------------------------------------------------
export const PickupOptimizationPanel = ({
  pickupOptions = [],
  selectedPickup,
  onSelectPickupOption,
  onBack,
  onConfirmPickup
}) => {
  const walkMeters = parseInt(String(selectedPickup?.passengerWalk || '350').replace(/[^\d]/g, ''), 10) || 350;
  const walkMinutes = Math.max(1, Math.round(walkMeters / 80));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div
        style={{
          padding: '4px 16px 8px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid var(--rm-border-subtle, #E2E8F0)',
          flexShrink: 0
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={onBack}
            style={{
              width: 30,
              height: 30,
              borderRadius: 10,
              background: 'var(--rm-surface-subtle, #F1F5F9)',
              border: '1px solid var(--rm-border, #E2E8F0)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--rm-text-primary, #0F172A)',
              cursor: 'pointer'
            }}
            aria-label="Back"
          >
            <ArrowLeft size={15} />
          </button>
          <div>
            <h3 style={{ fontSize: '0.96rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F172A)', margin: 0 }}>
              Optimize Pickup Point
            </h3>
            <span style={{ fontSize: '0.68rem', color: 'var(--rm-text-secondary, #64748B)', fontWeight: '600' }}>
              Short walk to cut captain detour & waiting
            </span>
          </div>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* Highlighted Recommended Pickup Metrics */}
        <div
          style={{
            background: 'var(--rm-green-light, #ECFDF5)',
            border: '1.5px solid var(--rm-green-border, #86EFAC)',
            borderRadius: 14,
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 8
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: '900', color: 'var(--rm-green-text, #059669)' }}>
              📍 {selectedPickup?.name}
            </span>
            <span style={{ fontSize: '0.66rem', fontWeight: '800', color: 'var(--rm-green-text, #059669)' }}>
              {selectedPickup?.matchScore || 95}% Optimal
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, textAlign: 'center' }}>
            <div style={{ background: 'var(--rm-surface, #FFFFFF)', padding: '6px 4px', borderRadius: 10 }}>
              <div style={{ fontSize: '0.60rem', color: 'var(--rm-text-muted, #64748B)' }}>Walking Dist</div>
              <div style={{ fontSize: '0.80rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>
                {selectedPickup?.passengerWalk || '350 m'}
              </div>
            </div>
            <div style={{ background: 'var(--rm-surface, #FFFFFF)', padding: '6px 4px', borderRadius: 10 }}>
              <div style={{ fontSize: '0.60rem', color: 'var(--rm-text-muted, #64748B)' }}>Walk Time</div>
              <div style={{ fontSize: '0.80rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>
                {walkMinutes} min
              </div>
            </div>
            <div style={{ background: 'var(--rm-surface, #FFFFFF)', padding: '6px 4px', borderRadius: 10 }}>
              <div style={{ fontSize: '0.60rem', color: 'var(--rm-text-muted, #64748B)' }}>Driver Access</div>
              <div style={{ fontSize: '0.80rem', fontWeight: '800', color: 'var(--rm-green-text, #059669)' }}>
                {selectedPickup?.driverDetour || '0.2 km'} detour
              </div>
            </div>
          </div>
        </div>

        {/* Alternatives */}
        <span style={{ fontSize: '0.70rem', fontWeight: '800', color: 'var(--rm-text-muted, #64748B)', textTransform: 'uppercase' }}>
          Select Pickup Point ({pickupOptions.length})
        </span>

        {pickupOptions.map((opt) => {
          const isSelected = selectedPickup?.name === opt.name;
          return (
            <button
              key={opt.name}
              type="button"
              onClick={() => onSelectPickupOption(opt)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: 12,
                background: isSelected ? 'var(--rm-primary-light, #EFF6FF)' : 'var(--rm-surface, #FFFFFF)',
                border: isSelected ? '2px solid var(--rm-primary, #2563EB)' : '1px solid var(--rm-border, #E2E8F0)',
                cursor: 'pointer',
                textAlign: 'left'
              }}
            >
              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>
                  {opt.name}
                  {opt.recommended && (
                    <span style={{ color: 'var(--rm-green-text, #059669)', fontSize: '0.66rem', marginLeft: 6 }}>
                      • Recommended
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--rm-text-secondary, #64748B)' }}>
                  {opt.walk} walk • {opt.detour} driver detour
                </div>
              </div>
              {isSelected && <CheckCircle2 size={16} color="#2563EB" />}
            </button>
          );
        })}
      </div>

      <div style={{ padding: '10px 16px 12px 16px', background: 'var(--rm-surface, #FFFFFF)', borderTop: '1px solid var(--rm-border, #E2E8F0)', flexShrink: 0 }}>
        <button onClick={onConfirmPickup} className="rm-btn rm-btn-primary" style={{ borderRadius: 12, fontWeight: '800' }}>
          <span>Confirm Pickup</span>
          <ArrowRight size={17} />
        </button>
      </div>
    </div>
  );
};

// ------------------------------------------------------------------------------
// SECTION 11: DEDICATED RIDE CONFIRMATION PANEL
// ------------------------------------------------------------------------------
export const RideConfirmationPanel = ({
  selectedCategoryObj,
  selectedRide,
  fromLocation,
  stopLocation,
  toLocation,
  optimizedPickup,
  routeMetrics,
  paymentMethod,
  onCyclePaymentMethod,
  isConfirmingBooking,
  bookingError = '',
  onBack,
  onConfirmBooking
}) => {
  const totalFare = selectedRide?.cost || selectedCategoryObj?.estimatedFare || 82;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div
        style={{
          padding: '4px 16px 8px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid var(--rm-border-subtle, #E2E8F0)',
          flexShrink: 0
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={onBack}
            style={{
              width: 30,
              height: 30,
              borderRadius: 10,
              background: 'var(--rm-surface-subtle, #F1F5F9)',
              border: '1px solid var(--rm-border, #E2E8F0)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--rm-text-primary, #0F172A)',
              cursor: 'pointer'
            }}
            aria-label="Back"
          >
            <ArrowLeft size={15} />
          </button>
          <div>
            <h3 style={{ fontSize: '0.96rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F172A)', margin: 0 }}>
              Confirm Booking
            </h3>
            <span style={{ fontSize: '0.68rem', color: 'var(--rm-text-secondary, #64748B)', fontWeight: '600' }}>
              {selectedCategoryObj?.name} • {routeMetrics.distanceKm} km (~{routeMetrics.durationMin} min)
            </span>
          </div>
        </div>

        <span style={{ fontSize: '1.05rem', fontWeight: '900', color: 'var(--rm-green-text, #059669)' }}>
          ₹{totalFare}
        </span>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Captain & Vehicle Card */}
        {selectedRide && (
          <div
            style={{
              background: 'var(--rm-surface-subtle, #F8FAFC)',
              border: '1px solid var(--rm-border, #E2E8F0)',
              borderRadius: 14,
              padding: '10px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img
                src={selectedRide.avatar || 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150'}
                alt={selectedRide.driverName}
                style={{ width: 42, height: 42, borderRadius: 12, objectFit: 'cover', border: '1.5px solid #2563EB' }}
              />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontSize: '0.88rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>
                    {selectedRide.driverName}
                  </span>
                  <ShieldCheck size={14} color="#10B981" />
                </div>
                <div style={{ fontSize: '0.70rem', color: 'var(--rm-text-secondary, #64748B)' }}>
                  {selectedRide.vehicle} {selectedRide.plate ? `• ${selectedRide.plate}` : ''}
                </div>
              </div>
            </div>
            {selectedRide.rating != null && (
              <div style={{ fontSize: '0.74rem', fontWeight: '800', color: '#D97706' }}>
                ★ {selectedRide.rating}
              </div>
            )}
          </div>
        )}

        {/* Pickup & Destination */}
        <div
          style={{
            background: 'var(--rm-surface, #FFFFFF)',
            border: '1px solid var(--rm-border, #E2E8F0)',
            borderRadius: 14,
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 6
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.78rem', fontWeight: '700', color: 'var(--rm-text-primary, #0F172A)' }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981', flexShrink: 0 }} />
            <span>Pickup: {optimizedPickup?.name || fromLocation}</span>
          </div>
          {stopLocation?.trim() && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.76rem', fontWeight: '600', color: 'var(--rm-text-secondary, #64748B)' }}>
              <div style={{ width: 8, height: 8, borderRadius: 2, background: '#F59E0B', flexShrink: 0 }} />
              <span>Stop: {stopLocation}</span>
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.78rem', fontWeight: '700', color: 'var(--rm-text-primary, #0F172A)' }}>
            <div style={{ width: 8, height: 8, borderRadius: 2, background: '#EF4444', flexShrink: 0 }} />
            <span>Drop: {toLocation}</span>
          </div>
        </div>

        {/* Fare Summary */}
        <div
          style={{
            background: 'var(--rm-surface, #FFFFFF)',
            border: '1px solid var(--rm-border, #E2E8F0)',
            borderRadius: 14,
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 5
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--rm-text-secondary, #64748B)' }}>
            <span>Estimated Distance & Time</span>
            <span style={{ fontWeight: '700', color: 'var(--rm-text-primary, #0F172A)' }}>
              {routeMetrics.distanceKm} km • ~{selectedCategoryObj?.durationMins || routeMetrics.durationMin} min
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--rm-text-secondary, #64748B)' }}>
            <span>Payment Method</span>
            <button
              type="button"
              onClick={onCyclePaymentMethod}
              style={{ background: 'none', border: 'none', color: 'var(--rm-primary, #2563EB)', fontWeight: '800', fontSize: '0.74rem', cursor: 'pointer', padding: 0 }}
            >
              {paymentMethod} (Tap to change)
            </button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.94rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F2E5C)', paddingTop: 6, borderTop: '1px solid var(--rm-border-subtle, #E2E8F0)' }}>
            <span>Total Fare</span>
            <span style={{ color: 'var(--rm-green-text, #059669)' }}>₹{totalFare}</span>
          </div>
        </div>
      </div>

      {/* Explicit Confirm Booking Button */}
      <div style={{ padding: '10px 16px 12px 16px', background: 'var(--rm-surface, #FFFFFF)', borderTop: '1px solid var(--rm-border, #E2E8F0)', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {bookingError && (
          <div
            role="alert"
            style={{
              background: 'var(--rm-danger-bg, #FEF2F2)',
              border: '1px solid var(--rm-danger-border, #FECACA)',
              color: '#EF4444',
              borderRadius: 10,
              padding: '8px 10px',
              fontSize: '0.76rem',
              fontWeight: '700'
            }}
          >
            {bookingError}
          </div>
        )}
        <button
          type="button"
          onClick={onConfirmBooking}
          disabled={isConfirmingBooking}
          className="rm-btn rm-btn-primary"
          style={{ borderRadius: 14, fontWeight: '800', opacity: isConfirmingBooking ? 0.7 : 1 }}
        >
          <CheckCircle2 size={18} />
          <span>{isConfirmingBooking ? 'Confirming Booking...' : `Confirm Booking • ₹${totalFare}`}</span>
        </button>
      </div>
    </div>
  );
};
