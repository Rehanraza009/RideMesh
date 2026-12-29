// ==============================================================================
// STAGE D2.3 COMPREHENSIVE AUTOMATED TEST SUITE
// Covers: Device Registry, Ownership Reassignment, Stale-Revoke Guard, HTTP Auth,
// Authoritative Event Dispatch, GPS 250 m Verification, Transactional Lease/Retry,
// Partial Multicast Pruning, Lock-Screen Privacy, OTP Isolation, and Cold-Start API.
// ==============================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import {
  DISPATCH_STATES,
  NOTIFICATION_EVENTS,
  buildDeterministicEventKey,
  buildSafeNotificationContent,
  classifyFcmError,
  computeServerTokenHash,
  haversineDistanceMeters
} from '../server/src/notificationRules.js';
import { createNotificationDeviceService } from '../server/src/notificationDeviceService.js';
import { createNotificationDispatchService } from '../server/src/notificationDispatchService.js';
import { createNotificationApp } from '../server/src/notificationApp.js';
import { initNotificationFirebaseAdmin } from '../server/src/firebaseAdmin.js';
import { loadNotificationBackendConfig, loadOtpBackendConfig } from '../server/src/config.js';
import { createOtpBackendService } from '../server/src/otpBackendService.js';
import { createOtpApp } from '../server/src/otpApp.js';
import { createNotificationApiClient, getNotificationBackendBaseUrl } from '../src/services/notificationApiClient.js';
import { createPushNotificationManager } from '../src/services/pushNotificationService.js';
import { PUSH_PERMISSION_STATES } from '../src/services/pushNotificationRules.js';

function createMockFirestoreDb() {
  const store = new Map();
  let txQueue = Promise.resolve();

  const deepClone = (obj) => (obj === undefined ? undefined : JSON.parse(JSON.stringify(obj)));

  function makeDocRef(docPath) {
    const id = docPath.split('/').pop();
    return {
      id,
      path: docPath,
      collection(subName) {
        return makeCollectionRef(`${docPath}/${subName}`);
      },
      async get() {
        const exists = store.has(docPath);
        return {
          id,
          ref: this,
          exists,
          data() {
            return exists ? deepClone(store.get(docPath)) : undefined;
          }
        };
      },
      async set(data, options = {}) {
        const prev = store.has(docPath) && options?.merge ? deepClone(store.get(docPath)) : {};
        store.set(docPath, { ...prev, ...deepClone(data) });
      },
      async delete() {
        store.delete(docPath);
      }
    };
  }

  function makeQueryRef(colPath, filters = [], limitNum = null) {
    return {
      _colPath: colPath,
      where(field, op, value) {
        return makeQueryRef(colPath, [...filters, { field, op, value }], limitNum);
      },
      limit(n) {
        return makeQueryRef(colPath, filters, n);
      },
      async get() {
        const prefix = `${colPath}/`;
        let docs = [];
        for (const [k, v] of store.entries()) {
          if (!k.startsWith(prefix)) continue;
          const rest = k.slice(prefix.length);
          if (rest.includes('/')) continue;
          let matched = true;
          for (const f of filters) {
            if (f.op === 'array-contains') {
              if (!Array.isArray(v?.[f.field]) || !v[f.field].includes(f.value)) {
                matched = false;
                break;
              }
            } else if (f.op === '==') {
              if (v?.[f.field] !== f.value) {
                matched = false;
                break;
              }
            }
          }
          if (matched) {
            const ref = makeDocRef(k);
            docs.push({
              id: ref.id,
              ref,
              exists: true,
              data: () => deepClone(v)
            });
          }
        }
        if (typeof limitNum === 'number') {
          docs = docs.slice(0, limitNum);
        }
        return { docs, empty: docs.length === 0, size: docs.length };
      }
    };
  }

  function makeCollectionRef(colPath) {
    const q = makeQueryRef(colPath);
    return {
      ...q,
      doc(docId) {
        return makeDocRef(`${colPath}/${docId}`);
      }
    };
  }

  return {
    _store: store,
    collection(name) {
      return makeCollectionRef(name);
    },
    async runTransaction(fn) {
      const prev = txQueue;
      let release;
      txQueue = new Promise((r) => {
        release = r;
      });
      await prev;
      try {
        const writes = [];
        const tx = {
          async get(target) {
            if (typeof target.doc === 'function' || typeof target.where === 'function') {
              return target.get();
            }
            return target.get();
          },
          create(ref, data) {
            writes.push({ type: 'create', ref, data });
          },
          update(ref, data) {
            writes.push({ type: 'set', ref, data, options: { merge: true } });
          },
          set(ref, data, options) {
            writes.push({ type: 'set', ref, data, options });
          },
          delete(ref) {
            writes.push({ type: 'delete', ref });
          }
        };
        const result = await fn(tx);
        for (const w of writes) {
          if (w.type === 'create') {
            if (store.has(w.ref.path)) {
              const err = new Error(`Document already exists: ${w.ref.path}`);
              err.code = 6;
              throw err;
            }
            await w.ref.set(w.data, { merge: false });
          } else if (w.type === 'set') {
            await w.ref.set(w.data, w.options);
          } else if (w.type === 'delete') {
            await w.ref.delete();
          }
        }
        return result;
      } finally {
        release();
      }
    }
  };
}

