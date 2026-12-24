// ==============================================================================
// STAGE D1: PURE REAL-TIME GPS TRACKING RULES, VALIDATION & QUOTA ENGINE
// Zero Firebase config imports so Node tests & client services share one source.
// ==============================================================================
import { haversineDistanceKm, estimateDrivingMinutes } from './geoUtils.js';

export const TRACKING_FRESHNESS = {
  LIVE: 'LIVE',
  DELAYED: 'DELAYED',
  STALE: 'STALE',
  WAITING: 'WAITING',
  OFFLINE: 'OFFLINE',
  UNAVAILABLE: 'UNAVAILABLE'
};

export const ELIGIBLE_CAPTAIN_TRACKING_STATUSES = [
  'CONFIRMED',
  'ARRIVING',
  'ARRIVED',
  'IN_PROGRESS'
];

export const ELIGIBLE_PASSENGER_TRACKING_STATUSES = [
  'ACCEPTED',
  'ARRIVING',
  'ARRIVED',
  'IN_PROGRESS'
];

export const DEFAULT_TRACKING_POLICY = {
  movingPublishIntervalMs: 15000,
  minMovementMeters: 20,
  stationaryHeartbeatMs: 60000,
  hardMinIntervalMs: 10000,
  maxAcceptableAccuracyMeters: 1000,
  lowAccuracyThresholdMeters: 80,
  maxFutureSkewMs: 60000,
  staleDelayedMs: 75000,
  staleOfflineMs: 150000,
  routeRefreshCooldownMs: 45000,
  routeErrorBackoffMs: 120000,
  routeRefreshMinMoveMeters: 150
};

export function isEligibleCaptainTrackingStatus(status) {
  const upper = String(status || '').trim().toUpperCase();
  return ELIGIBLE_CAPTAIN_TRACKING_STATUSES.includes(upper);
}

export function isEligiblePassengerTrackingStatus(status) {
  const upper = String(status || '').trim().toUpperCase();
  return ELIGIBLE_PASSENGER_TRACKING_STATUSES.includes(upper);
}

export function isValidCoordinatePair(lat, lng) {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  // Reject uninitialized Null Island (0, 0) readings
  if (lat === 0 && lng === 0) return false;
  return true;
}

export function extractCoordsFromSample(sample) {
  if (!sample || typeof sample !== 'object') return null;
  const rawLat = sample.latitude ?? sample.lat;
  const rawLng = sample.longitude ?? sample.lng;
  const lat = typeof rawLat === 'number' ? rawLat : Number(rawLat);
  const lng = typeof rawLng === 'number' ? rawLng : Number(rawLng);
  if (!isValidCoordinatePair(lat, lng)) return null;
  return { lat, lng };
}

export function distanceBetweenCoordsMeters(p1, p2) {
  const c1 = extractCoordsFromSample(p1);
  const c2 = extractCoordsFromSample(p2);
  if (!c1 || !c2) return Infinity;
  return Math.round(haversineDistanceKm(c1, c2) * 1000);
}

export function normalizeAccuracyMeters(accuracy) {
  if (accuracy === null || accuracy === undefined || accuracy === '') return null;
  const num = Number(accuracy);
  if (!Number.isFinite(num) || num < 0) return NaN;
  return Math.round(num);
}

export function normalizeHeadingDegrees(heading) {
  if (heading === null || heading === undefined || heading === '') return null;
  const num = Number(heading);
  if (!Number.isFinite(num) || num < 0 || num > 360) return null;
  return Number(num.toFixed(1));
}

export function normalizeSpeedMps(speed) {
  if (speed === null || speed === undefined || speed === '') return null;
  const num = Number(speed);
  if (!Number.isFinite(num) || num < 0 || num > 200) return null;
  return Number(num.toFixed(2));
}

/**
 * Validate raw GPS sample and protect against invalid coordinates, unreliable
 * fixes, out-of-order timestamps, and impossible instant GPS teleports.
 */
