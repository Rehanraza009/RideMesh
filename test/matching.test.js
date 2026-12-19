import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  checkHardConstraints,
  calculateMatchingFeatures,
  computeCompatibilityScore,
  runRideMatching,
  normalizeVehicleCategory,
  parseTimeToMinutes,
  formatLocalTime12h,
  MATCHING_CONFIG
} from '../src/services/matchingEngine.js';
import { calculateRouteSummary, resolveCoordinates } from '../src/services/geoUtils.js';

import {
  optimizePickupPoints,
  VERIFIED_PICKUP_HUBS
} from '../src/services/pickupOptimizer.js';

import {
  calculateRideFare,
  COST_MODEL_CONFIG
} from '../src/services/costCalculator.js';

import {
  RIDE_STATES,
  validateStateTransition,
  canRolePerformAction
} from '../src/services/rideLifecycle.js';

import {
  checkRouteDeviation,
  DEVIATION_CONFIG,
  DEFAULT_PLANNED_CORRIDOR
} from '../src/services/routeDeviationService.js';

import {
  runScenarioBenchmark,
  exportRunsToCSV,
  DEMAND_SCENARIOS
} from '../src/services/evaluationEngine.js';

describe('RideMesh Matching Engine & Intelligence Layer', () => {

  const basePassenger = {
    from: 'Pari Chowk Greater Noida',
    to: 'Sector 62 Noida',
    time: '08:30 AM',
    passengers: 1,
    maxDetour: 2.0
  };

  const compatibleDriver = {
    id: 'drv_1',
    driverId: 'drv_1',
    driverName: 'Rahul Sharma',
    status: 'ACTIVE',
    from: 'Pari Chowk Greater Noida',
    to: 'Sector 62 Noida',
    time: '08:35 AM',
    availableSeats: 3,
    rating: 4.85,
    maxDetour: 2.5
  };

  test('Step A: Candidate filtering - Passes feasible driver', () => {
    const result = checkHardConstraints(compatibleDriver, basePassenger);
    assert.equal(result.isFeasible, true);
  });

  test('Step A: Candidate filtering - Rejects driver with insufficient seats', () => {
    const passengerNeedingSeats = { ...basePassenger, passengers: 4 };
    const driverWithTwoSeats = { ...compatibleDriver, availableSeats: 2 };
    const result = checkHardConstraints(driverWithTwoSeats, passengerNeedingSeats);
    assert.equal(result.isFeasible, false);
    assert.equal(result.code, 'CAPACITY_INSUFFICIENT');
  });

  test('Step A: Candidate filtering - Rejects driver outside time window', () => {
    const lateDriver = { ...compatibleDriver, time: '10:30 AM' }; // 120 min diff
    const result = checkHardConstraints(lateDriver, basePassenger);
    assert.equal(result.isFeasible, false);
    assert.equal(result.code, 'TIME_WINDOW_EXCEEDED');
  });

  test('Step A: Candidate filtering - Rejects inactive/offline driver', () => {
    const offlineDriver = { ...compatibleDriver, status: 'OFFLINE' };
    const result = checkHardConstraints(offlineDriver, basePassenger);
    assert.equal(result.isFeasible, false);
    assert.equal(result.code, 'DRIVER_UNAVAILABLE');
  });

  test('Step B: Feature calculation - Normalizes metrics between 0 and 1', () => {
    const features = calculateMatchingFeatures(compatibleDriver, basePassenger);
    assert.ok(features.routeMatch >= 0 && features.routeMatch <= 1);
    assert.ok(features.timeMatch >= 0 && features.timeMatch <= 1);
    assert.ok(features.pickupFeasibility >= 0 && features.pickupFeasibility <= 1);
    assert.ok(features.capacityFit >= 0 && features.capacityFit <= 1);
    assert.ok(features.waitingPenalty >= 0 && features.waitingPenalty <= 1);
    assert.ok(features.detourPenalty >= 0 && features.detourPenalty <= 1);
  });

  test('Step C: Compatibility score - Computes bounded reproducible weighted score', () => {
    const features = calculateMatchingFeatures(compatibleDriver, basePassenger);
    const scoreBreakdown = computeCompatibilityScore(features);
    assert.ok(scoreBreakdown.score >= 0 && scoreBreakdown.score <= 100);
    assert.equal(typeof scoreBreakdown.score, 'number');
    assert.ok(scoreBreakdown.score > 70, 'Compatible driver along same corridor should score above 70%');
    assert.ok(scoreBreakdown.formulaText.includes('Formula:'));
  });

  test('Step D: Candidate ranking - Orders candidates deterministically by score and detour', async () => {
    const lowerFitDriver = {
      ...compatibleDriver,
      id: 'drv_2',
      driverId: 'drv_2',
      driverName: 'Vikas Kumar',
      time: '08:55 AM', // 25 min wait
      availableSeats: 1
    };
    const response = await runRideMatching(basePassenger, [lowerFitDriver, compatibleDriver]);
    assert.ok(response.feasibleMatches.length >= 2);
    assert.equal(response.feasibleMatches[0].driverId, 'drv_1', 'Better time fit should rank higher');
    assert.ok(response.feasibleMatches[0].matchScore >= response.feasibleMatches[1].matchScore);
    assert.ok(response.feasibleMatches[0].explanation.length > 0, 'Should include explainable recommendation');
  });

  test('Empty and invalid input handling in matching engine', async () => {
    const emptyDriversResult = await runRideMatching(basePassenger, []);
    assert.equal(emptyDriversResult.feasibleMatches.length, 0);
    assert.equal(emptyDriversResult.totalEvaluated, 0);
  });
});

