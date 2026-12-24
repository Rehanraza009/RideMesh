// ==============================================================================
// STAGE D1 OTP AUTOMATED TEST SUITE
// Covers: CSPRNG leading-zero preservation, HKDF+HMAC-SHA-256 verification,
// AES-256-GCM Passenger recovery, rebook invalidation, persistent attempt limits
// & cooldowns, replacement rules, expiry, replay/concurrency, isolated Express
// server routes, Razorpay isolation, and cold-start client recovery.
// ==============================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  computeBookingOtpHmac,
  decryptOtpForRecovery,
  encryptOtpForRecovery,
  generateFourDigitOtp,
  isValidFourDigitOtp,
  verifyBookingOtpHmac
} from '../server/src/otpCrypto.js';
import {
  BOOKING_OTPS_COLLECTION,
  OTP_STATUS,
  OtpHttpError,
  createOtpBackendService
} from '../server/src/otpBackendService.js';
import { createOtpApp } from '../server/src/otpApp.js';
import { loadOtpBackendConfig } from '../server/src/config.js';
import {
  callOtpBackend,
  createOtpClient,
  getOtpBackendBaseUrl
} from '../src/services/otpApiClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function makeOtpTestConfig(overrides = {}) {
  return loadOtpBackendConfig({
    NODE_ENV: 'test',
    OTP_HMAC_SECRET: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
    OTP_ENCRYPTION_KEY: 'f0e1d2c3b4a5f0e1d2c3b4a5f0e1d2c3b4a5f0e1d2c3b4a5f0e1d2c3b4a5f0e1',
    OTP_MAX_ATTEMPTS: '5',
    OTP_LOCKOUT_SECONDS: '300',
    OTP_TTL_SECONDS: '21600',
    OTP_REPLACE_COOLDOWN_SECONDS: '30',
    OTP_MAX_REPLACEMENTS: '5',
    ...overrides
  });
}

function createInMemoryTransactionalDb(seedCollections = {}) {
  const store = new Map();
  for (const [colName, docs] of Object.entries(seedCollections)) {
    const map = new Map();
    for (const [id, data] of Object.entries(docs || {})) {
      map.set(id, structuredClone(data));
    }
    store.set(colName, map);
  }

  function ensureCol(colName) {
    if (!store.has(colName)) store.set(colName, new Map());
    return store.get(colName);
  }

  function makeRef(colName, docId) {
    return {
      colName,
      docId,
      async get() {
        const col = ensureCol(colName);
        const exists = col.has(docId);
        return {
          exists,
          id: docId,
          data: () => (exists ? structuredClone(col.get(docId)) : undefined)
        };
      }
    };
  }

  let txQueue = Promise.resolve();

  const db = {
    collection(colName) {
      return {
        doc: (docId) => makeRef(colName, docId)
      };
    },
    _dump(colName, docId) {
      const col = ensureCol(colName);
      return col.has(docId) ? structuredClone(col.get(docId)) : null;
    },
    async runTransaction(fn) {
      const run = txQueue.then(async () => {
        const pendingWrites = [];
        const tx = {
          async get(ref) {
            return ref.get();
          },
          set(ref, data) {
            pendingWrites.push({ op: 'set', ref, data: structuredClone(data) });
          },
          update(ref, partial) {
            pendingWrites.push({ op: 'update', ref, data: structuredClone(partial) });
          }
        };
        const result = await fn(tx);
        for (const w of pendingWrites) {
          const col = ensureCol(w.ref.colName);
          if (w.op === 'set') {
            col.set(w.ref.docId, w.data);
          } else {
            const cur = col.get(w.ref.docId) || {};
            col.set(w.ref.docId, { ...cur, ...w.data });
          }
        }
        return result;
      });
      txQueue = run.catch(() => {});
      return run;
    }
  };
  return db;
}