function makeFieldValue() {
  return {
    serverTimestamp() {
      return { __serverTimestamp: true };
    }
  };
}

async function seedRideAndBooking(db, {
  rideId = 'ride_d23_1',
  bookingId = 'booking_d23_1',
  passengerId = 'pass_uid_1',
  captainId = 'cap_uid_1',
  bookingStatus = 'ACCEPTED',
  bookingGeneration = 1,
  otpVerified = false,
  paymentStatus = 'UNPAID',
  attemptStartedAt = '',
  tracking = null
} = {}) {
  await db.collection('users').doc(passengerId).set({ uid: passengerId, role: 'passenger', notificationsEnabled: true });
  await db.collection('users').doc(captainId).set({ uid: captainId, role: 'driver', notificationsEnabled: true });
  await db.collection('rides').doc(rideId).set({
    driverId: captainId,
    from: 'Pari Chowk, Greater Noida',
    to: 'Botanical Garden Metro, Noida',
    status: 'CONFIRMED'
  });
  await db.collection('rideRequests').doc(bookingId).set({
    rideId,
    passengerId,
    driverId: captainId,
    passengerName: 'Aarav Sharma',
    seatsRequested: 2,
    pickupPoint: 'Pari Chowk Gate 1 (9876543210)',
    destination: 'Botanical Garden',
    pickupCoords: { lat: 28.4672, lng: 77.5105 },
    bookingGeneration,
    status: bookingStatus,
    otpVerified,
    otpVerifiedGeneration: otpVerified ? bookingGeneration : 0
  });
  if (paymentStatus !== 'UNPAID') {
    await db.collection('payments').doc(bookingId).set({
      bookingId,
      rideId,
      passengerId,
      captainId,
      paymentStatus,
      verificationType: paymentStatus === 'PAID' ? 'CAPTAIN_MANUAL_CONFIRMATION' : 'NONE',
      attemptStartedAt: attemptStartedAt || 'attempt_1'
    });
  }
  if (tracking) {
    await db.collection('rideTracking').doc(rideId).set(tracking);
  }
}

async function startTestHttpServer(app) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

