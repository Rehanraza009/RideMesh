// ==============================================================================
// RIDEMESH MULTI-FACTOR ROUTE-AWARE MATCHING ENGINE
// Layer 3 (Intelligence Layer) - Decision Support Algorithm
//
// Formula:
// Score = w1 * RouteCompatibility + w2 * TimeCompatibility + w3 * PickupFeasibility
//         + w4 * CapacityFit - w5 * WaitingPenalty - w6 * DetourPenalty
//
// Core Principle: AI recommends; the user decides.
// ==============================================================================

import {
  haversineDistanceKm,
  estimateRoadDistanceKm,
  estimateDrivingMinutes,
  resolveCoordinates,
  areSameCorridorPlaces,
  matchVerifiedCorridorCoords
} from './geoUtils.js';
import { calculateRideFare } from './costCalculator.js';

/**
 * Matching Algorithm Configuration & Weighting Hyperparameters
 * Documented parameter ranges: All normalized feature inputs are in [0.0, 1.0].
 * Weights sum to 1.00 for clean mathematical normalization.
 */
export const MATCHING_CONFIG = {
  // Positive compatibility feature weights
  w_route: 0.35,      // Weight 1: Spatial route corridor overlap
  w_time: 0.25,       // Weight 2: Departure time window alignment
  w_pickup: 0.15,     // Weight 3: Proximity and pickup feasibility
  w_capacity: 0.10,   // Weight 4: Vehicle seat capacity fit

  // Negative penalty feature weights
  w_wait_penalty: 0.08,   // Weight 5: Penalty for passenger wait time
  w_detour_penalty: 0.07, // Weight 6: Penalty for driver detour distance

  // Hard Feasibility Thresholds (Non-negotiable constraints)
  maxTimeWindowMinutes: 45,     // Passenger will not wait > 45 mins from preferred time
  maxDetourKm: 4.5,             // Driver will not deviate > 4.5 km from primary route
  maxOriginProximityKm: 5.0,    // Origin pickup threshold
  maxDestinationProximityKm: 6.0, // Dropoff destination threshold
  minSeatsRequired: 1           // Minimum passenger capacity
};

/**
 * Format local clock time deterministically as "HH:MM AM/PM" regardless of OS locale quirks.
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function formatLocalTime12h(date = new Date()) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const period = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${String(hours).padStart(2, '0')}:${mins} ${period}`;
}

/**
 * Parse time string (e.g. '08:30 AM', '1:35 p.m.', '14:20') to minutes from midnight.
 * @param {string} timeStr
 * @returns {number} Minutes from midnight (0 to 1439)
 */
export function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return 510; // Default 08:30 AM (510 min)

  const clean = timeStr.trim().toUpperCase().replace(/\./g, '');
  const isPM = clean.includes('PM');
  const isAM = clean.includes('AM');
  const numbersPart = clean.replace(/[^\d:]/g, '');
  const [hourStr, minStr] = numbersPart.split(':');

  let hours = parseInt(hourStr || '8', 10);
  const minutes = Math.min(59, Math.max(0, parseInt(minStr || '0', 10) || 0));
  if (Number.isNaN(hours)) return 510;

  if (isPM && hours < 12) hours += 12;
  if (isAM && hours === 12) hours = 0;

  return ((hours % 24) * 60) + minutes;
}

/**
 * Compute departure time difference in minutes between a Captain ride and Passenger query.
 * Prefers exact epoch timestamps when both sides represent live/instant departures so
 * timezones and midnight boundaries are handled accurately.
 * @param {Object} driver
 * @param {Object} passenger
 * @returns {number}
 */
export function computeDepartureTimeDifferenceMin(driver = {}, passenger = {}) {
  const dTs = typeof driver.departureTimestampMs === 'number' && Number.isFinite(driver.departureTimestampMs)
    ? driver.departureTimestampMs
    : (driver.timingMode === 'now' && driver.createdAt ? Date.parse(driver.createdAt) : NaN);
  const pTs = typeof passenger.searchTimestampMs === 'number' && Number.isFinite(passenger.searchTimestampMs)
    ? passenger.searchTimestampMs
    : NaN;

  if (Number.isFinite(dTs) && Number.isFinite(pTs)) {
    return Math.round(Math.abs(dTs - pTs) / 60000);
  }

  const driverTimeMin = parseTimeToMinutes(driver.departureTime || driver.time);
  const passengerTimeMin = parseTimeToMinutes(passenger.departureTime || passenger.time);
  const rawDiff = Math.abs(driverTimeMin - passengerTimeMin);
  return Math.min(rawDiff, 1440 - rawDiff);
}

