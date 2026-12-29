// ==============================================================================
// STAGE D2.2: PURE PUSH NOTIFICATION RULES, TOKEN GUARDS & ROUTE POLICY
// Zero Firebase config/import.meta/DOM dependencies so Node tests & client share it.
// ==============================================================================

export const PUSH_PERMISSION_STATES = {
  GRANTED: 'granted',
  DENIED: 'denied',
  PERMANENTLY_DENIED: 'permanently_denied',
  PROMPT: 'prompt',
  UNAVAILABLE: 'unavailable'
};

export const PUSH_CHANNELS = {
  URGENT: 'ridemesh_rides_urgent',
  PAYMENTS: 'ridemesh_payments',
  REMINDERS: 'ridemesh_reminders'
};

export const PUSH_EVENT_TYPES = {
  NEW_BOOKING_REQUEST: 'NEW_BOOKING_REQUEST',
  BOOKING_ACCEPTED: 'BOOKING_ACCEPTED',
  BOOKING_DECLINED: 'BOOKING_DECLINED',
  CAPTAIN_ARRIVING: 'CAPTAIN_ARRIVING',
  CAPTAIN_NEARBY_250M: 'CAPTAIN_NEARBY_250M',
  CAPTAIN_AT_PICKUP: 'CAPTAIN_AT_PICKUP',
  RIDE_STARTED: 'RIDE_STARTED',
  RIDE_CANCELLED: 'RIDE_CANCELLED',
  RIDE_COMPLETED: 'RIDE_COMPLETED',
  PAYMENT_PENDING: 'PAYMENT_PENDING',
  PAYMENT_RECEIVED: 'PAYMENT_RECEIVED',
  SCHEDULED_REMINDER: 'SCHEDULED_REMINDER'
};

// Strict allowlisted server event -> destination screen + required role policy.
// Never accepts raw screen numbers, URLs, or arbitrary paths from push payloads.
export const EVENT_ROUTE_POLICY = {
  [PUSH_EVENT_TYPES.NEW_BOOKING_REQUEST]: {
    requiredRole: 'driver',
    targetScreen: 14,
    entityKey: 'bookingId',
    channelId: PUSH_CHANNELS.URGENT
  },
  [PUSH_EVENT_TYPES.BOOKING_ACCEPTED]: {
    requiredRole: 'passenger',
    targetScreen: 15,
    entityKey: 'bookingId',
    channelId: PUSH_CHANNELS.URGENT
  },
  [PUSH_EVENT_TYPES.BOOKING_DECLINED]: {
    requiredRole: 'passenger',
    targetScreen: 21,
    entityKey: 'bookingId',
    channelId: PUSH_CHANNELS.URGENT
  },
  [PUSH_EVENT_TYPES.CAPTAIN_ARRIVING]: {
    requiredRole: 'passenger',
    targetScreen: 15,
    entityKey: 'bookingId',
    channelId: PUSH_CHANNELS.URGENT
  },
  [PUSH_EVENT_TYPES.CAPTAIN_NEARBY_250M]: {
    requiredRole: 'passenger',
    targetScreen: 15,
    entityKey: 'bookingId',
    channelId: PUSH_CHANNELS.URGENT
  },
  [PUSH_EVENT_TYPES.CAPTAIN_AT_PICKUP]: {
    requiredRole: 'passenger',
    targetScreen: 15,
    entityKey: 'bookingId',
    channelId: PUSH_CHANNELS.URGENT
  },
  [PUSH_EVENT_TYPES.RIDE_STARTED]: {
    requiredRole: 'passenger',
    targetScreen: 15,
    entityKey: 'bookingId',
    channelId: PUSH_CHANNELS.URGENT
  },
  [PUSH_EVENT_TYPES.RIDE_CANCELLED]: {
    requiredRole: 'any',
    passengerScreen: 21,
    driverScreen: 14,
    entityKey: 'bookingId',
    channelId: PUSH_CHANNELS.URGENT
  },
  [PUSH_EVENT_TYPES.RIDE_COMPLETED]: {
    requiredRole: 'any',
    passengerScreen: 30,
    driverScreen: 25,
    entityKey: 'bookingId',
    channelId: PUSH_CHANNELS.PAYMENTS
  },
  [PUSH_EVENT_TYPES.PAYMENT_PENDING]: {
    requiredRole: 'driver',
    targetScreen: 25,
    entityKey: 'bookingId',
    channelId: PUSH_CHANNELS.PAYMENTS
  },
  [PUSH_EVENT_TYPES.PAYMENT_RECEIVED]: {
    requiredRole: 'passenger',
    targetScreen: 38,
    entityKey: 'bookingId',
    channelId: PUSH_CHANNELS.PAYMENTS
  },
  [PUSH_EVENT_TYPES.SCHEDULED_REMINDER]: {
    requiredRole: 'any',
    passengerScreen: 15,
    driverScreen: 22,
    entityKey: 'rideId',
    channelId: PUSH_CHANNELS.REMINDERS
  }
};