export function validateGpsSample(
  sample,
  prevAcceptedSample = null,
  policy = DEFAULT_TRACKING_POLICY,
  nowMs = Date.now()
) {
  const cfg = { ...DEFAULT_TRACKING_POLICY, ...(policy || {}) };
  const coords = extractCoordsFromSample(sample);
  if (!coords) {
    return { valid: false, reason: 'INVALID_COORDINATES', normalized: null };
  }

  const accuracy = normalizeAccuracyMeters(sample?.accuracy);
  if (Number.isNaN(accuracy)) {
    return { valid: false, reason: 'INVALID_ACCURACY', normalized: null };
  }
  if (accuracy !== null && accuracy > cfg.maxAcceptableAccuracyMeters) {
    return { valid: false, reason: 'UNRELIABLE_ACCURACY', normalized: null };
  }

  const capturedAtRaw = sample?.capturedAt ?? sample?.timestamp ?? nowMs;
  const capturedAt = Number(capturedAtRaw);
  if (!Number.isFinite(capturedAt) || capturedAt <= 0) {
    return { valid: false, reason: 'INVALID_TIMESTAMP', normalized: null };
  }
  if (Number.isFinite(nowMs) && capturedAt > nowMs + cfg.maxFutureSkewMs) {
    return { valid: false, reason: 'FUTURE_TIMESTAMP', normalized: null };
  }

  if (prevAcceptedSample && Number.isFinite(Number(prevAcceptedSample.capturedAt))) {
    const prevTs = Number(prevAcceptedSample.capturedAt);
    if (capturedAt <= prevTs) {
      return { valid: false, reason: 'OUT_OF_ORDER', normalized: null };
    }
    const dtSec = (capturedAt - prevTs) / 1000;
    const movedMeters = distanceBetweenCoordsMeters(prevAcceptedSample, coords);
    if (dtSec > 0 && dtSec <= 2 && movedMeters > 10000) {
      return { valid: false, reason: 'IMPLAUSIBLE_JUMP', normalized: null };
    }
  }

  const normalized = {
    latitude: Number(coords.lat.toFixed(6)),
    longitude: Number(coords.lng.toFixed(6)),
    accuracy,
    heading: normalizeHeadingDegrees(sample?.heading),
    speed: normalizeSpeedMps(sample?.speed),
    capturedAt: Math.round(capturedAt),
    isLowAccuracy: accuracy !== null && accuracy > cfg.lowAccuracyThresholdMeters
  };

  return { valid: true, reason: 'OK', normalized };
}

/**
 * Adaptive GPS publishing throttle policy:
 * - Immediate first fix
 * - Enforces hardMinIntervalMs (default 10s) between ordinary updates
 * - Publishes every movingPublishIntervalMs (default 15s) when moved >= minMovementMeters (default 20m)
 * - Publishes stationary heartbeat every stationaryHeartbeatMs (default 60s)
 */
export function evaluatePublishDecision(
  sample,
  lastPublished = null,
  nowMs = null,
  policy = DEFAULT_TRACKING_POLICY
) {
  const cfg = { ...DEFAULT_TRACKING_POLICY, ...(policy || {}) };
  const sampleTs = Number(nowMs ?? sample?.capturedAt ?? Date.now());

  if (!lastPublished || !isValidCoordinatePair(lastPublished.latitude, lastPublished.longitude)) {
    return {
      shouldPublish: true,
      reason: 'INITIAL_FIX',
      distanceMovedMeters: 0,
      elapsedMs: Infinity
    };
  }

  const prevPublishTs = Number(lastPublished.publishedAtMs ?? lastPublished.capturedAt ?? 0);
  const elapsedMs = Math.max(0, sampleTs - prevPublishTs);
  const distanceMovedMeters = distanceBetweenCoordsMeters(lastPublished, sample);

  if (elapsedMs < cfg.hardMinIntervalMs) {
    return {
      shouldPublish: false,
      reason: 'HARD_MIN_INTERVAL',
      distanceMovedMeters,
      elapsedMs
    };
  }

  if (distanceMovedMeters >= cfg.minMovementMeters && elapsedMs >= cfg.movingPublishIntervalMs) {
    return {
      shouldPublish: true,
      reason: 'MOVING_UPDATE',
      distanceMovedMeters,
      elapsedMs
    };
  }

  if (elapsedMs >= cfg.stationaryHeartbeatMs) {
    return {
      shouldPublish: true,
      reason: 'STATIONARY_HEARTBEAT',
      distanceMovedMeters,
      elapsedMs
    };
  }

  return {
    shouldPublish: false,
    reason: 'THROTTLED',
    distanceMovedMeters,
    elapsedMs
  };
}

