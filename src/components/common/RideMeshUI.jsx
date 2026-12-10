// ==============================================================================
// RIDEMESH REUSABLE DESIGN SYSTEM COMPONENTS (Bootstrap 5 + RideMesh Tokens)
// ==============================================================================
import React from 'react';
import { ArrowLeft, AlertCircle, CheckCircle2, Inbox, Loader2, X } from 'lucide-react';
import { RideMeshLogo } from './RideMeshLogo';

export const BackButton = ({ onClick, label = 'Back', className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`rm-header-back-btn ${className}`}
    aria-label={label}
  >
    <ArrowLeft size={20} />
  </button>
);

export const AppHeader = ({ rightSlot, subtitle, onLogoClick }) => (
  <header
    className="d-flex align-items-center justify-content-between px-3 py-2 border-bottom"
    style={{
      backgroundColor: 'var(--rm-surface)',
      borderColor: 'var(--rm-border-subtle)',
      position: 'sticky',
      top: 0,
      zIndex: 30
    }}
  >
    <div
      className="d-flex align-items-center gap-2"
      onClick={onLogoClick}
      style={{ cursor: onLogoClick ? 'pointer' : 'default' }}
    >
      <RideMeshLogo variant="horizontal" size="sm" showTagline={Boolean(subtitle)} />
    </div>
    {rightSlot && <div className="d-flex align-items-center gap-2">{rightSlot}</div>}
  </header>
);

export const PageHeader = ({ title, subtitle, onBack, rightSlot }) => (
  <div className="rm-screen-header">
    {onBack ? <BackButton onClick={onBack} /> : <div style={{ width: 40 }} />}
    <div className="text-center flex-grow-1 px-2">
      <h1 className="rm-header-title m-0">{title}</h1>
      {subtitle && (
        <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-muted)' }}>
          {subtitle}
        </div>
      )}
    </div>
    <div style={{ minWidth: 40 }} className="d-flex justify-content-end">
      {rightSlot || null}
    </div>
  </div>
);

export const PrimaryButton = ({
  children,
  onClick,
  type = 'button',
  disabled = false,
  loading = false,
  className = '',
  icon = null
}) => (
  <button
    type={type}
    onClick={onClick}
    disabled={disabled || loading}
    className={`btn btn-rm-primary w-100 d-inline-flex align-items-center justify-content-center gap-2 ${className}`}
  >
    {loading ? (
      <Loader2 size={18} style={{ animation: 'rmSpin 0.9s linear infinite' }} />
    ) : icon}
    <span>{children}</span>
  </button>
);

export const SecondaryButton = ({
  children,
  onClick,
  type = 'button',
  disabled = false,
  className = '',
  icon = null
}) => (
  <button
    type={type}
    onClick={onClick}
    disabled={disabled}
    className={`btn btn-rm-outline w-100 d-inline-flex align-items-center justify-content-center gap-2 ${className}`}
  >
    {icon}
    <span>{children}</span>
  </button>
);

export const ServiceCard = ({ title, description, icon, onClick, badge = null, active = false }) => (
  <button
    type="button"
    onClick={onClick}
    className="rm-card rm-interactive-card text-start w-100 border"
    style={{
      borderColor: active ? 'var(--rm-primary)' : 'var(--rm-border)',
      backgroundColor: active ? 'var(--rm-primary-light)' : 'var(--rm-surface-card)',
      cursor: 'pointer'
    }}
  >
    <div className="d-flex align-items-start justify-content-between gap-2 mb-2">
      <div
        className="d-inline-flex align-items-center justify-content-center rounded-3"
        style={{
          width: 42,
          height: 42,
          backgroundColor: 'var(--rm-mint-soft)',
          color: 'var(--rm-forest)'
        }}
      >
        {icon}
      </div>
      {badge && (
        <span className="rm-match-badge" style={{ fontSize: '0.68rem' }}>
          {badge}
        </span>
      )}
    </div>
    <div style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--rm-text-primary)' }}>
      {title}
    </div>
    <div style={{ fontSize: '0.78rem', color: 'var(--rm-text-muted)', marginTop: 2 }}>
      {description}
    </div>
  </button>
);