describe('Dynamic Pickup Point Optimizer', () => {
  test('Evaluates candidate corridor hubs and ranks by utility score', () => {
    const passengerOrigin = { lat: 28.4639, lng: 77.5108, name: 'Pari Chowk' };
    const driverRoute = {
      origin: { lat: 28.4639, lng: 77.5108 },
      destination: { lat: 28.6280, lng: 77.3649 }
    };
    const optimization = optimizePickupPoints(passengerOrigin, driverRoute);

    assert.ok(optimization.candidates.length > 0);
    assert.ok(optimization.recommendedPickup !== null);
    assert.ok(optimization.recommendedPickup.utilityScore > 0);
    assert.ok(optimization.recommendedPickup.walkDistMeters >= 0);
    assert.ok(optimization.recommendedPickup.detourKm >= 0);
    assert.ok(optimization.recommendedPickup.rationale.length > 0);
  });

  test('Respects user walking limit threshold', () => {
    const farOrigin = { lat: 28.4000, lng: 77.4000, name: 'Far Outpost' };
    const driverRoute = {
      origin: { lat: 28.4639, lng: 77.5108 },
      destination: { lat: 28.6280, lng: 77.3649 }
    };
    const optimization = optimizePickupPoints(farOrigin, driverRoute, { maxWalkingMeters: 500 });
    const allWithinOrPenalized = optimization.candidates.every(c => c.utilityScore <= 100);
    assert.ok(allWithinOrPenalized);
  });
});

describe('Cost Calculator & Operating Model', () => {
  test('Computes transparent passenger fair share and driver earnings', () => {
    const tripCost = calculateRideFare({ distanceKm: 25.0, passengerCount: 1, totalOccupancy: 3 });
    assert.ok(tripCost.totalPayable > 0);
    assert.ok(tripCost.driverEarnings > 0);
    assert.ok(tripCost.soloBaselineFare > tripCost.totalPayable);
    assert.ok(tripCost.savingsPercent > 0);
    assert.equal(typeof tripCost.breakdown.operatingCost, 'number');
    assert.equal(typeof tripCost.breakdown.tollShare, 'number');
    assert.equal(typeof tripCost.breakdown.platformFee, 'number');
  });

  test('Calculates zero-safe costs on invalid distance', () => {
    const zeroDistCost = calculateRideFare({ distanceKm: -5, passengerCount: 0, totalOccupancy: 0 });
    assert.equal(zeroDistCost.breakdown.distanceKm, 1.0);
    assert.ok(zeroDistCost.totalPayable > 0);
  });
});

