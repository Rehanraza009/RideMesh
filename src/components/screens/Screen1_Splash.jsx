// ==============================================================================
// SCREEN 1: LOGIN / SIGN UP LANDING (PASSENGER FLOW - SCREEN 1 IN REFERENCE POSTER)
// Exactly matches reference poster:
// Status bar
// RideMesh Logo (Pin + 2 People + Road) + "RideMesh" + "SHARE • SAVE • MOVE TOGETHER"
// City skyline illustration with winding highway road
// Buttons:
//   - "Sign Up" (Solid Royal Blue)
//   - "Login" (White with Royal Blue Outline)
//   - "Continue with"
//   - 3 Social Icons: Google, Phone, Mail
// Bottom: "Travel Smarter. Together."
// ==============================================================================
import React, { useEffect } from 'react';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { RideMeshLogo } from '../common/RideMeshLogo';
import { Phone, Mail } from 'lucide-react';

export const Screen1_Splash = () => {
  const { goToScreen, user, authInitialized, role, setIsGooglePickerOpen } = useRideMesh();

  // If already logged in, automatically navigate to home
  useEffect(() => {
    if (authInitialized && user && user.uid) {
      const timer = setTimeout(() => {
        goToScreen(role === 'driver' ? 22 : 8);
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [authInitialized, user, role, goToScreen]);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#FFFFFF',
        justifyContent: 'space-between',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <AndroidStatusBar />

      {/* Top Branding Section */}
      <div
        style={{
          padding: '24px 20px 10px 20px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center'
        }}
      >
        <RideMeshLogo variant="full" size="xl" showTagline={true} />
      </div>

      {/* Middle Illustration: City Skyline + Winding Highway Road (Reference poster graphic) */}
      <div
        style={{
          flex: 1,
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          overflow: 'hidden',
          padding: '0 10px'
        }}
      >
        <svg
          viewBox="0 0 400 240"
          width="100%"
          height="100%"
          preserveAspectRatio="xMidYMid meet"
          style={{ maxWidth: 360, maxHeight: 220 }}
        >
          <defs>
            {/* Sky gradient */}
            <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#EFF6FF" />
              <stop offset="100%" stopColor="#FFFFFF" />
            </linearGradient>
            {/* Road gradient */}
            <linearGradient id="landingRoadGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="100%" stopColor="#1E293B" />
            </linearGradient>
          </defs>

          {/* Sky background */}
          <rect width="400" height="240" fill="url(#skyGrad)" />

          {/* City Skyline Buildings in background */}
          <g fill="#93C5FD" opacity="0.6">
            <rect x="70" y="80" width="22" height="90" rx="2" />
            <rect x="96" y="60" width="26" height="110" rx="2" />
            <rect x="126" y="90" width="18" height="80" rx="2" />
            <rect x="148" y="45" width="32" height="125" rx="2" />
            <rect x="184" y="70" width="24" height="100" rx="2" />
            <rect x="212" y="55" width="30" height="115" rx="2" />
            <rect x="246" y="85" width="22" height="85" rx="2" />
            <rect x="272" y="65" width="28" height="105" rx="2" />
            <rect x="304" y="95" width="20" height="75" rx="2" />
          </g>

          <g fill="#60A5FA" opacity="0.8">
            <rect x="85" y="95" width="18" height="75" rx="2" />
            <rect x="110" y="75" width="24" height="95" rx="2" />
            <rect x="160" y="60" width="28" height="110" rx="2" />
            <rect x="198" y="85" width="20" height="85" rx="2" />
            <rect x="228" y="70" width="26" height="100" rx="2" />
            <rect x="260" y="90" width="20" height="80" rx="2" />
            <rect x="288" y="80" width="22" height="90" rx="2" />
          </g>

          {/* Green Hills / Trees in foreground of city */}
          <ellipse cx="100" cy="190" rx="120" ry="40" fill="#34D399" opacity="0.75" />
          <ellipse cx="300" cy="190" rx="130" ry="42" fill="#10B981" opacity="0.85" />
          <ellipse cx="200" cy="205" rx="160" ry="45" fill="#059669" />

          {/* Foreground Winding Highway Road */}
          <path
            d="M 175 140 
               Q 185 175, 140 205 
               Q 100 230, 20 240 
               L 380 240 
               Q 290 230, 255 200 
               Q 225 170, 215 140 Z"
            fill="url(#landingRoadGrad)"
          />

          {/* Road White Lane Markings */}
          <path
            d="M 195 145 
               Q 205 175, 195 200 
               Q 185 225, 200 240"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeDasharray="10 8"
            fill="none"
          />

          {/* Road edge curbs (yellow/white) */}
          <path
            d="M 175 140 Q 185 175, 140 205 Q 100 230, 20 240"
            stroke="#38BDF8"
            strokeWidth="2.5"
            fill="none"
          />
          <path
            d="M 215 140 Q 225 170, 255 200 Q 290 230, 380 240"
            stroke="#38BDF8"
            strokeWidth="2.5"
            fill="none"
          />
        </svg>
      </div>

      {/* Bottom Auth Section (Exact match to reference poster Screen 1) */}
      <div
        style={{
          padding: '16px 24px 24px 24px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12
        }}
      >
        {/* 1. Sign Up Button (Solid Royal Blue) */}
        <button
          className="rm-btn rm-btn-primary"
          onClick={() => goToScreen(6)} // Screen 6: Sign Up
          style={{
            height: 52,
            borderRadius: 26,
            fontSize: '1.02rem',
            fontWeight: '800',
            boxShadow: '0 8px 24px rgba(37, 99, 235, 0.35)'
          }}
        >
          Sign Up
        </button>

        {/* 2. Login Button (White fill, Royal Blue border, Royal Blue text) */}
        <button
          className="rm-btn rm-btn-outline-primary"
          onClick={() => goToScreen(5)} // Screen 5: Login
          style={{
            height: 50,
            borderRadius: 25,
            fontSize: '1.02rem',
            fontWeight: '800'
          }}
        >
          Login
        </button>

        {/* "Continue with" Text */}
        <div style={{ margin: '6px 0 2px 0', fontSize: '0.8rem', color: '#64748B', fontWeight: '600' }}>
          Continue with
        </div>

        {/* Social Buttons Row: Google, Phone, Mail (Exact match to reference poster Screen 1) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {/* Google Button */}
          <button
            onClick={() => setIsGooglePickerOpen(true)}
            style={{
              width: 46,
              height: 46,
              borderRadius: '50%',
              background: '#FFFFFF',
              border: '1.5px solid #E2E8F0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(0, 0, 0, 0.05)'
            }}
            aria-label="Continue with Google"
          >
            <svg width="20" height="20" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
            </svg>
          </button>

          {/* Phone / Call Button */}
          <button
            onClick={() => goToScreen(5)} // Opens Login with Phone
            style={{
              width: 46,
              height: 46,
              borderRadius: '50%',
              background: '#FFFFFF',
              border: '1.5px solid #E2E8F0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#0F172A',
              boxShadow: '0 2px 6px rgba(0, 0, 0, 0.05)'
            }}
            aria-label="Continue with Phone"
          >
            <Phone size={19} color="#2563EB" />
          </button>

          {/* Mail Button */}
          <button
            onClick={() => goToScreen(5)} // Opens Login with Email
            style={{
              width: 46,
              height: 46,
              borderRadius: '50%',
              background: '#FFFFFF',
              border: '1.5px solid #E2E8F0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#0F172A',
              boxShadow: '0 2px 6px rgba(0, 0, 0, 0.05)'
            }}
            aria-label="Continue with Email"
          >
            <Mail size={19} color="#2563EB" />
          </button>
        </div>

        {/* Footer Tagline (Exact match to reference poster Screen 1) */}
        <div style={{ marginTop: 6, fontSize: '0.78rem', color: '#64748B', fontWeight: '700', letterSpacing: '0.02em' }}>
          Travel Smarter. Together.
        </div>
      </div>
    </div>
  );
};
