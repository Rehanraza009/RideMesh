// ==============================================================================
// GEOSPATIAL UTILITIES & ROUTE ANALYSIS MODULE
// Layer 3 (Intelligence Layer) - Spatial & Corridor Mathematics
// ==============================================================================

/**
 * Earth radius in kilometers (WGS-84 mean radius)
 */
export const EARTH_RADIUS_KM = 6371.0;

/**
 * Empirical urban road network factor (Tortuosity index)
 * In dense Indian urban corridors (Delhi NCR / Noida-Greater Noida),
 * road travel distance is typically 1.30x to 1.40x geodesic (straight-line) distance.
 */
export const URBAN_ROAD_FACTOR = 1.35;

/**
 * Average speeds in km/h for time estimations
 */
export const SPEED_PROFILES = {
  WALKING_KMH: 4.8,     // ~80 meters / min
  URBAN_TRAFFIC_KMH: 32.0, // Arterial roads
  EXPRESSWAY_KMH: 65.0     // Noida-Greater Noida Expressway
};

/**
 * Converts degrees to radians
 */
export const toRadians = (degrees) => (degrees * Math.PI) / 180;

/**
 * Converts radians to degrees
 */
export const toDegrees = (radians) => (radians * 180) / Math.PI;

/**
 * Calculate Great-Circle distance between two points using the Haversine formula.
 * @param {{lat: number, lng: number}} p1
 * @param {{lat: number, lng: number}} p2
 * @returns {number} Distance in kilometers
 */
export function haversineDistanceKm(p1, p2) {
  if (!p1 || !p2 || typeof p1.lat !== 'number' || typeof p1.lng !== 'number') {
    return 0;
  }

  const dLat = toRadians(p2.lat - p1.lat);
  const dLng = toRadians(p2.lng - p1.lng);
  const lat1 = toRadians(p1.lat);
  const lat2 = toRadians(p2.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(3));
}

/**
 * Estimate road-network distance.
 * When real routing API is unavailable, applies the empirical urban tortuosity factor.
 * @param {{lat: number, lng: number}} p1
 * @param {{lat: number, lng: number}} p2
 * @returns {number} Estimated road distance in kilometers
 */
export function estimateRoadDistanceKm(p1, p2) {
  const straightLine = haversineDistanceKm(p1, p2);
  return Number((straightLine * URBAN_ROAD_FACTOR).toFixed(2));
}

/**
 * Calculate walking time in minutes.
 * @param {number} distanceMeters
 * @returns {number} Time in minutes
 */
export function estimateWalkingMinutes(distanceMeters) {
  const distanceKm = distanceMeters / 1000;
  const hours = distanceKm / SPEED_PROFILES.WALKING_KMH;
  return Math.max(1, Math.round(hours * 60));
}

/**
 * Calculate driving time in minutes given distance and road category.
 * @param {number} distanceKm
 * @param {boolean} isExpressway
 * @returns {number} Time in minutes
 */
export function estimateDrivingMinutes(distanceKm, isExpressway = true) {
  const speed = isExpressway ? SPEED_PROFILES.EXPRESSWAY_KMH : SPEED_PROFILES.URBAN_TRAFFIC_KMH;
  const hours = distanceKm / speed;
  return Math.max(2, Math.round(hours * 60));
}

/**
 * Calculate perpendicular cross-track distance (in meters) of a point from a route segment.
 * Used for route-deviation monitoring and corridor overlap testing.
 * @param {{lat: number, lng: number}} point
 * @param {{lat: number, lng: number}} segStart
 * @param {{lat: number, lng: number}} segEnd
 * @returns {number} Distance in meters
 */
export function crossTrackDistanceMeters(point, segStart, segEnd) {
  const d13 = haversineDistanceKm(segStart, point);
  if (d13 === 0) return 0;

  // Bearing from segStart to segEnd
  const y = Math.sin(toRadians(segEnd.lng - segStart.lng)) * Math.cos(toRadians(segEnd.lat));
  const x =
    Math.cos(toRadians(segStart.lat)) * Math.sin(toRadians(segEnd.lat)) -
    Math.sin(toRadians(segStart.lat)) * Math.cos(toRadians(segEnd.lat)) * Math.cos(toRadians(segEnd.lng - segStart.lng));
  const bearing12 = Math.atan2(y, x);

  // Bearing from segStart to point
  const yPoint = Math.sin(toRadians(point.lng - segStart.lng)) * Math.cos(toRadians(point.lat));
  const xPoint =
    Math.cos(toRadians(segStart.lat)) * Math.sin(toRadians(point.lat)) -
    Math.sin(toRadians(segStart.lat)) * Math.cos(toRadians(point.lat)) * Math.cos(toRadians(point.lng - segStart.lng));
  const bearing13 = Math.atan2(yPoint, xPoint);

  const dXt = Math.asin(Math.sin(d13 / EARTH_RADIUS_KM) * Math.sin(bearing13 - bearing12)) * EARTH_RADIUS_KM;
  return Math.round(Math.abs(dXt) * 1000);
}

