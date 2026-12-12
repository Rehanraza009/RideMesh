// ==============================================================================
// SCREEN 1: SPLASH SCREEN (/splash)
// Deep forest background, official RideMesh logo, subtle reveal animation,
// "Smart Rides. Better Connections." tagline, lightweight auth state check.
// ==============================================================================
import React, { useEffect } from 'react';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { RideMeshLogo } from '../common/RideMeshLogo';
import { getCaptainAccountState } from '../../services/captainService';

export const Screen1_Splash = () => {
  const { goToScreen, user, authInitialized, role, activeMode } = useRideMesh();

  useEffect(() => {
    if (!authInitialized) return;
    let active = true;

    const timer = setTimeout(async () => {
      if (!active) return;
      if (user && user.uid) {
        const targetRole = activeMode || role;
        if (targetRole === 'driver') {
          const capState = await getCaptainAccountState(user.uid);
          if (active) goToScreen(capState?.nextStepScreen || 34);
        } else {
          goToScreen(8);
        }
      } else {
        const hasOnboarded = localStorage.getItem('ridemesh_onboarded') === 'true';
        goToScreen(hasOnboarded ? 5 : 2);
      }
    }, 450);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [authInitialized, user, role, activeMode, goToScreen]);

  return (
    <div
      className="d-flex flex-column justify-content-between w-100 h-100 position-relative overflow-hidden"
      style={{
        background: 'linear-gradient(165deg, #051F20 0%, #0B2B26 55%, #163832 100%)',
        color: '#DAF1DE'
      }}
    >
      <div style={{ color: '#DAF1DE' }}>
        <AndroidStatusBar />
      </div>

      {/* Centered Logo & Brand Reveal */}
      <div className="flex-grow-1 d-flex flex-column align-items-center justify-content-center px-4 text-center rm-logo-reveal">
        <RideMeshLogo variant="full" size="xl" showTagline={true} inverted={true} />

        {/* Subtle Geometric Corridor Graphic */}
        <div className="mt-4 d-flex align-items-center justify-content-center gap-2">
          <span
            className="rounded-circle"
            style={{ width: 8, height: 8, backgroundColor: '#8EB69B' }}
          />
          <span
            style={{
              width: 48,
              height: 2,
              background: 'linear-gradient(90deg, #8EB69B, #DAF1DE)'
            }}
          />
          <span
            className="rounded-circle"
            style={{ width: 10, height: 10, backgroundColor: '#DAF1DE' }}
          />
          <span
            style={{
              width: 48,
              height: 2,
              background: 'linear-gradient(90deg, #DAF1DE, #8EB69B)'
            }}
          />
          <span
            className="rounded-circle"
            style={{ width: 8, height: 8, backgroundColor: '#8EB69B' }}
          />
        </div>
      </div>

      {/* Lightweight Loading Footer */}
      <div className="pb-5 px-4 d-flex flex-column align-items-center gap-2">
        <div
          className="spinner-border spinner-border-sm"
          role="status"
          aria-label="Checking authentication state"
          style={{ color: '#8EB69B' }}
        />
        <span
          style={{
            fontSize: '0.74rem',
            color: '#8EB69B',
            letterSpacing: '0.06em',
            fontWeight: 600
          }}
        >
          {authInitialized ? 'Preparing your experience...' : 'Connecting securely...'}
        </span>
      </div>
    </div>
  );
};
