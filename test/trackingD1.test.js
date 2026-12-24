// ==============================================================================
// STAGE D1 REGRESSION TEST SUITE: REAL-TIME GPS TRACKING, THROTTLING & SECURITY
// ==============================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_TRACKING_POLICY,
  TRACKING_FRESHNESS,
  buildRideTrackingPayload,
  computeMovementBearingDegrees,
  computeTrackingProgressMetrics,
  deriveTrackingFreshnessState,
  distanceBetweenCoordsMeters,
  evaluatePublishDecision,
  formatTrackingDistance,
  isEligibleCaptainTrackingStatus,
  isEligiblePassengerTrackingStatus,
  isValidCoordinatePair,
  lerpCoordinate,
  projectFirestoreTrackingQuota,
  resolveDriverTrackingView,
  shouldRefreshCachedRoute,
  summarizeCaptainCompletedBookings,
  validateGpsSample
} from '../src/services/trackingRules.js';
import {
  getMarkerPixelSizeForZoom,
  getVehicleTopViewSvg,
  normalizeMarkerVehicleType
} from '../src/components/common/VehicleMarkerIcons.js';
import {
  getActiveGpsWatcherCount,
  startForegroundGpsWatch,
  stopAllForegroundGpsWatches,
  stopForegroundGpsWatch
} from '../src/services/locationService.js';
import { createTrackingCoordinator } from '../src/services/trackingCoordinator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

test('Stage D1 Validation: rejects invalid coords, unreliable accuracy, out-of-order & teleport jumps', () => {
  assert.equal(isValidCoordinatePair(28.5616, 77.2802), true);
  assert.equal(isValidCoordinatePair(0, 0), false);
  assert.equal(isValidCoordinatePair(95, 77.28), false);
  assert.equal(isValidCoordinatePair(28.5, -185), false);
  assert.equal(isValidCoordinatePair(NaN, 77.2), false);

  assert.equal(
    validateGpsSample({ latitude: 91, longitude: 77.2, accuracy: 10, capturedAt: 1000 }).reason,
    'INVALID_COORDINATES'
  );
  assert.equal(
    validateGpsSample({ latitude: 28.56, longitude: 77.28, accuracy: -5, capturedAt: 1000 }).reason,
    'INVALID_ACCURACY'
  );
  assert.equal(
    validateGpsSample({ latitude: 28.56, longitude: 77.28, accuracy: 2500, capturedAt: 1000 }).reason,
    'UNRELIABLE_ACCURACY'
  );

  const validFirst = validateGpsSample({
    latitude: 28.5616,
    longitude: 77.2802,
    accuracy: 12,
    heading: 90,
    speed: 8.5,
    capturedAt: 1_700_000_020_000
  });
  assert.equal(validFirst.valid, true);
  assert.equal(validFirst.normalized.isLowAccuracy, false);

  // Out-of-order sample rejected
  const outOfOrder = validateGpsSample(
    { latitude: 28.562, longitude: 77.281, accuracy: 10, capturedAt: 1_700_000_010_000 },
    validFirst.normalized
  );
  assert.equal(outOfOrder.valid, false);
  assert.equal(outOfOrder.reason, 'OUT_OF_ORDER');

  // Impossible >10km jump within 2s rejected
  const jump = validateGpsSample(
    { latitude: 28.8, longitude: 77.5, accuracy: 15, capturedAt: 1_700_000_021_000 },
    validFirst.normalized
  );
  assert.equal(jump.valid, false);
  assert.equal(jump.reason, 'IMPLAUSIBLE_JUMP');

  // Low accuracy (>80m) accepted for approximate awareness with flag set
  const approx = validateGpsSample(
    { latitude: 28.562, longitude: 77.2805, accuracy: 180, capturedAt: 1_700_000_040_000 },
    validFirst.normalized
  );
  assert.equal(approx.valid, true);
  assert.equal(approx.normalized.isLowAccuracy, true);
});

