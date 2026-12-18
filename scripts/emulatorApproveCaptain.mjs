// ==============================================================================
// EMULATOR-ONLY DEVELOPMENT TOOL: APPROVE OR PROVISION SYNTHETIC CAPTAIN
// Usage (while Firebase Auth + Firestore Emulators run on 127.0.0.1):
//   npm run emulator:approve-captain -- --synthetic
//   npm run emulator:approve-captain -- --uid <emulatorUid>
//   npm run emulator:approve-captain -- --email <captainEmail>
//
// Security guarantee:
// - Strictly refuses to operate unless local Emulator hosts on 127.0.0.1 are active.
// - Never writes to production Firebase or embeds credentials in client code.
// ==============================================================================
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth';

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'ridemesh-8acbe';
const AUTH_EMULATOR = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const FIRESTORE_EMULATOR = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';

function assertLocalEmulatorHost(hostPort, label) {
  if (!/^127\.0\.0\.1:\d+$/.test(hostPort) && !/^localhost:\d+$/.test(hostPort)) {
    throw new Error(`Refusing ${label} target "${hostPort}": script is strictly restricted to localhost/127.0.0.1 emulators.`);
  }
}

assertLocalEmulatorHost(AUTH_EMULATOR, 'Auth Emulator');
assertLocalEmulatorHost(FIRESTORE_EMULATOR, 'Firestore Emulator');

const args = process.argv.slice(2);
const getArgValue = (flag) => {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : '';
};

const targetUidArg = getArgValue('--uid');
const targetEmailArg = getArgValue('--email');
const includePassenger = args.includes('--both') || args.includes('--passenger');
const createSynthetic = args.includes('--synthetic') || includePassenger || (!targetUidArg && !targetEmailArg);

async function ensureEmulatorReachable() {
  const res = await fetch(`http://${FIRESTORE_EMULATOR}/`).catch(() => null);
  if (!res) {
    throw new Error(
      `Firestore Emulator is not reachable at http://${FIRESTORE_EMULATOR}. Start emulators first (e.g. npx firebase-tools@13.35.1 emulators:start --only "auth,firestore").`
    );
  }
}

async function patchFirestoreDocAdmin(collectionName, docId, fields) {
  const url = `http://${FIRESTORE_EMULATOR}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${collectionName}/${docId}`;
  const toValue = (val) => {
    if (val === null || val === undefined) return { nullValue: null };
    if (typeof val === 'boolean') return { booleanValue: val };
    if (typeof val === 'number') return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
    return { stringValue: String(val) };
  };

  const fieldEntries = Object.entries(fields).map(([k, v]) => [k, toValue(v)]);
  const updateMask = Object.keys(fields).map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`).join('&');
  const res = await fetch(`${url}?${updateMask}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer owner'
    },
    body: JSON.stringify({ fields: Object.fromEntries(fieldEntries) })
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Emulator admin PATCH failed (${res.status}): ${body}`);
  }
  return res.json();
}

async function findUidByEmail(email) {
  const url = `http://${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:lookup?key=demo-emulator-key`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer owner'
    },
    body: JSON.stringify({ email: [email] })
  });
  const json = await res.json();
  const user = json?.users?.[0];
  return user?.localId || '';
}

