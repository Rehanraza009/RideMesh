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
  validateVehicleRegistrationInput,
  resolveCaptainNextScreen,
  getCaptainAccessState,
  isCaptainApproved,
  validateCaptainDocumentFile,
  validateCaptainDocumentDimensions,
  getCaptainDocumentSpecs,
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

  await t.test('Validates full vehicle registration payload with field-level error reporting', () => {
    const ok = validateVehicleRegistrationInput({
      category: 'cab',
      brand: 'Maruti',
      model: 'Dzire',
      plate: 'UP 16 AB 1234',
      color: 'Polar White',
      year: '2023',
      passengerCapacity: 4,
      rcNumber: 'RC16998877',
      insuranceNumber: 'POL20261234'
    });
    assert.equal(ok.valid, true);
    assert.equal(ok.normalized.plate, 'UP16AB1234');

    const bad = validateVehicleRegistrationInput({
      category: 'bike',
      brand: 'A',
      model: '',
      plate: 'BAD',
      color: '123',
      year: '1999',
      passengerCapacity: 2,
      rcNumber: '12',
      insuranceNumber: '12'
    });
    assert.equal(bad.valid, false);
    assert.ok(bad.errors.brand);
    assert.ok(bad.errors.model);
    assert.ok(bad.errors.plate);
    assert.ok(bad.errors.color);
    assert.ok(bad.errors.year);
    assert.ok(bad.errors.passengerCapacity);
    assert.ok(bad.errors.rcNumber);
    assert.ok(bad.errors.insuranceNumber);
  });

  await t.test('Enforces limited Captain dashboard access until authorized approval', () => {
    const pendingState = getCaptainAccessState({
      uid: 'cap_1',
      role: 'driver',
      verified: false,
      captainVerificationStatus: CAPTAIN_VERIFICATION_STATES.VERIFICATION_PENDING
    });
    assert.equal(pendingState.canAccessLimitedDashboard, true);
    assert.equal(pendingState.isApproved, false);
    assert.equal(pendingState.canGoOnline, false);
    assert.equal(pendingState.canPublishRides, false);
    assert.equal(pendingState.canAcceptBookings, false);
    assert.equal(pendingState.canAccessPayments, false);

    // Even if status string were tampered without verified:true, approval stays locked
    assert.equal(
      isCaptainApproved({ verified: false, captainVerificationStatus: CAPTAIN_VERIFICATION_STATES.APPROVED }),
      false
    );
    assert.equal(
      resolveCaptainNextScreen({
        profile: { uid: 'c1', verified: false },
        vehicles: [{ id: 'v1' }],
        verificationStatus: CAPTAIN_VERIFICATION_STATES.APPROVED
      }),
      37
    );

    const approvedState = getCaptainAccessState({
      uid: 'cap_1',
      role: 'driver',
      verified: true,
      captainVerificationStatus: CAPTAIN_VERIFICATION_STATES.APPROVED
    });
    assert.equal(approvedState.isApproved, true);
    assert.equal(approvedState.canGoOnline, true);
    assert.equal(approvedState.canPublishRides, true);
    assert.equal(approvedState.canAcceptBookings, true);
    assert.equal(approvedState.canAccessPayments, true);
  });

  await t.test('Validates Captain document file types, sizes, resolution, and guidance specs', () => {
    const specs = getCaptainDocumentSpecs({ name: 'Cab Go', permitRequired: true });
    assert.equal(specs.length, 4);
    assert.ok(specs.every((s) => typeof s.instructions === 'string' && s.instructions.length > 20));

    assert.equal(
      validateCaptainDocumentFile({ name: 'dl.jpg', type: 'image/jpeg', size: 120 * 1024 }).valid,
      true
    );
    assert.equal(
      validateCaptainDocumentFile({ name: 'rc.pdf', type: 'application/pdf', size: 120 * 1024 }).valid,
      false
    );
    assert.equal(
      validateCaptainDocumentFile({ name: 'tiny.png', type: 'image/png', size: 800 }).valid,
      false
    );
    assert.equal(
      validateCaptainDocumentFile({ name: 'huge.webp', type: 'image/webp', size: 12 * 1024 * 1024 }).valid,
      false
    );

    assert.equal(validateCaptainDocumentDimensions({ width: 1024, height: 768 }).valid, true);
    assert.equal(validateCaptainDocumentDimensions({ width: 120, height: 90 }).valid, false);
  });
});
