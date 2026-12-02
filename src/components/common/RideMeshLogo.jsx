// ==============================================================================
// RIDEMESH OFFICIAL BRAND LOGO (CANVA ASSET)
// Uses actual supplied Canva brand artwork with preserved aspect ratio.
// ==============================================================================
import React from 'react';
import rideMeshLogoImg from '../../assets/ridemesh-logo.png';

export const RideMeshLogo = ({
  variant = 'full', // 'emblem' | 'full' | 'horizontal'
  size = 'md',      // 'sm' | 'md' | 'lg' | 'xl'
  className = '',
  showTagline = true,
  textColor = '#101B35'
}) => {
  const heightMap = {
    sm: 36,
    md: 56,
    lg: 84,
    xl: 120
  };

  const h = heightMap[size] || 56;

  if (variant === 'emblem') {
    return (
      <div
        className={`rm-logo-emblem ${className}`}
        style={{
          height: h,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}
      >
        <img
          src={rideMeshLogoImg}
          alt="RideMesh"
          style={{
            height: '100%',
            width: 'auto',
            objectFit: 'contain',
            display: 'block',
            borderRadius: 8
          }}
        />
      </div>
    );
  }

  if (variant === 'horizontal') {
    return (
      <div
        className={`rm-logo-horizontal ${className}`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 10
        }}
      >
        <img
          src={rideMeshLogoImg}
          alt="RideMesh Logo"
          style={{
            height: h,
            width: 'auto',
            objectFit: 'contain',
            display: 'block',
            borderRadius: 8
          }}
        />
        <div>
          <div
            style={{
              fontFamily: 'var(--rm-font-display)',
              fontSize: h >= 52 ? '1.25rem' : '1.05rem',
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
                fontSize: '0.62rem',
                color: '#64748B',
                fontWeight: '700',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                marginTop: 2
              }}
            >
              CONNECTING MOBILITY
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rm-logo-full ${className}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center'
      }}
    >
      <img
        src={rideMeshLogoImg}
        alt="RideMesh — Connecting Mobility"
        style={{
          height: h,
          width: 'auto',
          maxWidth: '100%',
          objectFit: 'contain',
          display: 'block',
          borderRadius: 12
        }}
      />
    </div>
  );
};
