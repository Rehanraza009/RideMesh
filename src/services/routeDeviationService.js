// ==============================================================================
// ROUTE-DEVIATION MONITORING SERVICE
// Layer 5 (Evaluation & Safety Layer) - Corridor Boundary Telemetry
//
// Monitors active ride trajectory against planned corridor polyline.
// Flags deviations when cross-track distance exceeds configurable threshold.
// ==============================================================================

import {
  minDistanceToPathMeters,
  CORRIDOR_LOCATIONS
} from './geoUtils.js';

export const DEVIATION_CONFIG = {
  // Distance threshold beyond which a vehicle is considered off-corridor
  DEFAULT_THRESHOLD_METERS: 500, // 500 meters cross-track

  // Minimum consecutive off-route readings before triggering alert (anti-jitter)
  CONSECUTIVE_BREACH_COUNT: 2,

  // Speed threshold (m/s) below which deviation is ignored (traffic stops / traffic signal)
  MIN_SPEED_MS: 1.5
};

/**
 * Standard Planned Route Corridor Polyline (Greater Noida to Noida Sector 62)
 */
export const DEFAULT_PLANNED_CORRIDOR = [
  CORRIDOR_LOCATIONS.GALGOTIAS_UNIVERSITY,
  CORRIDOR_LOCATIONS.PARI_CHOWK,
  CORRIDOR_LOCATIONS.ALPHA_1_COMMERCIAL,
  CORRIDOR_LOCATIONS.EXPRESSWAY_TOLL,
  CORRIDOR_LOCATIONS.SECTOR_137_METRO,
  CORRIDOR_LOCATIONS.BOTANICAL_GARDEN,
  CORRIDOR_LOCATIONS.SECTOR_18_NOIDA,
  CORRIDOR_LOCATIONS.NOIDA_SECTOR_62
];

/**
 * Check if a location update deviates from the planned route corridor.
 *
 * @param {Object} currentLocation - { lat: number, lng: number, accuracy?: number, isSimulated?: boolean }
 * @param {Array<Object>} [plannedRoute=DEFAULT_PLANNED_CORRIDOR] - Array of corridor coordinates
 * @param {number} [thresholdMeters=DEVIATION_CONFIG.DEFAULT_THRESHOLD_METERS]
 * @returns {Object} Deviation evaluation result
 */
export function checkRouteDeviation(
  currentLocation,
  plannedRoute = DEFAULT_PLANNED_CORRIDOR,
  thresholdMeters = DEVIATION_CONFIG.DEFAULT_THRESHOLD_METERS
) {
  if (!currentLocation || typeof currentLocation.lat !== 'number' || typeof currentLocation.lng !== 'number') {
    return {
      hasDeviation: false,
      status: 'INSUFFICIENT_DATA',
      message: 'Missing or insufficient GPS location coordinates to evaluate corridor deviation.',
      distanceMeters: null,
      thresholdMeters,
      isRealGPS: false
    };
  }

  if (!plannedRoute || plannedRoute.length < 2) {
    return {
      hasDeviation: false,
      status: 'MISSING_PLANNED_ROUTE',
      message: 'No planned route polyline available to compare against.',
      distanceMeters: null,
      thresholdMeters,
      isRealGPS: !currentLocation.isSimulated
    };
  }

  // Calculate perpendicular cross-track distance to the nearest route segment
  const distanceMeters = minDistanceToPathMeters(currentLocation, plannedRoute);
  const hasDeviation = distanceMeters > thresholdMeters;

  const eventType = currentLocation.isSimulated ? 'SIMULATED_TEST_EVENT' : 'REAL_GPS_DERIVED';

  return {
    hasDeviation,
    status: hasDeviation ? 'CORRIDOR_DEVIATION_DETECTED' : 'ON_CORRIDOR',
    distanceMeters,
    thresholdMeters,
    differenceMeters: hasDeviation ? distanceMeters - thresholdMeters : 0,
    eventType,
    isRealGPS: !currentLocation.isSimulated,
    timestamp: new Date().toISOString(),
    message: hasDeviation
      ? `Vehicle is ${distanceMeters}m off planned route (Threshold: ${thresholdMeters}m). Event type: ${eventType}.`
      : `Vehicle is on corridor (${distanceMeters}m from planned center-line).`,
    disclaimer: 'Deviation detection is a decision-support indicator and does not replace emergency response.'
  };
}