export const INSTALL_DEVICE_ID_KEY = 'ridemesh_install_device_id';
export const PENDING_PUSH_REVOKES_KEY = 'ridemesh_pending_push_revokes_v1';
const USER_PREF_KEY_PREFIX = 'ridemesh_notif_pref_';
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{3,128}$/;

export function isPushNotificationsEnabled(envObj = null) {
  const source = envObj || (typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {});
  return String(source?.VITE_ENABLE_PUSH_NOTIFICATIONS || '').trim().toLowerCase() === 'true';
}

export function normalizePermissionState(rawState, systemEnabled = true) {
  const lower = String(rawState || '').trim().toLowerCase();
  if (lower === 'granted') {
    return systemEnabled === false ? PUSH_PERMISSION_STATES.DENIED : PUSH_PERMISSION_STATES.GRANTED;
  }
  if (lower === 'permanently_denied' || lower === 'denied-with-never-ask') {
    return PUSH_PERMISSION_STATES.PERMANENTLY_DENIED;
  }
  if (lower === 'denied') {
    return PUSH_PERMISSION_STATES.DENIED;
  }
  if (lower === 'prompt' || lower === 'prompt-with-rationale') {
    return PUSH_PERMISSION_STATES.PROMPT;
  }
  return PUSH_PERMISSION_STATES.UNAVAILABLE;
}

export function shouldPromptForNotificationPermission({
  isAuthenticated = false,
  featureEnabled = false,
  permissionState = PUSH_PERMISSION_STATES.UNAVAILABLE,
  preferenceEnabled = true,
  alreadyPromptedThisSession = false
} = {}) {
  if (!isAuthenticated || !featureEnabled || !preferenceEnabled) return false;
  if (alreadyPromptedThisSession) return false;
  return permissionState === PUSH_PERMISSION_STATES.PROMPT;
}

export function isValidInstallDeviceId(deviceId) {
  return typeof deviceId === 'string' && /^rm_[a-zA-Z0-9_-]{16,80}$/.test(deviceId.trim());
}

export function generateInstallDeviceId(cryptoImpl = null) {
  const c = cryptoImpl || (typeof globalThis !== 'undefined' ? globalThis.crypto : null);
  if (c && typeof c.randomUUID === 'function') {
    return `rm_${c.randomUUID().replace(/-/g, '')}`;
  }
  if (c && typeof c.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    c.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `rm_${hex}`;
  }
  throw new Error('Cryptographic random generator unavailable for install device ID.');
}

export function getOrCreateInstallDeviceId(storage = null, cryptoImpl = null) {
  if (!storage || typeof storage.getItem !== 'function') {
    return generateInstallDeviceId(cryptoImpl);
  }
  try {
    const existing = String(storage.getItem(INSTALL_DEVICE_ID_KEY) || '').trim();
    if (isValidInstallDeviceId(existing)) {
      return existing;
    }
    const created = generateInstallDeviceId(cryptoImpl);
    storage.setItem(INSTALL_DEVICE_ID_KEY, created);
    return created;
  } catch {
    return generateInstallDeviceId(cryptoImpl);
  }
}

export function isValidFcmTokenFormat(token) {
  if (typeof token !== 'string') return false;
  const trimmed = token.trim();
  if (trimmed.length < 20 || trimmed.length > 4096) return false;
  if (/\s/.test(trimmed)) return false;
  if (/^(mock|fake|placeholder)[_-]/i.test(trimmed)) return false;
  return true;
}

// Deterministic non-secret fingerprint used ONLY for client dedupe/revoke keys (never log/send as auth).
export function hashTokenFingerprint(token) {
  const clean = String(token || '').trim();
  if (!clean) return '';
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `tok_${part1}${part2}_${clean.length}`;
}

export function maskSecretForLogs(input) {
  const text = String(input || '');
  if (!text) return '';
  return text
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/[A-Za-z0-9_-]{24,}:[A-Za-z0-9_-]{20,}/g, '[REDACTED_FCM_TOKEN]')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[REDACTED_JWT]');
}