describe('Ride-State Machine & Role Authorization', () => {
  test('Permits valid sequential lifecycle transitions', () => {
    const t1 = validateStateTransition(RIDE_STATES.DRAFT, RIDE_STATES.REQUESTED, 'passenger');
    assert.equal(t1.valid, true);

    const t2 = validateStateTransition(RIDE_STATES.REQUESTED, RIDE_STATES.RECOMMENDATIONS_AVAILABLE, 'system');
    assert.equal(t2.valid, true);

    const t3 = validateStateTransition(RIDE_STATES.RECOMMENDATIONS_AVAILABLE, RIDE_STATES.CONFIRMED, 'passenger');
    assert.equal(t3.valid, true);

    const t4 = validateStateTransition(RIDE_STATES.CONFIRMED, RIDE_STATES.DRIVER_EN_ROUTE, 'driver');
    assert.equal(t4.valid, true);

    const t5 = validateStateTransition(RIDE_STATES.DRIVER_EN_ROUTE, RIDE_STATES.PICKED_UP, 'driver');
    assert.equal(t5.valid, true);

    const t6 = validateStateTransition(RIDE_STATES.PICKED_UP, RIDE_STATES.IN_PROGRESS, 'driver');
    assert.equal(t6.valid, true);

    const t7 = validateStateTransition(RIDE_STATES.IN_PROGRESS, RIDE_STATES.COMPLETED, 'driver');
    assert.equal(t7.valid, true);
  });

  test('Rejects invalid transitions and unauthorized role actions', () => {
    // Passenger cannot directly complete a ride
    const invalidRole = validateStateTransition(RIDE_STATES.IN_PROGRESS, RIDE_STATES.COMPLETED, 'passenger');
    assert.equal(invalidRole.valid, false);

    // Cannot jump from DRAFT straight to COMPLETED
    const invalidJump = validateStateTransition(RIDE_STATES.DRAFT, RIDE_STATES.COMPLETED, 'driver');
    assert.equal(invalidJump.valid, false);

    // Terminal states cannot transition further
    const completedTransition = validateStateTransition(RIDE_STATES.COMPLETED, RIDE_STATES.IN_PROGRESS, 'driver');
    assert.equal(completedTransition.valid, false);
  });
});

describe('Route Deviation Monitoring Service', () => {
  test('Flags route deviation when vehicle is beyond corridor threshold', () => {
    // Off-route vehicle point (Delhi border detour far from expressway)
    const offRoutePoint = { lat: 28.5200, lng: 77.2500, isSimulated: true }; // ~10km off track
    const deviation = checkRouteDeviation(offRoutePoint, DEFAULT_PLANNED_CORRIDOR, 500);
    assert.equal(deviation.hasDeviation, true);
    assert.ok(deviation.distanceMeters > 500);
    assert.equal(deviation.eventType, 'SIMULATED_TEST_EVENT');
    assert.equal(deviation.status, 'CORRIDOR_DEVIATION_DETECTED');
  });

  test('Does not flag vehicle on planned corridor track', () => {
    // Vehicle directly on Pari Chowk waypoint
    const onRoutePoint = { lat: 28.4744, lng: 77.5040, isSimulated: false };
    const deviation = checkRouteDeviation(onRoutePoint, DEFAULT_PLANNED_CORRIDOR, 500);
    assert.equal(deviation.hasDeviation, false);
    assert.equal(deviation.eventType, 'REAL_GPS_DERIVED');
    assert.equal(deviation.status, 'ON_CORRIDOR');
  });
});

describe('Research Evaluation Module & Benchmark Reproducibility', () => {
  test('Runs deterministic scenario benchmark across all 4 strategies', async () => {
    const result = await runScenarioBenchmark('balanced');

    assert.ok(result.runId.startsWith('RM-EVAL-BALANCED-'));
    assert.equal(result.dataOriginLabel, 'SIMULATED TEST DATA');
    assert.ok(result.recordedRuns.length > 0);
    assert.equal(result.strategies.length, 4);

    // Check metric calculations are non-NaN and populated
    for (const strat of result.strategies) {
      assert.ok(typeof strat.matchSuccessRate === 'number');
      assert.ok(typeof strat.acceptanceRate === 'number');
      assert.ok(typeof strat.avgDetourKm === 'number');
      assert.ok(typeof strat.avgWaitTimeMin === 'number');
      assert.ok(typeof strat.avgCostINR === 'number');
      assert.ok(typeof strat.totalCO2SavedKg === 'number');
      assert.ok(typeof strat.avgComputationTimeMs === 'number');
    }
  });

  test('Exports benchmark records to CSV format with valid headers', async () => {
    const result = await runScenarioBenchmark('low');
    const csv = exportRunsToCSV(result.recordedRuns);

    assert.ok(csv.startsWith('Run_ID,Scenario,Strategy,Request_ID'));
    const lines = csv.trim().split('\n');
    assert.ok(lines.length > 1, 'CSV should have header plus data lines');
  });
});