function seedStandardRideDb({ status1 = 'ARRIVED', status2 = 'ARRIVED', gen1 = 1 } = {}) {
  return createInMemoryTransactionalDb({
    users: {
      pass_1: { uid: 'pass_1', role: 'passenger' },
      pass_2: { uid: 'pass_2', role: 'passenger' },
      cap_1: { uid: 'cap_1', role: 'driver', verified: true, captainVerificationStatus: 'APPROVED', upiId: 'cap1@okaxis' },
      cap_pending: { uid: 'cap_pending', role: 'driver', verified: false, captainVerificationStatus: 'VERIFICATION_PENDING' },
      cap_other: { uid: 'cap_other', role: 'driver', verified: true, captainVerificationStatus: 'APPROVED' }
    },
    rides: {
      ride_shared_1: {
        id: 'ride_shared_1',
        driverId: 'cap_1',
        status: 'CONFIRMED',
        availableSeats: 0,
        occupiedSeats: 2
      }
    },
    rideRequests: {
      ride_shared_1_pass_1: {
        id: 'ride_shared_1_pass_1',
        rideId: 'ride_shared_1',
        passengerId: 'pass_1',
        driverId: 'cap_1',
        status: status1,
        bookingGeneration: gen1,
        seatsRequested: 1,
        estimatedCost: 60
      },
      ride_shared_1_pass_2: {
        id: 'ride_shared_1_pass_2',
        rideId: 'ride_shared_1',
        passengerId: 'pass_2',
        driverId: 'cap_1',
        status: status2,
        bookingGeneration: 1,
        seatsRequested: 1,
        estimatedCost: 75
      }
    }
  });
}

test('Stage D1 OTP Crypto: CSPRNG 4-digit leading zeros, domain-bound HMAC & AES-GCM recovery', () => {
  for (let i = 0; i < 60; i += 1) {
    const code = generateFourDigitOtp();
    assert.equal(isValidFourDigitOtp(code), true);
    assert.equal(code.length, 4);
  }

  const cfg = makeOtpTestConfig();
  const binding = {
    bookingId: 'ride_1_pass_1',
    bookingGeneration: 2,
    rideId: 'ride_1',
    passengerId: 'pass_1',
    captainId: 'cap_1'
  };
  const leadingZeroOtp = '0042';
  const digest = computeBookingOtpHmac({ hmacSecret: cfg.otpHmacSecret, ...binding, otp: leadingZeroOtp });

  assert.equal(
    verifyBookingOtpHmac({ hmacSecret: cfg.otpHmacSecret, expectedHmacHex: digest, ...binding, otp: '0042' }),
    true
  );
  assert.equal(
    verifyBookingOtpHmac({ hmacSecret: cfg.otpHmacSecret, expectedHmacHex: digest, ...binding, otp: '42' }),
    false
  );
  assert.equal(
    verifyBookingOtpHmac({
      hmacSecret: cfg.otpHmacSecret,
      expectedHmacHex: digest,
      ...binding,
      bookingGeneration: 1,
      otp: '0042'
    }),
    false
  );

  const cipher = encryptOtpForRecovery({
    encryptionKey: cfg.otpEncryptionKey,
    otp: '0007',
    bookingId: 'ride_1_pass_1',
    bookingGeneration: 2,
    passengerId: 'pass_1'
  });
  assert.notEqual(cipher.data, '0007');
  assert.equal(
    decryptOtpForRecovery({
      encryptionKey: cfg.otpEncryptionKey,
      recoveryCiphertext: cipher,
      bookingId: 'ride_1_pass_1',
      bookingGeneration: 2,
      passengerId: 'pass_1'
    }),
    '0007'
  );
  // Wrong AAD / Passenger ID must fail authentication tag
  assert.throws(() =>
    decryptOtpForRecovery({
      encryptionKey: cfg.otpEncryptionKey,
      recoveryCiphertext: cipher,
      bookingId: 'ride_1_pass_1',
      bookingGeneration: 2,
      passengerId: 'pass_attacker'
    })
  );
});