test('Stage D1 Distance, Throttling & Heartbeat: enforces 10s min, 15s/20m moving & 60s heartbeat', () => {
  const origin = { latitude: 28.5616, longitude: 77.2802, capturedAt: 1_000_000 };
  const moved35m = { latitude: 28.56192, longitude: 77.2802, capturedAt: 1_016_000 };
  const moved3m = { latitude: 28.56162, longitude: 77.2802, capturedAt: 1_020_000 };

  const dist = distanceBetweenCoordsMeters(origin, moved35m);
  assert.ok(dist >= 30 && dist <= 45, `Expected ~35m, got ${dist}m`);

  // Initial fix always publishes
  const d0 = evaluatePublishDecision(origin, null, origin.capturedAt, DEFAULT_TRACKING_POLICY);
  assert.equal(d0.shouldPublish, true);
  assert.equal(d0.reason, 'INITIAL_FIX');

  const lastPublished = { ...origin, publishedAtMs: 1_000_000 };

  // Hard 10s min blocks rapid writes even after large movement
  const dFast = evaluatePublishDecision(
    { ...moved35m, capturedAt: 1_007_000 },
    lastPublished,
    1_007_000,
    DEFAULT_TRACKING_POLICY
  );
  assert.equal(dFast.shouldPublish, false);
  assert.equal(dFast.reason, 'HARD_MIN_INTERVAL');

  // Meaningful >=20m movement after >=15s publishes MOVING_UPDATE
  const dMove = evaluatePublishDecision(moved35m, lastPublished, 1_016_000, DEFAULT_TRACKING_POLICY);
  assert.equal(dMove.shouldPublish, true);
  assert.equal(dMove.reason, 'MOVING_UPDATE');

  // Small drift (<20m) before 60s is throttled
  const dStill = evaluatePublishDecision(moved3m, lastPublished, 1_020_000, DEFAULT_TRACKING_POLICY);
  assert.equal(dStill.shouldPublish, false);
  assert.equal(dStill.reason, 'THROTTLED');

  // Stationary heartbeat after 60s publishes
  const dHeartbeat = evaluatePublishDecision(
    { ...moved3m, capturedAt: 1_061_000 },
    lastPublished,
    1_061_000,
    DEFAULT_TRACKING_POLICY
  );
  assert.equal(dHeartbeat.shouldPublish, true);
  assert.equal(dHeartbeat.reason, 'STATIONARY_HEARTBEAT');
});