export const VehicleCard = ({
  name,
  capacity,
  fareText,
  durationText,
  icon,
  selected = false,
  availabilityText = null,
  onClick
}) => (
  <button
    type="button"
    onClick={onClick}
    className="rm-card rm-interactive-card text-start w-100"
    style={{
      border: selected ? '2px solid var(--rm-primary)' : '1px solid var(--rm-border)',
      backgroundColor: selected ? 'var(--rm-primary-light)' : 'var(--rm-surface-card)',
      cursor: 'pointer'
    }}
  >
    <div className="d-flex align-items-center justify-content-between gap-3">
      <div className="d-flex align-items-center gap-3 min-w-0">
        <div
          className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
          style={{
            width: 46,
            height: 46,
            backgroundColor: selected ? 'var(--rm-primary)' : 'var(--rm-surface-subtle)',
            color: selected ? '#FFFFFF' : 'var(--rm-text-primary)'
          }}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <div style={{ fontWeight: 700, color: 'var(--rm-text-primary)', fontSize: '0.95rem' }}>
            {name}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--rm-text-muted)' }}>
            {capacity} {durationText ? `• ${durationText}` : ''}
          </div>
          {availabilityText && (
            <div style={{ fontSize: '0.72rem', color: 'var(--rm-primary)', fontWeight: 600 }}>
              {availabilityText}
            </div>
          )}
        </div>
      </div>
      <div className="text-end flex-shrink-0">
        <div style={{ fontWeight: 800, color: 'var(--rm-text-primary)', fontSize: '1.05rem' }}>
          {fareText}
        </div>
      </div>
    </div>
  </button>
);

export const LocationField = ({ label, value, placeholder, dotColor = '#235347', onClick, rightIcon }) => (
  <button
    type="button"
    onClick={onClick}
    className="rm-card text-start w-100 d-flex align-items-center gap-3 py-2 px-3"
    style={{ cursor: 'pointer' }}
  >
    <span
      className="rounded-circle flex-shrink-0"
      style={{ width: 10, height: 10, backgroundColor: dotColor }}
    />
    <div className="flex-grow-1 min-w-0">
      <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--rm-text-muted)', textTransform: 'uppercase' }}>
        {label}
      </div>
      <div
        className="text-truncate"
        style={{
          fontSize: '0.9rem',
          fontWeight: value ? 600 : 500,
          color: value ? 'var(--rm-text-primary)' : 'var(--rm-text-muted)'
        }}
      >
        {value || placeholder}
      </div>
    </div>
    {rightIcon}
  </button>
);

export const DriverCard = ({ name, vehicle, rating, children }) => (
  <div className="rm-card">
    <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
      <div>
        <div style={{ fontWeight: 700, color: 'var(--rm-text-primary)' }}>{name}</div>
        {vehicle && <div style={{ fontSize: '0.78rem', color: 'var(--rm-text-muted)' }}>{vehicle}</div>}
      </div>
      {rating != null && (
        <span className="rm-match-badge">★ {rating}</span>
      )}
    </div>
    {children}
  </div>
);

export const MatchScoreIndicator = ({ score, label = 'Match' }) => (
  <div className="d-flex align-items-center gap-2">
    <div className="progress flex-grow-1" style={{ height: 7, backgroundColor: 'var(--rm-surface-subtle)' }}>
      <div
        className="progress-bar"
        role="progressbar"
        style={{ width: `${Math.max(0, Math.min(100, Number(score) || 0))}%`, backgroundColor: 'var(--rm-primary)' }}
      />
    </div>
    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--rm-primary)' }}>
      {score}% {label}
    </span>
  </div>
);

export const RideStatusIndicator = ({ status }) => (
  <span className="rm-match-badge">
    <span className="rounded-circle" style={{ width: 7, height: 7, backgroundColor: 'var(--rm-jade)' }} />
    <span>{status}</span>
  </span>
);