test('Stage D1 OTP Service: issuance, recovery, attempt persistence, cooldown & replacement guards', async () => {
  let now = 1_700_000_000_000;
  const db = seedStandardRideDb({ status1: 'ARRIVED' });
  const cfg = makeOtpTestConfig();
  const codes = ['0007', '0409', '8812'];
  let idx = 0;

  const svc = createOtpBackendService({
    db,
    config: cfg,
    nowMsFn: () => now,
    otpGenerator: () => codes[idx++ % codes.length]
  });

  // Concurrent issuance returns single shared leading-zero OTP ('0007') without duplicates
  const [rA, rB] = await Promise.all([
    svc.issueOrGetPassengerOtp({ bookingId: 'ride_shared_1_pass_1', actorUid: 'pass_1' }),
    svc.issueOrGetPassengerOtp({ bookingId: 'ride_shared_1_pass_1', actorUid: 'pass_1' })
  ]);
  assert.equal(rA.otp, '0007');
  assert.equal(rB.otp, '0007');

  // Stored Firestore OTP doc NEVER holds plaintext OTP
  const storedOtp = db._dump(BOOKING_OTPS_COLLECTION, 'ride_shared_1_pass_1');
  assert.equal(JSON.stringify(storedOtp).includes('0007'), false);
  assert.equal(storedOtp.status, OTP_STATUS.ACTIVE);

  // Authorized Passenger recovery across app restart returns '0007'; outsider & Captain blocked
  const recovered = await svc.getPassengerOtp({ bookingId: 'ride_shared_1_pass_1', actorUid: 'pass_1' });
  assert.equal(recovered.otp, '0007');
  await assert.rejects(
    () => svc.getPassengerOtp({ bookingId: 'ride_shared_1_pass_1', actorUid: 'cap_1' }),
    (e) => e instanceof OtpHttpError && e.code === 'UNAUTHORIZED_PASSENGER'
  );
  await assert.rejects(
    () => svc.getPassengerOtp({ bookingId: 'ride_shared_1_pass_1', actorUid: 'pass_2' }),
    (e) => e instanceof OtpHttpError && e.code === 'UNAUTHORIZED_PASSENGER'
  );

  // Wrong OTP increments & persists failedAttempts even after request fails (1..3)
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await assert.rejects(
      () => svc.verifyOtpAndStartBooking({ bookingId: 'ride_shared_1_pass_1', actorUid: 'cap_1', otp: '1111' }),
      (e) => e instanceof OtpHttpError && e.code === 'INVALID_OTP' && e.extra.failedAttempts === attempt
    );
  }
  assert.equal(db._dump(BOOKING_OTPS_COLLECTION, 'ride_shared_1_pass_1').failedAttempts, 3);

  // Replacing OTP after cooldown invalidates '0007' AND preserves failedAttempts=3 (cannot reset limit!)
  now += 31_000;
  const replaced = await svc.issueOrGetPassengerOtp({
    bookingId: 'ride_shared_1_pass_1',
    actorUid: 'pass_1',
    replace: true
  });
  assert.equal(replaced.otp, '0409');
  assert.equal(replaced.failedAttempts, 3);

  // Old OTP '0007' is now rejected cleanly (attempt #4), and attempt #5 triggers persistent lockout!
  await assert.rejects(
    () => svc.verifyOtpAndStartBooking({ bookingId: 'ride_shared_1_pass_1', actorUid: 'cap_1', otp: '0007' }),
    (e) => e instanceof OtpHttpError && e.code === 'INVALID_OTP' && e.extra.failedAttempts === 4
  );
  await assert.rejects(
    () => svc.verifyOtpAndStartBooking({ bookingId: 'ride_shared_1_pass_1', actorUid: 'cap_1', otp: '9999' }),
    (e) => e instanceof OtpHttpError && e.code === 'OTP_LOCKED'
  );

  // Even the correct OTP '0409' AND OTP replacement are blocked while lockout is active!
  await assert.rejects(
    () => svc.verifyOtpAndStartBooking({ bookingId: 'ride_shared_1_pass_1', actorUid: 'cap_1', otp: '0409' }),
    (e) => e instanceof OtpHttpError && e.code === 'OTP_LOCKED'
  );
  await assert.rejects(
    () => svc.issueOrGetPassengerOtp({ bookingId: 'ride_shared_1_pass_1', actorUid: 'pass_1', replace: true }),
    (e) => e instanceof OtpHttpError && e.code === 'OTP_LOCKED'
  );

  // After cooldown elapses, valid OTP succeeds & consumes bookingOtps atomically
  now += 305_000;
  const started = await svc.verifyOtpAndStartBooking({
    bookingId: 'ride_shared_1_pass_1',
    actorUid: 'cap_1',
    otp: '0409',
    idempotencyKey: 'idem_req_1'
  });
  assert.equal(started.bookingStatus, 'IN_PROGRESS');
  assert.equal(db._dump(BOOKING_OTPS_COLLECTION, 'ride_shared_1_pass_1').recoveryCiphertext, null);
  assert.equal(db._dump(BOOKING_OTPS_COLLECTION, 'ride_shared_1_pass_1').status, OTP_STATUS.CONSUMED);

  // Shared-ride isolation: pass_2 stays ARRIVED while pass_1 started!
  assert.equal(db._dump('rideRequests', 'ride_shared_1_pass_2').status, 'ARRIVED');
  assert.notEqual(db._dump('rideRequests', 'ride_shared_1_pass_2').otpVerified, true);

  // Same idempotencyKey recovers dropped-response start; new replay attempt is rejected!
  const recoveredStart = await svc.verifyOtpAndStartBooking({
    bookingId: 'ride_shared_1_pass_1',
    actorUid: 'cap_1',
    otp: '0409',
    idempotencyKey: 'idem_req_1'
  });
  assert.equal(recoveredStart.outcome, 'RECOVERED');
  await assert.rejects(
    () => svc.verifyOtpAndStartBooking({ bookingId: 'ride_shared_1_pass_1', actorUid: 'cap_1', otp: '0409', idempotencyKey: 'other_key' }),
    (e) => e instanceof OtpHttpError && e.code === 'OTP_ALREADY_CONSUMED'
  );
});

