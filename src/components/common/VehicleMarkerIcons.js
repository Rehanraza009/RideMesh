// ==============================================================================
// STAGE D1: LOCALLY BUNDLED TOP-VIEW VEHICLE SVG MARKERS FOR LEAFLET
// Pure inline SVG generator for Bike, Auto, Cab Go, Cab XL & Neutral fallback.
// Zero remote image dependencies, Leaflet global dependency, or emojis; high contrast in Light & Dark modes.
// ==============================================================================

export const VEHICLE_MARKER_TYPES = {
  BIKE: 'bike',
  AUTO: 'auto',
  CAB_GO: 'cab_go',
  CAB_XL: 'cab_xl',
  NEUTRAL: 'neutral'
};

export function normalizeMarkerVehicleType(vehicleCategory = '', vehicleLabel = '') {
  const cat = String(vehicleCategory || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (cat === 'bike' || cat === 'two_wheeler' || cat === 'moto' || cat === 'scooter') {
    return VEHICLE_MARKER_TYPES.BIKE;
  }
  if (cat === 'auto' || cat === 'auto_rickshaw' || cat === 'rickshaw' || cat === 'three_wheeler') {
    return VEHICLE_MARKER_TYPES.AUTO;
  }
  if (cat === 'cab_xl' || cat === 'xl' || cat === 'suv' || cat === 'car_xl') {
    return VEHICLE_MARKER_TYPES.CAB_XL;
  }
  if (cat === 'cab' || cat === 'cab_go' || cat === 'car' || cat === 'car_go' || cat === 'sedan' || cat === 'hatchback') {
    return VEHICLE_MARKER_TYPES.CAB_GO;
  }

  const label = String(vehicleLabel || '').trim().toLowerCase();
  if (/\b(bike|splendor|pulsar|activa|apache|scooty|scooter|motorcycle)\b/.test(label)) {
    return VEHICLE_MARKER_TYPES.BIKE;
  }
  if (/\b(auto|rickshaw|bajaj re|ape|tvs king)\b/.test(label)) {
    return VEHICLE_MARKER_TYPES.AUTO;
  }
  if (/\b(xl|innova|ertiga|scorpio|xuv|fortuner|safari|suv|carens|marazzo|6 seater|7 seater)\b/.test(label)) {
    return VEHICLE_MARKER_TYPES.CAB_XL;
  }
  if (/\b(cab|swift|dzire|i20|wagonr|baleno|city|sedan|hatchback|creta|nexon|car)\b/.test(label)) {
    return VEHICLE_MARKER_TYPES.CAB_GO;
  }

  return VEHICLE_MARKER_TYPES.NEUTRAL;
}

export function getMarkerPixelSizeForZoom(zoom = 14) {
  const z = Number.isFinite(Number(zoom)) ? Number(zoom) : 14;
  if (z <= 11) return 28;
  if (z <= 13) return 34;
  if (z <= 15) return 40;
  return 44;
}

/**
 * Return raw top-view vector SVG markup (heading UP = 0 deg) for unit testing & Leaflet icon rendering.
 */
export function getVehicleTopViewSvg(vehicleType = VEHICLE_MARKER_TYPES.NEUTRAL, isLive = true) {
  const accent = isLive ? '#10B981' : '#94A3B8';
  const stroke = '#051F20';

  if (vehicleType === VEHICLE_MARKER_TYPES.BIKE) {
    return `<svg viewBox="0 0 48 48" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-label="Bike marker">
      <circle cx="24" cy="24" r="21" fill="#FFFFFF" fill-opacity="0.94" stroke="${accent}" stroke-width="2.5"/>
      <rect x="21.5" y="7" width="5" height="9" rx="2.5" fill="${stroke}"/>
      <path d="M13 15 C18 13, 30 13, 35 15" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round" fill="none"/>
      <ellipse cx="24" cy="24" rx="5.5" ry="9.5" fill="#235347" stroke="${stroke}" stroke-width="1.6"/>
      <rect x="21.5" y="31" width="5" height="9" rx="2.5" fill="${stroke}"/>
      <circle cx="24" cy="11.5" r="2" fill="#FEF08A"/>
    </svg>`;
  }

  if (vehicleType === VEHICLE_MARKER_TYPES.AUTO) {
    return `<svg viewBox="0 0 48 48" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-label="Auto marker">
      <circle cx="24" cy="24" r="21" fill="#FFFFFF" fill-opacity="0.94" stroke="${accent}" stroke-width="2.5"/>
      <path d="M17 13 C17 9, 31 9, 31 13 L33 34 C33 37, 15 37, 15 34 Z" fill="#16A34A" stroke="${stroke}" stroke-width="1.8"/>
      <path d="M16.5 18 L31.5 18 L32.5 34 C32.5 36.5, 15.5 36.5, 15.5 34 Z" fill="#FACC15" stroke="${stroke}" stroke-width="1.4"/>
      <path d="M19 14 L29 14 L30 18 L18 18 Z" fill="#BAE6FD"/>
      <circle cx="24" cy="10.5" r="1.8" fill="#FEF08A"/>
    </svg>`;
  }

  if (vehicleType === VEHICLE_MARKER_TYPES.CAB_XL) {
    return `<svg viewBox="0 0 48 48" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-label="Cab XL SUV marker">
      <circle cx="24" cy="24" r="21" fill="#FFFFFF" fill-opacity="0.94" stroke="${accent}" stroke-width="2.5"/>
      <rect x="14.5" y="7.5" width="19" height="33" rx="5.5" fill="#0B2B26" stroke="${stroke}" stroke-width="1.8"/>
      <rect x="16.5" y="13.5" width="15" height="6" rx="2" fill="#BAE6FD"/>
      <rect x="16.5" y="21" width="15" height="13" rx="2" fill="#235347" stroke="#8EB69B" stroke-width="1"/>
      <line x1="17.5" y1="21" x2="17.5" y2="34" stroke="#DAF1DE" stroke-width="1.2"/>
      <line x1="30.5" y1="21" x2="30.5" y2="34" stroke="#DAF1DE" stroke-width="1.2"/>
      <rect x="17" y="8.5" width="3.5" height="1.8" rx="0.8" fill="#FEF08A"/>
      <rect x="27.5" y="8.5" width="3.5" height="1.8" rx="0.8" fill="#FEF08A"/>
    </svg>`;
  }

  if (vehicleType === VEHICLE_MARKER_TYPES.CAB_GO) {
    return `<svg viewBox="0 0 48 48" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-label="Cab Go sedan marker">
      <circle cx="24" cy="24" r="21" fill="#FFFFFF" fill-opacity="0.94" stroke="${accent}" stroke-width="2.5"/>
      <rect x="15.5" y="9" width="17" height="30" rx="6" fill="#235347" stroke="${stroke}" stroke-width="1.8"/>
      <path d="M17.5 15.5 Q24 13.5 30.5 15.5 L29.5 21 L18.5 21 Z" fill="#BAE6FD"/>
      <rect x="18.5" y="22" width="11" height="8" rx="2" fill="#DAF1DE"/>
      <path d="M18.5 31 L29.5 31 L28.5 35 L19.5 35 Z" fill="#93C5FD"/>
      <rect x="17.5" y="10" width="3" height="1.6" rx="0.7" fill="#FEF08A"/>
      <rect x="27.5" y="10" width="3" height="1.6" rx="0.7" fill="#FEF08A"/>
    </svg>`;
  }

  // Neutral fallback when vehicle metadata is unavailable or inconsistent
  return `<svg viewBox="0 0 48 48" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-label="Vehicle location marker">
    <circle cx="24" cy="24" r="20" fill="#0B2B26" stroke="${accent}" stroke-width="3"/>
    <path d="M24 11 L33 33 L24 28 L15 33 Z" fill="#DAF1DE"/>
  </svg>`;
}

export function buildVehicleDivIconConfig({
  vehicleType = VEHICLE_MARKER_TYPES.NEUTRAL,
  heading = 0,
  isLive = true,
  zoom = 14
} = {}) {
  const size = getMarkerPixelSizeForZoom(zoom);
  const rotation = typeof heading === 'number' && Number.isFinite(heading) ? heading : 0;
  const pulse = isLive
    ? `<span style="position:absolute;inset:-5px;border-radius:50%;background:rgba(16,185,129,0.24);pointer-events:none;"></span>`
    : '';
  const svg = getVehicleTopViewSvg(vehicleType, isLive);

  return {
    className: 'rm-osm-vehicle-marker',
    html: `<div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 3px 8px rgba(5,31,32,0.38));">
      ${pulse}
      <div style="width:${size}px;height:${size}px;transform:rotate(${rotation}deg);transform-origin:center center;transition:transform 0.25s linear;">
        ${svg}
      </div>
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  };
}

export function buildVehicleLeafletIcon(leafletLib, opts = {}) {
  const LRef = leafletLib?.divIcon ? leafletLib : opts?.leafletLib;
  if (!LRef?.divIcon) {
    throw new Error('Leaflet library instance is required to construct divIcon.');
  }
  return LRef.divIcon(buildVehicleDivIconConfig(leafletLib?.divIcon ? opts : leafletLib));
}
