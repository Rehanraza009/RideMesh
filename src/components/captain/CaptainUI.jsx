// ==============================================================================
// REUSABLE CAPTAIN UI COMPONENTS (SCOPED TO CAPTAIN MODULE)
// Includes: CaptainHeader, CaptainStepBar, VehicleIllustration (Bike/Auto/Cab/XL),
// CaptainAlertBanner.
// ==============================================================================
import React from 'react';
import { ArrowLeft, AlertCircle, CheckCircle2, Info, Globe } from 'lucide-react';
import { RideMeshLogo } from '../common/RideMeshLogo';
import '../../styles/captain.css';

export const CaptainHeader = ({
  title,
  subtitle = '',
  onBack,
  onOpenLanguage,
  rightSlot = null
}) => (
  <header className="rm-cap-header">
    <div className="d-flex align-items-center gap-2" style={{ minWidth: 0 }}>
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="btn btn-sm d-flex align-items-center justify-content-center"
          style={{
            width: 38,
            height: 38,
            borderRadius: 12,
            backgroundColor: 'var(--rm-surface-subtle, #E6F4E9)',
            border: '1px solid var(--rm-border, #C8E2CF)',
            color: 'var(--rm-text-primary, #051F20)',
            flexShrink: 0
          }}
        >
          <ArrowLeft size={18} />
        </button>
      ) : (
        <RideMeshLogo variant="emblem" size="sm" />
      )}
      <div style={{ minWidth: 0 }}>
        <div
          className="text-truncate"
          style={{
            fontFamily: 'var(--rm-font-display)',
            fontSize: '1.0rem',
            fontWeight: 800,
            color: 'var(--rm-text-primary, #051F20)',
            lineHeight: 1.15
          }}
        >
          {title}
        </div>
        {subtitle && (
          <div
            className="text-truncate"
            style={{
              fontSize: '0.72rem',
              fontWeight: 600,
              color: 'var(--rm-text-muted, #527366)'
            }}
          >
            {subtitle}
          </div>
        )}
      </div>
    </div>

    <div className="d-flex align-items-center gap-2 flex-shrink-0">
      {onOpenLanguage && (
        <button
          type="button"
          onClick={onOpenLanguage}
          aria-label="Choose language"
          className="btn btn-sm d-flex align-items-center justify-content-center"
          style={{
            width: 36,
            height: 36,
            borderRadius: 11,
            backgroundColor: 'var(--rm-surface-subtle, #E6F4E9)',
            border: '1px solid var(--rm-border, #C8E2CF)',
            color: 'var(--rm-text-primary, #051F20)'
          }}
        >
          <Globe size={16} />
        </button>
      )}
      {rightSlot || (onBack && <RideMeshLogo variant="emblem" size="sm" />)}
    </div>
  </header>
);

export const CaptainStepBar = ({ currentStep = 1, totalSteps = 5, label = '' }) => (
  <div className="px-3 pt-2 pb-1">
    {label && (
      <div
        className="d-flex justify-content-between align-items-center mb-1"
        style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--rm-text-muted, #527366)' }}
      >
        <span>{label}</span>
        <span>
          Step {currentStep} of {totalSteps}
        </span>
      </div>
    )}
    <div className="rm-cap-step-bar" role="progressbar" aria-valuenow={currentStep} aria-valuemin={1} aria-valuemax={totalSteps}>
      {Array.from({ length: totalSteps }).map((_, i) => {
        const stepIdx = i + 1;
        const cls = stepIdx < currentStep ? 'done' : stepIdx === currentStep ? 'active' : '';
        return <div key={stepIdx} className={`rm-cap-step-pill ${cls}`} />;
      })}
    </div>
  </div>
);

