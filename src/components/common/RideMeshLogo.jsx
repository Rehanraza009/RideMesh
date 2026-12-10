// ==============================================================================
// RIDEMESH OFFICIAL BRAND LOGO
// Central SVG source recoloured to the Forest / Emerald / Jade / Sage / Mint theme.
// ==============================================================================
import React from 'react';
import rideMeshLogoSvg from '../../assets/ridemesh-logo.svg';

export const RideMeshLogo = ({
  variant = 'full', // 'emblem' | 'full' | 'horizontal'
  size = 'md',      // 'sm' | 'md' | 'lg' | 'xl'
  className = '',
  showTagline = true,
  inverted = false  // true on dark #051F20 / #0B2B26 backgrounds
}) => {
  const heightMap = {
    sm: 36,
    md: 54,
    lg: 78,
    xl: 98
  };

  const h = heightMap[size] || 54;
  const titleColor = inverted ? '#DAF1DE' : 'var(--rm-text-primary, #0B2B26)';
  const taglineColor = inverted ? '#8EB69B' : 'var(--rm-primary, #235347)';

  if (variant === 'emblem') {
    return (
      <span
        className={`d-inline-flex align-items-center justify-content-center flex-shrink-0 ${className}`}
        style={{ height: h, width: h }}
      >
        <img
          src={rideMeshLogoSvg}
          alt="RideMesh"
          style={{
            height: '100%',
            width: '100%',
            objectFit: 'contain',
            display: 'block'
          }}
        />
      </span>
    );
  }

  if (variant === 'horizontal') {
    return (
      <div className={`d-inline-flex align-items-center gap-2 ${className}`}>
        <img
          src={rideMeshLogoSvg}
          alt="RideMesh Logo"
          style={{
            height: h,
            width: h,
            objectFit: 'contain',
            display: 'block',
            flexShrink: 0
          }}
        />
        <div className="d-flex flex-column text-start">
          <span
            style={{
              fontFamily: 'var(--rm-font-display)',
              fontSize: h >= 52 ? '1.35rem' : '1.08rem',
              fontWeight: 800,
              color: titleColor,
              letterSpacing: '-0.025em',
              lineHeight: 1.05
            }}
          >
            RideMesh
          </span>
          {showTagline && (
            <span
              style={{
                fontSize: '0.66rem',
                color: taglineColor,
                fontWeight: 700,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                marginTop: 2
              }}
            >
              Smart Rides. Better Connections.
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`d-flex flex-column align-items-center justify-content-center text-center ${className}`}>
      <img
        src={rideMeshLogoSvg}
        alt="RideMesh — Smart Rides. Better Connections."
        style={{
          height: h,
          width: h,
          objectFit: 'contain',
          display: 'block'
        }}
      />
      <div
        style={{
          fontFamily: 'var(--rm-font-display)',
          fontSize: h >= 90 ? '1.85rem' : '1.42rem',
          fontWeight: 800,
          color: titleColor,
          letterSpacing: '-0.03em',
          lineHeight: 1.15,
          marginTop: 10
        }}
      >
        RideMesh
      </div>
      {showTagline && (
        <div
          style={{
            fontSize: '0.74rem',
            color: taglineColor,
            fontWeight: 700,
            letterSpacing: '0.05em',
            marginTop: 3
          }}
        >
          Smart Rides. Better Connections.
        </div>
      )}
    </div>
  );
};
