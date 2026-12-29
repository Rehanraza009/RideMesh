// ==============================================================================
// SCREEN 39: NOTIFICATION SETTINGS (PASSENGER & CAPTAIN SHARED ROUTE)
// Uses the single persistent per-user preference in RideMeshContext (same as
// Screen27_Settings). Does not enable remote FCM registration while D2.3 is off.
// ==============================================================================
import React from 'react';
import {
  Bell,
  BellOff,
  Clock,
  Info,
  MapPin,
  Navigation,
  ShieldCheck,
  Wallet
} from 'lucide-react';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { ScreenHeader } from '../common/ScreenHeader';
import { PUSH_PERMISSION_STATES } from '../../services/pushNotificationRules';
import { pushNotificationService } from '../../services/pushNotificationService';

const NOTIFICATION_CATEGORIES = [
  {
    key: 'ride_updates',
    label: 'Ride Updates',
    description: 'Booking requests, confirmations, cancellations & OTP trip start',
    Icon: Navigation
  },
  {
    key: 'arrival_alerts',
    label: 'Arrival Alerts',
    description: 'Captain approaching corridor, within 250 m & pickup arrival',
    Icon: MapPin
  },
  {
    key: 'payment_updates',
    label: 'Payment Updates',
    description: 'Pending settlement reminders & Captain receipt confirmations',
    Icon: Wallet
  },
  {
    key: 'ride_reminders',
    label: 'Ride Reminders',
    description: 'Upcoming scheduled departure reminders for confirmed rides',
    Icon: Clock
  }
];

