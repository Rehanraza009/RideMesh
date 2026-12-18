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
  addDoc,
  collection,
  query,
  where,
  getDocs,
  onSnapshot,
  runTransaction,
  serverTimestamp
} from 'firebase/firestore';
import { runRideMatching } from '../src/services/matchingEngine.js';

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
  const pClient = makeClient('passenger_client');
  const cClient = makeClient('captain_client');
  const anonClient = makeClient('anon_client');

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

        await setDoc(doc(cClient.db, 'rideRequests', winnerId), { status: 'IN_PROGRESS' }, { merge: true });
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

    console.log(`\nALL ${passed} FIRESTORE SECURITY RULE & AUTH EMULATOR CHECKS PASSED!`);
  } finally {
    await Promise.allSettled([deleteApp(pClient.app), deleteApp(cClient.app), deleteApp(anonClient.app)]);
  }
}

runVerification().catch((err) => {
  console.error('EMULATOR VERIFICATION FAILED:', err);
  process.exit(1);
});
