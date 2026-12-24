// ==============================================================================
// STAGE D1: REUSABLE HOOKS FOR CAPTAIN GPS PUBLISHING & PASSENGER LIVE TRACKING
// ==============================================================================
import { useState, useEffect, useRef, useCallback } from 'react';
import { App as CapApp } from '@capacitor/app';
import {
  LOCATION_PERMISSION_STATES,
  checkForegroundLocationStatus,
  requestForegroundLocationPermission,
  openDeviceAppSettings,
  openDeviceLocationSettings,
  getCurrentForegroundPosition,
  startForegroundGpsWatch,
  stopForegroundGpsWatch
} from '../services/locationService';
import {
  DEFAULT_TRACKING_POLICY,
  TRACKING_FRESHNESS,
  computeTrackingProgressMetrics,
  deriveTrackingFreshnessState,
  flushPendingCaptainLocation,
  processAndPublishCaptainSample,
  resolveThrottledTrackingEta,
  stopAndCleanupRideTracking,
  subscribeRideTracking,
  triggerStationaryHeartbeat
} from '../services/rideTrackingService';
import {
  extractCoordsFromSample,
  isEligibleCaptainTrackingStatus,
  isEligiblePassengerTrackingStatus
} from '../services/trackingRules';

/**
 * Captain foreground GPS publisher hook.
 * Starts at most one foreground watcher when enabled for an eligible ride.
 * Stops and cleans up tracking immediately when disabled, terminal, or logged out.
 */