test('Stage D1 Freshness, Stale Detection & Honest ETA: never displays stale coordinates as LIVE', async () => {
  const now = 2_000_000;
  const freshDoc = {
    rideId: 'r1',
    captainId: 'cap1',
    latitude: 28.5616,
    longitude: 77.2802,
    accuracy: 15,
    trackingActive: true,
    capturedAt: now - 12_000,
    updatedAt: now - 12_000
  };
  assert.equal(
    deriveTrackingFreshnessState({ trackingDoc: freshDoc, rideStatus: 'ARRIVING', nowMs: now }).state,
    TRACKING_FRESHNESS.LIVE
  );

  // 58s stationary heartbeat (<75s delayed threshold) remains LIVE
  assert.equal(
    deriveTrackingFreshnessState({
      trackingDoc: { ...freshDoc, updatedAt: now - 58_000 },
      rideStatus: 'ARRIVING',
      nowMs: now
    }).state,
    TRACKING_FRESHNESS.LIVE
  );

  // >75s delayed
  assert.equal(
    deriveTrackingFreshnessState({
      trackingDoc: { ...freshDoc, updatedAt: now - 85_000 },
      rideStatus: 'ARRIVING',
      nowMs: now
    }).state,
    TRACKING_FRESHNESS.DELAYED
  );

  // >150s stale
  const staleRes = deriveTrackingFreshnessState({
    trackingDoc: { ...freshDoc, updatedAt: now - 160_000 },
    rideStatus: 'IN_PROGRESS',
    nowMs: now
  });
  assert.equal(staleRes.state, TRACKING_FRESHNESS.STALE);
  assert.equal(staleRes.isLive, false);

  // Offline, Completed, Cached snapshot, Pending writes & Future-timestamp checks
  assert.equal(
    deriveTrackingFreshnessState({ trackingDoc: freshDoc, rideStatus: 'ARRIVING', isNetworkOnline: false, nowMs: now }).state,
    TRACKING_FRESHNESS.OFFLINE
  );
  assert.equal(
    deriveTrackingFreshnessState({ trackingDoc: freshDoc, rideStatus: 'COMPLETED', nowMs: now }).state,
    TRACKING_FRESHNESS.UNAVAILABLE
  );
  assert.equal(
    deriveTrackingFreshnessState({
      trackingDoc: { ...freshDoc, __fromCache: true },
      rideStatus: 'ARRIVING',
      nowMs: now
    }).isLive,
    false
  );
  assert.equal(
    deriveTrackingFreshnessState({
      trackingDoc: { ...freshDoc, __hasPendingWrites: true },
      rideStatus: 'ARRIVING',
      nowMs: now
    }).isLive,
    false
  );
  assert.equal(
    deriveTrackingFreshnessState({
      trackingDoc: { ...freshDoc, updatedAt: now + 300_000 },
      rideStatus: 'ARRIVING',
      nowMs: now
    }).isLive,
    false
  );

  // Excessive future capturedAt (>60s) rejected at sample validation
  assert.equal(
    validateGpsSample(
      { latitude: 28.5616, longitude: 77.2802, accuracy: 12, capturedAt: now + 120_000 },
      null,
      DEFAULT_TRACKING_POLICY,
      now
    ).reason,
    'FUTURE_TIMESTAMP'
  );

  // Straight-line Haversine explicitly flagged approximate when OSRM unavailable
  const coordinator = createTrackingCoordinator();
  let osrmCalls = 0;
  const fallbackMetrics = await coordinator.resolveThrottledTrackingEta({
    cacheKey: 'd1_offline_eta',
    captainCoords: { lat: 28.5616, lng: 77.2802 },
    pickupCoords: { lat: 28.5644, lng: 77.3344 },
    destinationCoords: { lat: 28.628, lng: 77.3649 },
    rideStatus: 'ARRIVING',
    fetchImpl: async () => {
      osrmCalls += 1;
      throw new Error('Network unavailable');
    },
    nowMs: now
  });
  assert.equal(fallbackMetrics.isApproximateStraightLine, true);
  assert.equal(fallbackMetrics.distanceSource, 'haversine_approx');
  assert.match(fallbackMetrics.distanceLabel, /approx\. straight-line/i);
  assert.match(fallbackMetrics.etaLabel, /est\./i);

  // 10 rapid GPS updates trigger only 1 OSRM call (throttled by cooldown & min move)
  const trackingEtaCoords = { lat: 28.5616, lng: 77.2802 };
  let routeCalls = 0;
  for (let i = 0; i < 10; i += 1) {
    await coordinator.resolveThrottledTrackingEta({
      cacheKey: 'd1_osrm_throttle',
      captainCoords: { lat: trackingEtaCoords.lat + i * 0.0005, lng: trackingEtaCoords.lng },
      pickupCoords: { lat: 28.5644, lng: 77.3344 },
      destinationCoords: { lat: 28.628, lng: 77.3649 },
      rideStatus: 'ARRIVING',
      fetchImpl: async () => {
        routeCalls += 1;
        return {
          ok: true,
          async json() {
            return { routes: [{ distance: 6200, duration: 720 }] };
          }
        };
      },
      nowMs: now + i * 4000
    });
  }
  assert.equal(routeCalls, 1);

  // Non-OK HTTP/429 falls back cleanly and backs off for routeErrorBackoffMs (120s)
  assert.equal(
    shouldRefreshCachedRoute({
      origin: { lat: 28.565, lng: 77.285 },
      destination: { lat: 28.5644, lng: 77.3344 },
      cacheEntry: {
        origin: { lat: 28.5616, lng: 77.2802 },
        destination: { lat: 28.5644, lng: 77.3344 },
        distanceSource: 'haversine_approx',
        fetchedAtMs: now - 60_000
      },
      nowMs: now
    }),
    false
  );
});