test('Stage D1 OTP Rebooking, Expiry, Concurrency & Cross-Account Isolation', async () => {
  let now = 1_700_500_000_000;
  const db = seedStandardRideDb({ status1: 'ARRIVED', status2: 'ARRIVED', gen1: 1 });
  const cfg = makeOtpTestConfig({ OTP_TTL_SECONDS: '300' });
  const otpList = ['1204', '5608', '9901'];
  let idx = 0;

  const svc = createOtpBackendService({
    db,
    config: cfg,
    nowMsFn: () => now,
    otpGenerator: () => otpList[idx++ % otpList.length]
  });

  // 1. Issue gen=1 OTP '1204' for pass_1 & '5608' for pass_2
  const p1Otp = await svc.issueOrGetPassengerOtp({ bookingId: 'ride_shared_1_pass_1', actorUid: 'pass_1' });
  const p2Otp = await svc.issueOrGetPassengerOtp({ bookingId: 'ride_shared_1_pass_2', actorUid: 'pass_2' });
  assert.equal(p1Otp.otp, '1204');
  assert.equal(p2Otp.otp, '5608');

  // Unassigned / pending captains cannot verify OTP
  await assert.rejects(
    () => svc.verifyOtpAndStartBooking({ bookingId: 'ride_shared_1_pass_1', actorUid: 'cap_other', otp: '1204' }),
    (e) => e instanceof OtpHttpError && e.code === 'UNAUTHORIZED_CAPTAIN'
  );
  // Pending booking cannot issue OTP
  await db.runTransaction(async (tx) => {
    tx.update(db.collection('rideRequests').doc('ride_shared_1_pass_1'), { status: 'PENDING' });
  });
  await assert.rejects(
    () => svc.issueOrGetPassengerOtp({ bookingId: 'ride_shared_1_pass_1', actorUid: 'pass_1' }),
    (e) => e instanceof OtpHttpError && e.code === 'BOOKING_NOT_ACCEPTED'
  );

  // Rebook generation 2 invalidates '1204' and issues fresh OTP '9901'
  await db.runTransaction(async (tx) => {
    tx.update(db.collection('rideRequests').doc('ride_shared_1_pass_1'), {
      status: 'ARRIVED',
      bookingGeneration: 2
    });
  });
  const gen2Otp = await svc.issueOrGetPassengerOtp({ bookingId: 'ride_shared_1_pass_1', actorUid: 'pass_1' });
  assert.equal(gen2Otp.otp, '9901');
  assert.equal(gen2Otp.bookingGeneration, 2);

  // Cross-booking check: pass_2 OTP '5608' rejected on pass_1 booking
  await assert.rejects(
    () => svc.verifyOtpAndStartBooking({ bookingId: 'ride_shared_1_pass_1', actorUid: 'cap_1', otp: '5608' }),
    (e) => e instanceof OtpHttpError && e.code === 'INVALID_OTP'
  );

  // Expiry check on pass_2 booking after TTL
  now += 301_000;
  await assert.rejects(
    () => svc.verifyOtpAndStartBooking({ bookingId: 'ride_shared_1_pass_2', actorUid: 'cap_1', otp: '5608' }),
    (e) => e instanceof OtpHttpError && e.code === 'OTP_EXPIRED'
  );

  // Concurrent verification race on gen2Otp ('9901'): only 1 request consumes OTP, duplicate rejected cleanly!
  now = 1_700_500_050_000;
  const race = await Promise.allSettled([
    svc.verifyOtpAndStartBooking({ bookingId: 'ride_shared_1_pass_1', actorUid: 'cap_1', otp: '9901', idempotencyKey: 'k1' }),
    svc.verifyOtpAndStartBooking({ bookingId: 'ride_shared_1_pass_1', actorUid: 'cap_1', otp: '9901', idempotencyKey: 'k2' })
  ]);
  assert.equal(race.filter((x) => x.status === 'fulfilled').length, 1);
  assert.equal(race.filter((x) => x.status === 'rejected' && x.reason?.code === 'OTP_ALREADY_CONSUMED').length, 1);
});