/**
 * Find minimum distance from a point to a polyline path.
 * @param {{lat: number, lng: number}} point
 * @param {Array<{lat: number, lng: number}>} path
 * @returns {number} Minimum distance in meters
 */
export function minDistanceToPathMeters(point, path) {
  if (!path || path.length === 0) return Infinity;
  if (path.length === 1) return Math.round(haversineDistanceKm(point, path[0]) * 1000);

  let minDistance = Infinity;

  // 1. Check distance to each waypoint vertex
  for (let i = 0; i < path.length; i++) {
    const vDist = Math.round(haversineDistanceKm(point, path[i]) * 1000);
    if (vDist < minDistance) {
      minDistance = vDist;
    }
  }

  // 2. Check cross-track perpendicular distance along route segments
  for (let i = 0; i < path.length - 1; i++) {
    const dist = crossTrackDistanceMeters(point, path[i], path[i + 1]);
    if (dist < minDistance) {
      minDistance = dist;
    }
  }
  return minDistance;
}

/**
 * Canonical verified Delhi NCR corridor coordinates
 */
export const CORRIDOR_LOCATIONS = {
  GALGOTIAS_UNIVERSITY: { lat: 28.4595, lng: 77.5336, name: 'Galgotias University' },
  PARI_CHOWK: { lat: 28.4744, lng: 77.5040, name: 'Pari Chowk Metro' },
  KNOWLEDGE_PARK_2: { lat: 28.4610, lng: 77.4985, name: 'Knowledge Park II Metro' },
  ALPHA_1_COMMERCIAL: { lat: 28.4820, lng: 77.5110, name: 'Alpha 1 Commercial' },
  EXPRESSWAY_TOLL: { lat: 28.5020, lng: 77.4480, name: 'Expressway Toll Gate' },
  SECTOR_137_METRO: { lat: 28.5130, lng: 77.4080, name: 'Sector 137 Metro' },
  BOTANICAL_GARDEN: { lat: 28.5644, lng: 77.3344, name: 'Botanical Garden Metro' },
  SECTOR_18_NOIDA: { lat: 28.5672, lng: 77.3211, name: 'DLF Mall / Noida Sector 18' },
  JAMIA_MILLIA_ISLAMIA: { lat: 28.5616, lng: 77.2802, name: 'Jamia Millia Islamia' },
  OKHLA_VIHAR: { lat: 28.5597, lng: 77.2913, name: 'Okhla Vihar Metro' },
  KALINDI_KUNJ: { lat: 28.5453, lng: 77.3037, name: 'Kalindi Kunj' },
  NOIDA_SECTOR_62: { lat: 28.6280, lng: 77.3649, name: 'Noida Sector 62 (Electronic City)' },
  INDIRAPURAM_GHAZIABAD: { lat: 28.6410, lng: 77.3720, name: 'Indirapuram Habitat Centre' },
  CONNAUGHT_PLACE: { lat: 28.6315, lng: 77.2167, name: 'Connaught Place (Inner Circle)' },
  INDIA_GATE: { lat: 28.6129, lng: 77.2295, name: 'India Gate & Kartavya Path' }
};

/**
 * Resolve text name, coordinate string "(lat, lng)", or place object to coordinates
 */
export function resolveCoordinates(place, fallbackCoords = null) {
  if (fallbackCoords && typeof fallbackCoords.lat === 'number' && typeof fallbackCoords.lng === 'number') {
    return fallbackCoords;
  }
  if (!place) return CORRIDOR_LOCATIONS.PARI_CHOWK;
  if (typeof place === 'object' && typeof place.lat === 'number' && typeof place.lng === 'number') {
    return place;
  }

  const raw = String(place);
  // Extract inline GPS coordinates like "Current Location (28.4744, 77.5040)"
  const coordMatch = raw.match(/\((-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\)/);
  if (coordMatch) {
    const lat = parseFloat(coordMatch[1]);
    const lng = parseFloat(coordMatch[2]);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      return { lat, lng, name: raw };
    }
  }

  const query = raw.toLowerCase();
  if (query.includes('galgotias')) return CORRIDOR_LOCATIONS.GALGOTIAS_UNIVERSITY;
  if (query.includes('pari chowk')) return CORRIDOR_LOCATIONS.PARI_CHOWK;
  if (query.includes('knowledge park') || query.includes('kp')) return CORRIDOR_LOCATIONS.KNOWLEDGE_PARK_2;
  if (query.includes('alpha')) return CORRIDOR_LOCATIONS.ALPHA_1_COMMERCIAL;
  if (query.includes('137')) return CORRIDOR_LOCATIONS.SECTOR_137_METRO;
  if (query.includes('botanical')) return CORRIDOR_LOCATIONS.BOTANICAL_GARDEN;
  if (query.includes('jamia')) return CORRIDOR_LOCATIONS.JAMIA_MILLIA_ISLAMIA;
  if (query.includes('okhla')) return CORRIDOR_LOCATIONS.OKHLA_VIHAR;
  if (query.includes('kalindi')) return CORRIDOR_LOCATIONS.KALINDI_KUNJ;
  if (query.includes('18') || query.includes('dlf') || query.includes('atta')) return CORRIDOR_LOCATIONS.SECTOR_18_NOIDA;
  if (query.includes('62') || query.includes('electronic')) return CORRIDOR_LOCATIONS.NOIDA_SECTOR_62;
  if (query.includes('indirapuram')) return CORRIDOR_LOCATIONS.INDIRAPURAM_GHAZIABAD;
  if (query.includes('connaught') || query.includes('cp')) return CORRIDOR_LOCATIONS.CONNAUGHT_PLACE;
  if (query.includes('india gate') || query.includes('kartavya') || query.includes('delhi')) return CORRIDOR_LOCATIONS.INDIA_GATE;
  if (query.includes('greater noida')) return CORRIDOR_LOCATIONS.PARI_CHOWK;
  if (query.includes('noida')) return CORRIDOR_LOCATIONS.BOTANICAL_GARDEN;

  return CORRIDOR_LOCATIONS.PARI_CHOWK;
}