export const FareBreakdownCard = ({ items = [], totalLabel = 'Estimated Total', totalValue }) => (
  <div className="rm-card">
    {items.map((item, idx) => (
      <div key={idx} className="d-flex justify-content-between py-1" style={{ fontSize: '0.84rem' }}>
        <span style={{ color: 'var(--rm-text-muted)' }}>{item.label}</span>
        <span style={{ fontWeight: 600, color: 'var(--rm-text-primary)' }}>{item.value}</span>
      </div>
    ))}
    <hr style={{ borderColor: 'var(--rm-border)', margin: '8px 0' }} />
    <div className="d-flex justify-content-between align-items-center">
      <span style={{ fontWeight: 700, color: 'var(--rm-text-primary)' }}>{totalLabel}</span>
      <span style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--rm-primary)' }}>{totalValue}</span>
    </div>
  </div>
);

export const LoadingSkeleton = ({ rows = 3, height = 56 }) => (
  <div className="d-flex flex-column gap-2">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="rm-skeleton" style={{ height, width: '100%' }} />
    ))}
  </div>
);

export const EmptyState = ({ title, description, action = null }) => (
  <div className="rm-card text-center py-4 px-3 d-flex flex-column align-items-center gap-2">
    <div
      className="d-flex align-items-center justify-content-center rounded-circle"
      style={{ width: 48, height: 48, backgroundColor: 'var(--rm-mint-soft)', color: 'var(--rm-forest)' }}
    >
      <Inbox size={22} />
    </div>
    <div style={{ fontWeight: 700, color: 'var(--rm-text-primary)' }}>{title}</div>
    {description && <div style={{ fontSize: '0.82rem', color: 'var(--rm-text-muted)' }}>{description}</div>}
    {action}
  </div>
);

export const ErrorState = ({ message, onRetry = null }) => (
  <div
    role="alert"
    className="rounded-3 p-3 d-flex align-items-start gap-2"
    style={{
      backgroundColor: 'var(--rm-danger-bg)',
      border: '1px solid var(--rm-danger-border)',
      color: 'var(--rm-danger)'
    }}
  >
    <AlertCircle size={18} className="flex-shrink-0 mt-1" />
    <div className="flex-grow-1" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
      {message}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="btn btn-sm btn-link p-0 ms-2 fw-bold"
          style={{ color: 'var(--rm-danger)' }}
        >
          Retry
        </button>
      )}
    </div>
  </div>
);

export const ConfirmDialog = ({ open, title, body, confirmLabel = 'Confirm', cancelLabel = 'Cancel', onConfirm, onCancel }) => {
  if (!open) return null;
  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{ backgroundColor: 'rgba(5, 31, 32, 0.55)', zIndex: 1050 }}
    >
      <div className="rm-card w-100" style={{ maxWidth: 360 }}>
        <h5 style={{ fontWeight: 800, color: 'var(--rm-text-primary)' }}>{title}</h5>
        <p style={{ fontSize: '0.86rem', color: 'var(--rm-text-muted)' }}>{body}</p>
        <div className="d-flex gap-2 mt-3">
          <SecondaryButton onClick={onCancel}>{cancelLabel}</SecondaryButton>
          <PrimaryButton onClick={onConfirm}>{confirmLabel}</PrimaryButton>
        </div>
      </div>
    </div>
  );
};

export const ToastBanner = ({ message, type = 'success', onClose }) => {
  if (!message) return null;
  const isError = type === 'error';
  return (
    <div
      role="status"
      className="rounded-3 px-3 py-2 d-flex align-items-center gap-2 shadow-sm"
      style={{
        backgroundColor: isError ? 'var(--rm-danger-bg)' : 'var(--rm-success-bg)',
        border: `1px solid ${isError ? 'var(--rm-danger-border)' : 'var(--rm-sage)'}`,
        color: isError ? 'var(--rm-danger)' : 'var(--rm-forest)',
        fontSize: '0.82rem',
        fontWeight: 600
      }}
    >
      {isError ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
      <span className="flex-grow-1">{message}</span>
      {onClose && (
        <button type="button" className="btn btn-sm p-0 border-0 bg-transparent" onClick={onClose} aria-label="Dismiss">
          <X size={15} />
        </button>
      )}
    </div>
  );
};