export function useCaptainGpsPublisher({
  enabled = false,
  rideId = '',
  captainId = '',
  rideStatus = '',
  onValidFix = null
} = {}) {
  const [permissionState, setPermissionState] = useState(LOCATION_PERMISSION_STATES.PROMPT);
  const [accuracyTier, setAccuracyTier] = useState('none');
  const [locationServicesEnabled, setLocationServicesEnabled] = useState(true);
  const [gpsError, setGpsError] = useState(null);
  const [latestSample, setLatestSample] = useState(null);
  const [lastPublishedAtMs, setLastPublishedAtMs] = useState(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [appPaused, setAppPaused] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  );

  const onValidFixRef = useRef(onValidFix);
  onValidFixRef.current = onValidFix;
  const activeRideRef = useRef({ rideId: '', captainId: '', rideStatus: '' });
  activeRideRef.current = { rideId, captainId, rideStatus };
  const prevEligibleRideIdRef = useRef('');

  const syncPermissionAndServices = useCallback(async () => {
    const status = await checkForegroundLocationStatus();
    setPermissionState(status.permissionState);
    setAccuracyTier(status.accuracyTier || 'none');
    setLocationServicesEnabled(status.locationServicesEnabled !== false);
    return status;
  }, []);

  const retryLocationPermission = useCallback(async () => {
    setGpsError(null);
    const res = await requestForegroundLocationPermission();
    setPermissionState(res.permissionState);
    setAccuracyTier(res.accuracyTier || 'none');
    setLocationServicesEnabled(res.locationServicesEnabled !== false);
    return res;
  }, []);

  // Network online/offline recovery
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      const cur = activeRideRef.current;
      if (enabled && cur.rideId && isEligibleCaptainTrackingStatus(cur.rideStatus)) {
        flushPendingCaptainLocation({
          rideId: cur.rideId,
          rideStatus: cur.rideStatus
        }).catch(() => {});
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [enabled]);

  // Foreground app pause/resume lifecycle (never claims silent background GPS)
  useEffect(() => {
    const handleVisibility = () => {
      const hidden = document.visibilityState === 'hidden';
      setAppPaused(hidden);
      if (!hidden && enabled) {
        syncPermissionAndServices().catch(() => {});
        const cur = activeRideRef.current;
        if (cur.rideId && isEligibleCaptainTrackingStatus(cur.rideStatus)) {
          flushPendingCaptainLocation({
            rideId: cur.rideId,
            rideStatus: cur.rideStatus
          }).catch(() => {});
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);

    let capAppHandle = null;
    if (CapApp?.addListener) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        setAppPaused(!isActive);
        if (isActive && enabled) {
          syncPermissionAndServices().catch(() => {});
          const cur = activeRideRef.current;
          if (cur.rideId && isEligibleCaptainTrackingStatus(cur.rideStatus)) {
            flushPendingCaptainLocation({
              rideId: cur.rideId,
              rideStatus: cur.rideStatus
            }).catch(() => {});
          }
        }
      })
        .then((handle) => {
          capAppHandle = handle;
        })
        .catch(() => {});
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
      if (capAppHandle?.remove) capAppHandle.remove();
    };
  }, [enabled, syncPermissionAndServices]);

  // Manage foreground watcher, stationary heartbeat & lifecycle cleanup
  useEffect(() => {
    const statusUpper = String(rideStatus || '').trim().toUpperCase();
    const isTerminalStatus = statusUpper === 'COMPLETED' || statusUpper === 'CANCELLED';
    const isEligible = Boolean(enabled && rideId && captainId && isEligibleCaptainTrackingStatus(rideStatus));

    if (!isEligible) {
      stopForegroundGpsWatch('captain_active_ride');
      const prevRideId = prevEligibleRideIdRef.current;
      if (prevRideId && (isTerminalStatus || !enabled)) {
        prevEligibleRideIdRef.current = '';
        stopAndCleanupRideTracking(prevRideId).catch(() => {});
      }
      setIsPublishing(false);
      if (!enabled) {
        setLatestSample(null);
        setLastPublishedAtMs(null);
        setGpsError(null);
      }
      return undefined;
    }

    prevEligibleRideIdRef.current = rideId;

    // Foreground-only: pause watcher cleanly while minimized or screen-locked
    if (appPaused) {
      stopForegroundGpsWatch('captain_active_ride');
      setIsPublishing(false);
      return undefined;
    }

    const boundRideId = rideId;
    const boundCaptainId = captainId;
    let cancelled = false;
    let stopWatch = () => {};
    let heartbeatTimer = null;

    (async () => {
      let perm = await syncPermissionAndServices();
      if (cancelled || activeRideRef.current.rideId !== boundRideId || activeRideRef.current.captainId !== boundCaptainId) {
        return;
      }

      if (perm.permissionState === LOCATION_PERMISSION_STATES.PROMPT) {
        perm = await retryLocationPermission();
        if (cancelled || activeRideRef.current.rideId !== boundRideId || activeRideRef.current.captainId !== boundCaptainId) {
          return;
        }
      }

      if (
        perm.permissionState === LOCATION_PERMISSION_STATES.DENIED ||
        perm.permissionState === LOCATION_PERMISSION_STATES.PERMANENTLY_DENIED ||
        perm.permissionState === LOCATION_PERMISSION_STATES.UNSUPPORTED
      ) {
        setGpsError({
          code: 'PERMISSION_DENIED',
          message: perm.permanentlyDenied
            ? 'Location access is permanently denied. Open App Settings to enable foreground GPS.'
            : 'Location permission is required to share live ride location.'
        });
        return;
      }

      if (perm.locationServicesEnabled === false) {
        setGpsError({
          code: 'GPS_DISABLED',
          message: 'Device GPS / Location services are turned OFF. Enable Location to share live updates.'
        });
      }

      stopWatch = startForegroundGpsWatch({
        watcherKey: 'captain_active_ride',
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 4000,
        onPosition: async (rawSample) => {
          if (cancelled) return;
          const cur = activeRideRef.current;
          if (cur.rideId !== boundRideId || cur.captainId !== boundCaptainId) return;
          setGpsError(null);
          setLocationServicesEnabled(true);
          setIsPublishing(true);
          try {
            const res = await processAndPublishCaptainSample({
              rideId: boundRideId,
              captainId: boundCaptainId,
              rideStatus: cur.rideStatus,
              sample: rawSample
            });
            if (cancelled || activeRideRef.current.rideId !== boundRideId || activeRideRef.current.captainId !== boundCaptainId) {
              return;
            }
            if (res?.sample) {
              setLatestSample(res.sample);
              if (typeof onValidFixRef.current === 'function') {
                onValidFixRef.current(res.sample);
              }
            }
            if (res?.published) {
              setLastPublishedAtMs(Date.now());
            }
          } finally {
            if (!cancelled) setIsPublishing(false);
          }
        },
        onError: (err) => {
          if (cancelled) return;
          setGpsError(err);
          if (err?.code === 'POSITION_UNAVAILABLE') {
            setLocationServicesEnabled(false);
          } else if (err?.code === 'PERMISSION_DENIED') {
            setPermissionState(LOCATION_PERMISSION_STATES.DENIED);
          }
        }
      });

      // Stationary heartbeat check so parked Captains keep live status active even if watchPosition idles
      heartbeatTimer = setInterval(async () => {
        if (cancelled) return;
        const cur = activeRideRef.current;
        if (cur.rideId !== boundRideId || cur.captainId !== boundCaptainId) return;
        const res = await triggerStationaryHeartbeat({
          rideId: boundRideId,
          captainId: boundCaptainId,
          rideStatus: cur.rideStatus,
          getCurrentPositionImpl: () =>
            getCurrentForegroundPosition({ enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 })
        });
        if (!cancelled && res?.published) {
          setLastPublishedAtMs(Date.now());
        }
      }, 15000);
    })();

    return () => {
      cancelled = true;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      stopWatch();
      stopForegroundGpsWatch('captain_active_ride');
    };
  }, [enabled, rideId, captainId, rideStatus, appPaused, permissionState, syncPermissionAndServices, retryLocationPermission]);

  const isApproximateOnly =
    permissionState === LOCATION_PERMISSION_STATES.APPROXIMATE ||
    accuracyTier === 'approximate' ||
    Boolean(latestSample?.isLowAccuracy);

  return {
    enabled: Boolean(enabled && rideId && captainId && isEligibleCaptainTrackingStatus(rideStatus)),
    permissionState,
    accuracyTier,
    isApproximateOnly,
    locationServicesEnabled,
    gpsError,
    latestSample,
    lastPublishedAtMs,
    isPublishing,
    isOnline,
    appPaused,
    retryLocationPermission,
    syncPermissionAndServices,
    openAppSettings: openDeviceAppSettings,
    openLocationSettings: openDeviceLocationSettings
  };
}