/**
 * Build minimal canonical Firestore tracking document for rideTracking/{rideId}.
 * Does not store passenger destinations, payment info, or historical GPS trails.
 */
export function buildRideTrackingPayload({
  rideId,
  captainId,
  sample,
  trackingActive = true
}) {
  if (!rideId || !captainId) {
    throw new Error('rideId and captainId are required to build tracking payload.');
  }
  const check = validateGpsSample(sample, null);
  if (!check.valid) {
    throw new Error(`Invalid GPS sample (${check.reason}).`);
  }
  return {
    rideId: String(rideId).trim(),
    captainId: String(captainId).trim(),
    latitude: check.normalized.latitude,
    longitude: check.normalized.longitude,
    accuracy: check.normalized.accuracy,
    heading: check.normalized.heading,
    speed: check.normalized.speed,
    capturedAt: check.normalized.capturedAt,
    trackingActive: Boolean(trackingActive)
  };
}

export function extractTrackingTimestampMs(docData) {
  if (!docData) return 0;
  const updatedAt = docData.updatedAt;
  if (updatedAt && typeof updatedAt.toMillis === 'function') {
    return updatedAt.toMillis();
  }
  if (typeof updatedAt === 'number' && Number.isFinite(updatedAt)) {
    return updatedAt;
  }
  if (typeof updatedAt === 'string' && updatedAt) {
    const parsed = Date.parse(updatedAt);
    if (Number.isFinite(parsed)) return parsed;
  }
  const captured = Number(docData.capturedAt || 0);
  return Number.isFinite(captured) ? captured : 0;
}

/**
 * Derive authoritative tracking freshness status for Passenger UI.
 * Never displays an old or stopped location as LIVE.
 */