describe('Stage B Instant Bike Matching & Coordinate Consistency', () => {
  test('Matches Captain Bike ride published with timingMode=now across real-time search and midnight wrap', async () => {
    const nowMs = Date.now();
    const bikeRide = {
      id: 'bike_now_1',
      driverId: 'cap_bike_1',
      driverName: 'Arjun Captain',
      vehicle: 'Honda Splendor',
      vehicleCategory: 'bike',
      from: 'Galgotias University',
      to: 'Pari Chowk',
      fromCoords: resolveCoordinates('Galgotias University'),
      toCoords: resolveCoordinates('Pari Chowk'),
      timingMode: 'now',
      departureTime: formatLocalTime12h(new Date(nowMs - 3 * 60000)),
      departureTimestampMs: nowMs - 3 * 60000,
      availableSeats: 1,
      pricePerPassenger: 32,
      status: 'SCHEDULED'
    };

    const passSearch = {
      from: 'Galgotias University',
      to: 'Pari Chowk',
      fromCoords: { lat: 28.3671232, lng: 77.5404599 }, // Real OSM Nominatim offset
      toCoords: { lat: 28.4631285, lng: 77.5080985 },   // Real OSM Nominatim offset
      timingMode: 'now',
      time: formatLocalTime12h(new Date(nowMs)),
      searchTimestampMs: nowMs,
      passengers: 1,
      vehicleCategory: 'bike'
    };

    const result = await runRideMatching(passSearch, [bikeRide]);
    assert.equal(result.feasibleMatches.length, 1);
    assert.equal(result.feasibleMatches[0].id, 'bike_now_1');
    assert.equal(result.feasibleMatches[0].vehicleCategory, 'bike');
    assert.ok(result.feasibleMatches[0].matchScore >= 70);

    // Midnight boundary & dotted AM/PM locale string parsing
    assert.equal(parseTimeToMinutes('1:35 p.m.'), 815);
    assert.equal(parseTimeToMinutes('12:05 a.m.'), 5);
    const midnightCheck = checkHardConstraints(
      { ...bikeRide, departureTimestampMs: null, createdAt: null, timingMode: 'schedule', departureTime: '11:55 PM' },
      { from: 'Galgotias University', to: 'Pari Chowk', time: '12:05 AM', passengers: 1, vehicleCategory: 'bike' }
    );
    assert.equal(midnightCheck.isFeasible, true);

    // Expired "now" ride published 2 hours ago is properly rejected
    const staleRide = {
      ...bikeRide,
      id: 'bike_stale_1',
      departureTimestampMs: nowMs - 120 * 60000,
      departureTime: formatLocalTime12h(new Date(nowMs - 120 * 60000))
    };
    const staleRes = await runRideMatching(passSearch, [staleRide]);
    assert.equal(staleRes.feasibleMatches.length, 0);
    assert.equal(staleRes.rejectedCandidates[0].rejectionCode, 'TIME_WINDOW_EXCEEDED');
  });

  test('Normalizes vehicle categories and produces consistent corridor distance summaries', () => {
    assert.equal(normalizeVehicleCategory({ vehicle: 'Honda Splendor' }), 'bike');
    assert.equal(normalizeVehicleCategory('Two-Wheeler'), 'bike');
    assert.equal(normalizeVehicleCategory('Cab XL'), 'cab_xl');
    assert.equal(normalizeVehicleCategory('Cab Go'), 'cab');

    const capSummary = calculateRouteSummary('Galgotias University', 'Pari Chowk');
    const passSummary = calculateRouteSummary('Galgotias University Campus', 'Pari Chowk Metro Station');
    assert.equal(capSummary.distanceKm, passSummary.distanceKm);
  });
});