/**
 * Normalize vehicle category across Captain registration, Firestore rides, and Passenger selection.
 * @param {Object|string} input
 * @param {string} [fallbackVehicle='']
 * @returns {'bike'|'auto'|'cab'|'cab_xl'}
 */
export function normalizeVehicleCategory(input = {}, fallbackVehicle = '') {
  const explicitRaw = typeof input === 'string'
    ? input
    : (input?.vehicleCategory || input?.vehicleType || input?.category || '');
  const explicit = String(explicitRaw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');

  if (explicit === 'bike' || explicit === 'two_wheeler' || explicit === '2_wheeler' || explicit === 'motorcycle' || explicit === 'scooter') {
    return 'bike';
  }
  if (explicit === 'auto' || explicit === 'auto_rickshaw' || explicit === 'three_wheeler') {
    return 'auto';
  }
  if (explicit === 'cab_xl' || explicit === 'car_xl' || explicit === 'xl' || explicit === 'suv') {
    return 'cab_xl';
  }
  if (explicit === 'cab' || explicit === 'cab_go' || explicit === 'car_go' || explicit === 'car' || explicit === 'sedan') {
    return 'cab';
  }

  const vehicleText = typeof input === 'string' ? fallbackVehicle : (input?.vehicle || fallbackVehicle || '');
  return inferVehicleCategory(vehicleText);
}

export function inferVehicleCategory(vehicleName = '') {
  if (!vehicleName) return 'cab';
  const v = String(vehicleName).toLowerCase();
  if (
    v.includes('bike') ||
    v.includes('splendor') ||
    v.includes('pulsar') ||
    v.includes('activa') ||
    v.includes('apache') ||
    v.includes('shine') ||
    v.includes('motorcycle') ||
    v.includes('scooter') ||
    v.includes('bullet') ||
    v.includes('royal enfield') ||
    v.includes('two-wheeler') ||
    v.includes('2-wheeler')
  ) {
    return 'bike';
  }
  if (v.includes('auto') || v.includes('rickshaw') || v.includes('bajaj re') || v.includes('tvs king') || v.includes('e-rickshaw') || v.includes('three-wheeler')) {
    return 'auto';
  }
  if (v.includes('ertiga') || v.includes('innova') || v.includes('xl') || v.includes('suv') || v.includes('7-seater') || v.includes('scorpio') || v.includes('marazzo')) {
    return 'cab_xl';
  }
  return 'cab';
}

/**
 * Step A: Candidate Filtering (Hard Constraints)
 * Checks whether a driver offer can physically and logically serve a passenger request.
 *
 * @param {Object} driver
 * @param {Object} passenger
 * @param {Object} [config=MATCHING_CONFIG]
 * @returns {{ isFeasible: boolean, code?: string, reason?: string }}
 */
export function checkHardConstraints(driver, passenger, config = MATCHING_CONFIG) {
  // 1. Availability check
  if (driver.status && driver.status !== 'SCHEDULED' && driver.status !== 'ACTIVE' && driver.status !== 'CONFIRMED') {
    return {
      isFeasible: false,
      code: 'DRIVER_UNAVAILABLE',
      reason: `Driver is currently ${driver.status} and not accepting carpools.`
    };
  }

  // 2. Capacity constraint
  const requestedSeats = Number(passenger.passengers || passenger.seats || 1);
  const availableSeats = Number(driver.availableSeats ?? driver.seatsLeft ?? 1);
  if (availableSeats < requestedSeats) {
    return {
      isFeasible: false,
      code: 'CAPACITY_INSUFFICIENT',
      reason: `Driver has ${availableSeats} seat(s) available; request requires ${requestedSeats}.`
    };
  }

  // 3. Time Window constraint
  const timeDifferenceMin = computeDepartureTimeDifferenceMin(driver, passenger);

  if (timeDifferenceMin > config.maxTimeWindowMinutes) {
    return {
      isFeasible: false,
      code: 'TIME_WINDOW_EXCEEDED',
      reason: `Departure time difference (${timeDifferenceMin} min) exceeds maximum tolerance (${config.maxTimeWindowMinutes} min).`
    };
  }

  // 4. Spatial Corridor Proximity (reconcile OSM drift when both endpoints name the same corridor hub)
  const passOriginLabel = passenger.from || passenger.pickup || '';
  const passDestLabel = passenger.to || passenger.destination || '';
  const driverOriginLabel = driver.from || driver.origin || '';
  const driverDestLabel = driver.to || driver.destination || '';

  const passOrigin = passenger.fromCoords?.lat ? passenger.fromCoords : resolveCoordinates(passOriginLabel);
  const passDest = passenger.toCoords?.lat ? passenger.toCoords : resolveCoordinates(passDestLabel);
  const driverOrigin = driver.fromCoords?.lat ? driver.fromCoords : resolveCoordinates(driverOriginLabel);
  const driverDest = driver.toCoords?.lat ? driver.toCoords : resolveCoordinates(driverDestLabel);

  const rawOriginDistKm = haversineDistanceKm(passOrigin, driverOrigin);
  const rawDestDistKm = haversineDistanceKm(passDest, driverDest);
  const originDistKm = areSameCorridorPlaces(passOriginLabel, driverOriginLabel)
    ? Math.min(
        rawOriginDistKm,
        haversineDistanceKm(
          matchVerifiedCorridorCoords(passOriginLabel) || passOrigin,
          matchVerifiedCorridorCoords(driverOriginLabel) || driverOrigin
        )
      )
    : rawOriginDistKm;
  const destDistKm = areSameCorridorPlaces(passDestLabel, driverDestLabel)
    ? Math.min(
        rawDestDistKm,
        haversineDistanceKm(
          matchVerifiedCorridorCoords(passDestLabel) || passDest,
          matchVerifiedCorridorCoords(driverDestLabel) || driverDest
        )
      )
    : rawDestDistKm;

  if (originDistKm > config.maxOriginProximityKm) {
    return {
      isFeasible: false,
      code: 'ORIGIN_TOO_DISTANT',
      reason: `Pickup location is ${originDistKm.toFixed(1)} km from driver's origin (max ${config.maxOriginProximityKm} km).`
    };
  }

  if (destDistKm > config.maxDestinationProximityKm) {
    return {
      isFeasible: false,
      code: 'DESTINATION_TOO_DISTANT',
      reason: `Destination is ${destDistKm.toFixed(1)} km from driver's route destination (max ${config.maxDestinationProximityKm} km).`
    };
  }

  // 5. Maximum Detour Feasibility
  const detourEstimateKm = Number((originDistKm * 0.45).toFixed(2));
  const driverMaxDetour = Number(driver.maxDetour || driver.maxDetourKm || config.maxDetourKm);
  if (detourEstimateKm > driverMaxDetour) {
    return {
      isFeasible: false,
      code: 'DETOUR_LIMIT_EXCEEDED',
      reason: `Estimated detour of ${detourEstimateKm} km exceeds driver detour tolerance of ${driverMaxDetour} km.`
    };
  }

  // 6. Vehicle Category constraint (if explicitly selected by passenger)
  const rawReqCategory = String(passenger.vehicleCategory || passenger.vehicleType || passenger.selectedVehicle || '').trim().toLowerCase();
  if (rawReqCategory && rawReqCategory !== 'all') {
    const reqCategory = normalizeVehicleCategory(rawReqCategory);
    const driverCategory = normalizeVehicleCategory(driver);
    if (driverCategory && driverCategory !== reqCategory) {
      return {
        isFeasible: false,
        code: 'VEHICLE_CATEGORY_MISMATCH',
        reason: `Driver vehicle (${driver.vehicle || driverCategory}) does not match requested category (${reqCategory}).`
      };
    }
  }

  return { isFeasible: true };
}

/**
 * Step B: Normalized Feature Calculation
 * Computes all normalized indicators in [0, 1] for a feasible candidate.
 *
 * @param {Object} driver
 * @param {Object} passenger
 * @param {Object} [config=MATCHING_CONFIG]
 * @returns {Object} Feature dictionary with raw and normalized metrics
 */
export function calculateMatchingFeatures(driver, passenger, config = MATCHING_CONFIG) {
  const passOriginLabel = passenger.from || passenger.pickup || '';
  const passDestLabel = passenger.to || passenger.destination || '';
  const driverOriginLabel = driver.from || driver.origin || '';
  const driverDestLabel = driver.to || driver.destination || '';

  const passOrigin = passenger.fromCoords?.lat ? passenger.fromCoords : resolveCoordinates(passOriginLabel);
  const passDest = passenger.toCoords?.lat ? passenger.toCoords : resolveCoordinates(passDestLabel);
  const driverOrigin = driver.fromCoords?.lat ? driver.fromCoords : resolveCoordinates(driverOriginLabel);
  const driverDest = driver.toCoords?.lat ? driver.toCoords : resolveCoordinates(driverDestLabel);

  // 1. Spatial Route Corridor Overlap
  const directTripKm = estimateRoadDistanceKm(passOrigin, passDest);
  const driverTripKm = estimateRoadDistanceKm(driverOrigin, driverDest);
  const rawOriginOffsetKm = haversineDistanceKm(passOrigin, driverOrigin);
  const rawDestOffsetKm = haversineDistanceKm(passDest, driverDest);
  const originOffsetKm = areSameCorridorPlaces(passOriginLabel, driverOriginLabel)
    ? Math.min(
        rawOriginOffsetKm,
        haversineDistanceKm(
          matchVerifiedCorridorCoords(passOriginLabel) || passOrigin,
          matchVerifiedCorridorCoords(driverOriginLabel) || driverOrigin
        )
      )
    : rawOriginOffsetKm;
  const destOffsetKm = areSameCorridorPlaces(passDestLabel, driverDestLabel)
    ? Math.min(
        rawDestOffsetKm,
        haversineDistanceKm(
          matchVerifiedCorridorCoords(passDestLabel) || passDest,
          matchVerifiedCorridorCoords(driverDestLabel) || driverDest
        )
      )
    : rawDestOffsetKm;

  // Route similarity score: 1.0 when origins & destinations align closely
  const avgOffsetKm = (originOffsetKm + destOffsetKm) / 2;
  const routeCompatibility = Math.max(0.1, Math.min(1.0, 1 - (avgOffsetKm / (config.maxOriginProximityKm + 2))));

  // 2. Time Window Alignment
  const timeDiffMin = computeDepartureTimeDifferenceMin(driver, passenger);
  const timeCompatibility = Math.max(0.0, Math.min(1.0, 1 - (timeDiffMin / config.maxTimeWindowMinutes)));

  // 3. Pickup Feasibility
  // Closer driver origin means less wait and closer rendezvous
  const pickupFeasibility = Math.max(0.1, Math.min(1.0, 1 - (originOffsetKm / config.maxOriginProximityKm)));

  // 4. Capacity Fit (efficiency of filling remaining empty seats)
  const requestedSeats = Number(passenger.passengers || passenger.seats || 1);
  const availableSeats = Number(driver.availableSeats ?? driver.seatsLeft ?? 1);
  const capacityFit = Math.min(1.0, requestedSeats / availableSeats);

  // 5. Waiting Time & Penalty
  // Estimated driver arrival time to passenger pickup spot
  const pickupEtaMin = Math.max(3, estimateDrivingMinutes(originOffsetKm, false) + (timeDiffMin > 0 ? Math.min(10, timeDiffMin) : 2));
  const waitingPenalty = Math.min(1.0, pickupEtaMin / 25.0);

  // 6. Detour Distance & Penalty
  const detourKm = Number((originOffsetKm * 0.35 + (destOffsetKm * 0.2)).toFixed(1));
  const detourPenalty = Math.min(1.0, detourKm / config.maxDetourKm);

  // 7. Transparent Cost Calculation
  const fareResult = calculateRideFare({
    distanceKm: directTripKm,
    passengerCount: requestedSeats,
    totalOccupancy: Math.max(2, (driver.occupiedSeats || 1) + requestedSeats),
    detourKm
  });

  return {
    routeCompatibility,
    timeCompatibility,
    routeMatch: routeCompatibility,
    timeMatch: timeCompatibility,
    pickupFeasibility,
    capacityFit,
    waitingPenalty,
    detourPenalty,
    rawMetrics: {
      originOffsetKm: Number(originOffsetKm.toFixed(2)),
      destOffsetKm: Number(destOffsetKm.toFixed(2)),
      timeDiffMin,
      detourKm,
      pickupEtaMin,
      directTripKm,
      fare: fareResult
    }
  };
}

/**
 * Step C: Multi-Factor Weighted Compatibility Score Calculation
 * Calculates composite score in [0, 100].
 *
 * @param {Object} features - Output from calculateMatchingFeatures
 * @param {Object} [config=MATCHING_CONFIG]
 * @returns {{ score: number, subScores: Object, formulaText: string }}
 */
export function computeCompatibilityScore(features, config = MATCHING_CONFIG) {
  const {
    routeCompatibility,
    timeCompatibility,
    pickupFeasibility,
    capacityFit,
    waitingPenalty,
    detourPenalty
  } = features;

  // Weighted linear combination
  const positiveComponent =
    (config.w_route * routeCompatibility) +
    (config.w_time * timeCompatibility) +
    (config.w_pickup * pickupFeasibility) +
    (config.w_capacity * capacityFit);

  const penaltyComponent =
    (config.w_wait_penalty * waitingPenalty) +
    (config.w_detour_penalty * detourPenalty);

  const rawScore = (positiveComponent - penaltyComponent) * 100;

  // Bound within [40, 99] for feasible candidates
  const finalScore = Math.round(Math.max(45, Math.min(98, rawScore)));

  const subScores = {
    routeMatchPercent: Math.round(routeCompatibility * 100),
    timeMatchPercent: Math.round(timeCompatibility * 100),
    pickupFeasibilityPercent: Math.round(pickupFeasibility * 100),
    capacityFitPercent: Math.round(capacityFit * 100),
    detourDeduction: Math.round(detourPenalty * config.w_detour_penalty * 100),
    waitDeduction: Math.round(waitingPenalty * config.w_wait_penalty * 100)
  };

  const formulaText = `Formula: Score (${finalScore}%) = 0.35×Route(${subScores.routeMatchPercent}%) + 0.25×Time(${subScores.timeMatchPercent}%) + 0.15×Pickup(${subScores.pickupFeasibilityPercent}%) + 0.10×Capacity(${subScores.capacityFitPercent}%) - DetourPen(${subScores.detourDeduction}%) - WaitPen(${subScores.waitDeduction}%)`;

  return {
    score: finalScore,
    subScores,
    formulaText
  };
}

/**
 * Generate human-readable explanation for project evaluators and users.
 */
export function generateMatchExplanation(driver, features, score) {
  const { rawMetrics } = features;
  const parts = [];

  if (features.routeCompatibility > 0.85) {
    parts.push('High corridor alignment along the Expressway');
  } else {
    parts.push(`Compatible corridor with ${rawMetrics.destOffsetKm} km destination delta`);
  }

  if (rawMetrics.timeDiffMin === 0) {
    parts.push('Exact departure schedule match');
  } else if (rawMetrics.timeDiffMin <= 15) {
    parts.push(`Close timing (${rawMetrics.timeDiffMin} min delta)`);
  } else {
    parts.push(`${rawMetrics.timeDiffMin} min departure difference`);
  }

  parts.push(`minimal driver detour (${rawMetrics.detourKm} km)`);

  return `${score}% Match: ${parts.join(', ')}.`;
}

/**
 * Step D: Candidate Ranking & Structured Output
 *
 * @param {Object} passengerRequest
 * @param {Array<Object>} driverOffers
 * @param {Object} [options={}]
 * @returns {Promise<{ feasibleMatches: Array, rejectedCandidates: Array, computationTimeMs: number, algorithmVersion: string }>}
 */
export async function runRideMatching(passengerRequest, driverOffers = [], options = {}) {
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const config = { ...MATCHING_CONFIG, ...options.config };
  const filterPolicy = options.filterPolicy || 'best'; // 'best' | 'cheapest' | 'fastest' | 'closest'

  const feasibleMatches = [];
  const rejectedCandidates = [];

  for (const driver of driverOffers) {
    // Step A: Hard Constraint Filtering
    const constraintCheck = checkHardConstraints(driver, passengerRequest, config);

    if (!constraintCheck.isFeasible) {
      rejectedCandidates.push({
        driverId: driver.id || driver.driverId,
        driverName: driver.driverName || 'Driver',
        rejectionCode: constraintCheck.code,
        rejectionReason: constraintCheck.reason
      });
      continue;
    }

    // Step B: Normalized Feature Extraction
    const features = calculateMatchingFeatures(driver, passengerRequest, config);

    // Step C: Weighted Scoring
    const scoring = computeCompatibilityScore(features, config);

    // Human explanation
    const explanation = generateMatchExplanation(driver, features, scoring.score);

    const driverCategory = normalizeVehicleCategory(driver);

    feasibleMatches.push({
      id: driver.id || driver.driverId,
      driverId: driver.driverId || driver.id,
      driverName: driver.driverName || 'RideMesh Captain',
      avatar: driver.driverAvatar || driver.avatar || '',
      rating: driver.driverRating ?? driver.rating ?? null,
      reviewCount: driver.reviewCount ?? null,
      vehicle: driver.vehicle || 'Registered Vehicle',
      vehicleCategory: driverCategory,
      plate: driver.plate || '',
      from: driver.from || passengerRequest.from,
      to: driver.to || passengerRequest.to,
      fromCoords: driver.fromCoords || null,
      toCoords: driver.toCoords || null,
      date: driver.date || passengerRequest.date || 'Today',
      time: driver.departureTime || driver.time || passengerRequest.time || '08:30 AM',
      seatsLeft: driver.availableSeats ?? driver.seatsLeft ?? 1,
      availableSeats: driver.availableSeats ?? driver.seatsLeft ?? 1,
      pickup: driver.pickup || driver.from || passengerRequest.from || 'Pickup Point',
      cost: driver.pricePerPassenger || driver.cost || (scoring.subScores ? features.rawMetrics.fare.farePerSeat : 60),
      totalTripCost: features.rawMetrics.fare.breakdown.operatingCost,
      etaMins: driver.etaMins || features.rawMetrics.pickupEtaMin,
      detourKm: features.rawMetrics.detourKm,
      pickupDistanceKm: Number((features.rawMetrics.originOffsetKm || 0).toFixed(1)),
      matchScore: scoring.score,
      subScores: scoring.subScores,
      formulaText: scoring.formulaText,
      explanation,
      isFeasible: true,
      verified: Boolean(driver.driverVerified ?? driver.verified ?? true),
      rawMetrics: features.rawMetrics
    });
  }

  // Deterministic Ranking based on policy
  if (filterPolicy === 'cheapest') {
    feasibleMatches.sort((a, b) => a.cost - b.cost || b.matchScore - a.matchScore);
  } else if (filterPolicy === 'fastest') {
    feasibleMatches.sort((a, b) => a.etaMins - b.etaMins || b.matchScore - a.matchScore);
  } else if (filterPolicy === 'closest') {
    feasibleMatches.sort((a, b) => a.detourKm - b.detourKm || b.matchScore - a.matchScore);
  } else {
    // Default 'best' match score descending, with deterministic tie-breaking: lowest detour, then highest rating
    feasibleMatches.sort((a, b) => {
      if (b.matchScore !== a.matchScore) {
        return b.matchScore - a.matchScore;
      }
      if (a.detourKm !== b.detourKm) {
        return a.detourKm - b.detourKm; // Lowest detour wins tie
      }
      return (b.rating || 0) - (a.rating || 0); // Highest rating wins tie
    });
  }

  const endTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const computationTimeMs = Number((endTime - startTime).toFixed(2));

  // Development-only diagnostic logging showing exact candidate evaluations and rejection reasons
  if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
    console.info('[RideMesh Matching Diagnostics]', {
      query: {
        from: passengerRequest?.from,
        to: passengerRequest?.to,
        timingMode: passengerRequest?.timingMode || 'schedule',
        time: passengerRequest?.departureTime || passengerRequest?.time,
        vehicleCategory: passengerRequest?.vehicleCategory || 'all',
        passengers: passengerRequest?.passengers || 1
      },
      evaluatedCount: driverOffers.length,
      feasibleCount: feasibleMatches.length,
      rejectedCount: rejectedCandidates.length,
      rejectedCandidates
    });
  }

  return {
    feasibleMatches,
    rejectedCandidates,
    totalEvaluated: driverOffers.length,
    computationTimeMs,
    algorithmVersion: 'RideMesh-MultiFactor-v2.4'
  };
}
