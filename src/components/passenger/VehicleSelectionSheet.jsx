// ==============================================================================
// RIDE DISCOVERY & VEHICLE SELECTION SHEET (SECTIONS 6 & 7)
// - Bike, Auto, Cab Go, Cab XL with icon, name, description, fare, ETA, duration, capacity
// - Never displays ₹0 while loading: shows skeleton + "Calculating fare..."
// - Clean error state if fare calculation fails
// - Payment selector + Primary CTA: "Find Best Ride"
// ==============================================================================
import React from 'react';
import { useTranslation } from 'react-i18next';
import bikeIcon from '../../assets/vehicles/bike.jpg';
import autoIcon from '../../assets/vehicles/auto.png';
import carGoIcon from '../../assets/vehicles/car-go.png';
import carXlIcon from '../../assets/vehicles/car-xl.png';
import {
  ArrowLeft,
  Sparkles,
  CreditCard,
  AlertCircle,
  RotateCcw,
  Check,
  Volume2
} from 'lucide-react';

const VEHICLE_ICON_ASSETS = {
  bike: bikeIcon,
  auto: autoIcon,
  cab: carGoIcon,
  cab_xl: carXlIcon
};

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
  fromLocation = '',
  toLocation = '',
  categoryEstimates = [],
  activeCategory,
  onSelectCategory,
  routeMetrics,
  isCalculatingFares = false,
  fareError = '',
  onRetryFares,
  onEditLocations,
  paymentMethod,
  onCyclePaymentMethod,
  onBackToPlan,
  onContinueToTiming,
  onFindBestRide,
  onSpeakFare
}) => {
  const { t } = useTranslation();
  const sortedCategories = [...categoryEstimates].sort((a, b) => a.estimatedFare - b.estimatedFare);
  const selectedCat = sortedCategories.find(c => c.id === activeCategory) || sortedCategories[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Header */}
      <div
        style={{
          padding: '6px 16px 8px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid var(--rm-border-subtle, #DCEEE0)',
          flexShrink: 0
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <button
            onClick={onEditLocations || onBackToPlan}
            style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              background: 'var(--rm-surface-subtle, #E6F4E9)',
              border: '1px solid var(--rm-border, #C8E2CF)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--rm-text-primary, #051F20)',
              cursor: 'pointer',
              flexShrink: 0
            }}
            aria-label="Edit pickup and destination"
          >
            <ArrowLeft size={16} />
          </button>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ fontSize: '0.98rem', fontWeight: '800', color: 'var(--rm-text-primary, #051F20)', margin: 0 }}>
              {t('booking.chooseRide')}
            </h3>
            <span style={{ fontSize: '0.70rem', color: 'var(--rm-text-muted, #527366)', fontWeight: '600' }}>
              {isCalculatingFares
                ? t('booking.calculatingFare')
                : `${routeMetrics.distanceKm} km • ~${routeMetrics.durationMin} min est.`}
            </span>
          </div>
        </div>

        <div className="d-flex align-items-center gap-1 flex-shrink-0">
          {onSpeakFare && !isCalculatingFares && selectedCat?.estimatedFare > 0 && (
            <button
              type="button"
              onClick={onSpeakFare}
              className="btn btn-sm px-2 py-1 d-flex align-items-center gap-1 fw-bold"
              style={{
                fontSize: '0.70rem',
                color: 'var(--rm-primary, #235347)',
                background: 'var(--rm-primary-light, #DAF1DE)',
                border: '1px solid var(--rm-primary-border, #8EB69B)',
                borderRadius: 10
              }}
              aria-label={t('home.listenInstructions')}
            >
              <Volume2 size={13} />
            </button>
          )}
          <button
            type="button"
            onClick={onEditLocations || onBackToPlan}
            className="btn btn-sm px-2 py-1 fw-bold"
            style={{
              fontSize: '0.70rem',
              color: 'var(--rm-primary, #235347)',
              background: 'var(--rm-primary-light, #DAF1DE)',
              border: '1px solid var(--rm-primary-border, #8EB69B)',
              borderRadius: 10
            }}
          >
            {t('booking.editRoute')}
          </button>
        </div>
      </div>

      {/* Compact Journey Summary Strip */}
      {(fromLocation || toLocation) && (
        <div
          className="mx-3 mt-2 px-3 py-2 rounded-3 d-flex align-items-center justify-content-between gap-2"
          style={{
            background: 'var(--rm-surface-tint, #EDF8EF)',
            border: '1px solid var(--rm-border, #C8E2CF)',
            fontSize: '0.74rem'
          }}
        >
          <span className="text-truncate fw-semibold" style={{ color: 'var(--rm-text-primary)' }}>
            {fromLocation} → {toLocation}
          </span>
          <span className="flex-shrink-0 fw-bold" style={{ color: 'var(--rm-primary)' }}>
            {t('booking.estFare')}
          </span>
        </div>
      )}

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
            <div className="d-flex gap-2 mt-1">
              <button
                onClick={onRetryFares}
                className="rm-btn rm-btn-sm rm-btn-outline-primary"
                style={{ width: 'auto' }}
              >
                <RotateCcw size={14} />
                <span>Retry</span>
              </button>
              {onEditLocations && (
                <button
                  onClick={onEditLocations}
                  className="rm-btn rm-btn-sm rm-btn-secondary"
                  style={{ width: 'auto' }}
                >
                  <span>Edit Locations</span>
                </button>
              )}
            </div>
          </div>
        ) : isCalculatingFares ? (
          /* Skeleton Loader - Never displays ₹0 */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: '0.76rem', fontWeight: '700', color: 'var(--rm-primary, #235347)', textAlign: 'center', padding: '2px 0' }}>
              {t('booking.calculatingFare')}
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
                  transition: 'border-color 0.16s ease, background-color 0.16s ease',
                  boxShadow: isSelected ? 'var(--rm-shadow-sm)' : 'none'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      background: isSelected ? 'var(--rm-primary, #235347)' : 'var(--rm-surface-subtle, #E6F4E9)',
                      color: isSelected ? '#FFFFFF' : 'var(--rm-text-primary, #051F20)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      overflow: 'hidden'
                    }}
                  >
                    <img
                      src={VEHICLE_ICON_ASSETS[cat.id] || carGoIcon}
                      alt={cat.name}
                      loading="eager"
                      decoding="async"
                      style={{
                        width: 36,
                        height: 36,
                        objectFit: 'contain',
                        borderRadius: 8,
                        display: 'block'
                      }}
                    />
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: '0.92rem', fontWeight: '800', color: 'var(--rm-text-primary, #051F20)' }}>
                        {cat.name}
                      </span>
                      <span
                        style={{
                          fontSize: '0.64rem',
                          fontWeight: '700',
                          color: 'var(--rm-text-secondary, #235347)',
                          background: 'var(--rm-surface-subtle, #E6F4E9)',
                          padding: '1px 6px',
                          borderRadius: 6
                        }}
                      >
                        {capacityLabel}
                      </span>
                      {isSelected && <Check size={14} color="var(--rm-primary)" strokeWidth={3} />}
                    </div>

                    <div style={{ fontSize: '0.70rem', color: 'var(--rm-text-muted, #527366)', fontWeight: '600', marginTop: 1 }}>
                      {cat.description}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--rm-primary, #235347)', fontWeight: '700', marginTop: 1 }}>
                      ~{cat.durationMins} min ride{cat.availableCount > 0 ? ` • ${cat.availableCount} listing(s)` : ''}
                    </div>
                  </div>
                </div>

                <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 8 }}>
                  <div style={{ fontSize: '0.62rem', color: 'var(--rm-text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>
                    {t('booking.estFare')}
                  </div>
                  <div style={{ fontSize: '1.04rem', fontWeight: '900', color: isSelected ? 'var(--rm-primary, #235347)' : 'var(--rm-text-primary, #051F20)' }}>
                    {cat.estimatedFare > 0 ? `₹${cat.estimatedFare}` : '—'}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Bottom Sticky Payment + Continue / Find Best Ride CTA */}
      {!fareError && (
        <div
          style={{
            padding: '10px 16px 12px 16px',
            background: 'var(--rm-surface, #FFFFFF)',
            borderTop: '1px solid var(--rm-border, #C8E2CF)',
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
              background: 'var(--rm-surface-subtle, #E6F4E9)',
              border: '1px solid var(--rm-border, #C8E2CF)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.76rem',
              fontWeight: '800',
              color: 'var(--rm-text-primary, #051F20)',
              cursor: 'pointer',
              flexShrink: 0
            }}
            title="Switch payment method"
          >
            <CreditCard size={15} color="var(--rm-primary)" />
            <span>{paymentMethod}</span>
          </button>

          <button
            type="button"
            disabled={isCalculatingFares || !selectedCat}
            onClick={onContinueToTiming || onFindBestRide}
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
                ? t('booking.calculatingFare')
                : `${t('booking.continue')} • ${selectedCat?.name || ''} ₹${selectedCat?.estimatedFare || ''}`}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