export function getUserNotificationPreferenceKey(uid) {
  const cleanUid = String(uid || '').trim();
  if (!cleanUid || !SAFE_ID_REGEX.test(cleanUid)) return '';
  return `${USER_PREF_KEY_PREFIX}${cleanUid}`;
}

export function getUserNotificationPreference(uid, storage = null) {
  const key = getUserNotificationPreferenceKey(uid);
  if (!key || !storage || typeof storage.getItem !== 'function') {
    return true;
  }
  try {
    const raw = storage.getItem(key);
    if (raw === null || raw === undefined) return true;
    return String(raw).toLowerCase() !== 'false';
  } catch {
    return true;
  }
}

export function setUserNotificationPreference(uid, enabled, storage = null) {
  const key = getUserNotificationPreferenceKey(uid);
  const boolVal = Boolean(enabled);
  if (!key || !storage || typeof storage.setItem !== 'function') {
    return boolVal;
  }
  try {
    storage.setItem(key, boolVal ? 'true' : 'false');
  } catch {
    // Ignore storage quota restrictions
  }
  return boolVal;
}

export function buildDeviceRegistrationPayload({
  deviceId,
  token,
  platform = 'android',
  appId = 'com.ridemesh.app',
  notificationsEnabled = true,
  appVersion = '1.0.0'
} = {}) {
  if (!isValidInstallDeviceId(deviceId)) {
    throw new Error('Invalid install device identifier.');
  }
  if (!isValidFcmTokenFormat(token)) {
    throw new Error('Invalid FCM registration token format.');
  }
  const cleanPlatform = platform === 'web' ? 'web' : 'android';
  return {
    deviceId: String(deviceId).trim(),
    token: String(token).trim(),
    tokenHash: hashTokenFingerprint(token),
    platform: cleanPlatform,
    appId: String(appId || 'com.ridemesh.app').slice(0, 80),
    notificationsEnabled: Boolean(notificationsEnabled),
    appVersion: String(appVersion || '1.0.0').slice(0, 32)
  };
}

export function buildRegistrationSignature({ uid, deviceId, token, notificationsEnabled }) {
  if (!uid || !deviceId || !token) return '';
  return `${uid}:${deviceId}:${hashTokenFingerprint(token)}:${notificationsEnabled ? '1' : '0'}`;
}

export function validateNotificationPayload(rawNotification) {
  if (!rawNotification || typeof rawNotification !== 'object' || Array.isArray(rawNotification)) {
    return { valid: false, reason: 'MALFORMED_NOTIFICATION_OBJECT' };
  }

  const data =
    rawNotification.data && typeof rawNotification.data === 'object' && !Array.isArray(rawNotification.data)
      ? rawNotification.data
      : rawNotification;

  const eventType = String(data.eventType || data.type || '').trim().toUpperCase();
  const policy = EVENT_ROUTE_POLICY[eventType];
  if (!policy) {
    return { valid: false, reason: 'UNSUPPORTED_EVENT_TYPE' };
  }

  // Reject any attempt by payload to inject arbitrary URLs, schemes, or script content
  const forbiddenPattern = /https?:\/\/|javascript:|capacitor:\/\/|<script|\.\.\//i;
  for (const val of Object.values(data)) {
    if (typeof val === 'string' && forbiddenPattern.test(val)) {
      return { valid: false, reason: 'FORBIDDEN_PAYLOAD_CONTENT' };
    }
  }

  const bookingId = data.bookingId ? String(data.bookingId).trim() : '';
  const rideId = data.rideId ? String(data.rideId).trim() : '';
  const targetUid = data.recipientId ? String(data.recipientId).trim() : '';
  const eventId = String(
    data.eventId || data.notificationId || rawNotification.id || `${eventType}_${bookingId || rideId || 'evt'}`
  ).trim();

  if (bookingId && !SAFE_ID_REGEX.test(bookingId)) {
    return { valid: false, reason: 'INVALID_BOOKING_ID' };
  }
  if (rideId && !SAFE_ID_REGEX.test(rideId)) {
    return { valid: false, reason: 'INVALID_RIDE_ID' };
  }
  if (targetUid && !SAFE_ID_REGEX.test(targetUid)) {
    return { valid: false, reason: 'INVALID_RECIPIENT_ID' };
  }
  if (policy.entityKey === 'bookingId' && !bookingId) {
    return { valid: false, reason: 'MISSING_BOOKING_ID' };
  }
  if (policy.entityKey === 'rideId' && !rideId) {
    return { valid: false, reason: 'MISSING_RIDE_ID' };
  }

  const safeTitle = String(rawNotification.title || data.title || 'RideMesh Update').slice(0, 100);
  const safeBody = String(rawNotification.body || data.body || '').slice(0, 240);

  return {
    valid: true,
    eventType,
    eventId: eventId.slice(0, 160),
    bookingId,
    rideId,
    targetUid,
    title: safeTitle,
    body: safeBody,
    channelId: policy.channelId
  };
}

