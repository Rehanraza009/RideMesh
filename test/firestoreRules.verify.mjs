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
  serverTimestamp
} from 'firebase/firestore';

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
        () => addDoc(collection(cClient.db, 'rides'), { driverId: captainUid, from: 'A', to: 'B', status: 'SCHEDULED' }),
        'unverified captain createRide'
      );

      // Passenger creates a ride request referencing pending Captain UID
      const reqRef = await addDoc(collection(pClient.db, 'rideRequests'), {
        rideId: 'pending_ride_1',
        passengerId: passengerUid,
        driverId: captainUid,
        status: 'PENDING'
      });

      // Unverified Captain cannot accept/modify booking requests
      await expectDenied(
        () => setDoc(doc(cClient.db, 'rideRequests', reqRef.id), { status: 'ACCEPTED' }, { merge: true }),
        'unverified captain accepting booking request'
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

    // 10. Emulator-only admin approval unlocks approved Captain workflow with synthetic data
    await check('Emulator admin approval unlocks Go Online, ride publishing & booking acceptance for approved Captain', async () => {
      const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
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

      // Approved Captain can now toggle isOnline: true
      await setDoc(doc(cClient.db, 'users', captainUid), { isOnline: true }, { merge: true });
      const capSnap = await getDoc(doc(cClient.db, 'users', captainUid));
      assert.equal(capSnap.data().isOnline, true);

      // Approved Captain can now publish a synthetic ride
      const rideRef = await addDoc(collection(cClient.db, 'rides'), {
        driverId: captainUid,
        from: 'Pari Chowk',
        to: 'Noida Sector 62',
        vehicleCategory: 'cab',
        status: 'SCHEDULED'
      });
      assert.ok(rideRef.id);

      // Passenger requests the approved Captain ride, and approved Captain accepts it
      const reqRef = await addDoc(collection(pClient.db, 'rideRequests'), {
        rideId: rideRef.id,
        passengerId: passengerUid,
        driverId: captainUid,
        status: 'PENDING'
      });
      await setDoc(doc(cClient.db, 'rideRequests', reqRef.id), { status: 'ACCEPTED' }, { merge: true });
      const reqSnap = await getDoc(doc(cClient.db, 'rideRequests', reqRef.id));
      assert.equal(reqSnap.data().status, 'ACCEPTED');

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

    console.log(`\nALL ${passed} FIRESTORE SECURITY RULE & AUTH EMULATOR CHECKS PASSED!`);
  } finally {
    await Promise.allSettled([deleteApp(pClient.app), deleteApp(cClient.app), deleteApp(anonClient.app)]);
  }
}

runVerification().catch((err) => {
  console.error('EMULATOR VERIFICATION FAILED:', err);
  process.exit(1);
});