export function deriveTrackingFreshnessState({
  trackingDoc = null,
  rideStatus = '',
  isNetworkOnline = true,
  nowMs = Date.now(),
  policy = DEFAULT_TRACKING_POLICY
} = {}) {
  const cfg = { ...DEFAULT_TRACKING_POLICY, ...(policy || {}) };

  if (!isNetworkOnline) {
    return {
      state: TRACKING_FRESHNESS.OFFLINE,
      isLive: false,
      isLowAccuracy: false,
      accuracyTier: 'none',
      ageSeconds: null,
      lastCapturedAtMs: trackingDoc ? extractTrackingTimestampMs(trackingDoc) : null,
      label: 'Offline • Waiting for connection'
    };
  }

  const normalizedStatus = String(rideStatus || '').trim().toUpperCase();
  if (normalizedStatus === 'COMPLETED' || normalizedStatus === 'CANCELLED' || normalizedStatus === 'DECLINED') {
    return {
      state: TRACKING_FRESHNESS.UNAVAILABLE,
      isLive: false,
      isLowAccuracy: false,
      accuracyTier: 'none',
      ageSeconds: null,
      lastCapturedAtMs: null,
      label: 'Tracking ended'
    };
  }

  if (!trackingDoc || trackingDoc.trackingActive === false) {
    return {
      state: TRACKING_FRESHNESS.WAITING,
      isLive: false,
      isLowAccuracy: false,
      accuracyTier: 'none',
      ageSeconds: null,
      lastCapturedAtMs: null,
      label: 'Waiting for Captain GPS'
    };
  }

  const coords = extractCoordsFromSample(trackingDoc);
  if (!coords) {
    return {
      state: TRACKING_FRESHNESS.UNAVAILABLE,
      isLive: false,
      isLowAccuracy: false,
      accuracyTier: 'none',
      ageSeconds: null,
      lastCapturedAtMs: null,
      label: 'GPS coordinates unavailable'
    };
  }

  const refMs = extractTrackingTimestampMs(trackingDoc);
  const accuracy = normalizeAccuracyMeters(trackingDoc.accuracy);
  const isLowAccuracy = accuracy !== null && accuracy > cfg.lowAccuracyThresholdMeters;
  const accuracyTier = accuracy === null ? 'unknown' : isLowAccuracy ? 'approximate' : 'precise';

  // Cached Firestore snapshots, local pending writes, missing server timestamps, or future-skewed timestamps are never shown as LIVE
  if (trackingDoc.__hasPendingWrites === true || !trackingDoc.updatedAt) {
    return {
      state: TRACKING_FRESHNESS.DELAYED,
      isLive: false,
      isLowAccuracy,
      accuracyTier,
      ageSeconds: null,
      lastCapturedAtMs: refMs || null,
      label: 'Syncing live GPS...'
    };
  }

  if (refMs > nowMs + cfg.maxFutureSkewMs) {
    return {
      state: TRACKING_FRESHNESS.DELAYED,
      isLive: false,
      isLowAccuracy,
      accuracyTier,
      ageSeconds: null,
      lastCapturedAtMs: nowMs,
      label: 'Timestamp check pending'
    };
  }

  const ageMs = refMs > 0 ? Math.max(0, nowMs - refMs) : Infinity;
  const ageSeconds = Number.isFinite(ageMs) ? Math.round(ageMs / 1000) : null;

  if (trackingDoc.__fromCache === true) {
    return {
      state: ageMs >= cfg.staleOfflineMs ? TRACKING_FRESHNESS.STALE : TRACKING_FRESHNESS.DELAYED,
      isLive: false,
      isLowAccuracy,
      accuracyTier,
      ageSeconds,
      lastCapturedAtMs: refMs || null,
      label: ageMs >= cfg.staleOfflineMs
        ? `Cached location paused (${Math.max(1, Math.round((ageSeconds || 0) / 60))}m ago)`
        : 'Cached GPS • Syncing with server'
    };
  }

  if (ageMs >= cfg.staleOfflineMs) {
    return {
      state: TRACKING_FRESHNESS.STALE,
      isLive: false,
      isLowAccuracy,
      accuracyTier,
      ageSeconds,
      lastCapturedAtMs: refMs || null,
      label: `Location paused/stale (${Math.max(1, Math.round((ageSeconds || 0) / 60))}m ago)`
    };
  }

  if (ageMs >= cfg.staleDelayedMs) {
    return {
      state: TRACKING_FRESHNESS.DELAYED,
      isLive: false,
      isLowAccuracy,
      accuracyTier,
      ageSeconds,
      lastCapturedAtMs: refMs || null,
      label: `Delayed update (${ageSeconds}s ago)`
    };
  }

  return {
    state: TRACKING_FRESHNESS.LIVE,
    isLive: true,
    isLowAccuracy,
    accuracyTier,
    ageSeconds,
    lastCapturedAtMs: refMs || null,
    label: isLowAccuracy ? `Live • Approx. GPS (±${accuracy} m)` : 'Live GPS'
  };
}

export function formatTrackingDistance(distanceKm, isApproximateStraightLine = false) {
  const num = Number(distanceKm);
  if (!Number.isFinite(num) || num < 0) return 'Distance unavailable';
  const base = num < 1 ? `${Math.max(10, Math.round(num * 1000))} m` : `${num.toFixed(1)} km`;
  return isApproximateStraightLine ? `~${base} (approx. straight-line)` : base;
}

