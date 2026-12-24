// ==============================================================================
// STAGE D1: FOREGROUND DEVICE LOCATION & PERMISSION DIAGNOSTICS SERVICE
// Wraps Capacitor DeviceLocationPlugin (Android) + standard Web Geolocation API
// with strict single-watcher enforcement and zero silent background tracking.
// ==============================================================================
import { Capacitor, registerPlugin } from '@capacitor/core';
import { validateGpsSample } from './trackingRules.js';

const DeviceLocationPlugin =
  typeof Capacitor !== 'undefined' && typeof registerPlugin === 'function'
    ? registerPlugin('DeviceLocation')
    : null;

export const LOCATION_PERMISSION_STATES = {
  GRANTED: 'granted',
  APPROXIMATE: 'approximate',
  PROMPT: 'prompt',
  DENIED: 'denied',
  PERMANENTLY_DENIED: 'permanently_denied',
  UNSUPPORTED: 'unsupported'
};

const activeWatchers = new Map();

function isNativeAndroid() {
  try {
    return Boolean(Capacitor?.isNativePlatform?.() && Capacitor.getPlatform?.() === 'android');
  } catch {
    return false;
  }
}

function getBrowserGeolocation() {
  if (typeof navigator !== 'undefined' && navigator?.geolocation) {
    return navigator.geolocation;
  }
  return null;
}

export async function checkForegroundLocationStatus() {
  if (isNativeAndroid() && DeviceLocationPlugin) {
    try {
      const res = await DeviceLocationPlugin.checkStatus();
      return {
        permissionState: res?.permissionState || LOCATION_PERMISSION_STATES.PROMPT,
        accuracyTier: res?.accuracyTier || 'none',
        fineGranted: Boolean(res?.fineGranted),
        coarseGranted: Boolean(res?.coarseGranted),
        permanentlyDenied: Boolean(res?.permanentlyDenied),
        locationServicesEnabled: res?.locationServicesEnabled !== false,
        gpsProviderEnabled: Boolean(res?.gpsProviderEnabled),
        networkProviderEnabled: Boolean(res?.networkProviderEnabled),
        platform: 'android'
      };
    } catch {
      // Fallback below
    }
  }

  const geo = getBrowserGeolocation();
  if (!geo) {
    return {
      permissionState: LOCATION_PERMISSION_STATES.UNSUPPORTED,
      accuracyTier: 'none',
      fineGranted: false,
      coarseGranted: false,
      permanentlyDenied: false,
      locationServicesEnabled: false,
      platform: 'web'
    };
  }

  let webState = LOCATION_PERMISSION_STATES.PROMPT;
  if (typeof navigator !== 'undefined' && navigator?.permissions?.query) {
    try {
      const perm = await navigator.permissions.query({ name: 'geolocation' });
      if (perm.state === 'granted') webState = LOCATION_PERMISSION_STATES.GRANTED;
      else if (perm.state === 'denied') webState = LOCATION_PERMISSION_STATES.DENIED;
      else webState = LOCATION_PERMISSION_STATES.PROMPT;
    } catch {
      webState = LOCATION_PERMISSION_STATES.PROMPT;
    }
  }

  return {
    permissionState: webState,
    accuracyTier: webState === LOCATION_PERMISSION_STATES.GRANTED ? 'precise' : 'none',
    fineGranted: webState === LOCATION_PERMISSION_STATES.GRANTED,
    coarseGranted: webState === LOCATION_PERMISSION_STATES.GRANTED,
    permanentlyDenied: webState === LOCATION_PERMISSION_STATES.DENIED,
    locationServicesEnabled: true,
    platform: 'web'
  };
}

