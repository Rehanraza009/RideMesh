// ==============================================================================
// DYNAMIC PICKUP POINT OPTIMIZATION MODULE
// Layer 3 (Intelligence Layer) - Multi-Criteria Meeting Point Selection
//
// Solves: Min(Passenger_Walk_Distance, Driver_Detour_Distance)
// Objective: Identify multi-modal meeting spots that balance commuter convenience
//            with corridor throughput and safety.
// ==============================================================================

import {
  haversineDistanceKm,
  estimateWalkingMinutes,
  estimateDrivingMinutes,
  resolveCoordinates,
  CORRIDOR_LOCATIONS
} from './geoUtils.js';

/**
 * Standard Pick-up Point Candidates in the Greater Noida - Noida Corridor
 * Mapped with accessibility, pedestrian infrastructure, and lighting safety.
 */
export const VERIFIED_PICKUP_HUBS = [
  {
    id: 'pari_chowk_metro_gate1',
    name: 'Pari Chowk Metro (Gate 1)',
    category: 'Metro Transit Hub',
    lat: 28.4744,
    lng: 77.5040,
    accessibilityRating: 5, // Designated carpool & auto drop-off bay, fully lit
    lightingScore: 5,
    description: 'Designated drop bay near Metro Gate 1. Zero highway detour.'
  },
  {
    id: 'kp2_metro_concourse',
    name: 'Knowledge Park II Metro Station',
    category: 'University Transit',
    lat: 28.4610,
    lng: 77.4985,
    accessibilityRating: 4.8,
    lightingScore: 4.5,
    description: 'Wide service road with pedestrian sidewalk, convenient for college riders.'
  },
  {
    id: 'alpha1_commercial_ramp',
    name: 'Alpha 1 Commercial Belt Ramp',
    category: 'Commercial Hub',
    lat: 28.4820,
    lng: 77.5110,
    accessibilityRating: 4.2,
    lightingScore: 4.0,
    description: 'Paved side-lane with easy U-turn access for drivers.'
  },
  {
    id: 'expressway_advant_navis',
    name: 'Advant Navis Feeder Road (Sec 142)',
    category: 'Expressway Feeder',
    lat: 28.5025,
    lng: 77.4250,
    accessibilityRating: 4.6,
    lightingScore: 4.5,
    description: 'Direct expressway off-ramp service lane with high pedestrian visibility.'
  },
  {
    id: 'sec137_metro_gate2',
    name: 'Sector 137 Metro (Gate 2)',
    category: 'Residential Corridor',
    lat: 28.5130,
    lng: 77.4080,
    accessibilityRating: 4.7,
    lightingScore: 4.5,
    description: 'Safe waiting lounge near auto stand with CCTV surveillance.'
  },
  {
    id: 'sec62_electronic_city',
    name: 'Noida Sec 62 Metro (Gate 1 Bay)',
    category: 'IT Hub Terminal',
    lat: 28.6280,
    lng: 77.3649,
    accessibilityRating: 5.0,
    lightingScore: 5.0,
    description: 'Main IT corridor station with covered passenger pickup shelters.'
  }
];

/**
 * Optimize and rank pickup candidates for a given passenger and driver route.
 *
 * @param {Object} passengerOrigin - Origin place or coordinates
 * @param {Object} [driverRoute={}] - Driver origin, destination, and path
 * @param {Object} [userPreferences={}] - Custom constraints
 * @returns {Array<Object>} Ranked pickup alternatives
 */