test('Stage D1 Duplicate Watchers, Offline Recovery & Cleanup: zero unbounded trail queue', async () => {
  stopAllForegroundGpsWatches();
  const coordinator = createTrackingCoordinator();
  coordinator.clearAllTrackingCaches();

  const clearedIds = [];
  let nextWatchId = 1;
  const mockGeo = {
    watchPosition(_cb, _err) {
      return nextWatchId++;
    },
    clearWatch(id) {
      clearedIds.push(id);
    }
  };

  // Starting twice on same watcherKey replaces previous watcher instead of duplicating
  startForegroundGpsWatch({ watcherKey: 'captain_active_ride', geolocationImpl: mockGeo, onPosition: () => {} });
  startForegroundGpsWatch({ watcherKey: 'captain_active_ride', geolocationImpl: mockGeo, onPosition: () => {} });
  assert.equal(getActiveGpsWatcherCount(), 1);
  assert.deepEqual(clearedIds, [1]);

  stopForegroundGpsWatch('captain_active_ride');
  assert.equal(getActiveGpsWatcherCount(), 0);
  assert.deepEqual(clearedIds, [1, 2]);

  // Offline latest-only coalescing & cleanup
  const writes = [];
  const removals = [];
  const storeImpl = {
    async write(id, payload) {
      writes.push({ id, payload });
    },
    async remove(id) {
      removals.push(id);
    }
  };

  await coordinator.processAndPublishCaptainSample({
    rideId: 'ride_d1_1',
    captainId: 'cap_1',
    rideStatus: 'CONFIRMED',
    sample: { latitude: 28.561, longitude: 77.28, accuracy: 10, capturedAt: 1_000_000 },
    storeImpl,
    isOnline: false
  });
  await coordinator.processAndPublishCaptainSample({
    rideId: 'ride_d1_1',
    captainId: 'cap_1',
    rideStatus: 'CONFIRMED',
    sample: { latitude: 28.565, longitude: 77.284, accuracy: 12, capturedAt: 1_020_000 },
    storeImpl,
    isOnline: false
  });

  // Still 0 writes while offline, and only 1 latest pending fix buffered
  assert.equal(writes.length, 0);
  const snapOffline = coordinator.getTrackingInternalSnapshot('ride_d1_1');
  assert.equal(snapOffline.pendingLatest.sample.latitude, 28.565);

  // When online returns, flushes ONLY the single latest fix
  const flushed = await coordinator.flushPendingCaptainLocation({
    rideId: 'ride_d1_1',
    rideStatus: 'ARRIVING',
    storeImpl,
    isOnline: true,
    nowMs: 1_025_000
  });
  assert.equal(flushed.flushed, true);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].payload.latitude, 28.565);
  assert.equal('passengerId' in writes[0].payload, false);

  // Completing/stopping ride cleans up doc and internal state
  const cleaned = await coordinator.stopAndCleanupRideTracking('ride_d1_1', { storeImpl });
  assert.equal(cleaned.cleaned, true);
  assert.deepEqual(removals, ['ride_d1_1']);
  assert.equal(coordinator.getTrackingInternalSnapshot('ride_d1_1').lastAccepted, null);

  // Stationary heartbeat publishes at >=60s even when native watcher emitted zero new events,
  // and concurrent async writes cancelled by ride termination do NOT repopulate pending buffers.
  const hbBaseNow = 5_000_000;
  await coordinator.processAndPublishCaptainSample({
    rideId: 'ride_hb_1',
    captainId: 'cap_hb',
    rideStatus: 'ARRIVING',
    sample: { latitude: 28.5616, longitude: 77.2802, accuracy: 10, capturedAt: hbBaseNow },
    storeImpl,
    nowMs: hbBaseNow
  });
  const earlyHb = await coordinator.triggerStationaryHeartbeat({
    rideId: 'ride_hb_1',
    captainId: 'cap_hb',
    rideStatus: 'ARRIVING',
    nowMs: hbBaseNow + 25_000,
    storeImpl
  });
  assert.equal(earlyHb.published, false);
  const dueHb = await coordinator.triggerStationaryHeartbeat({
    rideId: 'ride_hb_1',
    captainId: 'cap_hb',
    rideStatus: 'ARRIVING',
    nowMs: hbBaseNow + 62_000,
    storeImpl
  });
  assert.equal(dueHb.published, true);
  assert.equal(dueHb.reason, 'STATIONARY_HEARTBEAT');

  // Simultaneous rides publish strictly to their own rideId & async abort never poisons pendingLatest
  let rejectSlowWrite;
  const slowStore = {
    write() {
      return new Promise((_, reject) => {
        rejectSlowWrite = reject;
      });
    },
    async remove() {}
  };
  const slowPromise = coordinator.processAndPublishCaptainSample({
    rideId: 'ride_race_1',
    captainId: 'cap_race',
    rideStatus: 'IN_PROGRESS',
    sample: { latitude: 28.562, longitude: 77.281, accuracy: 10, capturedAt: hbBaseNow + 70_000 },
    storeImpl: slowStore,
    nowMs: hbBaseNow + 70_000
  });
  await new Promise((r) => setTimeout(r, 5));
  await coordinator.stopAndCleanupRideTracking('ride_race_1', { storeImpl: slowStore });
  rejectSlowWrite(new Error('network lost after ride ended'));
  const raceResult = await slowPromise;
  assert.equal(raceResult.published, false);
  assert.equal(raceResult.reason, 'SESSION_INVALIDATED');
  assert.equal(coordinator.getTrackingInternalSnapshot('ride_race_1').pendingLatest, null);
});

