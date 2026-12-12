// ==============================================================================
// CAPTAIN SCREEN 01: CAPTAIN WELCOME (/captain/welcome)
// Dedicated welcome screen for unauthenticated Captains with official logo,
// driver & vehicle illustration, Register as Captain, Login & Language toggle.
// Does not repeat for authenticated Captains.
// ==============================================================================
import React, { useEffect } from 'react';
import { useRideMesh } from '../../../context/RideMeshContext';
import { AndroidStatusBar } from '../../common/AndroidStatusBar';
import { RideMeshLogo } from '../../common/RideMeshLogo';
import { getCaptainAccountState } from '../../../services/captainService';
import { ArrowRight, Globe, ShieldCheck, Route, Users } from 'lucide-react';
import '../../../styles/captain.css';

export const CaptainWelcomeScreen = () => {
  const { goToScreen, setIsLanguagePickerOpen, user, role, activeMode } = useRideMesh();

  // Do not show repeatedly for already authenticated Captains
  useEffect(() => {
    let active = true;
    if (user?.uid && (role === 'driver' || activeMode === 'driver')) {
      getCaptainAccountState(user.uid).then((state) => {
        if (active && state?.nextStepScreen) {
          goToScreen(state.nextStepScreen);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [user?.uid, role, activeMode, goToScreen]);

  return (
    <div className="rm-cap-page justify-content-between">
      <div>
        <AndroidStatusBar />

        {/* Header Row */}
        <div className="d-flex align-items-center justify-content-between px-4 pt-2 pb-2">
          <RideMeshLogo variant="horizontal" size="sm" showTagline={false} />
          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              onClick={() => setIsLanguagePickerOpen(true)}
              className="btn btn-sm d-inline-flex align-items-center gap-1 rounded-pill px-3 py-1"
              style={{
                backgroundColor: 'var(--rm-surface)',
                border: '1px solid var(--rm-border)',
                color: 'var(--rm-text-primary)',
                fontSize: '0.76rem',
                fontWeight: 700
              }}
              aria-label="Choose language"
            >
              <Globe size={14} />
              <span>Language</span>
            </button>
          </div>
        </div>

        <div className="px-4 pt-2">
          {/* Captain Mobility Hero Illustration */}
          <div className="rm-cap-hero-card p-3 text-center mb-3">
            <svg
              viewBox="0 0 360 185"
              width="100%"
              height="160"
              role="img"
              aria-label="RideMesh Captain driver and corridor carpool illustration"
            >
              <circle cx="64" cy="48" r="46" fill="#235347" opacity="0.45" />
              <circle cx="298" cy="138" r="54" fill="#0B2B26" opacity="0.7" />
              {/* Route Path */}
              <path
                d="M 38 140 C 110 132, 130 62, 198 76 C 254 88, 272 48, 326 48"
                stroke="#8EB69B"
                strokeWidth="12"
                strokeLinecap="round"
                fill="none"
                opacity="0.32"
              />
              <path
                d="M 38 140 C 110 132, 130 62, 198 76 C 254 88, 272 48, 326 48"
                stroke="#DAF1DE"
                strokeWidth="3.5"
                strokeDasharray="8 8"
                strokeLinecap="round"
                fill="none"
              />
              {/* Captain Vehicle Icon Center */}
              <g transform="translate(150, 38)">
                <rect x="0" y="18" width="94" height="34" rx="12" fill="#235347" stroke="#DAF1DE" strokeWidth="2.5" />
                <path d="M12 18L22 5H68L80 18H12Z" fill="#163832" stroke="#DAF1DE" strokeWidth="2.5" />
                <rect x="25" y="9" width="18" height="7" rx="2" fill="#DAF1DE" />
                <rect x="47" y="9" width="18" height="7" rx="2" fill="#8EB69B" />
                <circle cx="22" cy="54" r="9" fill="#051F20" stroke="#DAF1DE" strokeWidth="3" />
                <circle cx="72" cy="54" r="9" fill="#051F20" stroke="#DAF1DE" strokeWidth="3" />
              </g>
              {/* Pickup Passenger Node */}
              <circle cx="38" cy="140" r="12" fill="#051F20" stroke="#8EB69B" strokeWidth="3" />
              <circle cx="38" cy="140" r="4.5" fill="#DAF1DE" />
              {/* Drop Node */}
              <circle cx="326" cy="48" r="12" fill="#8EB69B" stroke="#DAF1DE" strokeWidth="3" />
              <circle cx="326" cy="48" r="4.5" fill="#051F20" />
            </svg>

            <div className="d-flex justify-content-center flex-wrap gap-2 mt-1">
              <span className="rm-cap-badge" style={{ backgroundColor: '#051F20', color: '#DAF1DE' }}>
                <Route size={12} /> Publish Your Route
              </span>
              <span className="rm-cap-badge" style={{ backgroundColor: '#051F20', color: '#8EB69B' }}>
                <Users size={12} /> Bike • Auto • Cab Go • Cab XL
              </span>
            </div>
          </div>

          <span
            className="rm-cap-badge mb-2"
            style={{
              backgroundColor: 'var(--rm-primary-light)',
              color: 'var(--rm-text-primary)',
              border: '1px solid var(--rm-primary-border)'
            }}
          >
            <ShieldCheck size={12} /> RIDEMESH CAPTAIN PARTNER
          </span>

          <h1
            className="mb-2"
            style={{
              fontFamily: 'var(--rm-font-display)',
              fontSize: '1.65rem',
              fontWeight: 800,
              letterSpacing: '-0.025em',
              lineHeight: 1.18
            }}
          >
            Welcome to RideMesh Captain
          </h1>

          <p className="mb-3" style={{ fontSize: '0.90rem', color: 'var(--rm-text-muted)', lineHeight: 1.5 }}>
            Share empty seats along your daily commute or accept route-compatible ride bookings. Publish listings on your schedule and earn transparently per completed trip.
          </p>

          <div className="row g-2 mb-3">
            <div className="col-6">
              <div className="rm-cap-card p-2 px-3">
                <div style={{ fontSize: '0.78rem', fontWeight: 800 }}>Corridor Matching</div>
                <div style={{ fontSize: '0.70rem', color: 'var(--rm-text-muted)' }}>Low detour passenger requests</div>
              </div>
            </div>
            <div className="col-6">
              <div className="rm-cap-card p-2 px-3">
                <div style={{ fontSize: '0.78rem', fontWeight: 800 }}>Flexible Timing</div>
                <div style={{ fontSize: '0.70rem', color: 'var(--rm-text-muted)' }}>Ride Now or Schedule trips</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="px-4 pb-4 pt-2 d-flex flex-column gap-2">
        <button
          type="button"
          className="rm-cap-btn-primary"
          onClick={() => goToScreen(33)}
        >
          <span>Register as Captain</span>
          <ArrowRight size={18} />
        </button>

        <button
          type="button"
          className="rm-cap-btn-secondary"
          onClick={() => goToScreen(32)}
        >
          <span>Login to Captain Account</span>
        </button>

        <button
          type="button"
          onClick={() => goToScreen(2)}
          className="btn btn-link btn-sm text-decoration-none fw-semibold mt-1"
          style={{ color: 'var(--rm-text-muted)', fontSize: '0.76rem' }}
        >
          Switch to Passenger Welcome
        </button>
      </div>
    </div>
  );
};