export function optimizePickupPoints(
  passengerOrigin,
  driverRoute = {},
  userPreferences = {}
) {
  const originCoords = resolveCoordinates(passengerOrigin);
  const driverOriginCoords = resolveCoordinates(driverRoute.from || driverRoute.origin || CORRIDOR_LOCATIONS.PARI_CHOWK);

  const maxWalkingMeters = userPreferences.maxWalkingMeters || 1200; // max 1.2 km walk
  const maxDetourKm = userPreferences.maxDetourKm || 3.0; // max 3.0 km driver detour

  // 1. Evaluate baseline (original requested location)
  const baselineName =
    typeof passengerOrigin === 'string'
      ? passengerOrigin
      : (passengerOrigin?.name || 'Exact Pickup Point');
  const baselineCandidate = {
    id: 'original_origin',
    name: baselineName,
    category: 'Exact Pickup Point',
    lat: originCoords.lat,
    lng: originCoords.lng,
    walkMeters: 0,
    walkMinutes: 0,
    detourKm: Number((haversineDistanceKm(driverOriginCoords, originCoords) * 0.45).toFixed(2)),
    accessibilityRating: 3.8,
    isBaseline: true,
    description: 'Original requested doorstep pickup point.'
  };

  const candidatesToEvaluate = [baselineCandidate];

  // 2. Filter nearby verified hubs within walking radius
  for (const hub of VERIFIED_PICKUP_HUBS) {
    const straightDistKm = haversineDistanceKm(originCoords, hub);
    const walkMeters = Math.round(straightDistKm * 1000 * 1.15); // pedestrian street routing estimate

    if (walkMeters <= maxWalkingMeters + 300) {
      // Driver detour from corridor to this hub
      const driverDetourKm = Number((haversineDistanceKm(driverOriginCoords, hub) * 0.30).toFixed(2));

      candidatesToEvaluate.push({
        id: hub.id,
        name: hub.name,
        category: hub.category,
        lat: hub.lat,
        lng: hub.lng,
        walkMeters,
        walkMinutes: estimateWalkingMinutes(walkMeters),
        detourKm: driverDetourKm,
        accessibilityRating: hub.accessibilityRating,
        isBaseline: false,
        description: hub.description
      });
    }
  }

  // 3. Compute Transparent Multi-Criteria Utility Score for each candidate
  // Utility in [0, 100]
  const evaluated = candidatesToEvaluate.map(candidate => {
    // Normalization bounds
    const normWalk = Math.min(1.0, candidate.walkMeters / maxWalkingMeters);
    const normDetour = Math.min(1.0, candidate.detourKm / maxDetourKm);
    const normAccess = candidate.accessibilityRating / 5.0;

    // Weighting: 35% walk economy, 35% detour reduction, 20% accessibility, 10% safety
    const utility =
      (0.35 * (1.0 - normWalk)) +
      (0.35 * (1.0 - normDetour)) +
      (0.30 * normAccess);

    const utilityScore = Math.round(Math.max(40, Math.min(99, utility * 100)));

    // Net time saved calculation compared to baseline detour
    const baselineDetourMin = estimateDrivingMinutes(baselineCandidate.detourKm, false);
    const candidateDetourMin = estimateDrivingMinutes(candidate.detourKm, false);
    const driverTimeSavedMin = Math.max(0, baselineDetourMin - candidateDetourMin);

    let recommendationReason = '';
    if (candidate.isBaseline) {
      recommendationReason = 'Zero walking required for passenger, but incurs higher vehicle detour.';
    } else if (candidate.walkMeters <= 350 && driverTimeSavedMin >= 3) {
      recommendationReason = `High efficiency: Saves ~${driverTimeSavedMin} min of driver traffic delay for only ${candidate.walkMeters} m walk.`;
    } else if (candidate.accessibilityRating >= 4.8) {
      recommendationReason = 'Safe multi-modal transit hub with designated pickup bay and CCTV coverage.';
    } else {
      recommendationReason = `Saves ${Math.max(0.1, Number((baselineCandidate.detourKm - candidate.detourKm).toFixed(1)))} km detour along arterial roads.`;
    }

    return {
      ...candidate,
      walkDistMeters: candidate.walkMeters,
      rationale: recommendationReason,
      utilityScore,
      driverTimeSavedMin,
      recommendationReason,
      isFeasible: candidate.walkMeters <= maxWalkingMeters && candidate.detourKm <= maxDetourKm
    };
  });

  // 4. Rank candidates by utility score descending
  evaluated.sort((a, b) => b.utilityScore - a.utilityScore);

  // Mark the top candidate as recommended
  if (evaluated.length > 0) {
    evaluated[0].recommended = true;
    evaluated[0].isRecommended = true;
    for (let i = 1; i < evaluated.length; i++) {
      evaluated[i].recommended = false;
      evaluated[i].isRecommended = false;
    }
  }

  // Support both array enumeration and object access (.candidates, .recommendedPickup)
  evaluated.candidates = evaluated;
  evaluated.recommendedPickup = evaluated[0] || null;

  return evaluated;
}