export const Screen39_NotificationSettings = () => {
  const {
    user,
    activeMode,
    goBack,
    pushPermissionStatus,
    notificationsPreferenceEnabled,
    toggleNotificationPreference,
    requestPushPermissionContextual,
    openAndroidNotificationSettings
  } = useRideMesh();

  const osPermState = pushPermissionStatus?.permissionState || PUSH_PERMISSION_STATES.PROMPT;
  const remotePushFeatureActive = pushNotificationService.isFeatureEnabled();
  const isCaptainPortal = activeMode === 'driver';
  const accountLabel = isCaptainPortal ? 'Captain Account' : 'Passenger Account';
  const isOsNotifBlocked =
    notificationsPreferenceEnabled &&
    (osPermState === PUSH_PERMISSION_STATES.DENIED || osPermState === PUSH_PERMISSION_STATES.PERMANENTLY_DENIED);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--rm-bg)'
      }}
    >
      <AndroidStatusBar />
      <ScreenHeader title="Notification Settings" showBack={true} onBack={goBack} />

      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px 20px calc(28px + env(safe-area-inset-bottom, 12px)) 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14
        }}
      >
        {/* Master Push Notifications Toggle Card */}
        <div className="rm-card" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 14,
                  background: notificationsPreferenceEnabled
                    ? 'var(--rm-primary-light)'
                    : 'var(--rm-surface-subtle)',
                  color: notificationsPreferenceEnabled ? 'var(--rm-primary)' : 'var(--rm-text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                {notificationsPreferenceEnabled ? <Bell size={20} /> : <BellOff size={20} />}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--rm-text-primary)' }}>
                  Push Notifications
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--rm-text-secondary)', marginTop: 2 }}>
                  {notificationsPreferenceEnabled ? 'Preference enabled for this account' : 'Paused for this account'}
                </div>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={notificationsPreferenceEnabled}
              aria-label="Push Notifications"
              onClick={() => toggleNotificationPreference()}
              style={{
                width: 48,
                height: 28,
                borderRadius: 14,
                border: 'none',
                padding: 0,
                background: notificationsPreferenceEnabled ? 'var(--rm-primary)' : 'var(--rm-border)',
                position: 'relative',
                cursor: 'pointer',
                flexShrink: 0,
                transition: 'background 0.2s ease'
              }}
            >
              <span
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  background: '#FFFFFF',
                  position: 'absolute',
                  top: 3,
                  left: notificationsPreferenceEnabled ? 23 : 3,
                  transition: 'left 0.2s ease',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
                }}
              />
            </button>
          </div>

          {/* Account isolation & Android OS permission / feature flag status */}
          <div
            style={{
              marginTop: 14,
              paddingTop: 12,
              borderTop: '1px solid var(--rm-border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--rm-text-secondary)' }}>
                {accountLabel}
              </span>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: 'var(--rm-primary)',
                  background: 'var(--rm-primary-light)',
                  padding: '3px 9px',
                  borderRadius: 999
                }}
              >
                {user?.email || user?.name || 'Active Session'}
              </span>
            </div>

            {isOsNotifBlocked && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 12,
                  background: 'var(--rm-surface-subtle)',
                  border: '1px solid var(--rm-border)'
                }}
              >
                <span style={{ fontSize: '0.75rem', color: 'var(--rm-text-secondary)' }}>
                  Android notification permission is off
                </span>
                {osPermState === PUSH_PERMISSION_STATES.PERMANENTLY_DENIED ||
                pushPermissionStatus?.shouldOpenSettings ? (
                  <button
                    type="button"
                    onClick={() => openAndroidNotificationSettings()}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'var(--rm-primary)',
                      fontWeight: 800,
                      fontSize: '0.76rem',
                      cursor: 'pointer'
                    }}
                  >
                    App Settings
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => requestPushPermissionContextual()}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'var(--rm-primary)',
                      fontWeight: 800,
                      fontSize: '0.76rem',
                      cursor: 'pointer'
                    }}
                  >
                    Allow
                  </button>
                )}
              </div>
            )}

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                padding: '9px 11px',
                borderRadius: 12,
                background: 'var(--rm-surface-subtle)',
                border: '1px solid var(--rm-border-subtle)'
              }}
            >
              <Info size={15} color="var(--rm-primary)" style={{ marginTop: 1, flexShrink: 0 }} />
              <span style={{ fontSize: '0.74rem', lineHeight: 1.4, color: 'var(--rm-text-secondary)' }}>
                {remotePushFeatureActive
                  ? 'Preference is synced with this account for push delivery.'
                  : 'Preference is saved locally for this account. Remote push delivery remains inactive in this Stage D2.2 test build.'}
              </span>
            </div>
          </div>
        </div>

        {/* Notification Categories Card (Reflecting Master Preference) */}
        <div className="rm-card" style={{ padding: '14px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <h2 style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--rm-text-primary)', margin: 0 }}>
              Notification Categories
            </h2>
            <span style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--rm-text-muted)' }}>
              Follows master toggle
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {NOTIFICATION_CATEGORIES.map(({ key, label, description, Icon }, idx) => {
              const isLast = idx === NOTIFICATION_CATEGORIES.length - 1;
              return (
                <div
                  key={key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '11px 0',
                    borderBottom: isLast ? 'none' : '1px solid var(--rm-border-subtle)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 11,
                        background: 'var(--rm-surface-subtle)',
                        border: '1px solid var(--rm-border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: notificationsPreferenceEnabled ? 'var(--rm-primary)' : 'var(--rm-text-muted)',
                        flexShrink: 0
                      }}
                    >
                      <Icon size={16} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--rm-text-primary)' }}>
                        {label}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--rm-text-muted)', lineHeight: 1.35 }}>
                        {description}
                      </div>
                    </div>
                  </div>

                  <span
                    style={{
                      fontSize: '0.70rem',
                      fontWeight: 800,
                      padding: '4px 9px',
                      borderRadius: 999,
                      flexShrink: 0,
                      background: notificationsPreferenceEnabled
                        ? 'var(--rm-primary-light)'
                        : 'var(--rm-surface-subtle)',
                      color: notificationsPreferenceEnabled
                        ? 'var(--rm-primary)'
                        : 'var(--rm-text-muted)',
                      border: `1px solid ${
                        notificationsPreferenceEnabled ? 'var(--rm-primary-border)' : 'var(--rm-border)'
                      }`
                    }}
                  >
                    {notificationsPreferenceEnabled ? 'Active' : 'Off'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* In-App Notification History & Privacy Note */}
        <div
          className="rm-card"
          style={{
            padding: '13px 15px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10
          }}
        >
          <ShieldCheck size={18} color="var(--rm-primary)" style={{ marginTop: 1, flexShrink: 0 }} />
          <div style={{ fontSize: '0.75rem', lineHeight: 1.45, color: 'var(--rm-text-secondary)' }}>
            Your in-app Notification Centre history remains accessible even when push notifications are turned off.
            Boarding OTP codes, UPI IDs, and private payment details are never included in notification previews.
          </div>
        </div>
      </div>
    </div>
  );
};
