import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut
} from 'firebase/auth';
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  getAggregateFromServer,
  sum,
  count,
  getDocs,
  onSnapshot,
  runTransaction,
  writeBatch,
  serverTimestamp
} from 'firebase/firestore';
import { runRideMatching, formatLocalTime12h } from '../src/services/matchingEngine.js';
import { resolveCoordinates } from '../src/services/geoUtils.js';
import { initFirebaseAdmin } from '../server/src/firebaseAdmin.js';
import { loadOtpBackendConfig } from '../server/src/config.js';
import { createOtpBackendService } from '../server/src/otpBackendService.js';

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'ridemesh-8acbe';

function makeClient(name) {
  const app = initializeApp(
    {
      apiKey: 'demo-emulator-key',
      authDomain: `${PROJECT_ID}.firebaseapp.com`,
      projectId: PROJECT_ID
    },
    name
  );
  const auth = getAuth(app);
  const db = getFirestore(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { app, auth, db };
}

async function expectDenied(fn, label) {
  try {
    await fn();
    assert.fail(`Expected permission-denied for: ${label}`);
  } catch (err) {
    const code = String(err?.code || err?.message || '');
    assert.ok(
      code.includes('permission-denied') || code.includes('PERMISSION_DENIED'),
      `Expected permission-denied for "${label}", got: ${code}`
    );
  }
}

async function runVerification() {
  process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
  const adminInit = initFirebaseAdmin({ firebaseProjectId: PROJECT_ID });
  if (!adminInit.ready) {
    throw new Error(`Firestore emulator verification requires Admin SDK: ${adminInit.error}`);
  }
  const otpEmulatorService = createOtpBackendService({
    db: adminInit.db,
    fieldValue: adminInit.fieldValue,
    config: loadOtpBackendConfig({
      NODE_ENV: 'test',
      FIREBASE_PROJECT_ID: PROJECT_ID,
      OTP_HMAC_SECRET: 'e1f2a3b4c5d6e1f2a3b4c5d6e1f2a3b4c5d6e1f2a3b4c5d6e1f2a3b4c5d6e1f2',
      OTP_ENCRYPTION_KEY: '9a8b7c6d5e4f9a8b7c6d5e4f9a8b7c6d5e4f9a8b7c6d5e4f9a8b7c6d5e4f9a8b',
      OTP_MAX_ATTEMPTS: '5',
      OTP_LOCKOUT_SECONDS: '300'
    })
  });

  const pClient = makeClient('passenger_client');
  const cClient = makeClient('captain_client');
  const anonClient = makeClient('anon_client');
  const outsiderClient = makeClient('outsider_client');
  const pendingCapClient = makeClient('pending_cap_client');

  async function verifyBookingViaServerOtp(requestId, passengerUidArg, captainUidArg) {
    const reqRef = doc(cClient.db, 'rideRequests', requestId);
    const snap = await getDoc(reqRef);
    const curStatus = String(snap.data()?.status || '').toUpperCase();
    if (curStatus === 'ACCEPTED' || curStatus === 'ARRIVING') {
      await setDoc(reqRef, { status: 'ARRIVED', arrivedAt: new Date().toISOString() }, { merge: true });
    }
    const issued = await otpEmulatorService.issueOrGetPassengerOtp({
      bookingId: requestId,
      actorUid: passengerUidArg
    });
    return otpEmulatorService.verifyOtpAndStartBooking({
      bookingId: requestId,
      actorUid: captainUidArg,
      otp: issued.otp
    });
  }

  let passed = 0;
  const check = async (name, fn) => {
    await fn();
    passed += 1;
    console.log(`PASS [${passed}]: ${name}`);
  };

  try {
    // 1. Unauthenticated read/write denied
    await check('Unauthenticated users cannot read or write collections', async () => {
      await expectDenied(
        () => getDoc(doc(anonClient.db, 'rides', 'any_ride')),
        'unauthenticated rides read'
      );
      await expectDenied(
        () => setDoc(doc(anonClient.db, 'users', 'fake_uid'), { uid: 'fake_uid', role: 'passenger', verified: false }),
        'unauthenticated users create'
      );
    });

    // 2. Passenger real registration + Firestore UID profile + personal edit
    let passengerUid = '';
    const passengerEmail = `passenger_${Date.now()}@ridemesh.test`;
    await check('Passenger signup creates UID profile & saves personal info edits cleanly', async () => {
      const cred = await createUserWithEmailAndPassword(pClient.auth, passengerEmail, 'RideMesh@123');
      passengerUid = cred.user.uid;
      await setDoc(doc(pClient.db, 'users', passengerUid), {
        uid: passengerUid,
        email: passengerEmail,
        fullName: 'Aarav Verma',
        phoneNumber: '+91 98111 22334',
        role: 'passenger',
        activeMode: 'passenger',
        verified: false,
        totalRides: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        serverCreatedAt: serverTimestamp(),
        serverUpdatedAt: serverTimestamp()
      });

      await setDoc(
        doc(pClient.db, 'users', passengerUid),
        {
          fullName: 'Aarav Verma Updated',
          gender: 'Male',
          address: 'Sector 62, Noida',
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );

      const snap = await getDoc(doc(pClient.db, 'users', passengerUid));
      assert.equal(snap.exists(), true);
      assert.equal(snap.data().fullName, 'Aarav Verma Updated');
      assert.equal(snap.data().role, 'passenger');
    });

    // 3. Re-authentication & wrong password error handling
    await check('Passenger sign-out, wrong-password rejection & re-login session persistence', async () => {
      await signOut(pClient.auth);
      let authFailedCleanly = false;
      try {
        await signInWithEmailAndPassword(pClient.auth, passengerEmail, 'WrongPassword1');
      } catch (err) {
        authFailedCleanly = String(err?.code || '').includes('auth/');
      }
      assert.equal(authFailedCleanly, true);

      const reCred = await signInWithEmailAndPassword(pClient.auth, passengerEmail, 'RideMesh@123');
      assert.equal(reCred.user.uid, passengerUid);
      const snap = await getDoc(doc(pClient.db, 'users', passengerUid));
      assert.equal(snap.data().address, 'Sector 62, Noida');
    });

    // 4. Captain real registration + vehicle registration (exact uppercase CAPTAIN_VERIFICATION_STATES) + duplicate/edit/security tests
    let captainUid = '';
    let captainVehicleId = '';
    const captainEmail = `captain_${Date.now()}@ridemesh.test`;
    await check('Captain signup, vehicle save (Step 3), re-save & verification_pending status work cleanly', async () => {
      const cred = await createUserWithEmailAndPassword(cClient.auth, captainEmail, 'RideMesh@123');
      captainUid = cred.user.uid;
      await setDoc(doc(cClient.db, 'users', captainUid), {
        uid: captainUid,
        email: captainEmail,
        fullName: 'Vikram Singh',
        phoneNumber: '+91 98222 33445',
        role: 'driver',
        activeMode: 'driver',
        verified: false,
        captainVerificationStatus: 'REGISTRATION_INCOMPLETE',
        totalRides: 0,
        createdAt: new Date().toISOString()
      });

      const vehRef = await addDoc(collection(cClient.db, 'vehicles'), {
        ownerId: captainUid,
        category: 'cab',
        brand: 'Maruti',
        model: 'Dzire',
        color: 'White',
        year: '2023',
        registrationNumber: 'UP16CD4321',
        registrationMasked: 'UP16****21',
        seatCapacity: 4,
        passengerCapacity: 4,
        rcNumber: 'RC16889900',
        insuranceNumber: 'POL20269900',
        photoURL: '',
        verified: false,
        verificationStatus: 'REGISTRATION_INCOMPLETE'
      });
      captainVehicleId = vehRef.id;

      // Exact users/{uid} merge performed by saveCaptainVehicle() on Step 3
      await setDoc(
        doc(cClient.db, 'users', captainUid),
        {
          role: 'driver',
          activeMode: 'driver',
          verified: false,
          activeVehicleId: captainVehicleId,
          vehicleCategory: 'cab',
          vehicle: 'Maruti Dzire (UP16****21)',
          captainVerificationStatus: 'REGISTRATION_INCOMPLETE'
        },
        { merge: true }
      );

      // Update / re-submit same vehicle doc cleanly without duplicate creation
      await setDoc(
        doc(cClient.db, 'vehicles', captainVehicleId),
        {
          ownerId: captainUid,
          color: 'Silver',
          verified: false,
          verificationStatus: 'REGISTRATION_INCOMPLETE'
        },
        { merge: true }
      );

      // Advance to VERIFICATION_PENDING
      await setDoc(
        doc(cClient.db, 'users', captainUid),
        { captainVerificationStatus: 'VERIFICATION_PENDING' },
        { merge: true }
      );

      // Editing vehicle again after VERIFICATION_PENDING safely resets to REGISTRATION_INCOMPLETE (verified remains false)
      await setDoc(
        doc(cClient.db, 'users', captainUid),
        { verified: false, captainVerificationStatus: 'REGISTRATION_INCOMPLETE' },
        { merge: true }
      );

      await setDoc(
        doc(cClient.db, 'users', captainUid),
        { captainVerificationStatus: 'VERIFICATION_PENDING' },
        { merge: true }
      );

      const snap = await getDoc(doc(cClient.db, 'users', captainUid));
      assert.equal(snap.data().captainVerificationStatus, 'VERIFICATION_PENDING');
      assert.equal(snap.data().verified, false);
      assert.equal(snap.data().activeVehicleId, captainVehicleId);
    });

    // 4b. Unauthorized or forged vehicle writes blocked
    await check('Cross-user vehicle tamper and self-verified/approved vehicle writes are denied', async () => {
      await expectDenied(
        () => addDoc(collection(pClient.db, 'vehicles'), {
          ownerId: captainUid,
          category: 'cab',
          verified: false,
          verificationStatus: 'REGISTRATION_INCOMPLETE'
        }),
        'forged ownerId on vehicle create'
      );
      await expectDenied(
        () => addDoc(collection(cClient.db, 'vehicles'), {
          ownerId: captainUid,
          category: 'cab',
          verified: true,
          verificationStatus: 'REGISTRATION_INCOMPLETE'
        }),
        'vehicle create with verified: true'
      );
      await expectDenied(
        () => addDoc(collection(cClient.db, 'vehicles'), {
          ownerId: captainUid,
          category: 'cab',
          verified: false,
          verificationStatus: 'APPROVED'
        }),
        'vehicle create with APPROVED status'
      );
      await expectDenied(
        () => setDoc(doc(pClient.db, 'vehicles', captainVehicleId), { color: 'Black' }, { merge: true }),
        'other user modifying captain vehicle'
      );
      await expectDenied(
        () => setDoc(doc(cClient.db, 'vehicles', captainVehicleId), { verified: true }, { merge: true }),
        'captain self-verifying vehicle'
      );
      await expectDenied(
        () => setDoc(doc(cClient.db, 'vehicles', captainVehicleId), { ownerId: passengerUid }, { merge: true }),
        'captain changing vehicle ownerId'
      );
    });

    // 5. Cross-user PII read & write blocked
    await check('Users cannot read or modify another user private profile', async () => {
      await expectDenied(
        () => getDoc(doc(pClient.db, 'users', captainUid)),
        'passenger reading captain private profile'
      );
      await expectDenied(
        () => setDoc(doc(pClient.db, 'users', captainUid), { fullName: 'Hacked' }, { merge: true }),
        'passenger modifying captain profile'
      );
    });

    // 6. Admin promotion, self-verification & rating forgery blocked
    await check('Users cannot self-promote to admin, self-verify, or forge ratings', async () => {
      await expectDenied(
        () => setDoc(doc(pClient.db, 'users', passengerUid), { role: 'admin' }, { merge: true }),
        'promote passenger to admin'
      );
      await expectDenied(
        () => setDoc(doc(cClient.db, 'users', captainUid), { verified: true }, { merge: true }),
        'captain self-verify boolean'
      );
      await expectDenied(
        () => setDoc(doc(cClient.db, 'users', captainUid), { captainVerificationStatus: 'approved' }, { merge: true }),
        'captain self-approve status'
      );
      await expectDenied(
        () => setDoc(doc(cClient.db, 'users', captainUid), { rating: 5.0 }, { merge: true }),
        'captain forge rating'
      );
    });

    // 7. Unverified Captain restrictions (Go Online, Ride Publishing, Booking Acceptance, Document Review forgery)
    await check('Unverified Captains cannot go online, publish rides, accept bookings, or mark docs reviewed', async () => {
      await expectDenied(
        () => setDoc(doc(cClient.db, 'users', captainUid), { isOnline: true }, { merge: true }),
        'unverified captain going online'
      );
      await expectDenied(
        () => setDoc(doc(cClient.db, 'users', captainUid), { captainDocumentsReviewed: true }, { merge: true }),
        'captain forging captainDocumentsReviewed'
      );
      await expectDenied(
        () => addDoc(collection(cClient.db, 'rides'), {
          driverId: captainUid,
          from: 'A',
          to: 'B',
          availableSeats: 2,
          occupiedSeats: 0,
          status: 'SCHEDULED'
        }),
        'unverified captain createRide'
      );

      // Passenger cannot forge a ride request against a non-existent or unapproved ride
      await expectDenied(
        () => addDoc(collection(pClient.db, 'rideRequests'), {
          rideId: 'nonexistent_ride_1',
          passengerId: passengerUid,
          driverId: captainUid,
          seatsRequested: 1,
          status: 'PENDING'
        }),
        'passenger request on non-existent ride denied'
      );
    });

    // 8. Role switching & self-rating security checks
    await check('Role switching resets verification & blocks self-rating or carrying Captain privileges', async () => {
      // Passenger switching to driver while attempting verified: true or approved must be denied
      await expectDenied(
        () => setDoc(
          doc(pClient.db, 'users', passengerUid),
          { role: 'driver', verified: true },
          { merge: true }
        ),
        'passenger role-switch with verified: true'
      );
      await expectDenied(
        () => setDoc(
          doc(pClient.db, 'users', passengerUid),
          { role: 'driver', verified: false, captainVerificationStatus: 'approved' },
          { merge: true }
        ),
        'passenger role-switch with approved status'
      );

      // Legitimate role switch resetting verified: false & registration_incomplete succeeds, and still blocks publishing rides
      await setDoc(
        doc(pClient.db, 'users', passengerUid),
        { role: 'driver', activeMode: 'driver', verified: false, captainVerificationStatus: 'registration_incomplete' },
        { merge: true }
      );
      await expectDenied(
        () => addDoc(collection(pClient.db, 'rides'), { driverId: passengerUid, from: 'A', to: 'B', status: 'SCHEDULED' }),
        'newly switched passenger->captain publishing ride'
      );

      // Self-rating denied
      await expectDenied(
        () => addDoc(collection(pClient.db, 'ratings'), {
          authorId: passengerUid,
          driverId: passengerUid,
          rideId: 'r1',
          rating: 5
        }),
        'self rating creation'
      );
    });

    // 9. Financial, notification spoofing & unknown collections denied by default
    await check('Financial collections, client notification creation & unknown collections are denied', async () => {
      await expectDenied(
        () => addDoc(collection(pClient.db, 'transactions'), { passengerId: passengerUid, amount: 100 }),
        'client create transaction'
      );
      await expectDenied(
        () => addDoc(collection(cClient.db, 'earnings'), { driverId: captainUid, amount: 500 }),
        'client create earnings'
      );
      await expectDenied(
        () => addDoc(collection(pClient.db, 'notifications'), { recipientId: captainUid, title: 'Spoof' }),
        'client create notification'
      );
      await expectDenied(
        () => setDoc(doc(pClient.db, 'adminAudit', 'x'), { test: true }),
        'default deny unknown collection'
      );
    });

    // 10. Emulator-only admin approval & full Stage B real-time ride/matching/booking lifecycle
    const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
    let approvedRideId = '';
    await check('Emulator admin approval unlocks Go Online, ride publish/edit, matching & booking acceptance', async () => {
      const patchUrl = `http://${firestoreHost}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${captainUid}?updateMask.fieldPaths=verified&updateMask.fieldPaths=captainVerificationStatus&updateMask.fieldPaths=captainDocumentsReviewed`;
      const adminPatch = await fetch(patchUrl, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer owner'
        },
        body: JSON.stringify({
          fields: {
            verified: { booleanValue: true },
            captainVerificationStatus: { stringValue: 'APPROVED' },
            captainDocumentsReviewed: { booleanValue: true }
          }
        })
      });
      assert.equal(adminPatch.ok, true, 'Emulator owner patch should approve synthetic captain');

      // Approved Captain can toggle isOnline: true & false
      await setDoc(doc(cClient.db, 'users', captainUid), { isOnline: true }, { merge: true });
      const capSnap = await getDoc(doc(cClient.db, 'users', captainUid));
      assert.equal(capSnap.data().isOnline, true);

      // Approved Captain publishes real scheduled ride & edits seats cleanly
      const rideRef = await addDoc(collection(cClient.db, 'rides'), {
        driverId: captainUid,
        driverName: 'Vikram Singh',
        vehicle: 'Maruti Dzire',
        vehicleCategory: 'cab',
        plate: 'UP16CD4321',
        from: 'Pari Chowk Metro',
        to: 'Noida Sector 62',
        departureTime: '08:30 AM',
        availableSeats: 2,
        totalSeats: 2,
        occupiedSeats: 0,
        pricePerPassenger: 80,
        status: 'SCHEDULED'
      });
      approvedRideId = rideRef.id;

      await setDoc(doc(cClient.db, 'rides', approvedRideId), { availableSeats: 1, totalSeats: 1 }, { merge: true });
      const editedRide = await getDoc(doc(cClient.db, 'rides', approvedRideId));
      assert.equal(editedRide.data().availableSeats, 1);

      // Passenger discovers real Firestore rides & runs Smart Matching Engine
      const rideSnaps = await getDocs(query(collection(pClient.db, 'rides'), where('status', '==', 'SCHEDULED')));
      const openRides = rideSnaps.docs.map((d) => ({ id: d.id, ...d.data() }));
      const matchRes = await runRideMatching(
        { from: 'Pari Chowk', to: 'Noida Sector 62', time: '08:30 AM', passengers: 1, vehicleCategory: 'cab' },
        openRides
      );
      assert.ok(matchRes.feasibleMatches.some((m) => m.id === approvedRideId));

      // Empty state when filtering non-matching category (bike)
      const bikeMatch = await runRideMatching(
        { from: 'Pari Chowk', to: 'Noida Sector 62', time: '08:30 AM', passengers: 1, vehicleCategory: 'bike' },
        openRides
      );
      assert.equal(bikeMatch.feasibleMatches.length, 0);

      // Captain cannot self-book their own ride; random IDs on rideRequests are rejected
      await expectDenied(
        () => addDoc(collection(cClient.db, 'rideRequests'), {
          rideId: approvedRideId,
          passengerId: captainUid,
          driverId: captainUid,
          seatsRequested: 1,
          estimatedCost: 80,
          status: 'PENDING'
        }),
        'captain self-booking own ride denied'
      );
      await expectDenied(
        () => setDoc(doc(cClient.db, 'rideRequests', `${approvedRideId}_${captainUid}`), {
          rideId: approvedRideId,
          passengerId: captainUid,
          driverId: captainUid,
          seatsRequested: 1,
          estimatedCost: 80,
          status: 'PENDING'
        }),
        'captain deterministic self-booking denied'
      );

      // Even after approval, Captain still cannot tamper ratings or create transactions
      await expectDenied(
        () => setDoc(doc(cClient.db, 'users', captainUid), { rating: 5.0 }, { merge: true }),
        'approved captain rating tamper still denied'
      );
      await expectDenied(
        () => addDoc(collection(cClient.db, 'transactions'), { driverId: captainUid, amount: 1000 }),
        'approved captain client transaction write still denied'
      );
    });

    // 11. Atomic transaction seat allocation, concurrent overbooking protection & live status sync
    await check('Concurrent booking acceptance uses atomic transactions to prevent overbooking and syncs ride lifecycle', async () => {
      // Provision second passenger to simulate concurrent booking race for the 1 remaining seat
      const p2Client = makeClient('passenger_2_client');
      let passenger2Uid = '';
      try {
        const p2Cred = await createUserWithEmailAndPassword(p2Client.auth, `pax2_${Date.now()}@ridemesh.test`, 'RideMesh@123');
        passenger2Uid = p2Cred.user.uid;
        await setDoc(doc(p2Client.db, 'users', passenger2Uid), {
          uid: passenger2Uid,
          email: p2Cred.user.email,
          fullName: 'Riya Sharma',
          role: 'passenger',
          activeMode: 'passenger',
          verified: false,
          totalRides: 0,
          createdAt: new Date().toISOString()
        });

        // Both passengers submit deterministic PENDING booking requests for the 1 available seat
        const req1Id = `${approvedRideId}_${passengerUid}`;
        const req2Id = `${approvedRideId}_${passenger2Uid}`;
        const req1Ref = doc(pClient.db, 'rideRequests', req1Id);
        const req2Ref = doc(p2Client.db, 'rideRequests', req2Id);
        await setDoc(req1Ref, {
          rideId: approvedRideId,
          passengerId: passengerUid,
          driverId: captainUid,
          seatsRequested: 1,
          estimatedCost: 80,
          status: 'PENDING'
        });
        await setDoc(req2Ref, {
          rideId: approvedRideId,
          passengerId: passenger2Uid,
          driverId: captainUid,
          seatsRequested: 1,
          estimatedCost: 80,
          status: 'PENDING'
        });

        // Duplicate booking attempt (random ID or overwrite on existing deterministic request) denied
        await expectDenied(
          () => addDoc(collection(pClient.db, 'rideRequests'), {
            rideId: approvedRideId,
            passengerId: passengerUid,
            driverId: captainUid,
            seatsRequested: 1,
            estimatedCost: 80,
            status: 'PENDING'
          }),
          'random-id duplicate rideRequest denied'
        );

        // Real-time listener on Passenger 1 verifies live cross-account status updates
        const observedStatuses = [];
        const unsub = onSnapshot(doc(pClient.db, 'rideRequests', req1Id), (snap) => {
          if (snap.exists()) observedStatuses.push(snap.data().status);
        });

        const atomicAccept = (requestId) =>
          runTransaction(cClient.db, async (tx) => {
            const rRef = doc(cClient.db, 'rideRequests', requestId);
            const rideRef = doc(cClient.db, 'rides', approvedRideId);
            const rSnap = await tx.get(rRef);
            const rideSnap = await tx.get(rideRef);
            const avail = Number(rideSnap.data().availableSeats || 0);
            const need = Number(rSnap.data().seatsRequested || 1);
            if (avail < need) throw new Error('OVERBOOKED_PREVENTED');
            tx.update(rideRef, {
              availableSeats: avail - need,
              occupiedSeats: Number(rideSnap.data().occupiedSeats || 0) + need,
              status: 'CONFIRMED',
              lastBookingRequestId: requestId
            });
            tx.update(rRef, { status: 'ACCEPTED' });
          });

        // Passenger cannot self-accept booking & Captain cannot accept without atomic ride seat decrement
        await expectDenied(
          () => setDoc(doc(pClient.db, 'rideRequests', req1Id), { status: 'ACCEPTED' }, { merge: true }),
          'passenger self-accepting request denied'
        );
        await expectDenied(
          () => setDoc(doc(cClient.db, 'rideRequests', req1Id), { status: 'ACCEPTED' }, { merge: true }),
          'standalone ACCEPTED without atomic ride seat update denied'
        );

        // Concurrent Captain accept race for 1 seat: strictly 1 succeeds, 1 prevented!
        const raceResults = await Promise.allSettled([atomicAccept(req1Id), atomicAccept(req2Id)]);
        const fulfilled = raceResults.filter((r) => r.status === 'fulfilled');
        const rejected = raceResults.filter((r) => r.status === 'rejected');
        assert.equal(fulfilled.length, 1, 'Strictly one concurrent accept may reserve the final seat');
        assert.equal(rejected.length, 1, 'Second concurrent accept must be rejected to prevent overbooking');

        const rideAfterRace = await getDoc(doc(cClient.db, 'rides', approvedRideId));
        assert.equal(rideAfterRace.data().availableSeats, 0);
        assert.equal(rideAfterRace.data().occupiedSeats, 1);

        // Determine winning & losing requests
        const r1Snap = await getDoc(doc(cClient.db, 'rideRequests', req1Id));
        const p1Won = r1Snap.data().status === 'ACCEPTED';
        const winnerId = p1Won ? req1Id : req2Id;
        const winnerDb = p1Won ? pClient.db : p2Client.db;
        const otherDb = p1Won ? p2Client.db : pClient.db;

        // While seat is occupied, Captain cannot manipulate pricePerPassenger or spoof occupiedSeats
        await expectDenied(
          () => setDoc(doc(cClient.db, 'rides', approvedRideId), { pricePerPassenger: 999 }, { merge: true }),
          'pricePerPassenger mutation while occupiedSeats > 0 denied'
        );
        await expectDenied(
          () => setDoc(doc(cClient.db, 'rides', approvedRideId), { occupiedSeats: 0, availableSeats: 1 }, { merge: true }),
          'direct occupiedSeats tamper without cancelled request denied'
        );
        await expectDenied(
          () => setDoc(doc(otherDb, 'rideRequests', winnerId), { status: 'CANCELLED' }, { merge: true }),
          'third-party passenger cancelling another passenger request denied'
        );

        // Invalid transition (skipping DECLINED on ACCEPTED) denied by rules
        await expectDenied(
          () => setDoc(doc(cClient.db, 'rideRequests', winnerId), { status: 'DECLINED' }, { merge: true }),
          'invalid ACCEPTED -> DECLINED transition'
        );

        // Captain cannot bypass server OTP to enter IN_PROGRESS or skip directly to COMPLETED from ACCEPTED/ARRIVED
        await expectDenied(
          () => setDoc(doc(cClient.db, 'rideRequests', winnerId), { status: 'IN_PROGRESS' }, { merge: true }),
          'captain direct client IN_PROGRESS transition denied without server OTP'
        );
        await expectDenied(
          () => setDoc(doc(cClient.db, 'rideRequests', winnerId), { status: 'COMPLETED' }, { merge: true }),
          'captain skipping ACCEPTED -> COMPLETED without server OTP denied'
        );

        const winnerData = (await getDoc(doc(cClient.db, 'rideRequests', winnerId))).data();
        await verifyBookingViaServerOtp(winnerId, winnerData.passengerId, captainUid);
        await setDoc(doc(cClient.db, 'rideRequests', winnerId), { status: 'COMPLETED' }, { merge: true });
        await setDoc(doc(cClient.db, 'rides', approvedRideId), { status: 'COMPLETED' }, { merge: true });

        // Completed ride cannot regress to SCHEDULED, and completed booking cannot be cancelled
        await expectDenied(
          () => setDoc(doc(cClient.db, 'rides', approvedRideId), { status: 'SCHEDULED' }, { merge: true }),
          'COMPLETED -> SCHEDULED regression denied'
        );
        await expectDenied(
          () => setDoc(doc(winnerDb, 'rideRequests', winnerId), { status: 'CANCELLED' }, { merge: true }),
          'passenger cancelling already COMPLETED ride denied'
        );

        // Cancel flow & atomic seat restoration on a fresh ride + PII & capacity checks
        await expectDenied(
          () => addDoc(collection(cClient.db, 'rides'), {
            driverId: captainUid,
            driverName: 'Vikram Singh',
            driverEmail: 'secret@ridemesh.test',
            vehicleCategory: 'cab',
            availableSeats: 2,
            totalSeats: 2,
            occupiedSeats: 0,
            pricePerPassenger: 50,
            status: 'SCHEDULED'
          }),
          'ride containing driverEmail PII denied'
        );
        await expectDenied(
          () => addDoc(collection(cClient.db, 'rides'), {
            driverId: captainUid,
            driverName: 'Vikram Singh',
            vehicleCategory: 'bike',
            availableSeats: 2,
            totalSeats: 2,
            occupiedSeats: 0,
            pricePerPassenger: 35,
            status: 'SCHEDULED'
          }),
          'bike capacity > 1 denied'
        );
        await expectDenied(
          () => addDoc(collection(cClient.db, 'rides'), {
            driverId: captainUid,
            driverName: 'Vikram Singh',
            vehicleCategory: 'cab',
            availableSeats: 5,
            totalSeats: 5,
            occupiedSeats: 0,
            pricePerPassenger: 80,
            status: 'SCHEDULED'
          }),
          'cab capacity > 4 denied'
        );

        const cancelRideRef = await addDoc(collection(cClient.db, 'rides'), {
          driverId: captainUid,
          driverName: 'Vikram Singh',
          vehicleCategory: 'auto',
          from: 'Alpha 1',
          to: 'Botanical Garden',
          availableSeats: 2,
          totalSeats: 2,
          occupiedSeats: 0,
          pricePerPassenger: 45,
          status: 'SCHEDULED'
        });

        // Fare manipulation on booking create denied
        const restoreReqId = `${cancelRideRef.id}_${passengerUid}`;
        await expectDenied(
          () => setDoc(doc(pClient.db, 'rideRequests', restoreReqId), {
            rideId: cancelRideRef.id,
            passengerId: passengerUid,
            driverId: captainUid,
            seatsRequested: 1,
            estimatedCost: 1,
            status: 'PENDING'
          }),
          'manipulated estimatedCost denied'
        );

        await setDoc(doc(pClient.db, 'rideRequests', restoreReqId), {
          rideId: cancelRideRef.id,
          passengerId: passengerUid,
          driverId: captainUid,
          seatsRequested: 1,
          estimatedCost: 45,
          status: 'PENDING'
        });
        await runTransaction(cClient.db, async (tx) => {
          const rRef = doc(cClient.db, 'rideRequests', restoreReqId);
          const rideRef = doc(cClient.db, 'rides', cancelRideRef.id);
          tx.update(rideRef, {
            availableSeats: 1,
            occupiedSeats: 1,
            status: 'CONFIRMED',
            lastBookingRequestId: restoreReqId
          });
          tx.update(rRef, { status: 'ACCEPTED' });
        });

        // Standalone seat inflation by passenger without cancelling request denied
        await expectDenied(
          () => setDoc(doc(pClient.db, 'rides', cancelRideRef.id), {
            availableSeats: 2,
            occupiedSeats: 0,
            lastBookingRequestId: restoreReqId
          }, { merge: true }),
          'passenger inflating ride seats without cancelling booking denied'
        );

        // Real atomic Passenger cancellation restores seat cleanly via rules get/getAfter
        await runTransaction(pClient.db, async (tx) => {
          const rRef = doc(pClient.db, 'rideRequests', restoreReqId);
          const rideRef = doc(pClient.db, 'rides', cancelRideRef.id);
          tx.update(rideRef, {
            availableSeats: 2,
            occupiedSeats: 0,
            lastBookingRequestId: restoreReqId
          });
          tx.update(rRef, { status: 'CANCELLED' });
        });
        const restoredRideSnap = await getDoc(doc(cClient.db, 'rides', cancelRideRef.id));
        assert.equal(restoredRideSnap.data().availableSeats, 2);
        assert.equal(restoredRideSnap.data().occupiedSeats, 0);

        await setDoc(doc(cClient.db, 'rides', cancelRideRef.id), { status: 'CANCELLED' }, { merge: true });
        const cancelledSnap = await getDoc(doc(cClient.db, 'rides', cancelRideRef.id));
        assert.equal(cancelledSnap.data().status, 'CANCELLED');

        unsub();
        assert.ok(observedStatuses.length >= 1, 'Real-time listener received booking updates');
      } finally {
        await deleteApp(p2Client.app).catch(() => {});
      }
    });

    // 13. Live Bike "now" ride publish + offline Captain + separate Passenger discovery & booking
    await check('Approved Captain instant Bike ride (Galgotias -> Pari Chowk) is discovered and booked by separate Passenger', async () => {
      const nowMs = Date.now();
      const bikeRideRef = await addDoc(collection(cClient.db, 'rides'), {
        driverId: captainUid,
        driverName: 'Vikram Singh',
        vehicle: 'Honda Splendor',
        vehicleCategory: 'bike',
        plate: 'UP16CD4321',
        from: 'Galgotias University',
        to: 'Pari Chowk',
        fromCoords: resolveCoordinates('Galgotias University'),
        toCoords: resolveCoordinates('Pari Chowk'),
        timingMode: 'now',
        date: 'Today',
        departureTime: formatLocalTime12h(new Date(nowMs)),
        departureTimestampMs: nowMs,
        availableSeats: 1,
        totalSeats: 1,
        occupiedSeats: 0,
        pricePerPassenger: 32,
        cost: 32,
        status: 'SCHEDULED'
      });

      // Even if Captain switches offline after publishing, published SCHEDULED ride stays discoverable
      await setDoc(doc(cClient.db, 'users', captainUid), { isOnline: false }, { merge: true });

      const paxSnaps = await getDocs(
        query(collection(pClient.db, 'rides'), where('status', 'in', ['SCHEDULED', 'CONFIRMED']))
      );
      const openPool = paxSnaps.docs.map((d) => ({ id: d.id, ...d.data() })).filter((r) => (r.availableSeats || 0) > 0);

      const bikeMatch = await runRideMatching(
        {
          from: 'Galgotias University',
          to: 'Pari Chowk',
          fromCoords: resolveCoordinates('Galgotias University'),
          toCoords: resolveCoordinates('Pari Chowk'),
          timingMode: 'now',
          time: formatLocalTime12h(new Date(nowMs)),
          searchTimestampMs: nowMs,
          passengers: 1,
          vehicleCategory: 'bike'
        },
        openPool
      );
      const foundBike = bikeMatch.feasibleMatches.find((m) => m.id === bikeRideRef.id);
      assert.ok(foundBike, 'Separate Passenger must discover Captain Bike ride published with timingMode=now');
      assert.equal(foundBike.cost, 32);
      assert.ok(foundBike.matchScore >= 45);

      const bookingId = `${bikeRideRef.id}_${passengerUid}`;
      await setDoc(doc(pClient.db, 'rideRequests', bookingId), {
        rideId: bikeRideRef.id,
        passengerId: passengerUid,
        driverId: captainUid,
        seatsRequested: 1,
        estimatedCost: 32,
        vehicle: 'Honda Splendor',
        vehicleCategory: 'bike',
        status: 'PENDING'
      });
      const bookedSnap = await getDoc(doc(cClient.db, 'rideRequests', bookingId));
      assert.equal(bookedSnap.data().status, 'PENDING');
      assert.equal(bookedSnap.data().estimatedCost, 32);
    });

    // 14. Exact Botanical Garden -> Noida Sector 62 Bike (10.36 km, ₹33) fresh booking, rebooking & duplicate prevention
    let bgRideId = '';
    let bgReqId = '';
    await check('Botanical Garden -> Noida Sector 62 Bike (₹33) fresh booking, rebooking after cancel/decline & duplicate prevention succeed', async () => {
      const nowMs = Date.now();
      const bgRideRef = await addDoc(collection(cClient.db, 'rides'), {
        driverId: captainUid,
        driverName: 'Vikram Singh',
        vehicle: 'Honda Splendor',
        vehicleCategory: 'bike',
        plate: 'UP16CD4321',
        from: 'Botanical Garden',
        to: 'Noida Sector 62',
        fromCoords: resolveCoordinates('Botanical Garden'),
        toCoords: resolveCoordinates('Noida Sector 62'),
        timingMode: 'now',
        date: 'Today',
        departureTime: formatLocalTime12h(new Date(nowMs)),
        departureTimestampMs: nowMs,
        availableSeats: 1,
        totalSeats: 1,
        occupiedSeats: 0,
        seatsLeft: 1,
        pricePerPassenger: 33,
        cost: 33,
        distanceKm: 10.36,
        durationMins: 10,
        status: 'SCHEDULED',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        serverCreatedAt: serverTimestamp(),
        serverUpdatedAt: serverTimestamp()
      });
      bgRideId = bgRideRef.id;
      bgReqId = `${bgRideId}_${passengerUid}`;

      // Pre-read missing deterministic booking returns exists() === false cleanly without permission error
      const preSnap = await getDoc(doc(pClient.db, 'rideRequests', bgReqId));
      assert.equal(preSnap.exists(), false);

      // Fresh booking (exact Confirm Booking payload with merge: false + serverTimestamp)
      await setDoc(
        doc(pClient.db, 'rideRequests', bgReqId),
        {
          rideId: bgRideId,
          passengerId: passengerUid,
          passengerName: 'Aarav Passenger',
          passengerAvatar: '',
          driverId: captainUid,
          driverName: 'Vikram Singh',
          from: 'Botanical Garden',
          pickupPoint: 'Botanical Garden',
          destination: 'Noida Sector 62',
          vehicle: 'Honda Splendor',
          vehicleCategory: 'bike',
          plate: 'UP16CD4321',
          seatsRequested: 1,
          matchScore: 95,
          routeMatch: 98,
          timeMatch: 96,
          detour: 0,
          estimatedCost: 33,
          distanceKm: 10.36,
          durationMin: 8,
          date: 'Today',
          time: formatLocalTime12h(new Date(nowMs)),
          status: 'PENDING',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          serverCreatedAt: serverTimestamp(),
          serverUpdatedAt: serverTimestamp()
        },
        { merge: false }
      );

      // Duplicate PENDING booking or random-ID creation denied
      await expectDenied(
        () => setDoc(doc(pClient.db, 'rideRequests', bgReqId), {
          rideId: bgRideId,
          passengerId: passengerUid,
          driverId: captainUid,
          seatsRequested: 1,
          estimatedCost: 33,
          status: 'PENDING'
        }, { merge: true }),
        'duplicate PENDING overwrite denied'
      );

      // Passenger cancels PENDING (with cancelledAt & cancelReason) and rebooks same ride cleanly
      await setDoc(doc(pClient.db, 'rideRequests', bgReqId), {
        status: 'CANCELLED',
        cancelledAt: new Date().toISOString(),
        cancelReason: 'Changed plan'
      }, { merge: true });

      // Attempting merge rebook that retains stale cancelledAt/cancelReason is denied by rules
      await expectDenied(
        () => setDoc(doc(pClient.db, 'rideRequests', bgReqId), {
          rideId: bgRideId,
          passengerId: passengerUid,
          driverId: captainUid,
          seatsRequested: 1,
          estimatedCost: 33,
          status: 'PENDING',
          updatedAt: new Date().toISOString()
        }, { merge: true }),
        'rebooking retaining stale cancelledAt/cancelReason denied'
      );

      // Attempting to inject stale acceptedAt/completedAt on fresh/rebooked PENDING request is denied
      await expectDenied(
        () => setDoc(doc(pClient.db, 'rideRequests', bgReqId), {
          rideId: bgRideId,
          passengerId: passengerUid,
          driverId: captainUid,
          seatsRequested: 1,
          estimatedCost: 33,
          status: 'PENDING',
          acceptedAt: new Date().toISOString(),
          completedAt: new Date().toISOString()
        }, { merge: false }),
        'rebooking injecting stale acceptedAt/completedAt denied'
      );

      // Concurrent duplicate rebooking transactions: strictly one succeeds; stale fields are wiped
      const rebookTx = (label) =>
        runTransaction(pClient.db, async (tx) => {
          const rRef = doc(pClient.db, 'rideRequests', bgReqId);
          const rSnap = await tx.get(rRef);
          if (rSnap.exists() && !['CANCELLED', 'DECLINED'].includes(rSnap.data().status)) {
            throw new Error(`DUPLICATE_ACTIVE_BLOCKED:${label}`);
          }
          tx.set(rRef, {
            rideId: bgRideId,
            passengerId: passengerUid,
            driverId: captainUid,
            seatsRequested: 1,
            estimatedCost: 33,
            status: 'PENDING',
            bookingGeneration: Number(rSnap.data()?.bookingGeneration || 1) + 1,
            createdAt: rSnap.data()?.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            serverUpdatedAt: serverTimestamp()
          });
        });
      const rebookRace = await Promise.allSettled([rebookTx('t1'), rebookTx('t2')]);
      assert.equal(rebookRace.filter((r) => r.status === 'fulfilled').length, 1, 'Only one concurrent rebook may win');
      assert.equal(rebookRace.filter((r) => r.status === 'rejected').length, 1, 'Second concurrent rebook cannot overwrite active PENDING');

      const rebookedSnap = await getDoc(doc(pClient.db, 'rideRequests', bgReqId));
      assert.equal(rebookedSnap.data().status, 'PENDING');
      assert.equal('cancelledAt' in rebookedSnap.data(), false);
      assert.equal('cancelReason' in rebookedSnap.data(), false);
      assert.equal('acceptedAt' in rebookedSnap.data(), false);
      assert.equal('completedAt' in rebookedSnap.data(), false);

      // Captain declines PENDING (with declinedAt), then Passenger rebooks cleanly without merge
      await setDoc(doc(cClient.db, 'rideRequests', bgReqId), {
        status: 'DECLINED',
        declinedAt: new Date().toISOString()
      }, { merge: true });
      await setDoc(doc(pClient.db, 'rideRequests', bgReqId), {
        rideId: bgRideId,
        passengerId: passengerUid,
        driverId: captainUid,
        seatsRequested: 1,
        estimatedCost: 33,
        status: 'PENDING',
        bookingGeneration: 3,
        updatedAt: new Date().toISOString(),
        serverUpdatedAt: serverTimestamp()
      }, { merge: false });
      const rebookedAfterDecline = await getDoc(doc(pClient.db, 'rideRequests', bgReqId));
      assert.equal('declinedAt' in rebookedAfterDecline.data(), false);

      // Premature completion BEFORE Captain accepts (while PENDING) denied for BOTH Passenger and Captain
      await expectDenied(
        () => setDoc(doc(pClient.db, 'rideRequests', bgReqId), { status: 'COMPLETED' }, { merge: true }),
        'passenger premature completion while PENDING denied'
      );
      await expectDenied(
        () => setDoc(doc(cClient.db, 'rideRequests', bgReqId), { status: 'COMPLETED' }, { merge: true }),
        'captain completing unaccepted PENDING request denied'
      );

      // Captain accepts with atomic seat allocation (1 -> 0)
      await runTransaction(cClient.db, async (tx) => {
        const rRef = doc(cClient.db, 'rideRequests', bgReqId);
        const rideRef = doc(cClient.db, 'rides', bgRideId);
        const rideSnap = await tx.get(rideRef);
        const avail = Number(rideSnap.data().availableSeats || 0);
        assert.equal(avail, 1);
        tx.update(rideRef, {
          availableSeats: 0,
          seatsLeft: 0,
          occupiedSeats: 1,
          lastBookingRequestId: bgReqId,
          status: 'CONFIRMED'
        });
        tx.update(rRef, { status: 'ACCEPTED', acceptedAt: new Date().toISOString() });
      });

      // Duplicate booking overwrite attempt while ACCEPTED must fail
      await expectDenied(
        () => setDoc(doc(pClient.db, 'rideRequests', bgReqId), {
          rideId: bgRideId,
          passengerId: passengerUid,
          driverId: captainUid,
          seatsRequested: 1,
          estimatedCost: 33,
          status: 'PENDING'
        }, { merge: false }),
        'overwrite active ACCEPTED booking with PENDING denied'
      );

      const confirmedRide = await getDoc(doc(pClient.db, 'rides', bgRideId));
      assert.equal(confirmedRide.data().availableSeats, 0);
      assert.equal(confirmedRide.data().occupiedSeats, 1);
    });

    // 15. Premature ride completion prevention (Passenger blocked before Captain starts & finishes ride)
    await check('Premature ride completion prevention blocks Passenger at ACCEPTED/IN_PROGRESS until Captain completes', async () => {
      // While ACCEPTED (before Captain starts/finishes), Passenger cannot mark IN_PROGRESS or COMPLETED
      await expectDenied(
        () => setDoc(doc(pClient.db, 'rideRequests', bgReqId), { status: 'IN_PROGRESS' }, { merge: true }),
        'passenger starting ride prematurely denied'
      );
      await expectDenied(
        () => setDoc(doc(pClient.db, 'rideRequests', bgReqId), { status: 'COMPLETED' }, { merge: true }),
        'passenger completing ACCEPTED ride prematurely denied'
      );
      await expectDenied(
        () => setDoc(doc(pClient.db, 'rides', bgRideId), { status: 'COMPLETED' }, { merge: true }),
        'passenger completing rides doc prematurely denied'
      );

      // Direct client IN_PROGRESS bypass rejected; server OTP verification starts ride atomically
      await expectDenied(
        () => setDoc(doc(cClient.db, 'rides', bgRideId), { status: 'IN_PROGRESS' }, { merge: true }),
        'captain direct rides doc IN_PROGRESS bypass denied'
      );
      await verifyBookingViaServerOtp(bgReqId, passengerUid, captainUid);

      await expectDenied(
        () => setDoc(doc(pClient.db, 'rideRequests', bgReqId), { status: 'COMPLETED' }, { merge: true }),
        'passenger completing IN_PROGRESS ride before Captain ends it denied'
      );
      await expectDenied(
        () => setDoc(doc(pClient.db, 'rides', bgRideId), { status: 'COMPLETED' }, { merge: true }),
        'passenger completing IN_PROGRESS rides doc denied'
      );

      // Only authorized Captain completes ride; Passenger cannot re-open or rebook a COMPLETED ride
      await setDoc(doc(cClient.db, 'rideRequests', bgReqId), { status: 'COMPLETED' }, { merge: true });
      await setDoc(doc(cClient.db, 'rides', bgRideId), { status: 'COMPLETED' }, { merge: true });
      await expectDenied(
        () => setDoc(doc(pClient.db, 'rideRequests', bgReqId), { status: 'PENDING' }, { merge: true }),
        'passenger rebooking COMPLETED ride denied'
      );
    });

    // 16. Stage C1 Payment Creation Eligibility, Fare Validation, Access Control & Concurrency
    const outsiderEmail = `outsider-${Date.now()}@ridemesh.test`;
    const pendingCapEmail = `pendingcap-${Date.now()}@ridemesh.test`;
    let outsiderUid = '';
    let pendingCapUid = '';
    let c1PendingReqId = '';
    let c1CashReqId = '';
    let c1TestReqId = '';

    await check('Stage C1 payment creation enforces COMPLETED booking, exact paise fare, auth & atomic duplicate prevention', async () => {
      const outCred = await createUserWithEmailAndPassword(outsiderClient.auth, outsiderEmail, 'StrongPass!123');
      outsiderUid = outCred.user.uid;
      await setDoc(doc(outsiderClient.db, 'users', outsiderUid), {
        uid: outsiderUid,
        role: 'passenger',
        fullName: 'Outsider User',
        email: outsiderEmail,
        verified: false
      });

      const pendCred = await createUserWithEmailAndPassword(pendingCapClient.auth, pendingCapEmail, 'StrongPass!123');
      pendingCapUid = pendCred.user.uid;
      await setDoc(doc(pendingCapClient.db, 'users', pendingCapUid), {
        uid: pendingCapUid,
        role: 'driver',
        fullName: 'Pending Captain',
        email: pendingCapEmail,
        verified: false,
        captainVerificationStatus: 'REGISTRATION_INCOMPLETE'
      });
      await setDoc(
        doc(pendingCapClient.db, 'users', pendingCapUid),
        { captainVerificationStatus: 'VERIFICATION_PENDING' },
        { merge: true }
      );

      // Create an ACCEPTED (not yet COMPLETED) booking and a second COMPLETED booking for CASH + concurrency tests
      const c1AcceptedRideRef = await addDoc(collection(cClient.db, 'rides'), {
        driverId: captainUid,
        driverName: 'Verified Captain',
        vehicleCategory: 'bike',
        vehicleModel: 'Honda Splendor',
        vehicleNumber: 'UP16AB1234',
        availableSeats: 1,
        totalSeats: 1,
        occupiedSeats: 0,
        pricePerPassenger: 45,
        cost: 45,
        status: 'SCHEDULED',
        from: 'Pari Chowk',
        to: 'Sector 18',
        pickupCoords: { lat: 28.4651, lng: 77.5105 },
        destCoords: { lat: 28.5708, lng: 77.3261 },
        createdAt: new Date().toISOString()
      });
      c1PendingReqId = `${c1AcceptedRideRef.id}_${passengerUid}`;
      await setDoc(doc(pClient.db, 'rideRequests', c1PendingReqId), {
        rideId: c1AcceptedRideRef.id,
        passengerId: passengerUid,
        driverId: captainUid,
        seatsRequested: 1,
        estimatedCost: 45,
        status: 'PENDING',
        createdAt: new Date().toISOString()
      });
      await runTransaction(cClient.db, async (tx) => {
        const rSnap = await tx.get(doc(cClient.db, 'rides', c1AcceptedRideRef.id));
        tx.update(doc(cClient.db, 'rides', c1AcceptedRideRef.id), {
          availableSeats: rSnap.data().availableSeats - 1,
          occupiedSeats: rSnap.data().occupiedSeats + 1,
          status: 'CONFIRMED',
          lastBookingRequestId: c1PendingReqId
        });
        tx.update(doc(cClient.db, 'rideRequests', c1PendingReqId), { status: 'ACCEPTED' });
      });

      // Payment creation BEFORE ride completion (ACCEPTED) MUST fail
      await expectDenied(
        () => setDoc(doc(pClient.db, 'payments', c1PendingReqId), {
          paymentId: c1PendingReqId,
          bookingId: c1PendingReqId,
          rideId: c1AcceptedRideRef.id,
          passengerId: passengerUid,
          captainId: captainUid,
          amountInPaise: 4500,
          currency: 'INR',
          paymentMethod: 'CASH',
          paymentStatus: 'PENDING',
          verificationType: 'NONE',
          environment: 'PRODUCTION',
          countsTowardActualEarnings: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          confirmedAt: null
        }),
        'payment before ride COMPLETED denied'
      );

      // Fare tampering (sending 100 paise instead of authoritative 3300 paise for COMPLETED bgReqId) MUST fail
      await expectDenied(
        () => setDoc(doc(pClient.db, 'payments', bgReqId), {
          paymentId: bgReqId,
          bookingId: bgReqId,
          rideId: bgRideId,
          passengerId: passengerUid,
          captainId: captainUid,
          amountInPaise: 100,
          currency: 'INR',
          paymentMethod: 'DIRECT_UPI',
          paymentStatus: 'PENDING',
          verificationType: 'NONE',
          environment: 'PRODUCTION',
          countsTowardActualEarnings: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          confirmedAt: null
        }),
        'fare tampering in paise denied'
      );

      // Creating a payment already marked PAID MUST fail
      await expectDenied(
        () => setDoc(doc(pClient.db, 'payments', bgReqId), {
          paymentId: bgReqId,
          bookingId: bgReqId,
          rideId: bgRideId,
          passengerId: passengerUid,
          captainId: captainUid,
          amountInPaise: 3300,
          currency: 'INR',
          paymentMethod: 'DIRECT_UPI',
          paymentStatus: 'PAID',
          verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
          environment: 'PRODUCTION',
          countsTowardActualEarnings: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          confirmedAt: new Date().toISOString()
        }),
        'initial payment created as PAID denied'
      );

      // Valid DIRECT_UPI payment creation for COMPLETED bgReqId succeeds
      const nowIso = new Date().toISOString();
      await setDoc(doc(pClient.db, 'payments', bgReqId), {
        paymentId: bgReqId,
        bookingId: bgReqId,
        rideId: bgRideId,
        passengerId: passengerUid,
        captainId: captainUid,
        amountInPaise: 3300,
        currency: 'INR',
        paymentMethod: 'DIRECT_UPI',
        paymentStatus: 'PENDING',
        verificationType: 'NONE',
        environment: 'PRODUCTION',
        countsTowardActualEarnings: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        confirmedAt: null
      });

      // Duplicate payment creation MUST fail
      await expectDenied(
        () => setDoc(doc(pClient.db, 'payments', bgReqId), {
          paymentId: bgReqId,
          bookingId: bgReqId,
          rideId: bgRideId,
          passengerId: passengerUid,
          captainId: captainUid,
          amountInPaise: 3300,
          currency: 'INR',
          paymentMethod: 'CASH',
          paymentStatus: 'PENDING',
          verificationType: 'NONE',
          environment: 'PRODUCTION',
          countsTowardActualEarnings: false,
          createdAt: nowIso,
          updatedAt: nowIso,
          confirmedAt: null
        }),
        'duplicate canonical payment creation denied'
      );

      // Unauthorized reads/writes & client delete MUST fail
      await expectDenied(() => getDoc(doc(outsiderClient.db, 'payments', bgReqId)), 'outsider reading payment denied');
      await expectDenied(() => getDoc(doc(anonClient.db, 'payments', bgReqId)), 'anonymous reading payment denied');
      await expectDenied(() => deleteDoc(doc(pClient.db, 'payments', bgReqId)), 'passenger deleting payment denied');
      await expectDenied(() => deleteDoc(doc(cClient.db, 'payments', bgReqId)), 'captain deleting payment denied');

      // Concurrent payment creation: complete c1PendingReqId (after OTP start) then fire 2 parallel creations -> strictly 1 succeeds
      await verifyBookingViaServerOtp(c1PendingReqId, passengerUid, captainUid);
      await setDoc(doc(cClient.db, 'rideRequests', c1PendingReqId), { status: 'COMPLETED' }, { merge: true });
      await setDoc(doc(cClient.db, 'rides', c1AcceptedRideRef.id), { status: 'COMPLETED' }, { merge: true });
      c1CashReqId = c1PendingReqId;

      const cashPayload = {
        paymentId: c1CashReqId,
        bookingId: c1CashReqId,
        rideId: c1AcceptedRideRef.id,
        passengerId: passengerUid,
        captainId: captainUid,
        amountInPaise: 4500,
        currency: 'INR',
        paymentMethod: 'CASH',
        paymentStatus: 'PENDING',
        verificationType: 'NONE',
        environment: 'PRODUCTION',
        countsTowardActualEarnings: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        confirmedAt: null
      };

      const concurrentCreates = await Promise.allSettled([
        runTransaction(pClient.db, async (tx) => {
          const ref = doc(pClient.db, 'payments', c1CashReqId);
          const snap = await tx.get(ref);
          if (snap.exists()) throw new Error('already-exists');
          tx.set(ref, cashPayload);
        }),
        runTransaction(cClient.db, async (tx) => {
          const ref = doc(cClient.db, 'payments', c1CashReqId);
          const snap = await tx.get(ref);
          if (snap.exists()) throw new Error('already-exists');
          tx.set(ref, cashPayload);
        })
      ]);
      const fulfilledCreates = concurrentCreates.filter((r) => r.status === 'fulfilled');
      assert.equal(fulfilledCreates.length, 1, 'exactly one concurrent payment creation may succeed');
    });

    // 17. Stage C1 Payment Transitions, UPI Return Guard, Captain Confirmation & Atomic Earnings Ledger
    await check('Stage C1 payment transitions block Passenger PAID & unverified Captains while allowing Captain manual confirmation + earnings', async () => {
      // Launching DIRECT_UPI without a valid captainUpiId MUST fail
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'payments', bgReqId), {
          paymentStatus: 'PROCESSING',
          verificationType: 'NONE',
          countsTowardActualEarnings: false,
          updatedAt: new Date().toISOString()
        }),
        'DIRECT_UPI launch without captainUpiId denied'
      );

      // Verified Captain attaches valid captainUpiId while PENDING, then Passenger launches bound PROCESSING -> AWAITING_CONFIRMATION
      await updateDoc(doc(cClient.db, 'payments', bgReqId), {
        captainUpiId: 'captain.demo@okaxis',
        captainUpiName: 'Verified Captain',
        updatedAt: new Date().toISOString()
      });
      await updateDoc(doc(pClient.db, 'payments', bgReqId), {
        paymentStatus: 'PROCESSING',
        launchedUpiId: 'captain.demo@okaxis',
        launchedAmountInPaise: 3300,
        verificationType: 'NONE',
        countsTowardActualEarnings: false,
        updatedAt: new Date().toISOString()
      });
      await updateDoc(doc(pClient.db, 'payments', bgReqId), {
        paymentStatus: 'AWAITING_CONFIRMATION',
        verificationType: 'NONE',
        countsTowardActualEarnings: false,
        upiAppReturned: true,
        updatedAt: new Date().toISOString()
      });

      // Returning from UPI app / Passenger CANNOT mark PAID or spoof verificationType or mutate fare
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'payments', bgReqId), {
          paymentStatus: 'PAID',
          verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
          countsTowardActualEarnings: true,
          confirmedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }),
        'passenger marking UPI payment PAID denied'
      );
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'payments', bgReqId), {
          paymentStatus: 'PENDING',
          updatedAt: new Date().toISOString()
        }),
        'invalid AWAITING_CONFIRMATION -> PENDING transition by passenger denied'
      );
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'payments', bgReqId), {
          paymentStatus: 'CANCELLED',
          amountInPaise: 9900,
          updatedAt: new Date().toISOString()
        }),
        'passenger fare modification during update denied'
      );

      // Pending/unverified Captain CANNOT confirm payment or create earnings
      await expectDenied(
        () => runTransaction(pendingCapClient.db, async (tx) => {
          const confirmAt = new Date().toISOString();
          tx.update(doc(pendingCapClient.db, 'payments', bgReqId), {
            paymentStatus: 'PAID',
            verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
            countsTowardActualEarnings: true,
            confirmedByCaptainId: pendingCapUid,
            confirmedAt: confirmAt,
            updatedAt: confirmAt
          });
          tx.set(doc(pendingCapClient.db, 'earnings', bgReqId), {
            earningId: bgReqId,
            bookingId: bgReqId,
            paymentId: bgReqId,
            rideId: bgRideId,
            driverId: pendingCapUid,
            captainId: pendingCapUid,
            passengerId: passengerUid,
            amountInPaise: 3300,
            currency: 'INR',
            paymentMethod: 'DIRECT_UPI',
            verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
            environment: 'PRODUCTION',
            isSimulated: false,
            confirmedAt: confirmAt,
            createdAt: confirmAt
          });
        }),
        'unverified captain manual payment confirmation denied'
      );

      // Verified Captain CANNOT mark PAID without creating 1:1 earnings doc
      await expectDenied(
        () => updateDoc(doc(cClient.db, 'payments', bgReqId), {
          paymentStatus: 'PAID',
          verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
          countsTowardActualEarnings: true,
          confirmedByCaptainId: captainUid,
          confirmedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }),
        'captain marking PAID without atomic earnings ledger denied'
      );

      // Verified owning Captain atomically confirms DIRECT_UPI + creates earnings/{bgReqId}
      const paidAt = new Date().toISOString();
      await runTransaction(cClient.db, async (tx) => {
        const payRef = doc(cClient.db, 'payments', bgReqId);
        const earnRef = doc(cClient.db, 'earnings', bgReqId);
        const paySnap = await tx.get(payRef);
        const earnSnap = await tx.get(earnRef);
        assert.equal(earnSnap.exists(), false);
        const p = paySnap.data();

        tx.update(payRef, {
          paymentStatus: 'PAID',
          verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
          countsTowardActualEarnings: true,
          confirmedByCaptainId: captainUid,
          confirmedAt: paidAt,
          updatedAt: paidAt
        });
        tx.set(earnRef, {
          earningId: bgReqId,
          bookingId: bgReqId,
          paymentId: bgReqId,
          rideId: p.rideId,
          driverId: captainUid,
          captainId: captainUid,
          passengerId: passengerUid,
          amountInPaise: p.amountInPaise,
          currency: 'INR',
          paymentMethod: p.paymentMethod,
          verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
          environment: 'PRODUCTION',
          isSimulated: false,
          confirmedAt: paidAt,
          createdAt: paidAt
        });
      });

      // Duplicate earnings creation or PAID payment tampering MUST fail
      await expectDenied(
        () => setDoc(doc(cClient.db, 'earnings', bgReqId), {
          earningId: bgReqId,
          bookingId: bgReqId,
          paymentId: bgReqId,
          driverId: captainUid,
          captainId: captainUid,
          amountInPaise: 3300,
          currency: 'INR',
          paymentMethod: 'DIRECT_UPI',
          verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
          environment: 'PRODUCTION',
          isSimulated: false,
          confirmedAt: paidAt,
          createdAt: paidAt
        }),
        'duplicate earnings record creation denied'
      );
      await expectDenied(
        () => updateDoc(doc(cClient.db, 'earnings', bgReqId), { amountInPaise: 99999 }),
        'earnings record update denied'
      );
      await expectDenied(
        () => deleteDoc(doc(cClient.db, 'earnings', bgReqId)),
        'earnings record deletion denied'
      );
      await expectDenied(
        () => updateDoc(doc(cClient.db, 'payments', bgReqId), {
          paymentStatus: 'CANCELLED',
          verificationType: 'NONE',
          confirmedAt: null,
          countsTowardActualEarnings: false,
          updatedAt: new Date().toISOString()
        }),
        'transitioning out of PAID denied'
      );

      // CASH retry lifecycle: FAILED -> PENDING -> Captain manual PAID + earnings/{c1CashReqId}
      await updateDoc(doc(pClient.db, 'payments', c1CashReqId), {
        paymentStatus: 'FAILED',
        verificationType: 'NONE',
        countsTowardActualEarnings: false,
        updatedAt: new Date().toISOString()
      });
      await updateDoc(doc(pClient.db, 'payments', c1CashReqId), {
        paymentStatus: 'PENDING',
        verificationType: 'NONE',
        countsTowardActualEarnings: false,
        updatedAt: new Date().toISOString()
      });
      const cashPaidAt = new Date().toISOString();
      // Production CASH/DIRECT_UPI CANNOT be classified as SERVER_VERIFIED by Captain
      await expectDenied(
        () => runTransaction(cClient.db, async (tx) => {
          const payRef = doc(cClient.db, 'payments', c1CashReqId);
          const earnRef = doc(cClient.db, 'earnings', c1CashReqId);
          const paySnap = await tx.get(payRef);
          const p = paySnap.data();
          tx.update(payRef, {
            paymentStatus: 'PAID',
            verificationType: 'SERVER_VERIFIED',
            countsTowardActualEarnings: true,
            confirmedByCaptainId: captainUid,
            confirmedAt: cashPaidAt,
            updatedAt: cashPaidAt
          });
          tx.set(earnRef, {
            earningId: c1CashReqId,
            bookingId: c1CashReqId,
            paymentId: c1CashReqId,
            rideId: p.rideId,
            driverId: captainUid,
            captainId: captainUid,
            passengerId: passengerUid,
            amountInPaise: p.amountInPaise,
            currency: 'INR',
            paymentMethod: 'CASH',
            verificationType: 'SERVER_VERIFIED',
            environment: 'PRODUCTION',
            isSimulated: false,
            confirmedAt: cashPaidAt,
            createdAt: cashPaidAt
          });
        }),
        'production CASH classified as SERVER_VERIFIED denied'
      );

      // Captain CANNOT inflate earnings amount above confirmed payment amount
      await expectDenied(
        () => runTransaction(cClient.db, async (tx) => {
          const payRef = doc(cClient.db, 'payments', c1CashReqId);
          const earnRef = doc(cClient.db, 'earnings', c1CashReqId);
          const paySnap = await tx.get(payRef);
          const p = paySnap.data();
          tx.update(payRef, {
            paymentStatus: 'PAID',
            verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
            countsTowardActualEarnings: true,
            confirmedByCaptainId: captainUid,
            confirmedAt: cashPaidAt,
            updatedAt: cashPaidAt
          });
          tx.set(earnRef, {
            earningId: c1CashReqId,
            bookingId: c1CashReqId,
            paymentId: c1CashReqId,
            rideId: p.rideId,
            driverId: captainUid,
            captainId: captainUid,
            passengerId: passengerUid,
            amountInPaise: p.amountInPaise + 5000,
            currency: 'INR',
            paymentMethod: 'CASH',
            verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
            environment: 'PRODUCTION',
            isSimulated: false,
            confirmedAt: cashPaidAt,
            createdAt: cashPaidAt
          });
        }),
        'inflated earnings amount denied'
      );

      // Concurrent payment confirmation & duplicate earnings protection: strictly 1 wins
      const confirmCashTx = () =>
        runTransaction(cClient.db, async (tx) => {
          const payRef = doc(cClient.db, 'payments', c1CashReqId);
          const earnRef = doc(cClient.db, 'earnings', c1CashReqId);
          const paySnap = await tx.get(payRef);
          const earnSnap = await tx.get(earnRef);
          if (paySnap.data().paymentStatus === 'PAID' || earnSnap.exists()) {
            throw new Error('already-settled');
          }
          const p = paySnap.data();
          tx.update(payRef, {
            paymentStatus: 'PAID',
            verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
            countsTowardActualEarnings: true,
            confirmedByCaptainId: captainUid,
            confirmedAt: cashPaidAt,
            updatedAt: cashPaidAt
          });
          tx.set(earnRef, {
            earningId: c1CashReqId,
            bookingId: c1CashReqId,
            paymentId: c1CashReqId,
            rideId: p.rideId,
            driverId: captainUid,
            captainId: captainUid,
            passengerId: passengerUid,
            amountInPaise: p.amountInPaise,
            currency: 'INR',
            paymentMethod: 'CASH',
            verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
            environment: 'PRODUCTION',
            isSimulated: false,
            confirmedAt: cashPaidAt,
            createdAt: cashPaidAt
          });
        });

      const confirmRace = await Promise.allSettled([confirmCashTx(), confirmCashTx()]);
      assert.equal(
        confirmRace.filter((r) => r.status === 'fulfilled').length,
        1,
        'exactly one concurrent payment confirmation may succeed'
      );
    });

    // 18. Stage C1 Razorpay Test Mode Lockout, Unauthorized Config Guard & Legacy Booking Fare Fallback
    await check('Stage C1 blocks RAZORPAY_TEST client writes, feature-flag tampering, and enforces legacy fare fallback', async () => {
      const legacyRideRef = await addDoc(collection(cClient.db, 'rides'), {
        driverId: captainUid,
        driverName: 'Verified Captain',
        vehicleCategory: 'cab',
        vehicleModel: 'Swift Dzire',
        vehicleNumber: 'UP16AB9999',
        availableSeats: 2,
        totalSeats: 2,
        occupiedSeats: 0,
        pricePerPassenger: 120,
        cost: 120,
        status: 'SCHEDULED',
        from: 'Botanical Garden',
        to: 'Sector 62',
        pickupCoords: { lat: 28.564, lng: 77.334 },
        destCoords: { lat: 28.6279, lng: 77.3649 },
        createdAt: new Date().toISOString()
      });
      // Legacy booking without estimatedCost -> fallback must compute pricePerPassenger * seatsRequested = 12000 paise
      c1TestReqId = `${legacyRideRef.id}_${passengerUid}`;
      await setDoc(doc(pClient.db, 'rideRequests', c1TestReqId), {
        rideId: legacyRideRef.id,
        passengerId: passengerUid,
        driverId: captainUid,
        seatsRequested: 1,
        status: 'PENDING',
        createdAt: new Date().toISOString()
      });
      await runTransaction(cClient.db, async (tx) => {
        tx.update(doc(cClient.db, 'rides', legacyRideRef.id), {
          availableSeats: 1,
          occupiedSeats: 1,
          status: 'CONFIRMED',
          lastBookingRequestId: c1TestReqId
        });
        tx.update(doc(cClient.db, 'rideRequests', c1TestReqId), { status: 'ACCEPTED' });
      });
      await verifyBookingViaServerOtp(c1TestReqId, passengerUid, captainUid);
      await setDoc(doc(cClient.db, 'rideRequests', c1TestReqId), { status: 'COMPLETED' }, { merge: true });
      await setDoc(doc(cClient.db, 'rides', legacyRideRef.id), { status: 'COMPLETED' }, { merge: true });

      const nowIso = new Date().toISOString();
      // Razorpay Test Mode MUST stay disabled against direct Firestore client writes (both TEST & PRODUCTION)
      await expectDenied(
        () => setDoc(doc(pClient.db, 'payments', c1TestReqId), {
          paymentId: c1TestReqId,
          bookingId: c1TestReqId,
          rideId: legacyRideRef.id,
          passengerId: passengerUid,
          captainId: captainUid,
          amountInPaise: 12000,
          currency: 'INR',
          paymentMethod: 'RAZORPAY_TEST',
          paymentStatus: 'PENDING',
          verificationType: 'NONE',
          environment: 'PRODUCTION',
          countsTowardActualEarnings: false,
          createdAt: nowIso,
          updatedAt: nowIso,
          confirmedAt: null
        }),
        'RAZORPAY_TEST marked PRODUCTION denied'
      );
      await expectDenied(
        () => setDoc(doc(pClient.db, 'payments', c1TestReqId), {
          paymentId: c1TestReqId,
          bookingId: c1TestReqId,
          rideId: legacyRideRef.id,
          passengerId: passengerUid,
          captainId: captainUid,
          amountInPaise: 12000,
          currency: 'INR',
          paymentMethod: 'RAZORPAY_TEST',
          paymentStatus: 'PENDING',
          verificationType: 'NONE',
          environment: 'TEST',
          countsTowardActualEarnings: false,
          createdAt: nowIso,
          updatedAt: nowIso,
          confirmedAt: null
        }),
        'RAZORPAY_TEST disabled in Stage C1 denied'
      );
      await expectDenied(
        () => setDoc(doc(cClient.db, 'appConfig', 'payments'), { razorpayTestEnabled: true }),
        'unauthorized feature-flag write to appConfig denied'
      );

      // Legacy booking inflated fare (9000 instead of fallback 12000) MUST fail
      await expectDenied(
        () => setDoc(doc(pClient.db, 'payments', c1TestReqId), {
          paymentId: c1TestReqId,
          bookingId: c1TestReqId,
          rideId: legacyRideRef.id,
          passengerId: passengerUid,
          captainId: captainUid,
          amountInPaise: 9000,
          currency: 'INR',
          paymentMethod: 'CASH',
          paymentStatus: 'PENDING',
          verificationType: 'NONE',
          environment: 'PRODUCTION',
          countsTowardActualEarnings: false,
          createdAt: nowIso,
          updatedAt: nowIso,
          confirmedAt: null
        }),
        'legacy booking fare tamper denied'
      );

      // Valid legacy fallback payment creation (12000 paise) succeeds
      await setDoc(doc(pClient.db, 'payments', c1TestReqId), {
        paymentId: c1TestReqId,
        bookingId: c1TestReqId,
        rideId: legacyRideRef.id,
        passengerId: passengerUid,
        captainId: captainUid,
        amountInPaise: 12000,
        currency: 'INR',
        paymentMethod: 'CASH',
        paymentStatus: 'PENDING',
        verificationType: 'NONE',
        environment: 'PRODUCTION',
        countsTowardActualEarnings: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        confirmedAt: null
      });
    });

    // 19. Stage C2 Captain UPI Privacy, Validation & Public Listing Protection
    await check('Stage C2 protects Captain UPI ID privacy, enforces format validation & prevents Passenger tampering', async () => {
      // Invalid UPI ID rejected on Captain profile
      await expectDenied(
        () => setDoc(doc(cClient.db, 'users', captainUid), { upiId: 'bad-upi-id' }, { merge: true }),
        'invalid UPI ID format rejected on Captain profile'
      );

      // Valid UPI ID saved privately on Captain profile
      await setDoc(
        doc(cClient.db, 'users', captainUid),
        { upiId: 'captain.demo@okaxis', upiPayeeName: 'Verified Captain' },
        { merge: true }
      );

      // Passenger and outsider CANNOT read Captain private profile / UPI ID directly
      await expectDenied(() => getDoc(doc(pClient.db, 'users', captainUid)), 'passenger reading Captain private profile denied');
      await expectDenied(() => getDoc(doc(outsiderClient.db, 'users', captainUid)), 'outsider reading Captain private profile denied');

      // Public rides listing CANNOT expose upiId or captainUpiId
      await expectDenied(
        () => addDoc(collection(cClient.db, 'rides'), {
          driverId: captainUid,
          driverName: 'Verified Captain',
          vehicleCategory: 'bike',
          availableSeats: 1,
          totalSeats: 1,
          occupiedSeats: 0,
          pricePerPassenger: 50,
          status: 'SCHEDULED',
          upiId: 'captain.demo@okaxis',
          createdAt: new Date().toISOString()
        }),
        'public ride listing containing upiId denied'
      );

      // Passenger CANNOT tamper captainUpiId on rideRequests or payments
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'rideRequests', c1TestReqId), {
          captainUpiId: 'attacker@okaxis'
        }),
        'passenger injecting captainUpiId into rideRequests denied'
      );
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
          captainUpiId: 'attacker@okaxis',
          updatedAt: new Date().toISOString()
        }),
        'passenger injecting captainUpiId into payments denied'
      );

      // Verified Captain attaches captainUpiId onto participant-only COMPLETED booking & unpaid payment
      await setDoc(
        doc(cClient.db, 'rideRequests', c1TestReqId),
        { captainUpiId: 'captain.demo@okaxis', captainUpiName: 'Verified Captain', updatedAt: new Date().toISOString() },
        { merge: true }
      );
      await updateDoc(doc(cClient.db, 'payments', c1TestReqId), {
        captainUpiId: 'captain.demo@okaxis',
        captainUpiName: 'Verified Captain',
        updatedAt: new Date().toISOString()
      });

      const paySnap = await getDoc(doc(pClient.db, 'payments', c1TestReqId));
      assert.equal(paySnap.data().captainUpiId, 'captain.demo@okaxis');
      await expectDenied(() => getDoc(doc(outsiderClient.db, 'rideRequests', c1TestReqId)), 'outsider reading booking UPI denied');
    });

    // 20. Stage C2 Pre-Settlement Method Switching, Retry Lifecycle & Lockout After AWAITING_CONFIRMATION
    await check('Stage C2 allows Passenger Cash <-> Direct UPI switch only while PENDING/FAILED and locks during AWAITING_CONFIRMATION', async () => {
      // PENDING: switch CASH -> DIRECT_UPI succeeds
      await updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
        paymentMethod: 'DIRECT_UPI',
        updatedAt: new Date(Date.now() + 10).toISOString()
      });

      // Tampering launchedUpiId or launchedAmountInPaise during PENDING -> PROCESSING MUST fail
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
          paymentStatus: 'PROCESSING',
          launchedUpiId: 'attacker@okaxis',
          launchedAmountInPaise: 12000,
          verificationType: 'NONE',
          countsTowardActualEarnings: false,
          updatedAt: new Date(Date.now() + 15).toISOString()
        }),
        'tampered launchedUpiId during PROCESSING launch denied'
      );
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
          paymentStatus: 'PROCESSING',
          launchedUpiId: 'captain.demo@okaxis',
          launchedAmountInPaise: 500,
          verificationType: 'NONE',
          countsTowardActualEarnings: false,
          updatedAt: new Date(Date.now() + 16).toISOString()
        }),
        'tampered launchedAmountInPaise during PROCESSING launch denied'
      );

      // Valid bound UPI launch: PENDING -> PROCESSING (bound to captain.demo@okaxis + 12000)
      await updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
        paymentStatus: 'PROCESSING',
        launchedUpiId: 'captain.demo@okaxis',
        launchedAmountInPaise: 12000,
        upiAppReturned: false,
        verificationType: 'NONE',
        countsTowardActualEarnings: false,
        updatedAt: new Date(Date.now() + 20).toISOString()
      });

      // Captain CANNOT change UPI destination while payment is unresolved (PROCESSING)
      await expectDenied(
        () => updateDoc(doc(cClient.db, 'payments', c1TestReqId), {
          captainUpiId: 'other.dest@okaxis',
          updatedAt: new Date(Date.now() + 22).toISOString()
        }),
        'captain changing UPI destination during unresolved PROCESSING denied'
      );

      // Returning from UPI app marks upiAppReturned=true while staying PROCESSING (not trapping in AWAITING_CONFIRMATION)
      await updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
        upiAppReturned: true,
        updatedAt: new Date(Date.now() + 24).toISOString()
      });

      // Cannot switch method while PROCESSING
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
          paymentMethod: 'CASH',
          updatedAt: new Date(Date.now() + 25).toISOString()
        }),
        'method switch during PROCESSING denied'
      );

      // Cancelled UPI launch: Passenger can mark PROCESSING -> FAILED -> switch DIRECT_UPI -> CASH -> retry PENDING
      await updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
        paymentStatus: 'FAILED',
        verificationType: 'NONE',
        countsTowardActualEarnings: false,
        updatedAt: new Date(Date.now() + 30).toISOString()
      });
      await updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
        paymentMethod: 'CASH',
        updatedAt: new Date(Date.now() + 40).toISOString()
      });
      await updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
        paymentStatus: 'PENDING',
        verificationType: 'NONE',
        countsTowardActualEarnings: false,
        updatedAt: new Date(Date.now() + 50).toISOString()
      });
      await updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
        paymentMethod: 'DIRECT_UPI',
        updatedAt: new Date(Date.now() + 60).toISOString()
      });
      await updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
        paymentStatus: 'PROCESSING',
        launchedUpiId: 'captain.demo@okaxis',
        launchedAmountInPaise: 12000,
        upiAppReturned: false,
        verificationType: 'NONE',
        countsTowardActualEarnings: false,
        updatedAt: new Date(Date.now() + 70).toISOString()
      });
      await updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
        paymentStatus: 'AWAITING_CONFIRMATION',
        verificationType: 'NONE',
        countsTowardActualEarnings: false,
        upiAppReturned: true,
        updatedAt: new Date(Date.now() + 80).toISOString()
      });

      // While AWAITING_CONFIRMATION (uncertain outcome), Passenger CANNOT reset/retry/switch, Captain CANNOT swap UPI
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
          paymentStatus: 'FAILED',
          verificationType: 'NONE',
          countsTowardActualEarnings: false,
          updatedAt: new Date(Date.now() + 82).toISOString()
        }),
        'passenger resetting AWAITING_CONFIRMATION without Captain reconciliation denied'
      );
      await expectDenied(
        () => updateDoc(doc(cClient.db, 'payments', c1TestReqId), {
          captainUpiId: 'other.dest@okaxis',
          updatedAt: new Date(Date.now() + 84).toISOString()
        }),
        'captain changing UPI destination during AWAITING_CONFIRMATION denied'
      );
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
          paymentMethod: 'CASH',
          updatedAt: new Date().toISOString()
        }),
        'method switch during AWAITING_CONFIRMATION denied'
      );
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
          paymentStatus: 'PAID',
          verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
          countsTowardActualEarnings: true,
          confirmedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }),
        'passenger marking Direct UPI PAID after return denied'
      );

      // Captain reconciliation (Not Received): AWAITING_CONFIRMATION -> FAILED unlocks safe retry / Cash switch
      await updateDoc(doc(cClient.db, 'payments', c1TestReqId), {
        paymentStatus: 'FAILED',
        verificationType: 'NONE',
        countsTowardActualEarnings: false,
        failureReason: 'Captain did not receive UPI yet',
        updatedAt: new Date(Date.now() + 90).toISOString()
      });
      await updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
        paymentStatus: 'PENDING',
        verificationType: 'NONE',
        countsTowardActualEarnings: false,
        updatedAt: new Date(Date.now() + 95).toISOString()
      });
      await updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
        paymentStatus: 'AWAITING_CONFIRMATION',
        verificationType: 'NONE',
        countsTowardActualEarnings: false,
        upiAppReturned: true,
        updatedAt: new Date(Date.now() + 100).toISOString()
      });
    });

    // 21. Stage C2 App Restart / Logout-Login Recovery & Payment-Earnings Ledger Synchronization
    await check('Stage C2 recovers completed payments after Passenger re-login and synchronizes Captain earnings ledger', async () => {
      const settledAt = new Date().toISOString();
      await runTransaction(cClient.db, async (tx) => {
        const payRef = doc(cClient.db, 'payments', c1TestReqId);
        const earnRef = doc(cClient.db, 'earnings', c1TestReqId);
        const paySnap = await tx.get(payRef);
        const p = paySnap.data();
        tx.update(payRef, {
          paymentStatus: 'PAID',
          verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
          countsTowardActualEarnings: true,
          confirmedByCaptainId: captainUid,
          confirmedAt: settledAt,
          updatedAt: settledAt
        });
        tx.set(earnRef, {
          earningId: c1TestReqId,
          bookingId: c1TestReqId,
          paymentId: c1TestReqId,
          rideId: p.rideId,
          driverId: captainUid,
          captainId: captainUid,
          passengerId: passengerUid,
          amountInPaise: p.amountInPaise,
          currency: 'INR',
          paymentMethod: p.paymentMethod,
          verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
          environment: 'PRODUCTION',
          isSimulated: false,
          confirmedAt: settledAt,
          createdAt: settledAt
        });
      });

      // Neither Passenger nor Captain can reset an already-PAID payment or alter its UPI destination
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'payments', c1TestReqId), {
          paymentStatus: 'PENDING',
          verificationType: 'NONE',
          confirmedAt: null,
          countsTowardActualEarnings: false,
          updatedAt: new Date(Date.now() + 110).toISOString()
        }),
        'passenger resetting confirmed PAID payment denied'
      );
      await expectDenied(
        () => updateDoc(doc(cClient.db, 'payments', c1TestReqId), {
          captainUpiId: 'other.dest@okaxis',
          updatedAt: new Date(Date.now() + 115).toISOString()
        }),
        'captain changing UPI destination on confirmed PAID payment denied'
      );

      // Simulate app restart via Passenger signOut + signIn and recover completed payment
      await signOut(pClient.auth);
      await signInWithEmailAndPassword(pClient.auth, passengerEmail, 'RideMesh@123');
      const recoveredSnap = await getDoc(doc(pClient.db, 'payments', c1TestReqId));
      assert.equal(recoveredSnap.exists(), true);
      assert.equal(recoveredSnap.data().paymentStatus, 'PAID');
      assert.equal(recoveredSnap.data().amountInPaise, 12000);
      assert.equal(recoveredSnap.data().verificationType, 'CAPTAIN_MANUAL_CONFIRMATION');

      // Verify Captain earnings collection strictly matches all 3 settled bookings (3300 + 4500 + 12000 = 19800 paise)
      const earningsSnap = await getDocs(query(collection(cClient.db, 'earnings'), where('driverId', '==', captainUid)));
      assert.equal(earningsSnap.size, 3);
      const totalPaise = earningsSnap.docs.reduce((sum, d) => sum + Number(d.data().amountInPaise || 0), 0);
      assert.equal(totalPaise, 19800);
    });

    await check('Jamia Millia Islamia pickup preservation & Captain sequential lifecycle (ARRIVING -> ARRIVED -> IN_PROGRESS -> COMPLETED)', async () => {
      const corridorRideRef = await addDoc(collection(cClient.db, 'rides'), {
        driverId: captainUid,
        driverName: 'Verified Captain',
        vehicleCategory: 'auto',
        vehicle: 'Bajaj RE',
        from: 'Okhla Vihar Metro',
        to: 'Botanical Garden Metro Station',
        fromCoords: { lat: 28.5597, lng: 77.2913 },
        toCoords: { lat: 28.5644, lng: 77.3344 },
        totalSeats: 2,
        availableSeats: 2,
        occupiedSeats: 0,
        seatsLeft: 2,
        pricePerPassenger: 45,
        cost: 45,
        distanceKm: 5.8,
        durationMins: 14,
        status: 'SCHEDULED',
        timingMode: 'now',
        createdAt: new Date().toISOString()
      });

      const jamiaReqId = `${corridorRideRef.id}_${passengerUid}`;
      const okhlaReqId = `${corridorRideRef.id}_${outsiderUid}`;
      await setDoc(doc(pClient.db, 'rideRequests', jamiaReqId), {
        rideId: corridorRideRef.id,
        passengerId: passengerUid,
        passengerName: 'Jamia Passenger',
        driverId: captainUid,
        driverName: 'Verified Captain',
        from: 'Jamia Millia Islamia',
        pickupPoint: 'Jamia Millia Islamia',
        destination: 'Botanical Garden Metro Station',
        fromCoords: { lat: 28.5616, lng: 77.2802 },
        toCoords: { lat: 28.5644, lng: 77.3344 },
        pickupCoords: { lat: 28.5616, lng: 77.2802 },
        captainFrom: 'Okhla Vihar Metro',
        captainTo: 'Botanical Garden Metro Station',
        vehicleCategory: 'auto',
        vehicle: 'Bajaj RE',
        seatsRequested: 1,
        estimatedCost: 45,
        paymentMethod: 'DIRECT_UPI',
        distanceKm: 5.8,
        durationMin: 14,
        status: 'PENDING',
        createdAt: new Date().toISOString()
      });

      // Second passenger remains PENDING and must not be prematurely marked ARRIVED/IN_PROGRESS when Jamia passenger rides
      await setDoc(doc(outsiderClient.db, 'rideRequests', okhlaReqId), {
        rideId: corridorRideRef.id,
        passengerId: outsiderUid,
        passengerName: 'Pending Passenger',
        driverId: captainUid,
        driverName: 'Verified Captain',
        from: 'Okhla Vihar Metro',
        pickupPoint: 'Okhla Vihar Metro',
        destination: 'Botanical Garden Metro Station',
        vehicleCategory: 'auto',
        vehicle: 'Bajaj RE',
        seatsRequested: 1,
        estimatedCost: 45,
        paymentMethod: 'CASH',
        status: 'PENDING',
        createdAt: new Date().toISOString()
      });

      await runTransaction(cClient.db, async (tx) => {
        const rRef = doc(cClient.db, 'rides', corridorRideRef.id);
        const qRef = doc(cClient.db, 'rideRequests', jamiaReqId);
        const rSnap = await tx.get(rRef);
        tx.update(rRef, {
          availableSeats: rSnap.data().availableSeats - 1,
          seatsLeft: rSnap.data().availableSeats - 1,
          occupiedSeats: rSnap.data().occupiedSeats + 1,
          lastBookingRequestId: jamiaReqId,
          status: 'CONFIRMED',
          updatedAt: new Date().toISOString()
        });
        tx.update(qRef, { status: 'ACCEPTED', acceptedAt: new Date().toISOString() });
      });

      const acceptedSnap = await getDoc(doc(pClient.db, 'rideRequests', jamiaReqId));
      assert.equal(acceptedSnap.data().from, 'Jamia Millia Islamia');
      assert.equal(acceptedSnap.data().pickupPoint, 'Jamia Millia Islamia');
      assert.equal(acceptedSnap.data().captainFrom, 'Okhla Vihar Metro');

      // Sequential Captain lifecycle transitions: ARRIVING -> ARRIVED -> (Server OTP) IN_PROGRESS -> COMPLETED
      for (const nextStatus of ['ARRIVING', 'ARRIVED']) {
        await setDoc(doc(cClient.db, 'rides', corridorRideRef.id), { status: nextStatus, updatedAt: new Date().toISOString() }, { merge: true });
        await setDoc(doc(cClient.db, 'rideRequests', jamiaReqId), { status: nextStatus, updatedAt: new Date().toISOString() }, { merge: true });
        const passView = await getDoc(doc(pClient.db, 'rideRequests', jamiaReqId));
        assert.equal(passView.data().status, nextStatus);
        assert.equal(passView.data().from, 'Jamia Millia Islamia');
      }
      await verifyBookingViaServerOtp(jamiaReqId, passengerUid, captainUid);
      await setDoc(doc(cClient.db, 'rideRequests', jamiaReqId), { status: 'COMPLETED', updatedAt: new Date().toISOString() }, { merge: true });
      await setDoc(doc(cClient.db, 'rides', corridorRideRef.id), { status: 'COMPLETED', updatedAt: new Date().toISOString() }, { merge: true });
      const jamiaCompView = await getDoc(doc(pClient.db, 'rideRequests', jamiaReqId));
      assert.equal(jamiaCompView.data().status, 'COMPLETED');
      assert.equal(jamiaCompView.data().from, 'Jamia Millia Islamia');

      // Backward transition after IN_PROGRESS/COMPLETED must stay denied by rules
      await expectDenied(
        () => updateDoc(doc(cClient.db, 'rideRequests', jamiaReqId), { status: 'ARRIVED' }),
        'backward lifecycle regression after COMPLETED denied'
      );

      // Pending second passenger request was NOT modified by Captain lifecycle updates
      const pendingOther = await getDoc(doc(outsiderClient.db, 'rideRequests', okhlaReqId));
      assert.equal(pendingOther.data().status, 'PENDING');
    });

    await check('Stage C3: Captain earnings date-range queries, unauthorized isolation & atomic confirmation sync', async () => {
      // 1. Authorized Captain can execute bounded date-range query using (driverId, confirmedAt) index
      const startIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const endIso = new Date(Date.now() + 60 * 1000).toISOString();
      const boundedSnap = await getDocs(
        query(
          collection(cClient.db, 'earnings'),
          where('driverId', '==', captainUid),
          where('confirmedAt', '>=', startIso),
          where('confirmedAt', '<=', endIso),
          orderBy('confirmedAt', 'desc'),
          limit(50)
        )
      );
      assert.equal(boundedSnap.size, 3);

      // 2. Unauthorized Passenger, outsider, or pending Captain cannot read or query Captain A's earnings
      const firstEarningId = boundedSnap.docs[0].id;
      await expectDenied(
        () => getDoc(doc(outsiderClient.db, 'earnings', firstEarningId)),
        'outsider reading Captain earnings doc denied'
      );
      await expectDenied(
        () => getDocs(query(collection(outsiderClient.db, 'earnings'), where('driverId', '==', captainUid))),
        'outsider querying Captain earnings ledger denied'
      );
      await expectDenied(
        () => getDocs(query(collection(pendingCapClient.db, 'earnings'), where('driverId', '==', captainUid))),
        'pending Captain querying another Captain earnings ledger denied'
      );

      // 3. Captain cannot forge standalone earnings outside authorized payment settlement transaction
      await expectDenied(
        () =>
          setDoc(doc(cClient.db, 'earnings', 'forged_booking_c3'), {
            earningId: 'forged_booking_c3',
            bookingId: 'forged_booking_c3',
            paymentId: 'forged_booking_c3',
            rideId: 'forged_ride',
            driverId: captainUid,
            captainId: captainUid,
            passengerId: passengerUid,
            amountInPaise: 99900,
            currency: 'INR',
            paymentMethod: 'CASH',
            verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
            environment: 'PRODUCTION',
            isSimulated: false,
            confirmedAt: new Date().toISOString(),
            createdAt: new Date().toISOString()
          }),
        'forged standalone earnings creation denied'
      );

      // 4. Real-time settlement of a COMPLETED booking updates earnings listener cleanly
      const c3ConfirmRideRef = await addDoc(collection(cClient.db, 'rides'), {
        driverId: captainUid,
        driverName: 'Verified Captain',
        vehicleCategory: 'bike',
        vehicle: 'Honda Splendor',
        from: 'Pari Chowk',
        to: 'Noida Sector 62',
        fromCoords: { lat: 28.4648, lng: 77.5108 },
        toCoords: { lat: 28.6279, lng: 77.3649 },
        totalSeats: 1,
        availableSeats: 1,
        occupiedSeats: 0,
        seatsLeft: 1,
        pricePerPassenger: 55,
        cost: 55,
        distanceKm: 18,
        durationMins: 30,
        status: 'SCHEDULED',
        timingMode: 'now',
        createdAt: new Date().toISOString()
      });
      const c3ReqId = `${c3ConfirmRideRef.id}_${passengerUid}`;
      await setDoc(doc(pClient.db, 'rideRequests', c3ReqId), {
        rideId: c3ConfirmRideRef.id,
        passengerId: passengerUid,
        passengerName: 'Passenger One',
        driverId: captainUid,
        driverName: 'Verified Captain',
        from: 'Pari Chowk',
        pickupPoint: 'Pari Chowk',
        destination: 'Noida Sector 62',
        vehicleCategory: 'bike',
        vehicle: 'Honda Splendor',
        seatsRequested: 1,
        estimatedCost: 55,
        paymentMethod: 'CASH',
        status: 'PENDING',
        createdAt: new Date().toISOString()
      });
      await runTransaction(cClient.db, async (tx) => {
        const rRef = doc(cClient.db, 'rides', c3ConfirmRideRef.id);
        const qRef = doc(cClient.db, 'rideRequests', c3ReqId);
        const rSnap = await tx.get(rRef);
        tx.update(rRef, {
          availableSeats: rSnap.data().availableSeats - 1,
          seatsLeft: rSnap.data().availableSeats - 1,
          occupiedSeats: rSnap.data().occupiedSeats + 1,
          lastBookingRequestId: c3ReqId,
          status: 'CONFIRMED',
          updatedAt: new Date().toISOString()
        });
        tx.update(qRef, { status: 'ACCEPTED', acceptedAt: new Date().toISOString() });
      });
      for (const nextStatus of ['ARRIVING', 'ARRIVED']) {
        await setDoc(doc(cClient.db, 'rides', c3ConfirmRideRef.id), { status: nextStatus, updatedAt: new Date().toISOString() }, { merge: true });
        await setDoc(doc(cClient.db, 'rideRequests', c3ReqId), { status: nextStatus, updatedAt: new Date().toISOString() }, { merge: true });
      }
      await verifyBookingViaServerOtp(c3ReqId, passengerUid, captainUid);
      await setDoc(doc(cClient.db, 'rideRequests', c3ReqId), { status: 'COMPLETED', updatedAt: new Date().toISOString() }, { merge: true });
      await setDoc(doc(cClient.db, 'rides', c3ConfirmRideRef.id), { status: 'COMPLETED', updatedAt: new Date().toISOString() }, { merge: true });
      const c3Now = new Date().toISOString();
      await setDoc(doc(pClient.db, 'payments', c3ReqId), {
        paymentId: c3ReqId,
        bookingId: c3ReqId,
        rideId: c3ConfirmRideRef.id,
        passengerId: passengerUid,
        captainId: captainUid,
        amountInPaise: 5500,
        currency: 'INR',
        paymentMethod: 'CASH',
        paymentStatus: 'PENDING',
        verificationType: 'NONE',
        environment: 'PRODUCTION',
        countsTowardActualEarnings: false,
        createdAt: c3Now,
        updatedAt: c3Now,
        confirmedAt: null
      });

      let liveEarningsCount = 0;
      let liveTotalPaise = 0;
      const unsubEarnings = onSnapshot(
        query(collection(cClient.db, 'earnings'), where('driverId', '==', captainUid), orderBy('confirmedAt', 'desc')),
        (snap) => {
          liveEarningsCount = snap.size;
          liveTotalPaise = snap.docs.reduce((sum, d) => sum + Number(d.data().amountInPaise || 0), 0);
        }
      );

      const confirmBatch = writeBatch(cClient.db);
      const paidIso = new Date(Date.now() + 50).toISOString();
      confirmBatch.update(doc(cClient.db, 'payments', c3ReqId), {
        paymentStatus: 'PAID',
        verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
        countsTowardActualEarnings: true,
        confirmedByCaptainId: captainUid,
        confirmedAt: paidIso,
        updatedAt: paidIso
      });
      confirmBatch.set(doc(cClient.db, 'earnings', c3ReqId), {
        earningId: c3ReqId,
        bookingId: c3ReqId,
        paymentId: c3ReqId,
        rideId: c3ConfirmRideRef.id,
        driverId: captainUid,
        captainId: captainUid,
        passengerId: passengerUid,
        amountInPaise: 5500,
        currency: 'INR',
        paymentMethod: 'CASH',
        verificationType: 'CAPTAIN_MANUAL_CONFIRMATION',
        environment: 'PRODUCTION',
        isSimulated: false,
        confirmedAt: paidIso,
        createdAt: paidIso
      });
      await confirmBatch.commit();

      for (let i = 0; i < 20 && liveEarningsCount < 4; i++) {
        await new Promise((r) => setTimeout(r, 100));
      }
      unsubEarnings();
      assert.equal(liveEarningsCount, 4);
      assert.equal(liveTotalPaise, 19800 + 5500);
    });

    await check('Stage C3 Accuracy: server-side getAggregateFromServer & cursor pagination across earnings/completed bookings', async () => {
      // 1. Server-side aggregation on earnings (lifetime sum & count + bounded range)
      const lifeAgg = await getAggregateFromServer(
        query(collection(cClient.db, 'earnings'), where('driverId', '==', captainUid)),
        { totalPaise: sum('amountInPaise'), cnt: count() }
      );
      assert.equal(Number(lifeAgg.data().cnt), 4);
      assert.equal(Number(lifeAgg.data().totalPaise), 25300);

      const startIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const endIso = new Date(Date.now() + 60 * 1000).toISOString();
      const rangeAgg = await getAggregateFromServer(
        query(
          collection(cClient.db, 'earnings'),
          where('driverId', '==', captainUid),
          where('confirmedAt', '>=', startIso),
          where('confirmedAt', '<=', endIso)
        ),
        { totalPaise: sum('amountInPaise'), cnt: count() }
      );
      assert.equal(Number(rangeAgg.data().cnt), 4);
      assert.equal(Number(rangeAgg.data().totalPaise), 25300);

      // 2. Server-side aggregation on COMPLETED rideRequests using (driverId, status)
      const compReqAgg = await getAggregateFromServer(
        query(
          collection(cClient.db, 'rideRequests'),
          where('driverId', '==', captainUid),
          where('status', '==', 'COMPLETED')
        ),
        { cnt: count() }
      );
      assert.ok(Number(compReqAgg.data().cnt) >= 5);

      // 3. Cursor pagination across earnings (pageSize=2) reads every record once with zero skips/duplicates
      const page1 = await getDocs(
        query(
          collection(cClient.db, 'earnings'),
          where('driverId', '==', captainUid),
          orderBy('confirmedAt', 'desc'),
          limit(2)
        )
      );
      assert.equal(page1.size, 2);
      const last1 = page1.docs[page1.docs.length - 1];
      const page2 = await getDocs(
        query(
          collection(cClient.db, 'earnings'),
          where('driverId', '==', captainUid),
          orderBy('confirmedAt', 'desc'),
          startAfter(last1),
          limit(2)
        )
      );
      assert.equal(page2.size, 2);
      const allIds = new Set([...page1.docs.map((d) => d.id), ...page2.docs.map((d) => d.id)]);
      assert.equal(allIds.size, 4);
      const cursorSum = [...page1.docs, ...page2.docs].reduce(
        (acc, d) => acc + Number(d.data().amountInPaise || 0),
        0
      );
      assert.equal(cursorSum, 25300);
    });

    await check('Stage C4: Passenger/Captain payment cursor pagination, isolation & live receipt transition', async () => {
      // 1. Passenger A can list & cursor-paginate their own payments, but CANNOT list/get outsider's payments
      const passPayPage = await getDocs(
        query(
          collection(pClient.db, 'payments'),
          where('passengerId', '==', passengerUid),
          orderBy('createdAt', 'desc'),
          limit(2)
        )
      );
      assert.equal(passPayPage.size, 2);

      await expectDenied(
        () => getDocs(query(collection(outsiderClient.db, 'payments'), where('passengerId', '==', passengerUid))),
        'outsider listing Passenger A payments denied'
      );
      await expectDenied(
        () => getDocs(query(collection(pendingCapClient.db, 'payments'), where('captainId', '==', captainUid))),
        'another Captain listing Captain A payments denied'
      );

      // 2. Passenger cannot read Captain earnings ledger for receipt generation
      await expectDenied(
        () => getDocs(query(collection(pClient.db, 'earnings'), where('driverId', '==', captainUid))),
        'Passenger querying Captain earnings ledger denied'
      );

      // 3. Unpaid payment doc cannot be converted to PAID by Passenger directly
      const unpaidSnap = passPayPage.docs[0];
      if (unpaidSnap.data().paymentStatus !== 'PAID') {
        await expectDenied(
          () => updateDoc(doc(pClient.db, 'payments', unpaidSnap.id), { paymentStatus: 'PAID', updatedAt: new Date().toISOString() }),
          'Passenger self-marking payment PAID denied'
        );
      }
    });

    await check('Stage C5: testPayments is server-write-only, participant-read-only, and replay locks are inaccessible to clients', async () => {
      const testRideId = `c5_ride_${Date.now()}`;
      const testBookingId = `${testRideId}_${passengerUid}`;
      const testPayDocPath = `projects/${PROJECT_ID}/databases/(default)/documents/testPayments/${testBookingId}`;
      const seedResp = await fetch(
        `http://127.0.0.1:8080/v1/projects/${PROJECT_ID}/databases/(default)/documents/testPayments?documentId=${encodeURIComponent(testBookingId)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer owner'
          },
          body: JSON.stringify({
            fields: {
              testPaymentId: { stringValue: testBookingId },
              bookingId: { stringValue: testBookingId },
              rideId: { stringValue: testRideId },
              passengerId: { stringValue: passengerUid },
              captainId: { stringValue: captainUid },
              amountInPaise: { integerValue: '3300' },
              currency: { stringValue: 'INR' },
              paymentMethod: { stringValue: 'RAZORPAY_TEST' },
              paymentStatus: { stringValue: 'PAID' },
              verificationType: { stringValue: 'GATEWAY_TEST_SERVER_VERIFIED' },
              environment: { stringValue: 'TEST' },
              isSimulated: { booleanValue: true },
              countsTowardActualEarnings: { booleanValue: false },
              createdAt: { stringValue: new Date().toISOString() },
              updatedAt: { stringValue: new Date().toISOString() }
            }
          })
        }
      );
      assert.equal(seedResp.ok, true, `Expected emulator admin seed for ${testPayDocPath}`);

      // Booking Passenger and Captain can read & query their isolated testPayments record
      const passRead = await getDoc(doc(pClient.db, 'testPayments', testBookingId));
      assert.equal(passRead.exists(), true);
      assert.equal(passRead.data().verificationType, 'GATEWAY_TEST_SERVER_VERIFIED');

      const capList = await getDocs(
        query(collection(cClient.db, 'testPayments'), where('captainId', '==', captainUid), orderBy('createdAt', 'desc'))
      );
      assert.equal(capList.size >= 1, true);

      // Outsider & anonymous users cannot read/list testPayments
      await expectDenied(
        () => getDoc(doc(outsiderClient.db, 'testPayments', testBookingId)),
        'outsider reading testPayments denied'
      );
      await expectDenied(
        () => getDocs(query(collection(outsiderClient.db, 'testPayments'), where('passengerId', '==', passengerUid))),
        'outsider listing testPayments denied'
      );

      // Clients (Passenger, Captain, Outsider) CANNOT create, update, or delete testPayments
      await expectDenied(
        () =>
          setDoc(doc(pClient.db, 'testPayments', 'forged_test_pay'), {
            testPaymentId: 'forged_test_pay',
            bookingId: 'forged_test_pay',
            passengerId: passengerUid,
            captainId: captainUid,
            amountInPaise: 3300,
            paymentStatus: 'PAID',
            verificationType: 'GATEWAY_TEST_SERVER_VERIFIED',
            environment: 'TEST'
          }),
        'Passenger client create testPayments denied'
      );
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'testPayments', testBookingId), { amountInPaise: 100 }),
        'Passenger client update testPayments denied'
      );
      await expectDenied(
        () => updateDoc(doc(cClient.db, 'testPayments', testBookingId), { countsTowardActualEarnings: true }),
        'Captain client update testPayments denied'
      );
      await expectDenied(
        () => deleteDoc(doc(pClient.db, 'testPayments', testBookingId)),
        'Passenger client delete testPayments denied'
      );

      // Replay-lock collection testPaymentByGatewayId is completely inaccessible to clients
      await expectDenied(
        () => getDoc(doc(pClient.db, 'testPaymentByGatewayId', 'pay_any')),
        'client read testPaymentByGatewayId denied'
      );
      await expectDenied(
        () => setDoc(doc(pClient.db, 'testPaymentByGatewayId', 'pay_any'), { bookingId: testBookingId }),
        'client write testPaymentByGatewayId denied'
      );
    });

    // 27. Stage D1: Canonical Real-Time GPS Tracking Authorization, Validation & Shared-Ride Isolation
    let d1RideId = '';
    await check('Stage D1: restricts live GPS publishing to verified ride Captain and reads to active booked Passengers only', async () => {
      const outsiderUid = outsiderClient.auth.currentUser?.uid || '';
      assert.ok(outsiderUid, 'Expected signed-in outsider UID');

      const d1RideRef = await addDoc(collection(cClient.db, 'rides'), {
        driverId: captainUid,
        driverName: 'Verified Captain',
        vehicleCategory: 'cab',
        vehicle: 'Hyundai i20',
        from: 'Botanical Garden Metro Station',
        to: 'Noida Sector 62',
        fromCoords: { lat: 28.5644, lng: 77.3344 },
        toCoords: { lat: 28.628, lng: 77.3649 },
        totalSeats: 3,
        availableSeats: 3,
        occupiedSeats: 0,
        seatsLeft: 3,
        pricePerPassenger: 60,
        cost: 60,
        status: 'SCHEDULED',
        createdAt: new Date().toISOString()
      });
      d1RideId = d1RideRef.id;

      // Captain CANNOT publish tracking while ride is still SCHEDULED (not accepted/active)
      const nowCaptured = Date.now();
      await expectDenied(
        () =>
          setDoc(doc(cClient.db, 'rideTracking', d1RideId), {
            rideId: d1RideId,
            captainId: captainUid,
            latitude: 28.5644,
            longitude: 77.3344,
            accuracy: 12,
            heading: 45,
            speed: 7.5,
            capturedAt: nowCaptured,
            trackingActive: true,
            updatedAt: serverTimestamp()
          }),
        'captain tracking denied while ride is SCHEDULED'
      );

      // Passenger requests ride (PENDING) -> still CANNOT read rideTracking
      const pReqId = `${d1RideId}_${passengerUid}`;
      await setDoc(doc(pClient.db, 'rideRequests', pReqId), {
        rideId: d1RideId,
        passengerId: passengerUid,
        passengerName: 'Aarav',
        driverId: captainUid,
        from: 'Botanical Garden Metro Station',
        pickupPoint: 'Botanical Garden Metro Station',
        destination: 'Noida Sector 62',
        seatsRequested: 1,
        estimatedCost: 60,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      await expectDenied(
        () => getDoc(doc(pClient.db, 'rideTracking', d1RideId)),
        'PENDING passenger denied reading rideTracking'
      );

      // Captain atomically accepts Passenger -> ride becomes CONFIRMED
      await runTransaction(cClient.db, async (tx) => {
        const rideSnap = await tx.get(doc(cClient.db, 'rides', d1RideId));
        const rData = rideSnap.data();
        tx.update(doc(cClient.db, 'rideRequests', pReqId), {
          status: 'ACCEPTED',
          acceptedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        tx.update(doc(cClient.db, 'rides', d1RideId), {
          availableSeats: rData.availableSeats - 1,
          seatsLeft: rData.availableSeats - 1,
          occupiedSeats: rData.occupiedSeats + 1,
          status: 'CONFIRMED',
          lastBookingRequestId: pReqId,
          updatedAt: new Date().toISOString()
        });
      });

      // Captain CAN publish valid tracking doc with serverTimestamp()
      await setDoc(doc(cClient.db, 'rideTracking', d1RideId), {
        rideId: d1RideId,
        captainId: captainUid,
        latitude: 28.565,
        longitude: 77.335,
        accuracy: 15,
        heading: 80,
        speed: 9.0,
        capturedAt: nowCaptured + 5000,
        trackingActive: true,
        updatedAt: serverTimestamp()
      });

      // Booked Passenger reads the single shared rideTracking doc; unauthenticated, outsider, and list queries denied
      const pTrackSnap = await getDoc(doc(pClient.db, 'rideTracking', d1RideId));
      assert.equal(pTrackSnap.exists(), true);
      assert.equal(pTrackSnap.data().latitude, 28.565);

      await expectDenied(
        () => getDoc(doc(anonClient.db, 'rideTracking', d1RideId)),
        'unauthenticated user reading rideTracking denied'
      );
      await expectDenied(
        () => getDoc(doc(outsiderClient.db, 'rideTracking', d1RideId)),
        'unrelated authenticated user reading rideTracking denied'
      );
      await expectDenied(
        () => getDocs(collection(pClient.db, 'rideTracking')),
        'broad collection list on rideTracking denied'
      );

      // Passenger CANNOT publish/overwrite Captain coordinates; Captain cannot inject PII, bad coords, stale timestamp, or fake updatedAt
      await expectDenied(
        () =>
          setDoc(doc(pClient.db, 'rideTracking', d1RideId), {
            rideId: d1RideId,
            captainId: passengerUid,
            latitude: 28.57,
            longitude: 77.34,
            accuracy: 10,
            capturedAt: nowCaptured + 10000,
            trackingActive: true,
            updatedAt: serverTimestamp()
          }),
        'passenger writing rideTracking denied'
      );
      await expectDenied(
        () =>
          updateDoc(doc(cClient.db, 'rideTracking', d1RideId), {
            latitude: 95,
            capturedAt: nowCaptured + 20000,
            updatedAt: serverTimestamp()
          }),
        'invalid latitude (>90) denied'
      );
      await expectDenied(
        () =>
          updateDoc(doc(cClient.db, 'rideTracking', d1RideId), {
            latitude: 28.57,
            capturedAt: nowCaptured + 20000,
            passengerDestination: 'Secret Home',
            updatedAt: serverTimestamp()
          }),
        'unexpected PII field in rideTracking denied'
      );
      await expectDenied(
        () =>
          updateDoc(doc(cClient.db, 'rideTracking', d1RideId), {
            latitude: 28.57,
            capturedAt: nowCaptured + 1000,
            updatedAt: serverTimestamp()
          }),
        'out-of-order capturedAt denied'
      );
      await expectDenied(
        () =>
          updateDoc(doc(cClient.db, 'rideTracking', d1RideId), {
            latitude: 28.57,
            capturedAt: Date.now() + 600000,
            updatedAt: serverTimestamp()
          }),
        'excessively future capturedAt (+10m) poisoning denied'
      );
      await expectDenied(
        () =>
          updateDoc(doc(cClient.db, 'rideTracking', d1RideId), {
            latitude: 28.57,
            capturedAt: nowCaptured + 25000,
            updatedAt: new Date().toISOString()
          }),
        'client-forged updatedAt string (non-serverTimestamp) denied'
      );
      await expectDenied(
        () =>
          setDoc(doc(pendingCapClient.db, 'rideTracking', d1RideId), {
            rideId: d1RideId,
            captainId: pendingCapClient.auth.currentUser.uid,
            latitude: 28.57,
            longitude: 77.34,
            accuracy: 10,
            capturedAt: nowCaptured + 30000,
            trackingActive: true,
            updatedAt: serverTimestamp()
          }),
        'pending captain hijacking rideTracking denied'
      );

      // Shared ride: Second Passenger (outsider) joins ride -> can read while ACCEPTED, then cancelled -> IMMEDIATELY DENIED
      const outReqId = `${d1RideId}_${outsiderUid}`;
      await setDoc(doc(outsiderClient.db, 'rideRequests', outReqId), {
        rideId: d1RideId,
        passengerId: outsiderUid,
        passengerName: 'Second Rider',
        driverId: captainUid,
        from: 'Botanical Garden Metro Station',
        pickupPoint: 'Botanical Garden Metro Station',
        destination: 'Noida Sector 62',
        seatsRequested: 1,
        estimatedCost: 60,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      await runTransaction(cClient.db, async (tx) => {
        const rideSnap = await tx.get(doc(cClient.db, 'rides', d1RideId));
        const rData = rideSnap.data();
        tx.update(doc(cClient.db, 'rideRequests', outReqId), {
          status: 'ACCEPTED',
          acceptedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        tx.update(doc(cClient.db, 'rides', d1RideId), {
          availableSeats: rData.availableSeats - 1,
          seatsLeft: rData.availableSeats - 1,
          occupiedSeats: rData.occupiedSeats + 1,
          status: 'CONFIRMED',
          lastBookingRequestId: outReqId,
          updatedAt: new Date().toISOString()
        });
      });

      const outReadAccepted = await getDoc(doc(outsiderClient.db, 'rideTracking', d1RideId));
      assert.equal(outReadAccepted.exists(), true);

      // Cancel Second Passenger atomically -> subsequent read must fail
      await runTransaction(outsiderClient.db, async (tx) => {
        const rideSnap = await tx.get(doc(outsiderClient.db, 'rides', d1RideId));
        const rData = rideSnap.data();
        tx.update(doc(outsiderClient.db, 'rideRequests', outReqId), {
          status: 'CANCELLED',
          cancelReason: 'Changed plan',
          updatedAt: new Date().toISOString()
        });
        tx.update(doc(outsiderClient.db, 'rides', d1RideId), {
          availableSeats: rData.availableSeats + 1,
          seatsLeft: rData.availableSeats + 1,
          occupiedSeats: rData.occupiedSeats - 1,
          lastBookingRequestId: outReqId,
          updatedAt: new Date().toISOString()
        });
      });
      await expectDenied(
        () => getDoc(doc(outsiderClient.db, 'rideTracking', d1RideId)),
        'cancelled passenger denied subsequent rideTracking read'
      );

      // Shared ride independence: first Passenger (pClient) remains eligible and Captain continues publishing
      await updateDoc(doc(cClient.db, 'rideTracking', d1RideId), {
        latitude: 28.571,
        longitude: 77.341,
        capturedAt: Date.now() + 10000,
        trackingActive: true,
        updatedAt: serverTimestamp()
      });
      const pStillReads = await getDoc(doc(pClient.db, 'rideTracking', d1RideId));
      assert.equal(pStillReads.exists(), true);
      assert.equal(pStillReads.data().latitude, 28.571);
    });

    // 28. Stage D1: Post-Completion/Cancellation Write Denial, Failed-Cleanup Cut-off & Captain Cleanup
    await check('Stage D1: denies location publishing and passenger reads after COMPLETED/CANCELLED (even if cleanup fails) and permits Captain cleanup', async () => {
      await verifyBookingViaServerOtp(`${d1RideId}_${passengerUid}`, passengerUid, captainUid);
      await updateDoc(doc(cClient.db, 'rides', d1RideId), {
        status: 'COMPLETED',
        updatedAt: new Date().toISOString()
      });

      // Captain can no longer publish coordinates after completion
      await expectDenied(
        () =>
          updateDoc(doc(cClient.db, 'rideTracking', d1RideId), {
            latitude: 28.628,
            longitude: 77.3649,
            capturedAt: Date.now() + 15000,
            trackingActive: true,
            updatedAt: serverTimestamp()
          }),
        'captain location update after COMPLETED denied'
      );

      // Passenger can no longer read rideTracking after COMPLETED (even before cleanup/delete)
      await expectDenied(
        () => getDoc(doc(pClient.db, 'rideTracking', d1RideId)),
        'passenger reading rideTracking after COMPLETED denied'
      );

      // Simulate CANCELLED ride where tracking cleanup failed (rideTracking doc remains present):
      const cancelRideRef = await addDoc(collection(cClient.db, 'rides'), {
        driverId: captainUid,
        driverName: 'Verified Captain',
        vehicleCategory: 'cab',
        vehicle: 'Hyundai i20',
        from: 'Pari Chowk Metro Station',
        to: 'Noida Sector 62',
        fromCoords: { lat: 28.4744, lng: 77.504 },
        toCoords: { lat: 28.628, lng: 77.3649 },
        totalSeats: 2,
        availableSeats: 2,
        occupiedSeats: 0,
        seatsLeft: 2,
        pricePerPassenger: 80,
        cost: 80,
        status: 'SCHEDULED',
        createdAt: new Date().toISOString()
      });
      const cancelRideId = cancelRideRef.id;
      const cReqId = `${cancelRideId}_${passengerUid}`;
      await setDoc(doc(pClient.db, 'rideRequests', cReqId), {
        rideId: cancelRideId,
        passengerId: passengerUid,
        passengerName: 'Aarav',
        driverId: captainUid,
        from: 'Pari Chowk Metro Station',
        pickupPoint: 'Pari Chowk Metro Station',
        destination: 'Noida Sector 62',
        seatsRequested: 1,
        estimatedCost: 80,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      await runTransaction(cClient.db, async (tx) => {
        const rSnap = await tx.get(doc(cClient.db, 'rides', cancelRideId));
        const rD = rSnap.data();
        tx.update(doc(cClient.db, 'rideRequests', cReqId), {
          status: 'ACCEPTED',
          acceptedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        tx.update(doc(cClient.db, 'rides', cancelRideId), {
          availableSeats: rD.availableSeats - 1,
          seatsLeft: rD.availableSeats - 1,
          occupiedSeats: rD.occupiedSeats + 1,
          status: 'CONFIRMED',
          lastBookingRequestId: cReqId,
          updatedAt: new Date().toISOString()
        });
      });
      await setDoc(doc(cClient.db, 'rideTracking', cancelRideId), {
        rideId: cancelRideId,
        captainId: captainUid,
        latitude: 28.48,
        longitude: 77.51,
        accuracy: 10,
        capturedAt: Date.now() + 5000,
        trackingActive: true,
        updatedAt: serverTimestamp()
      });
      // Ride transitions to CANCELLED without deleting rideTracking/{cancelRideId}
      await updateDoc(doc(cClient.db, 'rides', cancelRideId), {
        status: 'CANCELLED',
        updatedAt: new Date().toISOString()
      });
      await expectDenied(
        () => getDoc(doc(pClient.db, 'rideTracking', cancelRideId)),
        'accepted passenger denied reading historical rideTracking after CANCELLED even if cleanup failed'
      );
      await expectDenied(
        () =>
          updateDoc(doc(cClient.db, 'rideTracking', cancelRideId), {
            latitude: 28.49,
            capturedAt: Date.now() + 20000,
            updatedAt: serverTimestamp()
          }),
        'captain location write after CANCELLED denied'
      );

      // Passenger cannot delete rideTracking; owning Captain CAN delete for data minimization cleanup
      await expectDenied(
        () => deleteDoc(doc(pClient.db, 'rideTracking', d1RideId)),
        'passenger deleting rideTracking denied'
      );
      await deleteDoc(doc(cClient.db, 'rideTracking', d1RideId));
      await deleteDoc(doc(cClient.db, 'rideTracking', cancelRideId));
      const deletedSnap = await getDoc(doc(cClient.db, 'rideTracking', d1RideId));
      assert.equal(deletedSnap.exists(), false);
    });

    await check('Stage D1 OTP: denies client bookingOtps access, blocks IN_PROGRESS bypass & isolates shared bookings', async () => {
      const otpRideRef = await addDoc(collection(cClient.db, 'rides'), {
        driverId: captainUid,
        driverName: 'Vikram Singh',
        vehicleCategory: 'cab',
        availableSeats: 2,
        totalSeats: 2,
        occupiedSeats: 0,
        pricePerPassenger: 80,
        status: 'SCHEDULED',
        from: 'Pari Chowk',
        to: 'Noida Sector 62',
        createdAt: new Date().toISOString()
      });
      const sharedRideId = otpRideRef.id;
      const b1Id = `${sharedRideId}_${passengerUid}`;
      const b2Id = `${sharedRideId}_${outsiderUid}`;

      await setDoc(doc(pClient.db, 'rideRequests', b1Id), {
        rideId: sharedRideId,
        passengerId: passengerUid,
        driverId: captainUid,
        seatsRequested: 1,
        estimatedCost: 80,
        bookingGeneration: 1,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      await setDoc(doc(outsiderClient.db, 'rideRequests', b2Id), {
        rideId: sharedRideId,
        passengerId: outsiderUid,
        driverId: captainUid,
        seatsRequested: 1,
        estimatedCost: 80,
        bookingGeneration: 1,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      for (const reqId of [b1Id, b2Id]) {
        await runTransaction(cClient.db, async (tx) => {
          const rRef = doc(cClient.db, 'rides', sharedRideId);
          const qRef = doc(cClient.db, 'rideRequests', reqId);
          const rSnap = await tx.get(rRef);
          tx.update(rRef, {
            availableSeats: rSnap.data().availableSeats - 1,
            seatsLeft: rSnap.data().availableSeats - 1,
            occupiedSeats: rSnap.data().occupiedSeats + 1,
            status: 'CONFIRMED',
            lastBookingRequestId: reqId
          });
          tx.update(qRef, { status: 'ACCEPTED', acceptedAt: new Date().toISOString() });
        });
        await setDoc(doc(cClient.db, 'rideRequests', reqId), { status: 'ARRIVED', arrivedAt: new Date().toISOString() }, { merge: true });
      }

      const otp1 = await otpEmulatorService.issueOrGetPassengerOtp({ bookingId: b1Id, actorUid: passengerUid });
      const otp2 = await otpEmulatorService.issueOrGetPassengerOtp({ bookingId: b2Id, actorUid: outsiderUid });
      assert.equal(/^\d{4}$/.test(otp1.otp), true);
      assert.equal(/^\d{4}$/.test(otp2.otp), true);

      for (const clientDb of [pClient.db, cClient.db, outsiderClient.db]) {
        await expectDenied(
          () => getDoc(doc(clientDb, 'bookingOtps', b1Id)),
          'direct client read of bookingOtps denied'
        );
        await expectDenied(
          () => setDoc(doc(clientDb, 'bookingOtps', b1Id), { failedAttempts: 0 }, { merge: true }),
          'direct client write to bookingOtps denied'
        );
      }

      await expectDenied(
        () => setDoc(doc(cClient.db, 'rideRequests', b1Id), { status: 'IN_PROGRESS', otpVerified: true }, { merge: true }),
        'captain direct otpVerified/IN_PROGRESS tamper denied'
      );
      await expectDenied(
        () => setDoc(doc(pClient.db, 'rideRequests', b1Id), { status: 'IN_PROGRESS' }, { merge: true }),
        'passenger direct IN_PROGRESS tamper denied'
      );
      await expectDenied(
        () => setDoc(doc(cClient.db, 'rides', sharedRideId), { status: 'IN_PROGRESS', otpVerifiedCount: 1 }, { merge: true }),
        'captain direct rides IN_PROGRESS/otpVerifiedCount tamper denied'
      );

      await otpEmulatorService.verifyOtpAndStartBooking({
        bookingId: b1Id,
        actorUid: captainUid,
        otp: otp1.otp
      });
      const b1After = await getDoc(doc(pClient.db, 'rideRequests', b1Id));
      const b2After = await getDoc(doc(outsiderClient.db, 'rideRequests', b2Id));
      assert.equal(b1After.data().status, 'IN_PROGRESS');
      assert.equal(b1After.data().otpVerified, true);
      assert.equal(b2After.data().status, 'ARRIVED');
      assert.notEqual(b2After.data().otpVerified, true);
    });

    await check('Stage D2.3 Push Security: locks down pushDevices, ownership, dispatches, user push flag & restricts notifications to recipient read-only + mark-read', async () => {
      const sampleTokenHash = 'a'.repeat(64);
      const sampleDeviceId = 'rm_device_emulator_test_001';
      const sampleEventKey = 'BOOKING_ACCEPTED:ride_1:1';
      const serverNotifId = `${passengerUid}__BOOKING_ACCEPTED:ride_1:1`;

      // Admin SDK seeds server-owned collections & inbox notification
      await adminInit.db
        .collection('users')
        .doc(passengerUid)
        .collection('pushDevices')
        .doc(sampleDeviceId)
        .set({ deviceId: sampleDeviceId, token: 'secret_fcm_token_value_1234567890', tokenHash: sampleTokenHash, active: true });
      await adminInit.db
        .collection('pushTokenOwnership')
        .doc(sampleTokenHash)
        .set({ tokenHash: sampleTokenHash, uid: passengerUid, deviceId: sampleDeviceId, active: true });
      await adminInit.db
        .collection('notificationDispatches')
        .doc(sampleEventKey)
        .set({ eventKey: sampleEventKey, recipientId: passengerUid, status: 'SENT' });
      await adminInit.db
        .collection('notifications')
        .doc(serverNotifId)
        .set({
          recipientId: passengerUid,
          type: 'BOOKING_ACCEPTED',
          title: 'Ride Confirmed',
          message: 'Captain has accepted your ride.',
          read: false,
          createdAt: new Date().toISOString(),
          createdAtMs: Date.now()
        });

      // Clients (even owner) cannot read or write pushDevices, pushTokenOwnership, or notificationDispatches
      for (const clientDb of [pClient.db, cClient.db, outsiderClient.db]) {
        await expectDenied(
          () => getDoc(doc(clientDb, 'users', passengerUid, 'pushDevices', sampleDeviceId)),
          'client read pushDevices denied'
        );
        await expectDenied(
          () => setDoc(doc(clientDb, 'users', passengerUid, 'pushDevices', sampleDeviceId), { active: true }),
          'client write pushDevices denied'
        );
        await expectDenied(
          () => getDoc(doc(clientDb, 'pushTokenOwnership', sampleTokenHash)),
          'client read pushTokenOwnership denied'
        );
        await expectDenied(
          () => setDoc(doc(clientDb, 'pushTokenOwnership', sampleTokenHash), { uid: outsiderUid }),
          'client write pushTokenOwnership denied'
        );
        await expectDenied(
          () => getDoc(doc(clientDb, 'notificationDispatches', sampleEventKey)),
          'client read notificationDispatches denied'
        );
        await expectDenied(
          () => setDoc(doc(clientDb, 'notificationDispatches', sampleEventKey), { status: 'FAILED' }),
          'client write notificationDispatches denied'
        );
        await expectDenied(
          () => setDoc(doc(clientDb, 'notifications', `${passengerUid}__forged`), { recipientId: passengerUid, title: 'Hack' }),
          'client create notification denied'
        );
      }

      // Owner cannot forge notificationsEnabled directly on /users/{uid}
      await expectDenied(
        () => updateDoc(doc(pClient.db, 'users', passengerUid), { notificationsEnabled: false }),
        'client direct notificationsEnabled mutation denied'
      );

      // Outsider and Captain cannot read or mark Passenger notification read
      await expectDenied(
        () => getDoc(doc(outsiderClient.db, 'notifications', serverNotifId)),
        'outsider read recipient notification denied'
      );
      await expectDenied(
        () => setDoc(doc(cClient.db, 'notifications', serverNotifId), { read: true, readAt: serverTimestamp() }, { merge: true }),
        'captain marking passenger notification read denied'
      );

      // Recipient CAN read notification
      const pNotifSnap = await getDoc(doc(pClient.db, 'notifications', serverNotifId));
      assert.equal(pNotifSnap.exists(), true);
      assert.equal(pNotifSnap.data().title, 'Ride Confirmed');

      // Recipient CANNOT tamper content or omit readAt == request.time
      await expectDenied(
        () => setDoc(doc(pClient.db, 'notifications', serverNotifId), { title: 'Tampered', read: true, readAt: serverTimestamp() }, { merge: true }),
        'recipient content tamper denied'
      );
      await expectDenied(
        () => setDoc(doc(pClient.db, 'notifications', serverNotifId), { read: true, readAt: new Date().toISOString() }, { merge: true }),
        'recipient non-serverTimestamp readAt denied'
      );

      // Recipient CAN mark unread -> read with serverTimestamp() & firestoreSetDoc metadata
      await setDoc(
        doc(pClient.db, 'notifications', serverNotifId),
        {
          read: true,
          readAt: serverTimestamp(),
          updatedAt: new Date().toISOString(),
          serverUpdatedAt: serverTimestamp()
        },
        { merge: true }
      );
      const afterRead = await getDoc(doc(pClient.db, 'notifications', serverNotifId));
      assert.equal(afterRead.data().read, true);

      // Recipient CANNOT revert read back to false or delete
      await expectDenied(
        () => setDoc(doc(pClient.db, 'notifications', serverNotifId), { read: false, readAt: serverTimestamp() }, { merge: true }),
        'recipient reverting read=false denied'
      );
      await expectDenied(
        () => deleteDoc(doc(pClient.db, 'notifications', serverNotifId)),
        'recipient deleting notification denied'
      );
    });

    console.log(`\nALL ${passed} FIRESTORE SECURITY RULE & AUTH EMULATOR CHECKS PASSED!`);
  } finally {
    await Promise.allSettled([
      deleteApp(pClient.app),
      deleteApp(cClient.app),
      deleteApp(anonClient.app),
      deleteApp(outsiderClient.app),
      deleteApp(pendingCapClient.app)
    ]);
  }
}

runVerification().catch((err) => {
  console.error('EMULATOR VERIFICATION FAILED:', err);
  process.exit(1);
});