export const CaptainAlertBanner = ({ type = 'info', message, onDismiss }) => {
  if (!message) return null;
  const palette =
    type === 'error'
      ? { bg: 'var(--rm-danger-bg, #FDECEC)', border: 'var(--rm-danger-border, #F5B7B5)', text: 'var(--rm-danger, #C83E3B)', icon: <AlertCircle size={16} /> }
      : type === 'success'
        ? { bg: 'var(--rm-success-bg, #DAF1DE)', border: 'var(--rm-primary-border, #8EB69B)', text: 'var(--rm-success, #1B7A4E)', icon: <CheckCircle2 size={16} /> }
        : type === 'warning'
          ? { bg: 'var(--rm-warning-bg, #FEF4DE)', border: '#F6D58E', text: '#92400E', icon: <AlertCircle size={16} /> }
          : { bg: 'var(--rm-info-bg, #E3F3EA)', border: 'var(--rm-border, #C8E2CF)', text: 'var(--rm-text-primary, #051F20)', icon: <Info size={16} /> };

  return (
    <div
      role="alert"
      className="d-flex align-items-start gap-2 rounded-3 p-2 px-3"
      style={{
        backgroundColor: palette.bg,
        border: `1px solid ${palette.border}`,
        color: palette.text,
        fontSize: '0.80rem',
        fontWeight: 600
      }}
    >
      <span className="flex-shrink-0 mt-1">{palette.icon}</span>
      <span className="flex-grow-1">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="btn btn-sm p-0 border-0 bg-transparent fw-bold"
          style={{ color: palette.text }}
          aria-label="Dismiss"
        >
          ×
        </button>
      )}
    </div>
  );
};

/**
 * Distinct crisp SVG vector illustrations for Indian Captain vehicle classes:
 * Bike, Auto, Cab Go, Cab XL
 */
export const CaptainVehicleIllustration = ({ category = 'cab', size = 56 }) => {
  if (category === 'bike') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#DAF1DE" />
        <circle cx="18" cy="43" r="9" stroke="#0B2B26" strokeWidth="3.2" fill="#FFFFFF" />
        <circle cx="46" cy="43" r="9" stroke="#0B2B26" strokeWidth="3.2" fill="#FFFFFF" />
        <circle cx="18" cy="43" r="2.5" fill="#235347" />
        <circle cx="46" cy="43" r="2.5" fill="#235347" />
        <path d="M18 43L27 29H38L46 43" stroke="#235347" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M24 26H35L41 20H46" stroke="#051F20" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M26 26C26 23 29 21 33 21H37" stroke="#163832" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (category === 'auto') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#DAF1DE" />
        <path d="M13 38V24C13 18.5 17.5 14 23 14H40L50 28V38H13Z" fill="#235347" stroke="#051F20" strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M18 20H32V30H18V20Z" fill="#DAF1DE" />
        <path d="M36 20H41L46 28H36V20Z" fill="#8EB69B" />
        <circle cx="20" cy="43" r="7" fill="#FFFFFF" stroke="#051F20" strokeWidth="3" />
        <circle cx="45" cy="43" r="7" fill="#FFFFFF" stroke="#051F20" strokeWidth="3" />
        <circle cx="20" cy="43" r="2" fill="#235347" />
        <circle cx="45" cy="43" r="2" fill="#235347" />
      </svg>
    );
  }

  if (category === 'cab_xl') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#DAF1DE" />
        <path d="M10 38V29L15 19C16 17 18 16 21 16H44C47 16 49 17.5 50 20L53 29V38H10Z" fill="#0B2B26" stroke="#051F20" strokeWidth="2.4" strokeLinejoin="round" />
        <rect x="17" y="20" width="11" height="8" rx="2" fill="#DAF1DE" />
        <rect x="30" y="20" width="10" height="8" rx="2" fill="#DAF1DE" />
        <path d="M42 20H47L49.5 28H42V20Z" fill="#8EB69B" />
        <rect x="20" y="13" width="22" height="3" rx="1.5" fill="#8EB69B" />
        <circle cx="19" cy="42" r="7" fill="#FFFFFF" stroke="#051F20" strokeWidth="3" />
        <circle cx="45" cy="42" r="7" fill="#FFFFFF" stroke="#051F20" strokeWidth="3" />
        <circle cx="19" cy="42" r="2" fill="#235347" />
        <circle cx="45" cy="42" r="2" fill="#235347" />
      </svg>
    );
  }

  // Cab Go (Sedan / Hatchback)
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#DAF1DE" />
      <path d="M11 38V30L18 20C19.2 18.2 21.2 17 23.5 17H39.5C42 17 44 18.2 45.5 20.4L51 29L54 32V38H11Z" fill="#235347" stroke="#051F20" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M21 21H31V28H17.5L21 21Z" fill="#DAF1DE" />
      <path d="M33 21H42L46 28H33V21Z" fill="#8EB69B" />
      <circle cx="19" cy="42" r="7" fill="#FFFFFF" stroke="#051F20" strokeWidth="3" />
      <circle cx="45" cy="42" r="7" fill="#FFFFFF" stroke="#051F20" strokeWidth="3" />
      <circle cx="19" cy="42" r="2" fill="#235347" />
      <circle cx="45" cy="42" r="2" fill="#235347" />
    </svg>
  );
};