/**
 * Passenger scoped live tracking subscriber hook.
 * Reads ONLY rideTracking/{rideId} while booking is in an eligible active state.
 */
export function usePassengerLiveTracking({
  enabled = false,
  rideId = '',
  rideStatus = '',
  bookingStatus = '',
  pickupCoords = null,
  destinationCoords = null
} = {}) {
  const [trackingDoc, setTrackingDoc] = useState(null);
  const [listenerError, setListenerError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [metrics, setMetrics] = useState(() =>
    computeTrackingProgressMetrics({
      captainCoords: null,
      pickupCoords,
      destinationCoords,
      rideStatus
    })
  );

  const effectiveStatus = rideStatus || bookingStatus;
  const isSubscriptionAllowed = Boolean(
    enabled &&
      rideId &&
      isEligiblePassengerTrackingStatus(bookingStatus || rideStatus) &&
      !['COMPLETED', 'CANCELLED', 'DECLINED'].includes(String(effectiveStatus || '').toUpperCase())
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Local freshness timer (zero Firestore reads)
  useEffect(() => {
    if (!isSubscriptionAllowed) return undefined;
    setNowMs(Date.now());
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 10000);
    return () => clearInterval(id);
  }, [isSubscriptionAllowed]);

  // Scoped single-doc subscription
  useEffect(() => {
    if (!isSubscriptionAllowed) {
      setTrackingDoc(null);
      setListenerError('');
      return undefined;
    }

    setListenerError('');
    const unsub = subscribeRideTracking(
      rideId,
      (docData) => {
        setTrackingDoc(docData);
        setListenerError('');
        setNowMs(Date.now());
      },
      (err) => {
        setListenerError(err?.message || 'Unable to read live tracking updates.');
      }
    );

    return () => {
      try {
        if (typeof unsub === 'function') unsub();
      } catch {
        // ignore teardown errors
      }
    };
  }, [isSubscriptionAllowed, rideId]);

  const freshness = deriveTrackingFreshnessState({
    trackingDoc,
    rideStatus: effectiveStatus,
    isNetworkOnline: isOnline,
    nowMs,
    policy: DEFAULT_TRACKING_POLICY
  });

  const captainCoords =
    trackingDoc &&
    trackingDoc.trackingActive !== false &&
    freshness.state !== TRACKING_FRESHNESS.UNAVAILABLE
      ? extractCoordsFromSample(trackingDoc)
      : null;

  // Throttled live route/distance ETA computation (never hammers OSRM)
  useEffect(() => {
    let active = true;
    if (!captainCoords) {
      setMetrics(
        computeTrackingProgressMetrics({
          captainCoords: null,
          pickupCoords,
          destinationCoords,
          rideStatus: effectiveStatus
        })
      );
      return undefined;
    }

    resolveThrottledTrackingEta({
      cacheKey: `pass_${rideId}`,
      captainCoords,
      pickupCoords,
      destinationCoords,
      rideStatus: effectiveStatus
    }).then((nextMetrics) => {
      if (active && nextMetrics) setMetrics(nextMetrics);
    });

    return () => {
      active = false;
    };
  }, [
    rideId,
    captainCoords?.lat,
    captainCoords?.lng,
    pickupCoords?.lat,
    pickupCoords?.lng,
    destinationCoords?.lat,
    destinationCoords?.lng,
    effectiveStatus
  ]);

  return {
    isSubscriptionAllowed,
    trackingDoc,
    captainCoords,
    freshness,
    metrics,
    listenerError,
    isOnline
  };
}
