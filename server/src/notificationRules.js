// ==============================================================================
// STAGE D2.3: SERVER NOTIFICATION RULES, CONTENT SANITIZATION & ERROR CLASSIFICATION
// Pure Node module (zero side effects) enforcing lock-screen privacy & actor rules.
// ==============================================================================
import crypto from 'node:crypto';

export const NOTIFICATION_EVENTS = {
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
  PAYMENT_RECEIVED: 'PAYMENT_RECEIVED'
};

export const DISPATCH_STATES = {
  PENDING: 'PENDING',
  SENDING: 'SENDING',
  SENT: 'SENT',
  RETRYABLE_FAILED: 'RETRYABLE_FAILED',
  PERMANENT_FAILED: 'PERMANENT_FAILED'
};

export const NOTIFICATION_CHANNELS = {
  URGENT: 'ridemesh_rides_urgent',
  PAYMENTS: 'ridemesh_payments',
  REMINDERS: 'ridemesh_reminders'
};

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{3,128}$/;
const DEVICE_ID_REGEX = /^rm_[a-zA-Z0-9_-]{16,80}$/;

export function isValidEntityId(id) {
  return typeof id === 'string' && SAFE_ID_REGEX.test(id.trim());
}

export function isValidInstallDeviceId(deviceId) {
  return typeof deviceId === 'string' && DEVICE_ID_REGEX.test(deviceId.trim());
}

export function isValidServerFcmToken(token) {
  if (typeof token !== 'string') return false;
  const trimmed = token.trim();
  if (trimmed.length < 20 || trimmed.length > 4096) return false;
  if (/\s/.test(trimmed)) return false;
  if (/^(mock|fake|placeholder)[_-]/i.test(trimmed)) return false;
  return true;
}

export function computeServerTokenHash(token) {
  const clean = String(token || '').trim();
  if (!clean) return '';
  return crypto.createHash('sha256').update(clean, 'utf8').digest('hex');
}

export function resolveBookingGeneration(bookingDoc) {
  const gen = Number(bookingDoc?.bookingGeneration);
  return Number.isInteger(gen) && gen >= 1 ? gen : 1;
}

export function extractFirstName(fullName, fallback = 'Commuter') {
  const clean = String(fullName || '').trim();
  if (!clean) return fallback;
  const first = clean.split(/\s+/)[0] || fallback;
  return first.replace(/[^\p{L}\p{N}._-]/gu, '').slice(0, 24) || fallback;
}

export function sanitizeLocationLabel(rawLabel, fallback = 'your route') {
  const clean = String(rawLabel || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\b\d{10}\b/g, '') // Strip accidental 10-digit phone strings
    .replace(/[a-zA-Z0-9._-]+@[a-zA-Z]{2,}/g, '') // Strip accidental UPI VPAs / emails
    .trim();
  if (!clean) return fallback;
  return clean.slice(0, 42);
}