export function resolveProtectedNotificationNavigation({
  intent,
  authInitialized = false,
  userUid = '',
  activeRole = 'passenger',
  passengerRequests = [],
  driverRequests = [],
  driverRides = []
} = {}) {
  if (!intent || !intent.valid) {
    return { status: 'INVALID_INTENT', targetScreen: null };
  }

  if (!authInitialized) {
    return { status: 'DEFER_AUTH_WAIT', targetScreen: null };
  }

  const cleanUid = String(userUid || '').trim();
  if (!cleanUid) {
    return { status: 'BLOCKED_UNAUTHENTICATED', targetScreen: null };
  }

  if (intent.targetUid && intent.targetUid !== cleanUid) {
    return { status: 'REJECTED_USER_MISMATCH', targetScreen: null };
  }

  const policy = EVENT_ROUTE_POLICY[intent.eventType];
  if (!policy) {
    return { status: 'UNSUPPORTED_EVENT_TYPE', targetScreen: null };
  }

  const normalizedRole = activeRole === 'driver' ? 'driver' : 'passenger';
  if (policy.requiredRole !== 'any' && policy.requiredRole !== normalizedRole) {
    return {
      status: 'BLOCKED_ROLE_MISMATCH',
      targetScreen: normalizedRole === 'driver' ? 22 : 8
    };
  }

  const ownedPassengerBookings = Array.isArray(passengerRequests) ? passengerRequests : [];
  const ownedDriverBookings = Array.isArray(driverRequests) ? driverRequests : [];
  const ownedDriverRides = Array.isArray(driverRides) ? driverRides : [];

  if (policy.entityKey === 'bookingId') {
    const bookingPool = normalizedRole === 'driver' ? ownedDriverBookings : ownedPassengerBookings;
    const match = bookingPool.find((r) => r?.id === intent.bookingId);
    if (!match) {
      return { status: 'BLOCKED_UNOWNED_BOOKING', targetScreen: null };
    }
    const ownerField = normalizedRole === 'driver' ? match.driverId : match.passengerId;
    if (ownerField && ownerField !== cleanUid) {
      return { status: 'BLOCKED_UNOWNED_BOOKING', targetScreen: null };
    }
  } else if (policy.entityKey === 'rideId') {
    const hasDriverRide =
      normalizedRole === 'driver' && ownedDriverRides.some((r) => r?.id === intent.rideId && (!r.driverId || r.driverId === cleanUid));
    const hasPassengerRide =
      normalizedRole === 'passenger' &&
      ownedPassengerBookings.some((r) => r?.rideId === intent.rideId && (!r.passengerId || r.passengerId === cleanUid));
    if (!hasDriverRide && !hasPassengerRide) {
      return { status: 'BLOCKED_UNOWNED_RIDE', targetScreen: null };
    }
  }

  const targetScreen =
    policy.targetScreen ||
    (normalizedRole === 'driver' ? policy.driverScreen : policy.passengerScreen);

  return {
    status: 'ALLOW',
    targetScreen,
    bookingId: intent.bookingId || '',
    rideId: intent.rideId || '',
    eventType: intent.eventType
  };
}

export function createDuplicateNotificationTracker({ maxSize = 100, ttlMs = 300000 } = {}) {
  const seen = new Map();

  function prune(nowMs) {
    for (const [k, ts] of seen.entries()) {
      if (nowMs - ts > ttlMs) {
        seen.delete(k);
      }
    }
    while (seen.size > maxSize) {
      const oldestKey = seen.keys().next().value;
      if (oldestKey === undefined) break;
      seen.delete(oldestKey);
    }
  }

  return {
    hasSeen(key, nowMs = Date.now()) {
      const clean = String(key || '').trim();
      if (!clean) return false;
      prune(nowMs);
      return seen.has(clean);
    },
    markSeen(key, nowMs = Date.now()) {
      const clean = String(key || '').trim();
      if (!clean) return false;
      prune(nowMs);
      if (seen.has(clean)) return false;
      seen.set(clean, nowMs);
      return true;
    },
    clear() {
      seen.clear();
    },
    size() {
      return seen.size;
    }
  };
}