export function computeMovementBearingDegrees(
  prevCoords,
  nextCoords,
  fallbackHeading = 0,
  stationaryDeadbandMeters = 5
) {
  const c1 = extractCoordsFromSample(prevCoords);
  const c2 = extractCoordsFromSample(nextCoords);
  const safeFallback =
    typeof fallbackHeading === 'number' && Number.isFinite(fallbackHeading)
      ? ((fallbackHeading % 360) + 360) % 360
      : 0;
  if (!c1 || !c2) return safeFallback;
  if (distanceBetweenCoordsMeters(c1, c2) < stationaryDeadbandMeters) {
    return safeFallback;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const lat1 = toRad(c1.lat);
  const lat2 = toRad(c2.lat);
  const dLng = toRad(c2.lng - c1.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const brng = (Math.atan2(y, x) * 180) / Math.PI;
  return Number((((brng % 360) + 360) % 360).toFixed(1));
}

export function lerpCoordinate(fromCoords, toCoords, t = 1) {
  const c1 = extractCoordsFromSample(fromCoords);
  const c2 = extractCoordsFromSample(toCoords);
  if (!c1) return c2;
  if (!c2) return c1;
  const ratio = Math.max(0, Math.min(1, Number(t)));
  return {
    lat: c1.lat + (c2.lat - c1.lat) * ratio,
    lng: c1.lng + (c2.lng - c1.lng) * ratio
  };
}

/**
 * Compute live Captain-to-Pickup or Captain-to-Destination distance & ETA.
 * Formats < 1 km in metres, >= 1 km in km, and never presents straight-line Haversine as road distance.
 */
export function computeTrackingProgressMetrics({
  captainCoords = null,
  pickupCoords = null,
  destinationCoords = null,
  rideStatus = '',
  cachedRoute = null
} = {}) {
  const statusUpper = String(rideStatus || '').trim().toUpperCase();
  const isEnRouteToDrop = statusUpper === 'IN_PROGRESS' || statusUpper === 'STARTED';
  const targetCoords = isEnRouteToDrop ? destinationCoords : pickupCoords;
  const targetKind = isEnRouteToDrop ? 'destination' : 'pickup';

  if (!extractCoordsFromSample(captainCoords) || !extractCoordsFromSample(targetCoords)) {
    return {
      hasDistance: false,
      targetKind,
      distanceKm: null,
      distanceMeters: null,
      etaMinutes: null,
      isNearbyPickup: false,
      distanceSource: 'unavailable',
      isApproximateStraightLine: false,
      approachCoords: null,
      formattedShortDistance: 'Distance unavailable',
      distanceLabel: 'Distance waiting for GPS',
      etaLabel: 'ETA unavailable',
      etaSummaryText: 'ETA unavailable'
    };
  }

  if (
    cachedRoute &&
    cachedRoute.targetKind === targetKind &&
    Number(cachedRoute.distanceKm) >= 0 &&
    cachedRoute.distanceSource === 'osrm'
  ) {
    const roadKm = Number(Number(cachedRoute.distanceKm).toFixed(2));
    const distanceMeters = Math.round(roadKm * 1000);
    const estMin = Math.max(
      1,
      Math.round(Number(cachedRoute.durationMin || estimateDrivingMinutes(Math.max(0.2, roadKm), roadKm >= 8)))
    );
    const shortDist = formatTrackingDistance(roadKm, false);
    const isNearbyPickup = targetKind === 'pickup' && distanceMeters <= 250;
    return {
      hasDistance: true,
      targetKind,
      distanceKm: Number(roadKm.toFixed(1)),
      distanceMeters,
      etaMinutes: estMin,
      isNearbyPickup,
      distanceSource: 'osrm',
      isApproximateStraightLine: false,
      approachCoords: Array.isArray(cachedRoute.coords) ? cachedRoute.coords : null,
      formattedShortDistance: shortDist,
      distanceLabel: roadKm < 1 ? `${shortDist} (road)` : `${shortDist} (road)`,
      etaLabel: `~${estMin} min (est.)`,
      etaSummaryText: `${shortDist} away · Arriving in approximately ${estMin} min`
    };
  }

  const straightKm = Number(
    haversineDistanceKm(extractCoordsFromSample(captainCoords), extractCoordsFromSample(targetCoords)).toFixed(2)
  );
  const distanceMeters = Math.round(straightKm * 1000);
  const estMin = Math.max(
    1,
    Math.round(estimateDrivingMinutes(Math.max(0.3, straightKm * 1.25), straightKm >= 8))
  );
  const shortDist = formatTrackingDistance(straightKm, true);
  const isNearbyPickup = targetKind === 'pickup' && distanceMeters <= 250;
  return {
    hasDistance: true,
    targetKind,
    distanceKm: Number(straightKm.toFixed(1)),
    distanceMeters,
    etaMinutes: estMin,
    isNearbyPickup,
    distanceSource: 'haversine_approx',
    isApproximateStraightLine: true,
    approachCoords: [
      [extractCoordsFromSample(captainCoords).lat, extractCoordsFromSample(captainCoords).lng],
      [extractCoordsFromSample(targetCoords).lat, extractCoordsFromSample(targetCoords).lng]
    ],
    formattedShortDistance: shortDist,
    distanceLabel: shortDist,
    etaLabel: `~${estMin} min (est.)`,
    etaSummaryText: `${shortDist} away · Arriving in approximately ${estMin} min`
  };
}

/**
 * Pure Captain-side booking and route resolution so completed rides never lose
 * Passenger pickup/drop routes or substitute hardcoded locations.
 */
export function resolveDriverTrackingView({
  rideId = '',
  rideDoc = null,
  driverRequests = [],
  selectedBookingId = '',
  isRideCompleted = false
} = {}) {
  const safeRequests = Array.isArray(driverRequests) ? driverRequests : [];
  const activeStatuses = ['ACCEPTED', 'ARRIVING', 'ARRIVED', 'IN_PROGRESS'];
  const forRide = safeRequests.filter((r) => !rideId || r.rideId === rideId);

  const activeBookings = forRide.filter((r) => activeStatuses.includes(String(r.status || '').toUpperCase()));
  const completedBookings = forRide.filter((r) => String(r.status || '').toUpperCase() === 'COMPLETED');
  const displayedBookings = isRideCompleted
    ? (completedBookings.length > 0 ? completedBookings : activeBookings)
    : activeBookings;

  const focusedBooking =
    displayedBookings.find((b) => b.id === selectedBookingId) || displayedBookings[0] || null;

  const pickValidCoords = (c) => extractCoordsFromSample(c);

  const corridorFromCoords = pickValidCoords(rideDoc?.fromCoords);
  const corridorToCoords = pickValidCoords(rideDoc?.toCoords);
  const captainCorridor = {
    from: String(rideDoc?.from || '').trim(),
    to: String(rideDoc?.to || '').trim(),
    fromCoords: corridorFromCoords,
    toCoords: corridorToCoords
  };

  const mapBookingToPassenger = (b) => ({
    id: b.id,
    name: b.passengerName || 'Passenger',
    avatar: b.passengerAvatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
    pickup: String(b.pickupPoint || b.from || 'Confirmed Pickup').trim(),
    destination: String(b.destination || b.to || captainCorridor.to || 'Destination').trim(),
    pickupCoords: pickValidCoords(b.pickupCoords) || pickValidCoords(b.fromCoords),
    toCoords: pickValidCoords(b.toCoords),
    status: b.status,
    fare: Number(b.estimatedCost || 0),
    seats: Math.max(1, Number(b.seatsRequested || 1))
  });
  const displayedPassengers = displayedBookings.map(mapBookingToPassenger);
  const focusedPassenger = focusedBooking ? mapBookingToPassenger(focusedBooking) : null;

  if (focusedBooking) {
    const pickupLabel = String(focusedBooking.pickupPoint || focusedBooking.from || '').trim();
    const dropLabel = String(focusedBooking.destination || focusedBooking.to || '').trim();
    const pickupCoords =
      pickValidCoords(focusedBooking.pickupCoords) || pickValidCoords(focusedBooking.fromCoords);
    const dropCoords = pickValidCoords(focusedBooking.toCoords);

    return {
      source: 'passenger_booking',
      activeBookings,
      completedBookings,
      displayedBookings,
      displayedPassengers,
      focusedBooking,
      focusedPassenger,
      isMultiPassenger: displayedBookings.length > 1,
      captainCorridor,
      corridorFrom: captainCorridor.from,
      corridorTo: captainCorridor.to,
      pickupLabel,
      dropLabel,
      fromLabel: pickupLabel,
      toLabel: dropLabel,
      pickupCoords,
      dropCoords,
      fromCoords: pickupCoords,
      toCoords: dropCoords,
      hasValidCoords: Boolean(pickupCoords && dropCoords)
    };
  }

  // Only show Captain's own corridor when zero Passenger bookings exist (labelled separately; never fakes a Passenger route)
  return {
    source: captainCorridor.from || captainCorridor.to ? 'captain_corridor_only' : 'unavailable',
    activeBookings,
    completedBookings,
    displayedBookings,
    displayedPassengers: [],
    focusedBooking: null,
    focusedPassenger: null,
    isMultiPassenger: false,
    captainCorridor,
    corridorFrom: captainCorridor.from,
    corridorTo: captainCorridor.to,
    pickupLabel: captainCorridor.from,
    dropLabel: captainCorridor.to,
    fromLabel: captainCorridor.from,
    toLabel: captainCorridor.to,
    pickupCoords: captainCorridor.fromCoords,
    dropCoords: captainCorridor.toCoords,
    fromCoords: captainCorridor.fromCoords,
    toCoords: captainCorridor.toCoords,
    hasValidCoords: Boolean(captainCorridor.fromCoords && captainCorridor.toCoords)
  };
}

/**
 * Summarize completed bookings & payment settlement breakdown for Captain Ride Completed UI.
 * Never counts pending settlements as received earnings.
 */
export function summarizeCaptainCompletedBookings({ bookings = [], paymentDocs = [] } = {}) {
  const safeBookings = (Array.isArray(bookings) ? bookings : []).filter(
    (b) => String(b?.status || '').toUpperCase() === 'COMPLETED'
  );
  const payById = new Map();
  (Array.isArray(paymentDocs) ? paymentDocs : []).forEach((p) => {
    const key = p?.bookingId || p?.id;
    if (key) payById.set(key, p);
  });

  let totalFareInPaise = 0;
  let receivedInPaise = 0;
  let paidCount = 0;
  let totalSeatsCompleted = 0;

  for (const b of safeBookings) {
    const pay = payById.get(b.id);
    const bookingPaise =
      Number.isInteger(pay?.amountInPaise) && pay.amountInPaise > 0
        ? pay.amountInPaise
        : Math.max(0, Math.round(Number(b.estimatedCost || 0) * 100));
    totalFareInPaise += bookingPaise;
    totalSeatsCompleted += Math.max(1, Number(b.seatsRequested || 1));
    if (pay?.paymentStatus === 'PAID') {
      receivedInPaise += bookingPaise;
      paidCount += 1;
    }
  }

  const pendingInPaise = Math.max(0, totalFareInPaise - receivedInPaise);
  return {
    completedCount: safeBookings.length,
    totalSeatsCompleted,
    paidCount,
    pendingCount: Math.max(0, safeBookings.length - paidCount),
    totalFareInPaise,
    receivedInPaise,
    pendingInPaise,
    totalFarePaise: totalFareInPaise,
    receivedPaise: receivedInPaise,
    pendingPaise: pendingInPaise
  };
}

export function shouldRefreshCachedRoute({
  origin,
  destination,
  cacheEntry = null,
  nowMs = Date.now(),
  policy = DEFAULT_TRACKING_POLICY
}) {
  const cfg = { ...DEFAULT_TRACKING_POLICY, ...(policy || {}) };
  if (!extractCoordsFromSample(origin) || !extractCoordsFromSample(destination)) {
    return false;
  }
  if (!cacheEntry || !cacheEntry.fetchedAtMs) return true;
  const elapsedMs = Math.max(0, nowMs - cacheEntry.fetchedAtMs);
  const requiredCooldown =
    cacheEntry.distanceSource === 'osrm' ? cfg.routeRefreshCooldownMs : cfg.routeErrorBackoffMs;
  if (elapsedMs < requiredCooldown) return false;
  const movedFromOrigin = distanceBetweenCoordsMeters(cacheEntry.origin, origin);
  const movedDest = distanceBetweenCoordsMeters(cacheEntry.destination, destination);
  return movedFromOrigin >= cfg.routeRefreshMinMoveMeters || movedDest >= cfg.routeRefreshMinMoveMeters;
}

/**
 * Project Spark-plan daily Firestore writes, deletes, and reads (including
 * security-rule get()/exists() reads, listener reconnects, and existing app ops).
 */
export function projectFirestoreTrackingQuota({
  dailyRides = 10,
  avgActiveMinutesPerRide = 25,
  avgPassengersPerRide = 1.5,
  publishIntervalSeconds = 18,
  reconnectsPerParticipant = 2,
  estimatedExistingAppWritesPerRide = 12,
  estimatedExistingAppReadsPerRide = 95
} = {}) {
  const activeSeconds = Math.max(60, avgActiveMinutesPerRide * 60);
  const trackingWritesPerRide = Math.ceil(activeSeconds / Math.max(10, publishIntervalSeconds));
  const trackingDeletesPerRide = 1;
  const listenerClientsPerRide = 1 + avgPassengersPerRide;

  // Client snapshot reads: initial read + updates pushed while active + reconnect initial reads
  const clientUpdateReadsPerRide = Math.round(trackingWritesPerRide * listenerClientsPerRide);
  const reconnectSnapshotReadsPerRide = Math.round(listenerClientsPerRide * reconnectsPerParticipant);

  // Security rule reads:
  // - Each tracking write evaluates users/{captainId} + rides/{rideId} = 2 rule reads
  // - Each tracking delete evaluates users/{captainId} + rides/{rideId} = 2 rule reads
  // - Each connect/reconnect read evaluates rides/{rideId} + rideRequests/{rideId}_{uid} (~2 rule reads)
  const writeRuleReadsPerRide = (trackingWritesPerRide + trackingDeletesPerRide) * 2;
  const connectRuleReadsPerRide = Math.round((listenerClientsPerRide * (1 + reconnectsPerParticipant)) * 2);
  const trackingReadsWithRulesPerRide =
    clientUpdateReadsPerRide + reconnectSnapshotReadsPerRide + writeRuleReadsPerRide + connectRuleReadsPerRide;

  const totalDailyTrackingWrites = dailyRides * trackingWritesPerRide;
  const totalDailyTrackingDeletes = dailyRides * trackingDeletesPerRide;
  const totalDailyTrackingReads = dailyRides * trackingReadsWithRulesPerRide;

  const totalCombinedDailyWrites =
    totalDailyTrackingWrites + dailyRides * estimatedExistingAppWritesPerRide;
  const totalCombinedDailyReads =
    totalDailyTrackingReads + dailyRides * estimatedExistingAppReadsPerRide;

  return {
    dailyRides,
    trackingWritesPerRide,
    trackingDeletesPerRide,
    clientUpdateReadsPerRide,
    reconnectSnapshotReadsPerRide,
    ruleEvalReadsPerRide: writeRuleReadsPerRide + connectRuleReadsPerRide,
    trackingReadsPerRide: trackingReadsWithRulesPerRide,
    totalDailyTrackingWrites,
    totalDailyTrackingDeletes,
    totalDailyTrackingReads,
    totalCombinedDailyWrites,
    totalCombinedDailyReads,
    sparkFreeDailyWriteLimit: 20000,
    sparkFreeDailyDeleteLimit: 20000,
    sparkFreeDailyReadLimit: 50000
  };
}