test('Stage D1 OTP HTTP Server Isolation & Cold-Start Client Recovery', async () => {
  const db = seedStandardRideDb({ status1: 'ARRIVED' });
  const cfg = makeOtpTestConfig();
  const app = createOtpApp({
    config: cfg,
    adminAuth: {
      async verifyIdToken(token) {
        if (token === 'tok_pass_1') return { uid: 'pass_1' };
        if (token === 'tok_cap_1') return { uid: 'cap_1' };
        throw new Error('Invalid token');
      }
    },
    db
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    // Health succeeds cleanly with Cache-Control: no-store
    const healthRes = await fetch(`${baseUrl}/api/otp/health`);
    assert.equal(healthRes.status, 200);
    assert.match(healthRes.headers.get('cache-control') || '', /no-store/i);
    const healthBody = await healthRes.json();
    assert.equal(healthBody.service, 'ridemesh-otp-backend');
    assert.equal(healthBody.sparkPlanCompatible, true);

    // Strictly isolated: Razorpay endpoints MUST return 404 on OTP backend
    const rzpProbe = await fetch(`${baseUrl}/api/payments/razorpay/health`);
    assert.equal(rzpProbe.status, 404);

    // Unauthenticated access denied
    const unauth = await fetch(`${baseUrl}/api/otp/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookingId: 'ride_shared_1_pass_1' })
    });
    assert.equal(unauth.status, 401);

    // Client issue + verify over real Express HTTP
    const passClient = createOtpClient(() => ({ async getIdToken() { return 'tok_pass_1'; } }), { apiBaseUrl: baseUrl });
    const capClient = createOtpClient(() => ({ async getIdToken() { return 'tok_cap_1'; } }), { apiBaseUrl: baseUrl });

    const issued = await passClient.issueOrGetPassengerOtp({ bookingId: 'ride_shared_1_pass_1' });
    assert.equal(isValidFourDigitOtp(issued.otp), true);
    const verified = await capClient.verifyOtpAndStartBooking({
      bookingId: 'ride_shared_1_pass_1',
      otp: issued.otp
    });
    assert.equal(verified.bookingStatus, 'IN_PROGRESS');

    // Cold-start 503 waking retry recovers on second attempt automatically
    let flakyAttempt = 0;
    const coldRes = await callOtpBackend('/api/otp/health-check', {
      method: 'GET',
      apiBaseUrl: baseUrl,
      authUser: { async getIdToken() { return 'tok_pass_1'; } },
      retryDelayMs: 10,
      maxColdStartRetries: 1,
      fetchImpl: async () => {
        flakyAttempt += 1;
        if (flakyAttempt === 1) {
          return new Response(JSON.stringify({ ok: false, message: 'Starting' }), { status: 503 });
        }
        return new Response(JSON.stringify({ ok: true, otp: '0099' }), { status: 200 });
      }
    });
    assert.equal(flakyAttempt, 2);
    assert.equal(coldRes.otp, '0099');

    // Production localhost safeguard: never accepts localhost URL in production env
    assert.equal(
      getOtpBackendBaseUrl({ MODE: 'production', VITE_OTP_API_BASE_URL: 'http://localhost:8788' }),
      ''
    );
    assert.equal(
      getOtpBackendBaseUrl({ MODE: 'production', VITE_OTP_API_BASE_URL: 'https://ridemesh-otp.onrender.com/' }),
      'https://ridemesh-otp.onrender.com'
    );

    // Deployment & credential hygiene checks
    const renderYaml = fs.readFileSync(path.join(rootDir, 'render.yaml'), 'utf8');
    assert.equal(renderYaml.includes('plan: free'), true);
    assert.equal(renderYaml.includes('startCommand: npm run start:otp'), true);
    assert.equal(renderYaml.includes('sync: false'), true);

    const rulesSrc = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
    assert.equal(rulesSrc.includes('match /bookingOtps/{bookingId}'), true);
    assert.equal(rulesSrc.includes("resource.data.get('otpVerified', false) == true"), true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Stage D1 Scheduled Ride OTP Expiry: stays valid until scheduled departure window and expires thereafter', async () => {
  // Base time: 2026-12-24 10:00 AM IST -> 2026-12-24T04:30:00.000Z
  let now = Date.UTC(2026, 11, 24, 4, 30, 0, 0);
  const db = createInMemoryTransactionalDb({
    users: {
      pass_sched: { uid: 'pass_sched', role: 'passenger' },
      cap_sched: { uid: 'cap_sched', role: 'driver', verified: true, captainVerificationStatus: 'APPROVED' }
    },
    rides: {
      ride_tomorrow: {
        id: 'ride_tomorrow',
        driverId: 'cap_sched',
        status: 'CONFIRMED',
        timingMode: 'schedule',
        date: 'Tomorrow',
        departureTime: '08:30 AM',
        time: '08:30 AM',
        availableSeats: 1,
        occupiedSeats: 1
      }
    },
    rideRequests: {
      ride_tomorrow_pass_sched: {
        id: 'ride_tomorrow_pass_sched',
        rideId: 'ride_tomorrow',
        passengerId: 'pass_sched',
        driverId: 'cap_sched',
        status: 'ARRIVED',
        bookingGeneration: 1,
        seatsRequested: 1,
        estimatedCost: 90
      }
    }
  });
  const cfg = makeOtpTestConfig({ OTP_TTL_SECONDS: '3600' }); // 1h window after scheduled departure
  const svc = createOtpBackendService({
    db,
    config: cfg,
    nowMsFn: () => now,
    otpGenerator: () => '0314'
  });

  const issued = await svc.issueOrGetPassengerOtp({
    bookingId: 'ride_tomorrow_pass_sched',
    actorUid: 'pass_sched'
  });
  assert.equal(issued.otp, '0314');

  // 22 hours later (2026-12-25 08:00 AM IST, just before 08:30 AM scheduled departure): STILL VALID (not expired at 1h!)
  now += 22 * 60 * 60 * 1000;
  const recoveredBeforeDeparture = await svc.getPassengerOtp({
    bookingId: 'ride_tomorrow_pass_sched',
    actorUid: 'pass_sched'
  });
  assert.equal(recoveredBeforeDeparture.otp, '0314');

  // Reject non-string / object injection inputs safely
  await assert.rejects(
    () => svc.verifyOtpAndStartBooking({ bookingId: 'ride_tomorrow_pass_sched', actorUid: 'cap_sched', otp: 314 }),
    (e) => e instanceof OtpHttpError && e.code === 'INVALID_OTP_FORMAT'
  );

  // 2 hours later (2026-12-25 10:00 AM IST = 1.5h past 08:30 AM + 1h TTL): NOW EXPIRED!
  now += 2 * 60 * 60 * 1000;
  await assert.rejects(
    () => svc.verifyOtpAndStartBooking({ bookingId: 'ride_tomorrow_pass_sched', actorUid: 'cap_sched', otp: '0314' }),
    (e) => e instanceof OtpHttpError && e.code === 'OTP_EXPIRED'
  );
});