test('Stage D1 Authorization, Payload Isolation, Map Zoom Stability, Android Perms & Quota', () => {
  // Payload excludes PII, trail arrays, and payment fields
  const docPayload = buildRideTrackingPayload({
    rideId: 'ride_shared_1',
    captainId: 'cap_shared',
    sample: { latitude: 28.5616, longitude: 77.2802, accuracy: 14, heading: 120, speed: 9.2, capturedAt: 1_700_000_000_000 }
  });
  assert.deepEqual(Object.keys(docPayload).sort(), [
    'accuracy',
    'captainId',
    'capturedAt',
    'heading',
    'latitude',
    'longitude',
    'rideId',
    'speed',
    'trackingActive'
  ]);

  assert.equal(isEligibleCaptainTrackingStatus('SCHEDULED'), false);
  assert.equal(isEligibleCaptainTrackingStatus('CONFIRMED'), true);
  assert.equal(isEligibleCaptainTrackingStatus('IN_PROGRESS'), true);
  assert.equal(isEligibleCaptainTrackingStatus('COMPLETED'), false);
  assert.equal(isEligiblePassengerTrackingStatus('PENDING'), false);
  assert.equal(isEligiblePassengerTrackingStatus('ACCEPTED'), true);
  assert.equal(isEligiblePassengerTrackingStatus('CANCELLED'), false);

  // Firestore rules strictly guard rideTracking/{rideId}
  const rulesSrc = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  assert.equal(rulesSrc.includes('match /rideTracking/{rideId}'), true);
  assert.equal(rulesSrc.includes('allow list: if false;'), true);
  assert.equal(rulesSrc.includes('isEligiblePassengerForTracking(rideId)'), true);
  assert.equal(rulesSrc.includes('data.updatedAt == request.time'), true);

  // Logout & account switching cleanly reset watchers & caches; priority picks IN_PROGRESS over SCHEDULED
  const ctxSrc = fs.readFileSync(path.join(rootDir, 'src/context/RideMeshContext.jsx'), 'utf8');
  assert.equal(ctxSrc.includes('stopAllForegroundGpsWatches();'), true);
  assert.equal(ctxSrc.includes('clearAllTrackingCaches();'), true);
  assert.equal(ctxSrc.includes('IN_PROGRESS: 5'), true);

  // UseRideTracking pauses watcher on appPaused and triggers stationary heartbeat
  const hookSrc = fs.readFileSync(path.join(rootDir, 'src/hooks/useRideTracking.js'), 'utf8');
  assert.equal(hookSrc.includes('if (appPaused)'), true);
  assert.equal(hookSrc.includes('triggerStationaryHeartbeat'), true);

  // Map updates live Captain pin smoothly via setLatLng/panTo without fake carProgress pin
  const mapSrc = fs.readFileSync(path.join(rootDir, 'src/components/common/GoogleMapView.jsx'), 'utf8');
  assert.equal(mapSrc.includes('captainMarkerRef.current.setLatLng'), true);
  assert.equal(mapSrc.includes('map.panTo([lat, lng], { animate: true })'), true);
  assert.equal(mapSrc.includes('Math.floor(ratio * (polyCoords.length - 1))'), false);

  // Android manifest & MainActivity never request background location
  const manifestSrc = fs.readFileSync(path.join(rootDir, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  const mainKt = fs.readFileSync(path.join(rootDir, 'android/app/src/main/java/com/ridemesh/app/MainActivity.kt'), 'utf8');
  assert.equal(manifestSrc.includes('ACCESS_BACKGROUND_LOCATION'), false);
  assert.equal(mainKt.includes('ACCESS_BACKGROUND_LOCATION'), false);
  assert.equal(mainKt.includes('name = "DeviceLocation"'), true);

  // Existing payment regression untouched
  const screen30 = fs.readFileSync(path.join(rootDir, 'src/components/screens/Screen30_Payment.jsx'), 'utf8');
  assert.equal(screen30.includes('actionLockRef'), true);

  // Quota math sanity for 10, 50, 100 daily rides within Spark 20k write / 20k delete / 50k read limits
  const q100 = projectFirestoreTrackingQuota({ dailyRides: 100 });
  assert.ok(q100.ruleEvalReadsPerRide > 0);
  assert.ok(q100.totalDailyTrackingDeletes === 100);
  assert.ok(q100.totalCombinedDailyWrites > q100.totalDailyTrackingWrites);
  assert.ok(q100.totalCombinedDailyWrites < q100.sparkFreeDailyWriteLimit);
  assert.ok(q100.totalDailyTrackingDeletes < q100.sparkFreeDailyDeleteLimit);
  assert.ok(q100.totalCombinedDailyReads < q100.sparkFreeDailyReadLimit);
});

test('Stage D1 Route Correction, Vehicle Markers, Smoothing, Approach ETA & Completed Summary', async () => {
  // 1. Single Passenger booking overrides Captain corridor during active AND completed states
  const corridorRide = {
    id: 'ride_alpha_bot',
    from: 'Botanical Garden',
    to: 'Galgotias University',
    fromCoords: { lat: 28.5644, lng: 77.3344 },
    toCoords: { lat: 28.3669, lng: 77.5413 }
  };
  const singleAccepted = {
    id: 'req_1',
    rideId: 'ride_alpha_bot',
    passengerName: 'Aarav Verma',
    pickupPoint: 'Alpha 2',
    destination: 'Botanical Garden',
    pickupCoords: { lat: 28.4744, lng: 77.503 },
    toCoords: { lat: 28.5644, lng: 77.3344 },
    status: 'IN_PROGRESS',
    estimatedCost: 65,
    seatsRequested: 1
  };
  const activeView = resolveDriverTrackingView({
    rideId: 'ride_alpha_bot',
    rideDoc: corridorRide,
    driverRequests: [singleAccepted],
    isRideCompleted: false
  });
  assert.equal(activeView.fromLabel, 'Alpha 2');
  assert.equal(activeView.toLabel, 'Botanical Garden');
  assert.equal(activeView.displayedPassengers.length, 1);
  assert.equal(activeView.hasValidCoords, true);

  const completedBooking = { ...singleAccepted, status: 'COMPLETED' };
  const completedView = resolveDriverTrackingView({
    rideId: 'ride_alpha_bot',
    rideDoc: { ...corridorRide, status: 'COMPLETED' },
    driverRequests: [completedBooking],
    isRideCompleted: true
  });
  assert.equal(completedView.fromLabel, 'Alpha 2');
  assert.equal(completedView.toLabel, 'Botanical Garden');
  assert.equal(completedView.completedBookings.length, 1);
  assert.equal(completedView.displayedPassengers.length, 1);

  // 2. Shared multi-passenger ride switcher focuses selected booking cleanly
  const secondBooking = {
    id: 'req_2',
    rideId: 'ride_alpha_bot',
    passengerName: 'Neha Sharma',
    pickupPoint: 'Pari Chowk',
    destination: 'Noida Sector 18',
    pickupCoords: { lat: 28.467, lng: 77.513 },
    toCoords: { lat: 28.57, lng: 77.326 },
    status: 'ACCEPTED',
    estimatedCost: 85,
    seatsRequested: 1
  };
  const sharedView = resolveDriverTrackingView({
    rideId: 'ride_alpha_bot',
    rideDoc: corridorRide,
    driverRequests: [singleAccepted, secondBooking],
    selectedBookingId: 'req_2',
    isRideCompleted: false
  });
  assert.equal(sharedView.isMultiPassenger, true);
  assert.equal(sharedView.fromLabel, 'Pari Chowk');
  assert.equal(sharedView.toLabel, 'Noida Sector 18');
  assert.equal(sharedView.corridorFrom, 'Botanical Garden');
  assert.equal(sharedView.corridorTo, 'Galgotias University');

  // Missing coordinates produce honest hasValidCoords: false without fake fallbacks
  const missingCoordView = resolveDriverTrackingView({
    rideId: 'ride_no_coords',
    rideDoc: { id: 'ride_no_coords', from: 'Alpha 2', to: 'Pari Chowk' },
    driverRequests: [],
    isRideCompleted: false
  });
  assert.equal(missingCoordView.hasValidCoords, false);

  // 3. Completed Trip Fare Summary uses integer paise & separates received vs pending
  const summary = summarizeCaptainCompletedBookings({
    bookings: [
      { id: 'b1', status: 'COMPLETED', estimatedCost: 50 },
      { id: 'b2', status: 'COMPLETED', estimatedCost: 75 }
    ],
    paymentDocs: [
      { bookingId: 'b1', paymentStatus: 'PAID', amountInPaise: 5000 },
      { bookingId: 'b2', paymentStatus: 'AWAITING_CONFIRMATION', amountInPaise: 7500 }
    ]
  });
  assert.equal(summary.completedCount, 2);
  assert.equal(summary.totalFarePaise, 12500);
  assert.equal(summary.receivedPaise, 5000);
  assert.equal(summary.pendingPaise, 7500);

  // 4. Vehicle-specific locally bundled top-view SVG icons & zoom scaling
  assert.equal(normalizeMarkerVehicleType('Bike', ''), 'bike');
  assert.equal(normalizeMarkerVehicleType('Auto', ''), 'auto');
  assert.equal(normalizeMarkerVehicleType('Cab Go', ''), 'cab_go');
  assert.equal(normalizeMarkerVehicleType('Cab XL', ''), 'cab_xl');
  assert.equal(normalizeMarkerVehicleType('', 'Innova Crysta'), 'cab_xl');
  assert.equal(normalizeMarkerVehicleType('', ''), 'neutral');

  for (const kind of ['bike', 'auto', 'cab_go', 'cab_xl', 'neutral']) {
    const svg = getVehicleTopViewSvg(kind, true);
    assert.equal(svg.includes('<svg'), true);
    assert.equal(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(svg), false);
    assert.equal(svg.includes('<img'), false);
  }
  assert.ok(getMarkerPixelSizeForZoom(12) < getMarkerPixelSizeForZoom(16));
  assert.ok(getMarkerPixelSizeForZoom(16) <= getMarkerPixelSizeForZoom(18));

  // 5. Smooth GPS interpolation & stationary bearing deadband (<5m preserves prior heading)
  const mid = lerpCoordinate({ lat: 28.5, lng: 77.3 }, { lat: 28.6, lng: 77.4 }, 0.5);
  assert.ok(Math.abs(mid.lat - 28.55) < 1e-6);
  assert.ok(Math.abs(mid.lng - 77.35) < 1e-6);
  assert.equal(computeMovementBearingDegrees({ lat: 28.5, lng: 77.3 }, { lat: 28.50001, lng: 77.30001 }, 135), 135);
  const eastBearing = computeMovementBearingDegrees({ lat: 28.5, lng: 77.3 }, { lat: 28.5, lng: 77.302 });
  assert.ok(eastBearing >= 85 && eastBearing <= 95);

  // 6. Dynamic distance formatting (<1km in m, >=1km in km), nearby indicator & targetKind switch
  assert.equal(formatTrackingDistance(0.65), '650 m');
  assert.equal(formatTrackingDistance(2.42), '2.4 km');

  const nearbyPickupMetrics = computeTrackingProgressMetrics({
    captainCoords: { lat: 28.5644, lng: 77.3344 },
    pickupCoords: { lat: 28.5659, lng: 77.3344 }, // ~167 m north
    destinationCoords: { lat: 28.628, lng: 77.3649 },
    rideStatus: 'ARRIVING'
  });
  assert.equal(nearbyPickupMetrics.targetKind, 'pickup');
  assert.equal(nearbyPickupMetrics.isNearbyPickup, true);
  assert.match(nearbyPickupMetrics.formattedShortDistance, /\bm\b/);
  assert.match(nearbyPickupMetrics.etaSummaryText, /Arriving in approximately/);

  const inProgressMetrics = computeTrackingProgressMetrics({
    captainCoords: { lat: 28.5644, lng: 77.3344 },
    pickupCoords: { lat: 28.5659, lng: 77.3344 },
    destinationCoords: { lat: 28.628, lng: 77.3649 },
    rideStatus: 'IN_PROGRESS'
  });
  assert.equal(inProgressMetrics.targetKind, 'destination');
  assert.match(inProgressMetrics.formattedShortDistance, /\bkm\b/);

  // Coordinator requests simplified OSRM geometry & caches approachCoords
  const coord = createTrackingCoordinator();
  let capturedUrl = '';
  const routeRes = await coord.resolveThrottledTrackingEta({
    cacheKey: 'd1_part1_osrm',
    captainCoords: { lat: 28.5616, lng: 77.2802 },
    pickupCoords: { lat: 28.5644, lng: 77.3344 },
    destinationCoords: { lat: 28.628, lng: 77.3649 },
    rideStatus: 'ARRIVING',
    fetchImpl: async (url) => {
      capturedUrl = url;
      return {
        ok: true,
        async json() {
          return {
            routes: [
              {
                distance: 5400,
                duration: 600,
                geometry: {
                  type: 'LineString',
                  coordinates: [
                    [77.2802, 28.5616],
                    [77.31, 28.563],
                    [77.3344, 28.5644]
                  ]
                }
              }
            ]
          };
        }
      };
    }
  });
  assert.equal(capturedUrl.includes('overview=simplified'), true);
  assert.equal(Array.isArray(routeRes.approachCoords), true);
  assert.equal(routeRes.approachCoords.length, 3);

  // 7. Source invariants: GoogleMapView & Screen15 preserve smoothness, completed state & zoom stability
  const mapSrc = fs.readFileSync(path.join(rootDir, 'src/components/common/GoogleMapView.jsx'), 'utf8');
  assert.equal(mapSrc.includes('requestAnimationFrame'), true);
  assert.equal(mapSrc.includes('approachPolylineRef'), true);
  assert.equal(mapSrc.includes('userInteractedRef'), true);

  const screen15Src = fs.readFileSync(path.join(rootDir, 'src/components/screens/Screen15_ActiveRideTracking.jsx'), 'utf8');
  assert.equal(screen15Src.includes('!isDriverRideCompleted'), true);
  assert.equal(screen15Src.includes('Your Captain has arrived'), true);
  assert.equal(screen15Src.includes('resolveDriverTrackingView'), true);
});