/**
 * Identify a canonical Delhi NCR corridor hub key for known RideMesh locations.
 * Returns null for arbitrary street/landmark names outside the preset corridor list.
 * @param {string} placeName
 * @returns {string|null}
 */
export function getCorridorHubKey(placeName = '') {
  const query = String(placeName || '').trim().toLowerCase();
  if (!query) return null;
  if (query.includes('galgotias')) return 'GALGOTIAS_UNIVERSITY';
  if (query.includes('pari chowk')) return 'PARI_CHOWK';
  if (query.includes('knowledge park') || /\bkp\b/.test(query)) return 'KNOWLEDGE_PARK_2';
  if (query.includes('alpha')) return 'ALPHA_1_COMMERCIAL';
  if (query.includes('137')) return 'SECTOR_137_METRO';
  if (query.includes('botanical')) return 'BOTANICAL_GARDEN';
  if (query.includes('jamia')) return 'JAMIA_MILLIA_ISLAMIA';
  if (query.includes('okhla')) return 'OKHLA_VIHAR';
  if (query.includes('kalindi')) return 'KALINDI_KUNJ';
  if (query.includes('sector 18') || query.includes('dlf') || query.includes('atta')) return 'SECTOR_18_NOIDA';
  if (query.includes('62') || query.includes('electronic')) return 'NOIDA_SECTOR_62';
  if (query.includes('indirapuram')) return 'INDIRAPURAM_GHAZIABAD';
  if (query.includes('connaught') || /\bcp\b/.test(query)) return 'CONNAUGHT_PLACE';
  if (query.includes('india gate') || query.includes('kartavya')) return 'INDIA_GATE';
  return null;
}

/**
 * Return canonical corridor coordinates only when placeName matches a known corridor hub.
 * @param {string} placeName
 * @returns {{lat: number, lng: number, name: string}|null}
 */
export function matchVerifiedCorridorCoords(placeName = '') {
  const key = getCorridorHubKey(placeName);
  return key ? CORRIDOR_LOCATIONS[key] : null;
}

/**
 * Check whether two location labels refer to the same RideMesh corridor hub or normalized name.
 * @param {string} labelA
 * @param {string} labelB
 * @returns {boolean}
 */
export function areSameCorridorPlaces(labelA = '', labelB = '') {
  const a = String(labelA || '').trim().toLowerCase();
  const b = String(labelB || '').trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  const hubA = getCorridorHubKey(a);
  const hubB = getCorridorHubKey(b);
  if (hubA && hubB && hubA === hubB) return true;
  return false;
}

/**
 * Compute full route summary (validity, road distance in km, duration in minutes, corridor label)
 */
export function calculateRouteSummary(from, to, fromCoords = null, toCoords = null) {
  const cleanFrom = typeof from === 'string' ? from.trim() : (from?.name || '');
  const cleanTo = typeof to === 'string' ? to.trim() : (to?.name || '');

  if (!cleanFrom || !cleanTo || cleanFrom.toLowerCase() === cleanTo.toLowerCase()) {
    return { isValid: false, distanceKm: 0, durationMin: 0, corridorLabel: '' };
  }

  const p1 = resolveCoordinates(from, fromCoords);
  const p2 = resolveCoordinates(to, toCoords);
  const distanceKm = Math.max(1.2, estimateRoadDistanceKm(p1, p2) || 1.2);
  const isExpressway = distanceKm >= 8;
  const durationMin = estimateDrivingMinutes(distanceKm, isExpressway);

  return {
    isValid: true,
    distanceKm,
    durationMin,
    fromCoords: p1,
    toCoords: p2,
    corridorLabel: isExpressway ? 'Expressway Corridor' : 'City Transit Route'
  };
}
