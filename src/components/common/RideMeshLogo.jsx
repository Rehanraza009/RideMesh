// ==============================================================================
// RIDEMESH BRAND LOGO & OFFICIAL MOBILITY EMBLEM
// Matches reference poster exactly:
// Map Pin with 2 People (Green + Blue) & Winding Highway Road
// Brand Text: "RideMesh", Tagline: "SHARE • SAVE • MOVE TOGETHER"
// ==============================================================================
import React from 'react';

export const RideMeshLogo = ({
  variant = 'full', // 'emblem' | 'full' | 'horizontal'
  size = 'md',      // 'sm' (32px) | 'md' (52px) | 'lg' (76px) | 'xl' (96px)
  className = '',
  showTagline = true,
  textColor = '#0F2E5C'
}) => {
  const sizeMap = {
    sm: 34,
    md: 54,
    lg: 78,
    xl: 96
  };

  const px = sizeMap[size] || 54;

  // The official RideMesh Symbol from the reference image:
  // Royal Blue Pin + Green/Cyan People + Winding Highway Road
  const EmblemSVG = (
    <svg
      width={px}
      height={px}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ flexShrink: 0 }}
      aria-label="RideMesh Emblem"
    >
      <defs>
        {/* Soft shadow for emblem depth */}
        <filter id="rmPinShadow" x="-10%" y="-10%" width="125%" height="125%" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#1D4ED8" floodOpacity="0.22" />
        </filter>
        <linearGradient id="rmPinGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id="rmRoadGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>

      {/* Main Location Pin Body */}
      <path
        d="M 50 4 
           C 27.5 4, 10 21.5, 10 44 
           C 10 58.5, 26 77, 44 93.5 
           C 47.5 96.5, 52.5 96.5, 56 93.5 
           C 74 77, 90 58.5, 90 44 
           C 90 21.5, 72.5 4, 50 4 Z"
        fill="url(#rmPinGrad)"
        filter="url(#rmPinShadow)"
      />

      {/* Inner White Cavity for People & Road */}
      <path
        d="M 50 12 
           C 32.5 12, 18.5 26, 18.5 43.5 
           C 18.5 54, 30 68, 44 81 
           C 47.5 84, 52.5 84, 56 81 
           C 70 68, 81.5 54, 81.5 43.5 
           C 81.5 26, 67.5 12, 50 12 Z"
        fill="#FFFFFF"
      />

      {/* Community Person 1 (Left - Green) */}
      <g transform="translate(32, 21)">
        {/* Head */}
        <circle cx="8" cy="8" r="6" fill="#10B981" />
        {/* Shoulders */}
        <path
          d="M 1 23 C 1 17, 4 14, 8 14 C 12 14, 15 17, 15 23 Z"
          fill="#10B981"
        />
      </g>

      {/* Community Person 2 (Right - Cyan Blue) */}
      <g transform="translate(52, 21)">
        {/* Head */}
        <circle cx="8" cy="8" r="6" fill="#0284C7" />
        {/* Shoulders */}
        <path
          d="M 1 23 C 1 17, 4 14, 8 14 C 12 14, 15 17, 15 23 Z"
          fill="#0284C7"
        />
      </g>

      {/* Winding Highway Road emerging forward from under the passengers */}
      <path
        d="M 44 48 
           C 40 58, 32 68, 33 88 
           C 33 90, 48 93, 58 92 
           C 66 82, 60 68, 56 48 Z"
        fill="url(#rmRoadGrad)"
      />

      {/* Road Center Lane Dashes */}
      <path
        d="M 50 51 Q 48 68 47 89"
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeDasharray="4 3"
        strokeLinecap="round"
      />
    </svg>
  );

  if (variant === 'emblem') {
    return <div className={`rm-logo-emblem ${className}`}>{EmblemSVG}</div>;
  }

  if (variant === 'horizontal') {
    return (
      <div className={`rm-logo-horizontal ${className}`} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {EmblemSVG}
        <div>
          <div
            style={{
              fontFamily: 'var(--rm-font-display)',
              fontSize: px >= 52 ? '1.3rem' : '1.1rem',
              fontWeight: '800',
              color: textColor,
              letterSpacing: '-0.02em',
              lineHeight: 1.1
            }}
          >
            RideMesh
          </div>
          {showTagline && (
            <div
              style={{
                fontSize: px >= 52 ? '0.62rem' : '0.55rem',
                color: '#2563EB',
                fontWeight: '800',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                marginTop: 2
              }}
            >
              SHARE • SAVE • MOVE TOGETHER
            </div>
          )}
        </div>
      </div>
    );
  }

  // Default: 'full' (Vertical Centered Branding)
  return (
    <div
      className={`rm-logo-full ${className}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center'
      }}
    >
      {EmblemSVG}
      <h1
        style={{
          fontFamily: 'var(--rm-font-display)',
          fontSize: size === 'xl' ? '2.1rem' : size === 'lg' ? '1.8rem' : '1.45rem',
          fontWeight: '900',
          color: textColor,
          letterSpacing: '-0.03em',
          marginTop: size === 'sm' ? 6 : 10,
          marginBottom: 2,
          lineHeight: 1.1
        }}
      >
        RideMesh
      </h1>
      {showTagline && (
        <p
          style={{
            fontSize: size === 'xl' ? '0.78rem' : size === 'lg' ? '0.72rem' : '0.64rem',
            color: '#2563EB',
            fontWeight: '800',
            letterSpacing: '0.09em',
            textTransform: 'uppercase',
            margin: '2px 0 0 0'
          }}
        >
          SHARE • SAVE • MOVE TOGETHER
        </p>
      )}
    </div>
  );
};
