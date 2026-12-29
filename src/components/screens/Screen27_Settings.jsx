import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { PUSH_PERMISSION_STATES } from '../../services/pushNotificationRules';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { ScreenHeader } from '../common/ScreenHeader';
import { SUPPORTED_LANGUAGES } from '../../i18n/translations';
import {
  Bell,
  MapPin,
  Moon,
  Globe,
  Lock,
  FileText,
  Info,
  LogOut,
  ChevronRight,
  Accessibility,
  Volume2
} from 'lucide-react';

export const Screen27_Settings = () => {
  const { t } = useTranslation();
  const {
    theme,
    toggleTheme,
    goToScreen,
    language,
    setIsLanguagePickerOpen,
    easyMode,
    toggleEasyMode,
    ttsEnabled,
    toggleTtsEnabled,
    logout,
    pushPermissionStatus,
    notificationsPreferenceEnabled,
    toggleNotificationPreference,
    requestPushPermissionContextual,
    openAndroidNotificationSettings
  } = useRideMesh();
  const [location, setLocation] = useState(true);
  const currentLangObj = SUPPORTED_LANGUAGES.find(l => l.code === language) || SUPPORTED_LANGUAGES[0];
  const osPermState = pushPermissionStatus?.permissionState || PUSH_PERMISSION_STATES.PROMPT;
  const isOsNotifBlocked =
    notificationsPreferenceEnabled &&
    (osPermState === PUSH_PERMISSION_STATES.DENIED || osPermState === PUSH_PERMISSION_STATES.PERMANENTLY_DENIED);

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--rm-bg)', justifyContent: 'space-between' }}>
      <div>
        <AndroidStatusBar />
        <ScreenHeader title={t('nav.account')} showBack={true} onBack={() => goToScreen(26)} />

        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* System Switches Group */}
          <div className="rm-card" style={{ padding: '8px 14px' }}>
            {/* Notifications switch */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 0', borderBottom: '1px solid var(--rm-border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Bell size={18} color="var(--rm-primary)" />
                  <span style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--rm-text-primary)' }}>Notifications</span>
                </div>
                <div
                  role="switch"
                  aria-checked={notificationsPreferenceEnabled}
                  aria-label="Notifications"
                  onClick={() => toggleNotificationPreference()}
                  style={{
                    width: 44,
                    height: 24,
                    borderRadius: 12,
                    background: notificationsPreferenceEnabled ? 'var(--rm-primary)' : 'var(--rm-border)',
                    position: 'relative',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'white', position: 'absolute', top: 3, left: notificationsPreferenceEnabled ? 23 : 3, transition: 'all 0.2s' }} />
                </div>
              </div>
              {isOsNotifBlocked && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 30, fontSize: '0.74rem', color: 'var(--rm-text-muted)' }}>
                  <span>Android notification permission is off</span>
                  {osPermState === PUSH_PERMISSION_STATES.PERMANENTLY_DENIED || pushPermissionStatus?.shouldOpenSettings ? (
                    <button
                      type="button"
                      onClick={() => openAndroidNotificationSettings()}
                      style={{ background: 'none', border: 'none', padding: 0, color: 'var(--rm-primary)', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
                    >
                      App Settings
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => requestPushPermissionContextual()}
                      style={{ background: 'none', border: 'none', padding: 0, color: 'var(--rm-primary)', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
                    >
                      Allow
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Location switch */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--rm-border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <MapPin size={18} color="var(--rm-primary)" />
                <span style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--rm-text-primary)' }}>Location</span>
              </div>
              <div
                onClick={() => setLocation(!location)}
                style={{
                  width: 44,
                  height: 24,
                  borderRadius: 12,
                  background: location ? 'var(--rm-primary)' : 'var(--rm-border)',
                  position: 'relative',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'white', position: 'absolute', top: 3, left: location ? 23 : 3, transition: 'all 0.2s' }} />
              </div>
            </div>

            {/* Dark Mode switch */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--rm-border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Moon size={18} color="var(--rm-primary)" />
                <span style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--rm-text-primary)' }}>Dark Mode</span>
              </div>
              <div
                onClick={toggleTheme}
                style={{
                  width: 44,
                  height: 24,
                  borderRadius: 12,
                  background: theme === 'dark' ? 'var(--rm-primary)' : 'var(--rm-border)',
                  position: 'relative',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'white', position: 'absolute', top: 3, left: theme === 'dark' ? 23 : 3, transition: 'all 0.2s' }} />
              </div>
            </div>

            {/* Easy Mode (Large text & buttons) */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--rm-border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Accessibility size={18} color="var(--rm-primary)" />
                <span style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--rm-text-primary)' }}>{t('home.easyMode')}</span>
              </div>
              <div
                onClick={toggleEasyMode}
                style={{
                  width: 44,
                  height: 24,
                  borderRadius: 12,
                  background: easyMode ? 'var(--rm-primary)' : 'var(--rm-border)',
                  position: 'relative',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'white', position: 'absolute', top: 3, left: easyMode ? 23 : 3, transition: 'all 0.2s' }} />
              </div>
            </div>

            {/* Voice Guidance (TTS) */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Volume2 size={18} color="var(--rm-primary)" />
                <span style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--rm-text-primary)' }}>{t('home.voiceGuide')}</span>
              </div>
              <div
                onClick={toggleTtsEnabled}
                style={{
                  width: 44,
                  height: 24,
                  borderRadius: 12,
                  background: ttsEnabled ? 'var(--rm-primary)' : 'var(--rm-border)',
                  position: 'relative',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'white', position: 'absolute', top: 3, left: ttsEnabled ? 23 : 3, transition: 'all 0.2s' }} />
              </div>
            </div>
          </div>

          {/* Links Group */}
          <div className="rm-card" style={{ padding: '8px 14px' }}>
            {/* Language */}
            <div
              onClick={() => setIsLanguagePickerOpen(true)}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--rm-border-subtle)', cursor: 'pointer' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Globe size={18} color="var(--rm-primary)" />
                <span style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--rm-text-primary)' }}>{t('home.language')}</span>
              </div>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--rm-primary)' }}>
                {currentLangObj.nativeName} &gt;
              </span>
            </div>

            {/* Privacy */}
            <div
              onClick={() => alert('RideMesh Privacy Policy: End-to-end telemetry encryption enabled.')}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--rm-border-subtle)', cursor: 'pointer' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Lock size={18} color="var(--rm-primary)" />
                <span style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--rm-text-primary)' }}>Privacy</span>
              </div>
              <ChevronRight size={16} color="var(--rm-text-muted)" />
            </div>

            {/* Terms & Conditions */}
            <div
              onClick={() => alert('RideMesh Mobility Terms & Community Guidelines.')}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--rm-border-subtle)', cursor: 'pointer' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <FileText size={18} color="var(--rm-primary)" />
                <span style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--rm-text-primary)' }}>Terms & Conditions</span>
              </div>
              <ChevronRight size={16} color="var(--rm-text-muted)" />
            </div>

            {/* About */}
            <div
              onClick={() => alert('RideMesh v1.0.0 — AI Carpooling Mobility System')}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Info size={18} color="var(--rm-primary)" />
                <span style={{ fontSize: '0.88rem', fontWeight: '600', color: 'var(--rm-text-primary)' }}>About</span>
              </div>
              <span style={{ fontSize: '0.8rem', color: 'var(--rm-text-muted)' }}>v1.0.0</span>
            </div>
          </div>
        </div>
      </div>

      {/* Logout */}
      <div style={{ padding: '20px' }}>
        <button
          className="rm-btn rm-btn-danger-outline"
          onClick={async () => {
            await logout();
            goToScreen(5);
          }}
        >
          <LogOut size={16} />
          <span>{t('auth.logout')}</span>
        </button>
      </div>
    </div>
  );
};