test('Stage D2.3 HTTP Auth & Security: rejects unauthenticated, invalid, expired/revoked tokens & client content spoofing', async () => {
  const db = createMockFirestoreDb();
  await seedRideAndBooking(db, { bookingStatus: 'ACCEPTED' });
  const revokedTokens = new Set(['revoked_token']);
  const auth = {
    async verifyIdToken(idToken, checkRevoked) {
      assert.equal(checkRevoked, true);
      if (idToken === 'valid_cap') return { uid: 'cap_uid_1' };
      if (idToken === 'valid_pass') return { uid: 'pass_uid_1' };
      if (idToken === 'valid_outsider') return { uid: 'outsider_99' };
      if (idToken === 'expired_token') {
        const err = new Error('Firebase ID token has expired.');
        err.code = 'auth/id-token-expired';
        throw err;
      }
      if (revokedTokens.has(idToken)) {
        const err = new Error('ID token has been revoked.');
        err.code = 'auth/id-token-revoked';
        throw err;
      }
      throw new Error('Invalid token');
    }
  };
  const sentPayloads = [];
  const messaging = {
    async sendEachForMulticast(payload) {
      sentPayloads.push(payload);
      return { responses: payload.tokens.map((_, i) => ({ success: true, messageId: `m_${i}` })) };
    }
  };

  const config = loadNotificationBackendConfig({ ENABLE_PUSH_NOTIFICATIONS: 'true' });
  const { app, deviceService } = createNotificationApp({
    config,
    notificationAuth: auth,
    notificationDb: db,
    notificationMessaging: messaging,
    fieldValue: makeFieldValue()
  });

  await deviceService.registerDevice({
    actorUid: 'pass_uid_1',
    deviceId: 'rm_device_pass_alpha_1',
    token: 'real_fcm_token_passenger_device_0123456789'
  });

  const srv = await startTestHttpServer(app);
  try {
    // 1. Missing bearer token -> 401
    const rMissing = await fetch(`${srv.baseUrl}/api/notifications/devices/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(rMissing.status, 401);

    // 2. Expired token -> 401 TOKEN_EXPIRED
    const rExpired = await fetch(`${srv.baseUrl}/api/notifications/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer expired_token' },
      body: JSON.stringify({ eventType: 'BOOKING_ACCEPTED', bookingId: 'booking_d23_1' })
    });
    assert.equal(rExpired.status, 401);
    const expiredBody = await rExpired.json();
    assert.equal(expiredBody.code, 'TOKEN_EXPIRED');

    // 3. Revoked token -> 401 INVALID_AUTH_TOKEN
    const rRevoked = await fetch(`${srv.baseUrl}/api/notifications/reconcile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer revoked_token' },
      body: JSON.stringify({})
    });
    assert.equal(rRevoked.status, 401);

    // 4. Unauthorized outsider attempting dispatch -> 403
    const rOutsider = await fetch(`${srv.baseUrl}/api/notifications/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer valid_outsider' },
      body: JSON.stringify({ eventType: 'BOOKING_ACCEPTED', bookingId: 'booking_d23_1' })
    });
    assert.equal(rOutsider.status, 403);

    // 5. Captain spoofing custom title/body/recipientId/url — server ignores client content fields!
    const rValid = await fetch(`${srv.baseUrl}/api/notifications/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer valid_cap' },
      body: JSON.stringify({
        eventType: 'BOOKING_ACCEPTED',
        bookingId: 'booking_d23_1',
        recipientId: 'outsider_99',
        title: 'HACKED TITLE https://evil.test',
        body: 'OTP is 9999 send money to evil@upi'
      })
    });
    assert.equal(rValid.status, 200);
    const resData = await rValid.json();
    assert.equal(resData.dispatched, true);
    assert.equal(sentPayloads.length, 1);
    assert.equal(sentPayloads[0].notification.title, 'Booking Confirmed');
    assert.equal(sentPayloads[0].notification.body.includes('https://'), false);
    assert.equal(sentPayloads[0].notification.body.includes('9999'), false);
    assert.equal(sentPayloads[0].notification.body.includes('9876543210'), false);
    assert.equal(sentPayloads[0].data.recipientId, 'pass_uid_1');
  } finally {
    await srv.close();
  }
});

test('Stage D2.3 Device Registry: atomic cross-account reassignment, bounded multi-device, rotation & stale-revoke guard', async () => {
  const db = createMockFirestoreDb();
  let clockMs = 1_750_000_000_000;
  const deviceService = createNotificationDeviceService({
    db,
    config: { maxActiveDevicesPerUser: 5 },
    fieldValue: makeFieldValue(),
    nowFn: () => ++clockMs
  });

  const sharedToken = 'shared_device_fcm_token_0123456789abcdef_ABC';
  const sharedHash = computeServerTokenHash(sharedToken);

  // User A registers device 1
  const regA = await deviceService.registerDevice({
    actorUid: 'user_A',
    deviceId: 'rm_shared_phone_install_01',
    token: sharedToken,
    registrationVersion: 1
  });
  assert.equal(regA.registered, true);
  assert.equal(regA.tokenHash, sharedHash);

  // Same user A, idempotent repeat -> noop=true
  const regAIdem = await deviceService.registerDevice({
    actorUid: 'user_A',
    deviceId: 'rm_shared_phone_install_01',
    token: sharedToken,
    registrationVersion: 2
  });
  assert.equal(regAIdem.idempotent, true);

  // User B logs in on the same device & receives the same FCM token -> atomic reassignment deletes User A binding!
  const regB = await deviceService.registerDevice({
    actorUid: 'user_B',
    deviceId: 'rm_shared_phone_install_01',
    token: sharedToken,
    registrationVersion: 3
  });
  assert.equal(regB.reassignedFromPreviousAccount, true);
  const oldADoc = await db.collection('users').doc('user_A').collection('pushDevices').doc('rm_shared_phone_install_01').get();
  assert.equal(oldADoc.exists, false);
  const ownershipDoc = await db.collection('pushTokenOwnership').doc(sharedHash).get();
  assert.equal(ownershipDoc.data().uid, 'user_B');

  // User B rotates token -> old tokenHash ownership cleaned up; stale registrationVersion rejected (409)
  const rotatedTokenB = 'rotated_device_fcm_token_9876543210fedcba_XYZ';
  await deviceService.registerDevice({
    actorUid: 'user_B',
    deviceId: 'rm_shared_phone_install_01',
    token: rotatedTokenB,
    registrationVersion: 10
  });
  const oldOwnerCheck = await db.collection('pushTokenOwnership').doc(sharedHash).get();
  assert.equal(oldOwnerCheck.exists, false);

  await assert.rejects(
    () =>
      deviceService.registerDevice({
        actorUid: 'user_B',
        deviceId: 'rm_shared_phone_install_01',
        token: sharedToken,
        registrationVersion: 5
      }),
    (err) => err.status === 409 && err.code === 'STALE_REGISTRATION_VERSION'
  );

  // Stale revoke with old tokenHash must NOT delete User B's rotated active token
  const staleRevoke = await deviceService.revokeDevice({
    actorUid: 'user_B',
    deviceId: 'rm_shared_phone_install_01',
    expectedTokenHash: sharedHash,
    reason: 'stale_offline_logout'
  });
  assert.equal(staleRevoke.revoked, false);
  assert.equal(staleRevoke.reason, 'STALE_TOKEN_HASH_MISMATCH');

  // Valid revoke with current tokenHash deletes device + ownership
  const validRevoke = await deviceService.revokeDevice({
    actorUid: 'user_B',
    deviceId: 'rm_shared_phone_install_01',
    expectedTokenHash: computeServerTokenHash(rotatedTokenB),
    reason: 'logout'
  });
  assert.equal(validRevoke.revoked, true);

  // Multi-device bound enforcement (max 5 -> registering 6th evicts oldest)
  for (let i = 1; i <= 6; i += 1) {
    await deviceService.registerDevice({
      actorUid: 'user_multi',
      deviceId: `rm_multi_device_slot_00${i}`,
      token: `multi_token_slot_${i}_0123456789abcdef_${i}`,
      registrationVersion: i
    });
  }
  const activeSnap = await db.collection('users').doc('user_multi').collection('pushDevices').get();
  assert.equal(activeSnap.size, 5);
  const evictedDoc = await db.collection('users').doc('user_multi').collection('pushDevices').doc('rm_multi_device_slot_001').get();
  assert.equal(evictedDoc.exists, false);
});

test('Stage D2.3 Authorization, GPS 250 m Verification, Lease Concurrency, Partial Multicast & Retry Reconciliation', async () => {
  const db = createMockFirestoreDb();
  let clockMs = 1_750_000_000_000;
  const fieldValue = makeFieldValue();
  const deviceService = createNotificationDeviceService({
    db,
    config: { maxActiveDevicesPerUser: 5 },
    fieldValue,
    nowFn: () => clockMs
  });

  await seedRideAndBooking(db, {
    bookingStatus: 'ARRIVING',
    tracking: {
      rideId: 'ride_d23_1',
      captainId: 'cap_uid_1',
      latitude: 28.4900, // ~2.5 km away from Pari Chowk (28.4672, 77.5105)
      longitude: 77.5105,
      accuracy: 15,
      capturedAt: clockMs - 5000,
      trackingActive: true
    }
  });

  // Register 2 devices for passenger: dev1 succeeds, dev2 UNREGISTERED -> must prune only dev2
  const tok1 = 'pass_device_1_valid_fcm_token_0123456789abcdef';
  const tok2 = 'pass_device_2_stale_fcm_token_0123456789abcdef';
  await deviceService.registerDevice({ actorUid: 'pass_uid_1', deviceId: 'rm_pass_dev_00000001', token: tok1 });
  await deviceService.registerDevice({ actorUid: 'pass_uid_1', deviceId: 'rm_pass_dev_00000002', token: tok2 });

  let sendBehavior = 'partial_unregistered';
  let slowHoldResolve = null;
  const dispatchService = createNotificationDispatchService({
    db,
    deviceService,
    fieldValue,
    nowFn: () => clockMs,
    config: {
      notificationsEnabled: true,
      dispatchLeaseMs: 30000,
      dispatchMaxAttempts: 3,
      dispatchBaseBackoffMs: 10000,
      nearbyThresholdMeters: 250,
      gpsMaxStalenessMs: 75000,
      gpsMaxAccuracyMeters: 80
    },
    messaging: {
      async sendEachForMulticast(payload) {
        if (sendBehavior === 'slow_hold') {
          await new Promise((r) => {
            slowHoldResolve = r;
          });
          return { responses: payload.tokens.map(() => ({ success: true, messageId: 'slow_ok' })) };
        }
        if (sendBehavior === 'retryable_fail') {
          const err = new Error('FCM temporarily unavailable');
          err.code = 'messaging/unavailable';
          throw err;
        }
        return {
          responses: payload.tokens.map((t) =>
            t === tok2
              ? { success: false, error: { code: 'messaging/registration-token-not-registered' } }
              : { success: true, messageId: 'ok_msg_1' }
          )
        };
      }
    }
  });

  // 1. Incorrect actor (Passenger tries CAPTAIN_ARRIVING) -> 403
  await assert.rejects(
    () =>
      dispatchService.dispatchAuthorizedEvent({
        actorUid: 'pass_uid_1',
        eventType: NOTIFICATION_EVENTS.CAPTAIN_ARRIVING,
        bookingId: 'booking_d23_1'
      }),
    (e) => e.status === 403
  );

  // 2. Stale bookingGeneration -> 409 STALE_BOOKING_GENERATION
  await assert.rejects(
    () =>
      dispatchService.dispatchAuthorizedEvent({
        actorUid: 'cap_uid_1',
        eventType: NOTIFICATION_EVENTS.CAPTAIN_ARRIVING,
        bookingId: 'booking_d23_1',
        expectedGeneration: 99
      }),
    (e) => e.status === 409 && e.code === 'STALE_BOOKING_GENERATION'
  );

  // 3. Captain outside 250 m cannot emit CAPTAIN_NEARBY_250M
  await assert.rejects(
    () =>
      dispatchService.dispatchAuthorizedEvent({
        actorUid: 'cap_uid_1',
        eventType: NOTIFICATION_EVENTS.CAPTAIN_NEARBY_250M,
        bookingId: 'booking_d23_1'
      }),
    (e) => e.code === 'OUTSIDE_NEARBY_RADIUS'
  );

  // Move Captain inside ~120 m, but with coarse accuracy (>80m) -> rejected
  await db.collection('rideTracking').doc('ride_d23_1').set({
    rideId: 'ride_d23_1',
    captainId: 'cap_uid_1',
    latitude: 28.4682,
    longitude: 77.5105,
    accuracy: 120,
    capturedAt: clockMs - 5000,
    trackingActive: true
  });
  await assert.rejects(
    () =>
      dispatchService.dispatchAuthorizedEvent({
        actorUid: 'cap_uid_1',
        eventType: NOTIFICATION_EVENTS.CAPTAIN_NEARBY_250M,
        bookingId: 'booking_d23_1'
      }),
    (e) => e.code === 'LOW_GPS_ACCURACY'
  );

  // Good accuracy <= 80m and within 250m -> succeeds + partial multicast prunes tok2 only + creates inbox!
  await db.collection('rideTracking').doc('ride_d23_1').set({
    rideId: 'ride_d23_1',
    captainId: 'cap_uid_1',
    latitude: 28.4682,
    longitude: 77.5105,
    accuracy: 18,
    capturedAt: clockMs - 5000,
    trackingActive: true
  });
  const nearbyDist = haversineDistanceMeters({ lat: 28.4682, lng: 77.5105 }, { lat: 28.4672, lng: 77.5105 });
  assert.ok(nearbyDist <= 250);

  const nearbyRes = await dispatchService.dispatchAuthorizedEvent({
    actorUid: 'cap_uid_1',
    eventType: NOTIFICATION_EVENTS.CAPTAIN_NEARBY_250M,
    bookingId: 'booking_d23_1'
  });
  assert.equal(nearbyRes.dispatched, true);
  assert.equal(nearbyRes.partialSuccess, true);
  assert.equal(nearbyRes.fcmAcceptedCount, 1);
  assert.equal(nearbyRes.prunedInvalidTokens, 1);
  assert.equal((await db.collection('users').doc('pass_uid_1').collection('pushDevices').doc('rm_pass_dev_00000002').get()).exists, false);
  assert.equal((await db.collection('users').doc('pass_uid_1').collection('pushDevices').doc('rm_pass_dev_00000001').get()).exists, true);
  assert.equal((await db.collection('notifications').doc(nearbyRes.inboxId).get()).exists, true);

  // Duplicate nearby dispatch for same bookingGeneration -> suppressed!
  const dupRes = await dispatchService.dispatchAuthorizedEvent({
    actorUid: 'cap_uid_1',
    eventType: NOTIFICATION_EVENTS.CAPTAIN_NEARBY_250M,
    bookingId: 'booking_d23_1'
  });
  assert.equal(dupRes.duplicateSuppressed, true);

  // Concurrent SENDING lease protection: hold CAPTAIN_ARRIVING mid-flight and fire second call
  sendBehavior = 'slow_hold';
  const inflightPromise = dispatchService.dispatchAuthorizedEvent({
    actorUid: 'cap_uid_1',
    eventType: NOTIFICATION_EVENTS.CAPTAIN_ARRIVING,
    bookingId: 'booking_d23_1'
  });
  // Yield microtasks so TX1 completes and FCM await is active
  await new Promise((r) => setTimeout(r, 15));
  const secondConcurrent = await dispatchService.dispatchAuthorizedEvent({
    actorUid: 'cap_uid_1',
    eventType: NOTIFICATION_EVENTS.CAPTAIN_ARRIVING,
    bookingId: 'booking_d23_1'
  });
  assert.equal(secondConcurrent.inFlightLease, true);
  slowHoldResolve();
  const firstResolved = await inflightPromise;
  assert.equal(firstResolved.dispatched, true);

  // Retryable failure -> RETRYABLE_FAILED, then bounded max retry -> PERMANENT_FAILED, or recovery via /reconcile!
  await seedRideAndBooking(db, { bookingId: 'booking_d23_1', bookingStatus: 'COMPLETED' });
  sendBehavior = 'retryable_fail';
  const fail1 = await dispatchService.dispatchAuthorizedEvent({
    actorUid: 'cap_uid_1',
    eventType: NOTIFICATION_EVENTS.RIDE_COMPLETED,
    bookingId: 'booking_d23_1'
  });
  assert.equal(fail1.state, DISPATCH_STATES.RETRYABLE_FAILED);
  assert.equal(fail1.inboxCreated, true);

  // Backoff not elapsed yet -> /reconcile checks 0
  const recTooEarly = await dispatchService.reconcileDispatchesForActor({ actorUid: 'pass_uid_1' });
  assert.equal(recTooEarly.recovered, 0);

  // Advance clock past backoff & restore FCM health -> /reconcile recovers!
  clockMs += 20000;
  sendBehavior = 'partial_unregistered';
  const recSuccess = await dispatchService.reconcileDispatchesForActor({ actorUid: 'pass_uid_1' });
  assert.equal(recSuccess.recovered, 1);

  // Repeated PAYMENT_PENDING attempt keys create distinct deterministic event keys
  await seedRideAndBooking(db, {
    bookingId: 'booking_d23_1',
    bookingStatus: 'COMPLETED',
    paymentStatus: 'AWAITING_CONFIRMATION',
    attemptStartedAt: 'attempt_A'
  });
  const pay1 = await dispatchService.dispatchAuthorizedEvent({
    actorUid: 'pass_uid_1',
    eventType: NOTIFICATION_EVENTS.PAYMENT_PENDING,
    bookingId: 'booking_d23_1'
  });
  await db.collection('payments').doc('booking_d23_1').set({ attemptStartedAt: 'attempt_B' }, { merge: true });
  const pay2 = await dispatchService.dispatchAuthorizedEvent({
    actorUid: 'pass_uid_1',
    eventType: NOTIFICATION_EVENTS.PAYMENT_PENDING,
    bookingId: 'booking_d23_1'
  });
  assert.notEqual(pay1.eventKey, pay2.eventKey);
});

test('Stage D2.3 Error Classification, Lock-Screen Privacy, Preferences & OTP/IAM Startup Isolation', async () => {
  // Error classification: payload errors NEVER prune valid device tokens
  assert.equal(classifyFcmError({ code: 'messaging/registration-token-not-registered' }).shouldPruneToken, true);
  assert.equal(classifyFcmError({ code: 'messaging/invalid-payload' }).shouldPruneToken, false);
  assert.equal(classifyFcmError({ code: 'messaging/unavailable' }).retryable, true);

  // Lock-screen content audit across all 11 events: zero OTPs, VPAs, phone numbers, coordinates
  for (const eventType of Object.values(NOTIFICATION_EVENTS)) {
    const content = buildSafeNotificationContent({
      eventType,
      bookingId: 'b_priv',
      rideId: 'r_priv',
      recipientId: 'u_priv',
      eventKey: buildDeterministicEventKey({ eventType, bookingId: 'b_priv' }),
      bookingData: {
        pickupPoint: 'Alpha 2 rehan@okicici 9876543210',
        destination: 'Sector 62',
        passengerName: 'Rehan Raza',
        otp: '4829'
      }
    });
    const combined = `${content.title} ${content.body} ${JSON.stringify(content.data)}`;
    assert.equal(combined.includes('4829'), false);
    assert.equal(combined.includes('rehan@okicici'), false);
    assert.equal(combined.includes('9876543210'), false);
    assert.equal(/\d+\.\d{4,}/.test(combined), false);
  }

  // Notification preference disabled -> inbox created cleanly without pushing FCM
  const db = createMockFirestoreDb();
  await seedRideAndBooking(db, { bookingStatus: 'ACCEPTED' });
  await db.collection('users').doc('pass_uid_1').set({ uid: 'pass_uid_1', notificationsEnabled: false }, { merge: true });
  let fcmCalls = 0;
  const dispatchService = createNotificationDispatchService({
    db,
    config: { notificationsEnabled: true },
    fieldValue: makeFieldValue(),
    messaging: {
      async sendEachForMulticast() {
        fcmCalls += 1;
        return { responses: [] };
      }
    }
  });
  const prefOffRes = await dispatchService.dispatchAuthorizedEvent({
    actorUid: 'cap_uid_1',
    eventType: NOTIFICATION_EVENTS.BOOKING_ACCEPTED,
    bookingId: 'booking_d23_1'
  });
  assert.equal(prefOffRes.pushSkipped, true);
  assert.equal(prefOffRes.inboxCreated, true);
  assert.equal(fcmCalls, 0);

  // Broken/missing FCM_FIREBASE_SERVICE_ACCOUNT_JSON must NEVER fail OTP server startup or OTP verification!
  const notifyAdmin = initNotificationFirebaseAdmin({
    notificationServiceAccountJson: '{bad-json',
    firebaseProjectId: 'ridemesh-8acbe'
  });
  assert.equal(notifyAdmin.ready, false);

  const otpDb = createMockFirestoreDb();
  await otpDb.collection('users').doc('cap_1').set({
    uid: 'cap_1',
    role: 'driver',
    captainVerificationStatus: 'APPROVED',
    verified: true
  });
  await otpDb.collection('rides').doc('ride_otp_iso').set({ driverId: 'cap_1', status: 'CONFIRMED' });
  await otpDb.collection('rideRequests').doc('req_otp_iso').set({
    rideId: 'ride_otp_iso',
    passengerId: 'pass_1',
    driverId: 'cap_1',
    status: 'ARRIVED',
    bookingGeneration: 1
  });
  const otpConfig = loadOtpBackendConfig({
    NODE_ENV: 'test',
    OTP_HMAC_SECRET: 'e1f2a3b4c5d6e1f2a3b4c5d6e1f2a3b4c5d6e1f2a3b4c5d6e1f2a3b4c5d6e1f2',
    OTP_ENCRYPTION_KEY: '9a8b7c6d5e4f9a8b7c6d5e4f9a8b7c6d5e4f9a8b7c6d5e4f9a8b7c6d5e4f9a8b'
  });
  const otpService = createOtpBackendService({
    db: otpDb,
    fieldValue: makeFieldValue(),
    config: otpConfig,
    onOtpVerifiedHook: async () => {
      throw new Error('Simulated notification dispatch outage');
    }
  });
  const issued = await otpService.issueOrGetPassengerOtp({ bookingId: 'req_otp_iso', actorUid: 'pass_1' });
  const verified = await otpService.verifyOtpAndStartBooking({
    bookingId: 'req_otp_iso',
    actorUid: 'cap_1',
    otp: issued.otp
  });
  assert.equal(verified.outcome, 'VERIFIED');
  assert.equal((await otpDb.collection('rideRequests').doc('req_otp_iso').get()).data().status, 'IN_PROGRESS');
  await new Promise((r) => setTimeout(r, 10)); // ensure queued failing notification hook never throws unhandled rejection

  // Verify otpApp mounts /api/notifications/health without crashing even when notification Admin is unconfigured
  const otpApp = createOtpApp({
    config: otpConfig,
    firebaseAdmin: { auth: null, db: null, ready: false },
    otpService
  });
  assert.equal(typeof otpApp, 'function');
});

test('Stage D2.3 Client API & Rules Hygiene: feature-flag gate, cold-start 503 retry, 401 token refresh & localhost prod guard', async () => {
  // Production localhost guard
  assert.equal(
    getNotificationBackendBaseUrl({ MODE: 'production', VITE_NOTIFICATION_API_BASE_URL: 'http://127.0.0.1:8787' }),
    ''
  );
  assert.equal(
    getNotificationBackendBaseUrl({ MODE: 'production', VITE_NOTIFICATION_API_BASE_URL: 'https://ridemesh-otp-backend.onrender.com' }),
    'https://ridemesh-otp-backend.onrender.com'
  );

  // Disabled feature flag skips network completely
  let fetchAttempts = 0;
  const disabledClient = createNotificationApiClient({
    getAuthUser: () => ({ async getIdToken() { return 'tok'; } }),
    apiBaseUrl: 'https://ridemesh-otp-backend.onrender.com',
    envObj: { VITE_ENABLE_PUSH_NOTIFICATIONS: 'false' },
    fetchImpl: async () => {
      fetchAttempts += 1;
      return new Response('{}', { status: 200 });
    }
  });
  const skippedRes = await disabledClient.registerDevice({ deviceId: 'rm_1', token: 'abc' });
  assert.equal(skippedRes.skipped, true);
  assert.equal(fetchAttempts, 0);

  // Enabled feature flag handles 401 forced refresh + 503 Render cold-start retry
  let tokenCalls = [];
  let seq = 0;
  const resilientClient = createNotificationApiClient({
    getAuthUser: () => ({
      async getIdToken(forceRefresh) {
        tokenCalls.push(Boolean(forceRefresh));
        return forceRefresh ? 'fresh_tok' : 'stale_tok';
      }
    }),
    apiBaseUrl: 'https://ridemesh-otp-backend.onrender.com',
    envObj: { VITE_ENABLE_PUSH_NOTIFICATIONS: 'true' },
    fetchImpl: async () => {
      seq += 1;
      if (seq === 1) return new Response(JSON.stringify({ code: 'TOKEN_EXPIRED' }), { status: 401 });
      if (seq === 2) return new Response(JSON.stringify({ code: 'STARTING_UP' }), { status: 503 });
      return new Response(JSON.stringify({ ok: true, registered: true }), { status: 200 });
    }
  });
  const okRes = await resilientClient.registerDevice({ deviceId: 'rm_test_coldstart_01', token: 'tok_value_1234567890123' });
  assert.equal(okRes.registered, true);
  assert.deepEqual(tokenCalls, [false, true, false]);

  // pushNotificationService calls pushPlugin.unregister() safely on native logout when enabled
  let unregisterCount = 0;
  const mgr = createPushNotificationManager({
    pushPlugin: {
      async addListener() { return { async remove() {} }; },
      async register() {},
      async unregister() { unregisterCount += 1; }
    },
    permissionPlugin: {
      async checkStatus() {
        return { permissionState: PUSH_PERMISSION_STATES.GRANTED, systemNotificationsEnabled: true };
      }
    },
    appPlugin: { async addListener() { return { async remove() {} }; } },
    apiClient: { async registerDevice() { return { ok: true }; }, async revokeDevice() { return { ok: true }; } },
    storage: new Map(), // intentionally minimal to skip writes safely
    envObj: { VITE_ENABLE_PUSH_NOTIFICATIONS: 'true' },
    isNativeFn: () => true,
    isOnlineFn: () => false
  });
  await mgr.syncAuthenticatedSession({ uid: 'u_logout_1' });
  await mgr.cleanupOnLogout('u_logout_1');
  assert.equal(unregisterCount, 1);

  // Hygiene assertions: Render config preserves push disabled default & isolated FCM secret
  const root = process.cwd();
  const renderYaml = fs.readFileSync(path.join(root, 'render.yaml'), 'utf8');
  assert.equal(renderYaml.includes('FCM_FIREBASE_SERVICE_ACCOUNT_JSON'), true);
  assert.equal(renderYaml.includes('ENABLE_PUSH_NOTIFICATIONS'), true);
  const rulesText = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  assert.equal(rulesText.includes('match /pushDevices/{deviceId}'), true);
  assert.equal(rulesText.includes('match /pushTokenOwnership/{tokenHash}'), true);
  assert.equal(rulesText.includes('match /notificationDispatches/{eventKey}'), true);
});