async function createSyntheticCaptainAccount() {
  const syntheticEmail = `synthetic.captain.${Date.now()}@ridemesh.emulator`;
  const syntheticPass = 'SyntheticTest@123';
  const app = initializeApp(
    {
      apiKey: 'demo-emulator-key',
      authDomain: `${PROJECT_ID}.firebaseapp.com`,
      projectId: PROJECT_ID
    },
    `syn_cap_${Date.now()}`
  );
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${AUTH_EMULATOR}`, { disableWarnings: true });

  let uid = '';
  try {
    const cred = await createUserWithEmailAndPassword(auth, syntheticEmail, syntheticPass);
    uid = cred.user.uid;
  } finally {
    await deleteApp(app).catch(() => {});
  }

  if (!uid) {
    throw new Error('Unable to provision synthetic emulator user.');
  }

  const nowIso = new Date().toISOString();
  await patchFirestoreDocAdmin('users', uid, {
    uid,
    email: syntheticEmail,
    fullName: 'Synthetic Emulator Captain',
    phoneNumber: '+91 90000 00001',
    role: 'driver',
    activeMode: 'driver',
    emailVerified: true,
    verified: true,
    isOnline: false,
    captainVerificationStatus: 'APPROVED',
    captainDocumentsSubmitted: true,
    captainDocumentsReviewed: true,
    vehicle: 'Maruti Dzire (UP16SY0001)',
    vehicleCategory: 'cab',
    totalRides: 0,
    updatedAt: nowIso
  });

  const vehicleId = `veh_syn_${uid.slice(0, 8)}`;
  await patchFirestoreDocAdmin('vehicles', vehicleId, {
    ownerId: uid,
    category: 'cab',
    brand: 'Maruti',
    model: 'Dzire',
    color: 'White',
    year: '2024',
    registrationNumber: 'UP16SY0001',
    registrationMasked: 'UP16****01',
    seatCapacity: 4,
    passengerCapacity: 4,
    rcNumber: 'RCSYNTHETIC01',
    insuranceNumber: 'INSYNTHETIC01',
    verified: true,
    verificationStatus: 'APPROVED'
  });

  await patchFirestoreDocAdmin('users', uid, { activeVehicleId: vehicleId });

  return { uid, email: syntheticEmail, password: syntheticPass, vehicleId };
}

async function createSyntheticPassengerAccount() {
  const syntheticEmail = `synthetic.passenger.${Date.now()}@ridemesh.emulator`;
  const syntheticPass = 'SyntheticTest@123';
  const app = initializeApp(
    {
      apiKey: 'demo-emulator-key',
      authDomain: `${PROJECT_ID}.firebaseapp.com`,
      projectId: PROJECT_ID
    },
    `syn_pax_${Date.now()}`
  );
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${AUTH_EMULATOR}`, { disableWarnings: true });

  let uid = '';
  try {
    const cred = await createUserWithEmailAndPassword(auth, syntheticEmail, syntheticPass);
    uid = cred.user.uid;
  } finally {
    await deleteApp(app).catch(() => {});
  }

  await patchFirestoreDocAdmin('users', uid, {
    uid,
    email: syntheticEmail,
    fullName: 'Synthetic Emulator Passenger',
    phoneNumber: '+91 90000 00002',
    role: 'passenger',
    activeMode: 'passenger',
    emailVerified: true,
    verified: false,
    totalRides: 0,
    updatedAt: new Date().toISOString()
  });

  return { uid, email: syntheticEmail, password: syntheticPass };
}

async function main() {
  await ensureEmulatorReachable();

  if (createSynthetic) {
    const captain = await createSyntheticCaptainAccount();
    assert.ok(captain.uid);
    let passenger = null;
    if (includePassenger) {
      passenger = await createSyntheticPassengerAccount();
      assert.ok(passenger.uid);
    }
    console.log('[Emulator Dev Tool] Synthetic Emulator Accounts ready:');
    console.log(JSON.stringify(passenger ? { captain, passenger } : captain, null, 2));
    return;
  }

  let uid = targetUidArg;
  if (!uid && targetEmailArg) {
    uid = await findUidByEmail(targetEmailArg);
  }
  if (!uid) {
    throw new Error('Could not resolve an emulator Captain UID. Pass --uid <uid>, --email <email>, or --synthetic.');
  }

  const nowIso = new Date().toISOString();
  await patchFirestoreDocAdmin('users', uid, {
    role: 'driver',
    activeMode: 'driver',
    verified: true,
    captainVerificationStatus: 'APPROVED',
    captainDocumentsReviewed: true,
    updatedAt: nowIso
  });

  console.log(`[Emulator Dev Tool] Approved emulator Captain UID "${uid}" (verified=true, captainVerificationStatus=APPROVED).`);
}

main().catch((err) => {
  console.error('[Emulator Dev Tool Error]:', err.message || err);
  process.exit(1);
});