export async function requestForegroundLocationPermission() {
  if (isNativeAndroid() && DeviceLocationPlugin) {
    try {
      const res = await DeviceLocationPlugin.requestPermission();
      return {
        permissionState: res?.permissionState || LOCATION_PERMISSION_STATES.DENIED,
        accuracyTier: res?.accuracyTier || 'none',
        fineGranted: Boolean(res?.fineGranted),
        coarseGranted: Boolean(res?.coarseGranted),
        permanentlyDenied: Boolean(res?.permanentlyDenied),
        locationServicesEnabled: res?.locationServicesEnabled !== false,
        gpsProviderEnabled: Boolean(res?.gpsProviderEnabled),
        networkProviderEnabled: Boolean(res?.networkProviderEnabled),
        platform: 'android'
      };
    } catch {
      // Fall through to single-shot web geolocation request
    }
  }

  const geo = getBrowserGeolocation();
  if (!geo) {
    return checkForegroundLocationStatus();
  }

  return new Promise((resolve) => {
    geo.getCurrentPosition(
      (pos) => {
        const acc = Number(pos?.coords?.accuracy ?? 0);
        const isApprox = Number.isFinite(acc) && acc > 200;
        resolve({
          permissionState: isApprox
            ? LOCATION_PERMISSION_STATES.APPROXIMATE
            : LOCATION_PERMISSION_STATES.GRANTED,
          accuracyTier: isApprox ? 'approximate' : 'precise',
          fineGranted: !isApprox,
          coarseGranted: true,
          permanentlyDenied: false,
          locationServicesEnabled: true,
          platform: 'web'
        });
      },
      (err) => {
        const isDenied = err?.code === 1;
        resolve({
          permissionState: isDenied
            ? LOCATION_PERMISSION_STATES.DENIED
            : LOCATION_PERMISSION_STATES.PROMPT,
          accuracyTier: 'none',
          fineGranted: false,
          coarseGranted: false,
          permanentlyDenied: isDenied,
          locationServicesEnabled: err?.code !== 2,
          platform: 'web',
          errorMessage: err?.message || 'Unable to acquire location permission.'
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  });
}

export async function openDeviceAppSettings() {
  if (isNativeAndroid() && DeviceLocationPlugin) {
    try {
      await DeviceLocationPlugin.openAppSettings();
      return { opened: true, platform: 'android' };
    } catch (err) {
      return { opened: false, platform: 'android', message: err?.message };
    }
  }
  return {
    opened: false,
    platform: 'web',
    message: 'Enable Location in your browser site permissions settings and reload.'
  };
}

export async function openDeviceLocationSettings() {
  if (isNativeAndroid() && DeviceLocationPlugin) {
    try {
      await DeviceLocationPlugin.openLocationSettings();
      return { opened: true, platform: 'android' };
    } catch (err) {
      return { opened: false, platform: 'android', message: err?.message };
    }
  }
  return {
    opened: false,
    platform: 'web',
    message: 'Enable device GPS / Location services in your system settings.'
  };
}

export function getCurrentForegroundPosition({
  enableHighAccuracy = true,
  timeout = 8000,
  maximumAge = 30000,
  geolocationImpl = null
} = {}) {
  const geo = geolocationImpl || getBrowserGeolocation();
  if (!geo || typeof geo.getCurrentPosition !== 'function') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    geo.getCurrentPosition(
      (pos) => {
        if (!pos?.coords) {
          resolve(null);
          return;
        }
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          heading: pos.coords.heading,
          speed: pos.coords.speed,
          capturedAt: pos.timestamp || Date.now()
        });
      },
      () => resolve(null),
      { enableHighAccuracy, timeout, maximumAge }
    );
  });
}

export function normalizeGeolocationPosition(pos) {
  if (!pos?.coords) return null;
  const candidate = {
    latitude: pos.coords.latitude,
    longitude: pos.coords.longitude,
    accuracy: pos.coords.accuracy,
    heading: pos.coords.heading,
    speed: pos.coords.speed,
    capturedAt: pos.timestamp || Date.now()
  };
  const check = validateGpsSample(candidate, null);
  return check.valid ? check.normalized : null;
}

export function mapGeolocationError(err) {
  const code = Number(err?.code || 0);
  if (code === 1) {
    return {
      code: 'PERMISSION_DENIED',
      message: 'Location permission denied. Allow location access in app settings to share live GPS.'
    };
  }
  if (code === 2) {
    return {
      code: 'POSITION_UNAVAILABLE',
      message: 'GPS signal unavailable. Check that device Location / GPS is turned ON.'
    };
  }
  if (code === 3) {
    return {
      code: 'TIMEOUT',
      message: 'Waiting for a clear GPS fix took too long. Retrying automatically.'
    };
  }
  return {
    code: 'UNKNOWN_ERROR',
    message: err?.message || 'Unable to read device GPS.'
  };
}

/**
 * Start a foreground GPS watcher keyed by watcherKey (default 'captain_active_ride').
 * Automatically stops any previous watcher for the same key so duplicate watchers never accumulate.
 */
export function startForegroundGpsWatch({
  watcherKey = 'captain_active_ride',
  onPosition,
  onError,
  enableHighAccuracy = true,
  timeout = 12000,
  maximumAge = 4000,
  geolocationImpl = null
} = {}) {
  stopForegroundGpsWatch(watcherKey);

  const geo = geolocationImpl || getBrowserGeolocation();
  if (!geo || typeof geo.watchPosition !== 'function') {
    if (typeof onError === 'function') {
      onError({
        code: 'UNSUPPORTED',
        message: 'Device GPS geolocation API is not supported on this platform.'
      });
    }
    return () => {};
  }

  let closed = false;
  const watchId = geo.watchPosition(
    (pos) => {
      if (closed) return;
      const sample = {
        latitude: pos?.coords?.latitude,
        longitude: pos?.coords?.longitude,
        accuracy: pos?.coords?.accuracy,
        heading: pos?.coords?.heading,
        speed: pos?.coords?.speed,
        capturedAt: pos?.timestamp || Date.now()
      };
      if (typeof onPosition === 'function') {
        onPosition(sample);
      }
    },
    (err) => {
      if (closed) return;
      if (typeof onError === 'function') {
        onError(mapGeolocationError(err));
      }
    },
    { enableHighAccuracy, timeout, maximumAge }
  );

  activeWatchers.set(watcherKey, { watchId, geo });

  return () => {
    closed = true;
    stopForegroundGpsWatch(watcherKey);
  };
}

export function stopForegroundGpsWatch(watcherKey = 'captain_active_ride') {
  const entry = activeWatchers.get(watcherKey);
  if (!entry) return false;
  activeWatchers.delete(watcherKey);
  try {
    entry.geo?.clearWatch?.(entry.watchId);
  } catch {
    // ignore cleanup errors
  }
  return true;
}

export function stopAllForegroundGpsWatches() {
  const keys = Array.from(activeWatchers.keys());
  keys.forEach((k) => stopForegroundGpsWatch(k));
  return keys.length;
}

export function getActiveGpsWatcherCount() {
  return activeWatchers.size;
}
