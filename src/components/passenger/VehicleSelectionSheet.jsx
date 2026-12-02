// ==============================================================================
// RIDE DISCOVERY & VEHICLE SELECTION SHEET (SECTIONS 6 & 7)
// - Bike, Auto, Cab Go, Cab XL with icon, name, description, fare, ETA, duration, capacity
// - Never displays ₹0 while loading: shows skeleton + "Calculating fare..."
// - Clean error state if fare calculation fails
// - Payment selector + Primary CTA: "Find Best Ride"
// ==============================================================================
import React from 'react';
import {
  ArrowLeft,
  Bike,
  Car,
  Users,
  Sparkles,
  CreditCard,
  AlertCircle,
  RotateCcw,
  Check
} from 'lucide-react';

export const AutoRickshawIcon = ({ size = 22, color = 'currentColor' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 17h16" />
    <circle cx="7" cy="18" r="3" />
    <circle cx="17" cy="18" r="3" />
    <path d="M4 14V8a2 2 0 0 1 2-2h8l4 6v5" />
    <path d="M6 10h5" />
    <path d="M14 6v6" />
  </svg>
);

const CAPACITY_MAP = {
  bike: '1 seat',
  auto: '3 seats',
  cab: '4 seats',
  cab_xl: '6 seats'
};

export const VehicleSelectionSheet = ({
  categoryEstimates = [],
  activeCategory,
  onSelectCategory,
  routeMetrics,
  isCalculatingFares = false,
  fareError = '',
  onRetryFares,
  paymentMethod,
  onCyclePaymentMethod,
  onBackToPlan,
  onFindBestRide
}) => {
  const sortedCategories = [...categoryEstimates].sort((a, b) => a.estimatedFare - b.estimatedFare);
  const selectedCat = sortedCategories.find(c => c.id === activeCategory) || sortedCategories[0];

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
            onClick={onBackToPlan}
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
            aria-label="Back to trip plan"
          >
            <ArrowLeft size={15} />
          </button>
          <div>
            <h3 style={{ fontSize: '0.96rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F172A)', margin: 0 }}>
              Choose a ride
            </h3>
            <span style={{ fontSize: '0.68rem', color: 'var(--rm-text-secondary, #64748B)', fontWeight: '600' }}>
              {isCalculatingFares ? 'Calculating fare...' : `${routeMetrics.distanceKm} km • ~${routeMetrics.durationMin} min trip`}
            </span>
          </div>
        </div>

        <span
          style={{
            fontSize: '0.68rem',
            fontWeight: '800',
            color: isCalculatingFares ? 'var(--rm-primary, #2563EB)' : 'var(--rm-green-text, #059669)',
            background: isCalculatingFares ? 'var(--rm-primary-light, #EFF6FF)' : 'var(--rm-green-light, #ECFDF5)',
            padding: '3px 8px',
            borderRadius: 10
          }}
        >
          {isCalculatingFares ? 'Calculating fare' : 'Fares ready'}
        </span>
      </div>

      {/* Scrollable Vehicle List */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {fareError ? (
          <div
            style={{
              padding: '20px 16px',
              borderRadius: 16,
              background: 'var(--rm-danger-bg, #FEF2F2)',
              border: '1px solid var(--rm-danger-border, #FECACA)',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 8
            }}
          >
            <AlertCircle size={26} color="#EF4444" />
            <div style={{ fontSize: '0.88rem', fontWeight: '800', color: '#EF4444' }}>
              Unable to calculate fare
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-secondary, #64748B)' }}>
              {fareError}
            </div>
            <button
              onClick={onRetryFares}
              className="rm-btn rm-btn-sm rm-btn-outline-primary"
              style={{ width: 'auto', marginTop: 4 }}
            >
              <RotateCcw size={14} />
              <span>Retry Fare Calculation</span>
            </button>
          </div>
        ) : isCalculatingFares ? (
          /* Skeleton Loader - Never displays ₹0 */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--rm-primary, #2563EB)', textAlign: 'center', padding: '2px 0' }}>
              Calculating fare for distance & journey time...
            </div>
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: 14,
                  border: '1px solid var(--rm-border, #E2E8F0)',
                  background: 'var(--rm-surface, #FFFFFF)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className="rm-skeleton" style={{ width: 42, height: 42, borderRadius: 12 }} />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div className="rm-skeleton" style={{ width: 92, height: 14 }} />
                    <div className="rm-skeleton" style={{ width: 150, height: 10 }} />
                  </div>
                </div>
                <div className="rm-skeleton" style={{ width: 48, height: 20 }} />
              </div>
            ))}
          </div>
        ) : (
          sortedCategories.map((cat) => {
            const isSelected = activeCategory === cat.id;
            const capacityLabel = CAPACITY_MAP[cat.id] || '4 seats';
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: isSelected ? 'var(--rm-primary-light, #EFF6FF)' : 'var(--rm-surface, #FFFFFF)',
                  border: isSelected ? '2px solid var(--rm-primary, #2563EB)' : '1px solid var(--rm-border, #E2E8F0)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'border-color 0.12s ease, background-color 0.12s ease',
                  boxShadow: isSelected ? '0 3px 10px rgba(37, 99, 235, 0.12)' : 'none'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      background: isSelected ? 'var(--rm-primary, #2563EB)' : 'var(--rm-surface-subtle, #F1F5F9)',
                      color: isSelected ? '#FFFFFF' : 'var(--rm-text-primary, #0F172A)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    {cat.id === 'bike' && <Bike size={21} />}
                    {cat.id === 'auto' && <AutoRickshawIcon size={21} color={isSelected ? '#FFFFFF' : 'currentColor'} />}
                    {cat.id === 'cab' && <Car size={21} />}
                    {cat.id === 'cab_xl' && <Users size={21} />}
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: '0.92rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>
                        {cat.name}
                      </span>
                      <span
                        style={{
                          fontSize: '0.64rem',
                          fontWeight: '700',
                          color: 'var(--rm-text-secondary, #475569)',
                          background: 'var(--rm-surface-subtle, #F1F5F9)',
                          padding: '1px 6px',
                          borderRadius: 6
                        }}
                      >
                        {capacityLabel}
                      </span>
                      {isSelected && <Check size={14} color="#2563EB" strokeWidth={3} />}
                    </div>

                    <div style={{ fontSize: '0.70rem', color: 'var(--rm-text-secondary, #64748B)', fontWeight: '600', marginTop: 1 }}>
                      {cat.description}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--rm-green-text, #059669)', fontWeight: '700', marginTop: 1 }}>
                      {cat.etaMins} min away • ~{cat.durationMins} min ride • {cat.availableCount} nearby
                    </div>
                  </div>
                </div>

                <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 8 }}>
                  <div style={{ fontSize: '1.04rem', fontWeight: '900', color: isSelected ? 'var(--rm-primary, #2563EB)' : 'var(--rm-text-primary, #0F2E5C)' }}>
                    {cat.estimatedFare > 0 ? `₹${cat.estimatedFare}` : '—'}
                  </div>
                  <div style={{ fontSize: '0.62rem', color: 'var(--rm-text-muted, #94A3B8)', fontWeight: '600' }}>
                    Drop {cat.dropTimeLabel}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Bottom Sticky Payment + Find Best Ride CTA */}
      {!fareError && (
        <div
          style={{
            padding: '10px 16px 12px 16px',
            background: 'var(--rm-surface, #FFFFFF)',
            borderTop: '1px solid var(--rm-border, #E2E8F0)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexShrink: 0
          }}
        >
          <button
            type="button"
            onClick={onCyclePaymentMethod}
            style={{
              height: 46,
              padding: '0 12px',
              borderRadius: 12,
              background: 'var(--rm-surface-subtle, #F8FAFC)',
              border: '1px solid var(--rm-border, #CBD5E1)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.76rem',
              fontWeight: '800',
              color: 'var(--rm-text-primary, #0F172A)',
              cursor: 'pointer',
              flexShrink: 0
            }}
            title="Switch payment method"
          >
            <CreditCard size={15} color="#2563EB" />
            <span>{paymentMethod}</span>
          </button>

          <button
            type="button"
            disabled={isCalculatingFares || !selectedCat}
            onClick={onFindBestRide}
            className="rm-btn rm-btn-primary"
            style={{
              flex: 1,
              minHeight: 46,
              padding: '10px 14px',
              borderRadius: 12,
              fontWeight: '800',
              opacity: isCalculatingFares ? 0.7 : 1
            }}
          >
            <Sparkles size={16} />
            <span>
              {isCalculatingFares
                ? 'Calculating fare...'
                : `Find Best Ride • ₹${selectedCat?.estimatedFare || ''}`}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
