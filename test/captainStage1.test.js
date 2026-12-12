import test from 'node:test';
import assert from 'node:assert/strict';

// Stub browser globals so captainService helper imports cleanly in Node test runner
if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
}
if (typeof globalThis.window === 'undefined') {
  globalThis.window = { localStorage: globalThis.localStorage };
}

const {
  validateIndianVehiclePlate,
  validatePassengerCapacity,
  resolveCaptainNextScreen,
  CAPTAIN_VERIFICATION_STATES
} = await import('../src/services/captainRules.js');

test('Captain Stage 1 — Validation & Onboarding Routing', async (t) => {
  await t.test('Validates Indian state and BH series vehicle registration plates accurately', () => {
    assert.equal(validateIndianVehiclePlate('UP16AB1234').valid, true);
    assert.equal(validateIndianVehiclePlate('DL 3C AF 9901').valid, true);
    assert.equal(validateIndianVehiclePlate('22BH1234AA').valid, true);
    assert.equal(validateIndianVehiclePlate('KA01MJ2024').valid, true);
    assert.equal(validateIndianVehiclePlate('INVALID').valid, false);
    assert.equal(validateIndianVehiclePlate('123').valid, false);
  });

  await t.test('Enforces vehicle passenger seat limits excluding Captain seat', () => {
    assert.equal(validatePassengerCapacity('bike', 1).valid, true);
    assert.equal(validatePassengerCapacity('bike', 2).valid, false);

    assert.equal(validatePassengerCapacity('auto', 3).valid, true);
    assert.equal(validatePassengerCapacity('auto', 4).valid, false);

    assert.equal(validatePassengerCapacity('cab', 4).valid, true);
    assert.equal(validatePassengerCapacity('cab', 5).valid, false);

    assert.equal(validatePassengerCapacity('cab_xl', 6).valid, true);
    assert.equal(validatePassengerCapacity('cab_xl', 7).valid, true);
    assert.equal(validatePassengerCapacity('cab_xl', 8).valid, false);
  });

  await t.test('Routes Captain after login strictly by actual registration & verification state', () => {
    assert.equal(
      resolveCaptainNextScreen({
        profile: { uid: 'c1' },
        vehicles: [],
        verificationStatus: CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE
      }),
      34
    );

    assert.equal(
      resolveCaptainNextScreen({
        profile: { uid: 'c1' },
        vehicles: [{ id: 'v1' }],
        verificationStatus: CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE
      }),
      36
    );

    assert.equal(
      resolveCaptainNextScreen({
        profile: { uid: 'c1' },
        vehicles: [{ id: 'v1' }],
        verificationStatus: CAPTAIN_VERIFICATION_STATES.VERIFICATION_PENDING
      }),
      37
    );

    assert.equal(
      resolveCaptainNextScreen({
        profile: { uid: 'c1' },
        vehicles: [{ id: 'v1' }],
        verificationStatus: CAPTAIN_VERIFICATION_STATES.APPROVED
      }),
      22
    );
  });
});
