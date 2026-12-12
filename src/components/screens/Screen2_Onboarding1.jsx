// ==============================================================================
// SCREEN 2: WELCOME SCREEN (/welcome)
// Official logo, geometric mobility illustration, clear RideMesh value pitch,
// Get Started -> Sign Up, Login -> Login.
// ==============================================================================
import React from 'react';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { RideMeshLogo } from '../common/RideMeshLogo';
import { PrimaryButton, SecondaryButton } from '../common/RideMeshUI';
import { ArrowRight, MapPin, ShieldCheck, Users, Sun, Moon, Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const Screen2_Onboarding1 = () => {
  const { t } = useTranslation();
  const { goToScreen, theme, toggleTheme, setIsLanguagePickerOpen } = useRideMesh();

  const handleGetStarted = () => {
    localStorage.setItem('ridemesh_onboarded', 'true');
    goToScreen(6); // Sign Up
  };

  const handleLogin = () => {
    localStorage.setItem('ridemesh_onboarded', 'true');
    goToScreen(5); // Login
  };

  return (
    <div
      className="d-flex flex-column justify-content-between w-100 h-100 overflow-y-auto rm-page-enter"
      style={{ backgroundColor: 'var(--rm-bg)', color: 'var(--rm-text-primary)' }}
    >
      <div>
        <AndroidStatusBar />

        {/* Header Row: Official Horizontal Logo + Language + Theme Toggle */}
        <div className="d-flex align-items-center justify-content-between px-4 pt-2 pb-1">
          <RideMeshLogo variant="horizontal" size="sm" showTagline={false} />
          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              onClick={() => setIsLanguagePickerOpen(true)}
              className="btn btn-sm d-inline-flex align-items-center gap-1 rounded-pill px-2 py-1"
              style={{
                backgroundColor: 'var(--rm-surface)',
                border: '1px solid var(--rm-border)',
                color: 'var(--rm-text-primary)',
                fontSize: '0.75rem',
                fontWeight: 600
              }}
              aria-label={t('auth.chooseLanguage')}
            >
              <Globe size={14} />
              <span>{t('home.footer.language')}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="btn btn-sm d-inline-flex align-items-center gap-1 rounded-pill px-3 py-1"
              style={{
                backgroundColor: 'var(--rm-surface)',
                border: '1px solid var(--rm-border)',
                color: 'var(--rm-text-primary)',
                fontSize: '0.75rem',
                fontWeight: 600
              }}
              aria-label="Toggle light or dark theme"
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>

        {/* Mobility Illustration Card */}
        <div className="px-4 pt-3">
          <div
            className="rounded-4 p-3 border text-center"
            style={{
              background: 'linear-gradient(145deg, #0B2B26 0%, #163832 60%, #235347 100%)',
              borderColor: 'var(--rm-jade)'
            }}
          >
            <svg
              viewBox="0 0 360 190"
              width="100%"
              height="165"
              role="img"
              aria-label="Connected corridor mobility illustration"
            >
              {/* Subtle Mesh Grid */}
              <circle cx="290" cy="45" r="56" fill="#235347" opacity="0.45" />
              <circle cx="70" cy="145" r="48" fill="#051F20" opacity="0.55" />

              {/* Curved Shared Corridor Route */}
              <path
                d="M 42 146 C 95 142, 118 58, 184 74 C 244 88, 255 44, 316 48"
                stroke="#8EB69B"
                strokeWidth="12"
                strokeLinecap="round"
                fill="none"
                opacity="0.35"
              />
              <path
                d="M 42 146 C 95 142, 118 58, 184 74 C 244 88, 255 44, 316 48"
                stroke="#DAF1DE"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray="7 8"
                fill="none"
              />

              {/* Pickup Hub Node */}
              <circle cx="42" cy="146" r="14" fill="#051F20" stroke="#8EB69B" strokeWidth="3" />
              <circle cx="42" cy="146" r="5" fill="#DAF1DE" />

              {/* Optimized Carpool Merge Node */}
              <circle cx="184" cy="74" r="18" fill="#235347" stroke="#DAF1DE" strokeWidth="3.5" />
              <circle cx="184" cy="74" r="6" fill="#DAF1DE" />

              {/* Destination Node */}
              <circle cx="316" cy="48" r="14" fill="#8EB69B" stroke="#DAF1DE" strokeWidth="3" />
              <circle cx="316" cy="48" r="5" fill="#051F20" />

              {/* Node Captions */}
              <rect x="20" y="164" width="76" height="18" rx="9" fill="#051F20" opacity="0.85" />
              <text x="58" y="176" textAnchor="middle" fill="#DAF1DE" fontSize="9.5" fontWeight="700">PICKUP</text>

              <rect x="132" y="99" width="104" height="18" rx="9" fill="#051F20" opacity="0.9" />
              <text x="184" y="111" textAnchor="middle" fill="#8EB69B" fontSize="9.5" fontWeight="700">SMART MATCH</text>

              <rect x="266" y="67" width="74" height="18" rx="9" fill="#051F20" opacity="0.85" />
              <text x="303" y="79" textAnchor="middle" fill="#DAF1DE" fontSize="9.5" fontWeight="700">DROP</text>
            </svg>

            <div className="d-flex justify-content-center flex-wrap gap-2 mt-2">
              <span className="badge rounded-pill px-3 py-2" style={{ backgroundColor: '#051F20', color: '#DAF1DE', fontSize: '0.72rem' }}>
                <Users size={12} className="me-1" /> Shared Corridor Rides
              </span>
              <span className="badge rounded-pill px-3 py-2" style={{ backgroundColor: '#051F20', color: '#8EB69B', fontSize: '0.72rem' }}>
                <MapPin size={12} className="me-1" /> Route-Compatible Matches
              </span>
            </div>
          </div>
        </div>

        {/* Intro Text */}
        <div className="px-4 pt-4">
          <span
            className="badge rounded-pill px-3 py-1 mb-2"
            style={{
              backgroundColor: 'var(--rm-primary-light)',
              color: 'var(--rm-text-primary)',
              border: '1px solid var(--rm-primary-border)',
              fontSize: '0.72rem',
              fontWeight: 700
            }}
          >
            SMART RIDES • BETTER CONNECTIONS
          </span>

          <h1
            className="mb-2"
            style={{
              fontFamily: 'var(--rm-font-display)',
              fontSize: '1.75rem',
              fontWeight: 800,
              letterSpacing: '-0.025em',
              lineHeight: 1.18,
              color: 'var(--rm-text-primary)'
            }}
          >
            Intelligent shared travel across your daily route.
          </h1>

          <p style={{ fontSize: '0.92rem', color: 'var(--rm-text-muted)', lineHeight: 1.5 }} className="mb-3">
            RideMesh pairs passengers and verified Captains travelling along compatible corridors with transparent fair-share fares and optimised pickup hubs.
          </p>

          <div className="row g-2 mb-3">
            <div className="col-6">
              <div className="rm-card p-2 d-flex align-items-center gap-2">
                <ShieldCheck size={17} style={{ color: 'var(--rm-primary)' }} className="flex-shrink-0" />
                <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>Route-Matched Captains</span>
              </div>
            </div>
            <div className="col-6">
              <div className="rm-card p-2 d-flex align-items-center gap-2">
                <Users size={17} style={{ color: 'var(--rm-primary)' }} className="flex-shrink-0" />
                <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>Bike, Auto &amp; Cab Share</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="px-4 pb-4 pt-2 d-flex flex-column gap-2">
        <PrimaryButton onClick={handleGetStarted} icon={<ArrowRight size={18} />}>
          Get Started
        </PrimaryButton>
        <SecondaryButton onClick={handleLogin}>
          Login to Existing Account
        </SecondaryButton>
        <button
          type="button"
          onClick={() => goToScreen(31)}
          className="btn btn-link btn-sm text-decoration-none fw-bold mt-1"
          style={{ color: 'var(--rm-primary)', fontSize: '0.80rem' }}
        >
          Driving with RideMesh? Open Captain Portal →
        </button>
      </div>
    </div>
  );
};