export function haversineDistanceMeters(a, b) {
  if (!a || !b) return Infinity;
  const lat1 = Number(a.lat ?? a.latitude);
  const lng1 = Number(a.lng ?? a.longitude);
  const lat2 = Number(b.lat ?? b.latitude);
  const lng2 = Number(b.lng ?? b.longitude);
  if (![lat1, lng1, lat2, lng2].every((n) => Number.isFinite(n))) return Infinity;
  if ((lat1 === 0 && lng1 === 0) || (lat2 === 0 && lng2 === 0)) return Infinity;

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);
  const h =
    sinHalfLat * sinHalfLat +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sinHalfLng * sinHalfLng;
  return Math.round(2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

export function buildDeterministicEventKey({
  eventType,
  bookingId,
  bookingGeneration = 1,
  paymentAttemptKey = ''
}) {
  const cleanEvent = String(eventType || '').trim().toUpperCase();
  const cleanBooking = String(bookingId || '').trim();
  const gen = Math.max(1, Number(bookingGeneration || 1));

  if (cleanEvent === NOTIFICATION_EVENTS.PAYMENT_PENDING) {
    const attemptSuffix = paymentAttemptKey
      ? crypto.createHash('sha1').update(String(paymentAttemptKey)).digest('hex').slice(0, 12)
      : 'default';
    return `${cleanEvent}_${cleanBooking}_g${gen}_${attemptSuffix}`;
  }
  return `${cleanEvent}_${cleanBooking}_g${gen}`;
}

// Builds generic, lock-screen-safe title/body/data with zero OTPs, UPI VPAs,
// payment refs, phone numbers, exact GPS coordinates, or user secrets.
export function buildSafeNotificationContent({
  eventType,
  bookingId,
  rideId,
  recipientId,
  bookingGeneration = 1,
  eventKey,
  bookingData = {},
  rideData = {}
}) {
  const pickupLabel = sanitizeLocationLabel(bookingData?.pickupPoint || bookingData?.from || rideData?.from, 'pickup point');
  const dropLabel = sanitizeLocationLabel(bookingData?.destination || rideData?.to, 'your destination');
  const passengerFirst = extractFirstName(bookingData?.passengerName, 'A passenger');
  const seats = Math.max(1, Math.min(7, Number(bookingData?.seatsRequested || 1)));

  let title = 'RideMesh Update';
  let body = 'Open RideMesh to view your ride update.';
  let category = 'ride';
  let channelId = NOTIFICATION_CHANNELS.URGENT;

  switch (eventType) {
    case NOTIFICATION_EVENTS.NEW_BOOKING_REQUEST:
      title = 'New Ride Request';
      body = `${passengerFirst} requested ${seats} seat(s) from ${pickupLabel}.`;
      category = 'ride';
      channelId = NOTIFICATION_CHANNELS.URGENT;
      break;
    case NOTIFICATION_EVENTS.BOOKING_ACCEPTED:
      title = 'Booking Confirmed';
      body = `Your Captain confirmed your seat from ${pickupLabel}.`;
      category = 'ride';
      channelId = NOTIFICATION_CHANNELS.URGENT;
      break;
    case NOTIFICATION_EVENTS.BOOKING_DECLINED:
      title = 'Request Declined';
      body = 'Your Captain could not accept this request. Tap to browse other rides.';
      category = 'ride';
      channelId = NOTIFICATION_CHANNELS.URGENT;
      break;
    case NOTIFICATION_EVENTS.CAPTAIN_ARRIVING:
      title = 'Captain On The Way';
      body = `Your Captain is heading toward ${pickupLabel}.`;
      category = 'ride';
      channelId = NOTIFICATION_CHANNELS.URGENT;
      break;
    case NOTIFICATION_EVENTS.CAPTAIN_NEARBY_250M:
      title = 'Captain Arriving Soon';
      body = `Your Captain is within 250 m of ${pickupLabel}.`;
      category = 'ride';
      channelId = NOTIFICATION_CHANNELS.URGENT;
      break;
    case NOTIFICATION_EVENTS.CAPTAIN_AT_PICKUP:
      title = 'Captain At Pickup';
      body = 'Your Captain has arrived at pickup. Open RideMesh to view your boarding PIN.';
      category = 'ride';
      channelId = NOTIFICATION_CHANNELS.URGENT;
      break;
    case NOTIFICATION_EVENTS.RIDE_STARTED:
      title = 'Ride Started';
      body = `Trip verified and underway to ${dropLabel}.`;
      category = 'ride';
      channelId = NOTIFICATION_CHANNELS.URGENT;
      break;
    case NOTIFICATION_EVENTS.RIDE_CANCELLED:
      title = 'Ride Cancelled';
      body = `A booking from ${pickupLabel} was cancelled.`;
      category = 'ride';
      channelId = NOTIFICATION_CHANNELS.URGENT;
      break;
    case NOTIFICATION_EVENTS.RIDE_COMPLETED:
      title = 'Ride Completed';
      body = `Arrived at ${dropLabel}. Open RideMesh to complete settlement.`;
      category = 'payment';
      channelId = NOTIFICATION_CHANNELS.PAYMENTS;
      break;
    case NOTIFICATION_EVENTS.PAYMENT_PENDING:
      title = 'Payment Awaiting Confirmation';
      body = `${passengerFirst} marked ride settlement complete. Verify receipt before confirming.`;
      category = 'payment';
      channelId = NOTIFICATION_CHANNELS.PAYMENTS;
      break;
    case NOTIFICATION_EVENTS.PAYMENT_RECEIVED:
      title = 'Payment Confirmed';
      body = 'Your Captain confirmed settlement. Your digital ride receipt is ready.';
      category = 'payment';
      channelId = NOTIFICATION_CHANNELS.PAYMENTS;
      break;
    default:
      throw new Error(`Unsupported notification event type: ${eventType}`);
  }

  return {
    title,
    body,
    category,
    channelId,
    data: {
      eventType: String(eventType),
      eventId: String(eventKey),
      bookingId: String(bookingId),
      rideId: String(rideId || ''),
      recipientId: String(recipientId),
      bookingGeneration: String(bookingGeneration),
      channelId
    }
  };
}

// Strict FCM error taxonomy: ONLY permanently unregistered/invalid-token errors prune tokens.
// Payload errors (messaging/invalid-argument) NEVER delete valid user registrations.
export function classifyFcmError(err) {
  const code = String(err?.code || err?.errorInfo?.code || '').trim().toLowerCase();
  if (
    code === 'messaging/registration-token-not-registered' ||
    code === 'messaging/invalid-registration-token'
  ) {
    return {
      kind: 'UNREGISTERED_TOKEN',
      shouldPruneToken: true,
      retryable: false
    };
  }
  if (
    code === 'messaging/unavailable' ||
    code === 'messaging/internal-error' ||
    code === 'messaging/server-unavailable' ||
    code === 'messaging/quota-exceeded' ||
    code === 'messaging/too-many-requests' ||
    code === 'messaging/third-party-auth-error'
  ) {
    return {
      kind: 'RETRYABLE_FCM_ERROR',
      shouldPruneToken: false,
      retryable: true
    };
  }
  if (code === 'messaging/invalid-argument' || code === 'messaging/payload-size-limit-exceeded') {
    return {
      kind: 'PERMANENT_PAYLOAD_ERROR',
      shouldPruneToken: false,
      retryable: false
    };
  }
  return {
    kind: 'TRANSIENT_OR_UNKNOWN',
    shouldPruneToken: false,
    retryable: true
  };
}

export function computeNextBackoffMs(attemptCount, baseBackoffMs = 15000) {
  const exp = Math.max(0, Math.min(6, Number(attemptCount || 1) - 1));
  return Math.min(300000, baseBackoffMs * Math.pow(2, exp));
}
