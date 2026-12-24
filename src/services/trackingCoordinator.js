// ==============================================================================
// STAGE D1: PURE TRACKING COORDINATOR (OFFLINE COALESCING, HEARTBEAT & ETA)
// Zero Firebase config/import.meta dependencies so Node tests & browser share it.
// ==============================================================================
import {
  DEFAULT_TRACKING_POLICY,
  buildRideTrackingPayload,
  computeTrackingProgressMetrics,
  evaluatePublishDecision,
  isEligibleCaptainTrackingStatus,
  shouldRefreshCachedRoute,
  validateGpsSample
} from './trackingRules.js';
import {
  estimateDrivingMinutes,
  estimateRoadDistanceKm,
  haversineDistanceKm
} from './geoUtils.js';

export function createTrackingCoordinator({
  writeDoc,
  deleteDoc,
  osrmRouteApiBase = 'https://router.project-osrm.org/route/v1/driving',
  isOnlineFn = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false)
} = {}) {
  const lastAcceptedSampleByRide = new Map();
  const lastPublishedMetaByRide = new Map();
  const pendingLatestSampleByRide = new Map();
  const routeEtaCacheByKey = new Map();
  const sessionGenByRide = new Map();
  let globalEpoch = 0;

  function currentTokens(rideId) {
    return {
      global: globalEpoch,
      ride: sessionGenByRide.get(rideId) || 0
    };
  }

  function isSameSession(rideId, tokens) {
    return globalEpoch === tokens.global && (sessionGenByRide.get(rideId) || 0) === tokens.ride;
  }

  function bumpRideGen(rideId) {
    sessionGenByRide.set(rideId, (sessionGenByRide.get(rideId) || 0) + 1);
  }

  async function processAndPublishCaptainSample({
    rideId,
    captainId,
    rideStatus,
    sample,
    forcePublish = false,
    policy = DEFAULT_TRACKING_POLICY,
    storeImpl = null,
    isOnline = isOnlineFn(),
    nowMs = null
  }) {
    if (!rideId || !captainId) {
      return { published: false, reason: 'MISSING_IDENTITY' };
    }
    if (!isEligibleCaptainTrackingStatus(rideStatus)) {
      return { published: false, reason: 'INELIGIBLE_RIDE_STATUS' };
    }

    const startTokens = currentTokens(rideId);
    const effectiveNowMs = Number(nowMs ?? sample?.capturedAt ?? Date.now());
    const prevAccepted = lastAcceptedSampleByRide.get(rideId) || null;
    const validation = validateGpsSample(sample, prevAccepted, policy, effectiveNowMs);
    if (!validation.valid) {
      return { published: false, reason: validation.reason };
    }

    const normalized = validation.normalized;
    lastAcceptedSampleByRide.set(rideId, normalized);

    const lastPublished = lastPublishedMetaByRide.get(rideId) || null;
    const decision = forcePublish
      ? { shouldPublish: true, reason: 'FORCED_FLUSH', distanceMovedMeters: 0, elapsedMs: Infinity }
      : evaluatePublishDecision(normalized, lastPublished, effectiveNowMs, policy);

    if (!decision.shouldPublish && !pendingLatestSampleByRide.has(rideId)) {
      return {
        published: false,
        reason: decision.reason,
        sample: normalized,
        distanceMovedMeters: decision.distanceMovedMeters
      };
    }

    if (!isOnline) {
      pendingLatestSampleByRide.set(rideId, {
        rideId,
        captainId,
        rideStatus,
        sample: normalized
      });
      return {
        published: false,
        queuedLatest: true,
        reason: 'OFFLINE_COALESCED_LATEST',
        sample: normalized
      };
    }

    const payload = buildRideTrackingPayload({
      rideId,
      captainId,
      sample: normalized,
      trackingActive: true
    });

    try {
      if (storeImpl?.write) {
        await storeImpl.write(rideId, payload);
      } else if (typeof writeDoc === 'function') {
        await writeDoc(rideId, payload);
      }
      if (!isSameSession(rideId, startTokens)) {
        return { published: false, reason: 'SESSION_INVALIDATED' };
      }
      pendingLatestSampleByRide.delete(rideId);
      lastPublishedMetaByRide.set(rideId, {
        latitude: normalized.latitude,
        longitude: normalized.longitude,
        capturedAt: normalized.capturedAt,
        publishedAtMs: effectiveNowMs
      });
      return {
        published: true,
        reason: decision.reason,
        sample: normalized,
        payload
      };
    } catch (err) {
      if (!isSameSession(rideId, startTokens)) {
        return { published: false, reason: 'SESSION_INVALIDATED' };
      }
      pendingLatestSampleByRide.set(rideId, {
        rideId,
        captainId,
        rideStatus,
        sample: normalized
      });
      return {
        published: false,
        queuedLatest: true,
        reason: 'WRITE_ERROR_COALESCED',
        error: err?.message || 'Unable to publish live location update.',
        sample: normalized
      };
    }
  }

  /**
   * Stationary heartbeat trigger when native GPS watchPosition is idle while Captain is parked.
   */
  async function triggerStationaryHeartbeat({
    rideId,
    captainId,
    rideStatus,
    nowMs = Date.now(),
    policy = DEFAULT_TRACKING_POLICY,
    storeImpl = null,
    isOnline = isOnlineFn(),
    getCurrentPositionImpl = null
  }) {
    const cfg = { ...DEFAULT_TRACKING_POLICY, ...(policy || {}) };
    if (!rideId || !captainId || !isEligibleCaptainTrackingStatus(rideStatus)) {
      return { published: false, reason: 'INELIGIBLE_RIDE_STATUS' };
    }
    const lastPublished = lastPublishedMetaByRide.get(rideId);
    const lastAccepted = lastAcceptedSampleByRide.get(rideId);
    if (!lastPublished || !lastAccepted) {
      return { published: false, reason: 'NO_INITIAL_FIX' };
    }
    const elapsedMs = Math.max(0, nowMs - Number(lastPublished.publishedAtMs || 0));
    if (elapsedMs < cfg.stationaryHeartbeatMs) {
      return { published: false, reason: 'NOT_DUE', elapsedMs };
    }

    let sampleToSend = null;
    if (typeof getCurrentPositionImpl === 'function') {
      try {
        const fresh = await getCurrentPositionImpl();
        if (fresh) {
          sampleToSend = {
            ...fresh,
            capturedAt: Math.max(Number(fresh.capturedAt || 0), lastAccepted.capturedAt + 1)
          };
        }
      } catch {
        // Fall back to keeping active stationary fix alive
      }
    }

    if (!sampleToSend) {
      sampleToSend = {
        ...lastAccepted,
        capturedAt: Math.max(lastAccepted.capturedAt + 1, Math.round(nowMs))
      };
    }

    return processAndPublishCaptainSample({
      rideId,
      captainId,
      rideStatus,
      sample: sampleToSend,
      policy: cfg,
      storeImpl,
      isOnline,
      nowMs
    });
  }

  async function flushPendingCaptainLocation({
    rideId,
    rideStatus,
    storeImpl = null,
    isOnline = isOnlineFn(),
    nowMs = Date.now()
  }) {
    if (!rideId || !isOnline) {
      return { flushed: false, reason: !isOnline ? 'OFFLINE' : 'MISSING_RIDE' };
    }
    const pending = pendingLatestSampleByRide.get(rideId);
    if (!pending) return { flushed: false, reason: 'NONE_PENDING' };

    const effectiveStatus = rideStatus || pending.rideStatus;
    if (!isEligibleCaptainTrackingStatus(effectiveStatus)) {
      pendingLatestSampleByRide.delete(rideId);
      return { flushed: false, reason: 'INELIGIBLE_RIDE_STATUS' };
    }

    const startTokens = currentTokens(rideId);
    const payload = buildRideTrackingPayload({
      rideId,
      captainId: pending.captainId,
      sample: pending.sample,
      trackingActive: true
    });
    try {
      if (storeImpl?.write) {
        await storeImpl.write(rideId, payload);
      } else if (typeof writeDoc === 'function') {
        await writeDoc(rideId, payload);
      }
      if (!isSameSession(rideId, startTokens)) {
        return { flushed: false, reason: 'SESSION_INVALIDATED' };
      }
      pendingLatestSampleByRide.delete(rideId);
      lastPublishedMetaByRide.set(rideId, {
        latitude: pending.sample.latitude,
        longitude: pending.sample.longitude,
        capturedAt: pending.sample.capturedAt,
        publishedAtMs: nowMs
      });
      return { flushed: true, sample: pending.sample };
    } catch (err) {
      return { flushed: false, reason: 'FLUSH_FAILED', error: err?.message };
    }
  }

  async function stopAndCleanupRideTracking(rideId, { storeImpl = null } = {}) {
    if (!rideId) return { cleaned: false };
    bumpRideGen(rideId);
    lastAcceptedSampleByRide.delete(rideId);
    lastPublishedMetaByRide.delete(rideId);
    pendingLatestSampleByRide.delete(rideId);
    try {
      if (storeImpl?.remove) {
        await storeImpl.remove(rideId);
      } else if (typeof deleteDoc === 'function') {
        await deleteDoc(rideId);
      }
      return { cleaned: true };
    } catch (err) {
      return { cleaned: false, error: err?.message };
    }
  }

  async function resolveThrottledTrackingEta({
    cacheKey,
    captainCoords,
    pickupCoords,
    destinationCoords,
    rideStatus,
    fetchImpl = null,
    policy = DEFAULT_TRACKING_POLICY,
    nowMs = Date.now(),
    isOnline = isOnlineFn()
  }) {
    const statusUpper = String(rideStatus || '').trim().toUpperCase();
    const isEnRoute = statusUpper === 'IN_PROGRESS' || statusUpper === 'STARTED';
    const targetCoords = isEnRoute ? destinationCoords : pickupCoords;
    const targetKind = isEnRoute ? 'destination' : 'pickup';

    if (!captainCoords || !targetCoords) {
      return computeTrackingProgressMetrics({
        captainCoords,
        pickupCoords,
        destinationCoords,
        rideStatus
      });
    }

    const fullKey = `${cacheKey || 'default'}:${targetKind}`;
    const cached = routeEtaCacheByKey.get(fullKey) || null;
    const needsRefresh = shouldRefreshCachedRoute({
      origin: captainCoords,
      destination: targetCoords,
      cacheEntry: cached,
      nowMs,
      policy
    });

    if (!needsRefresh && cached) {
      return computeTrackingProgressMetrics({
        captainCoords,
        pickupCoords,
        destinationCoords,
        rideStatus,
        cachedRoute: cached
      });
    }

    const fetcher = fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (fetcher && isOnline) {
      try {
        const url = `${osrmRouteApiBase}/${captainCoords.lng},${captainCoords.lat};${targetCoords.lng},${targetCoords.lat}?overview=simplified&geometries=geojson`;
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
        const res = await fetcher(url, controller ? { signal: controller.signal } : undefined);
        if (timer) clearTimeout(timer);
        if (res && res.ok) {
          const json = await res.json();
          const route = json?.routes?.[0];
          if (route && Number(route.distance) >= 0) {
            const roadKm = Number((route.distance / 1000).toFixed(2));
            const durationMin = Math.max(1, Math.round(Number(route.duration || 60) / 60));
            const rawCoords = route?.geometry?.coordinates;
            const approachCoords = Array.isArray(rawCoords) && rawCoords.length >= 2
              ? rawCoords.map(([lng, lat]) => [lat, lng])
              : null;
            const entry = {
              origin: captainCoords,
              destination: targetCoords,
              targetKind,
              distanceKm: roadKm,
              durationMin,
              coords: approachCoords,
              distanceSource: 'osrm',
              fetchedAtMs: nowMs
            };
            routeEtaCacheByKey.set(fullKey, entry);
            return computeTrackingProgressMetrics({
              captainCoords,
              pickupCoords,
              destinationCoords,
              rideStatus,
              cachedRoute: entry
            });
          }
        }
      } catch {
        // Fall back honestly below
      }
    }

    const approxEntry = {
      origin: captainCoords,
      destination: targetCoords,
      targetKind,
      distanceKm: Number(haversineDistanceKm(captainCoords, targetCoords).toFixed(1)),
      durationMin: estimateDrivingMinutes(
        Math.max(0.4, estimateRoadDistanceKm(captainCoords, targetCoords)),
        false
      ),
      distanceSource: 'haversine_approx',
      fetchedAtMs: nowMs
    };
    routeEtaCacheByKey.set(fullKey, approxEntry);
    return computeTrackingProgressMetrics({
      captainCoords,
      pickupCoords,
      destinationCoords,
      rideStatus
    });
  }

  function clearAllTrackingCaches() {
    globalEpoch += 1;
    lastAcceptedSampleByRide.clear();
    lastPublishedMetaByRide.clear();
    pendingLatestSampleByRide.clear();
    routeEtaCacheByKey.clear();
  }

  function getTrackingInternalSnapshot(rideId) {
    return {
      lastAccepted: lastAcceptedSampleByRide.get(rideId) || null,
      lastPublished: lastPublishedMetaByRide.get(rideId) || null,
      pendingLatest: pendingLatestSampleByRide.get(rideId) || null,
      routeCacheSize: routeEtaCacheByKey.size
    };
  }

  return {
    processAndPublishCaptainSample,
    triggerStationaryHeartbeat,
    flushPendingCaptainLocation,
    stopAndCleanupRideTracking,
    resolveThrottledTrackingEta,
    clearAllTrackingCaches,
    getTrackingInternalSnapshot
  };
}
