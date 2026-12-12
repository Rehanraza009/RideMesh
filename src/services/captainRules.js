// ==============================================================================
// CAPTAIN PURE DOMAIN RULES (NODE + BROWSER TESTABLE)
// Vehicle category constraints, Indian plate validation, capacity guards,
// and verification-aware post-login routing.
// ==============================================================================

export const CAPTAIN_VERIFICATION_STATES = {
  REGISTRATION_INCOMPLETE: 'REGISTRATION_INCOMPLETE',
  DOCUMENTS_SUBMITTED: 'DOCUMENTS_SUBMITTED',
  VERIFICATION_PENDING: 'VERIFICATION_PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  INFO_REQUIRED: 'INFO_REQUIRED'
};

export const CAPTAIN_VEHICLE_CATEGORIES = [
  {
    id: 'bike',
    name: 'Bike',
    subtitle: 'Two-wheeler solo pillion',
    description: 'Ideal for fast city corridors and peak-hour commutes.',
    minSeats: 1,
    maxSeats: 1,
    defaultSeats: 1,
    isFixedCapacity: true,
    capacityNote: 'Maximum 1 passenger seat (Captain excluded)',
    permitRequired: false
  },
  {
    id: 'auto',
    name: 'Auto',
    subtitle: 'Three-wheeler transit',
    description: 'Neighbourhood & metro link rides for 1 to 3 passengers.',
    minSeats: 1,
    maxSeats: 3,
    defaultSeats: 3,
    isFixedCapacity: false,
    capacityNote: '1–3 passenger seats per RC (Captain excluded)',
    permitRequired: true
  },
  {
    id: 'cab',
    name: 'Cab Go',
    subtitle: 'Hatchback or Sedan',
    description: 'AC 4-seater city & expressway rides with shared seats.',
    minSeats: 1,
    maxSeats: 4,
    defaultSeats: 4,
    isFixedCapacity: false,
    capacityNote: '1–4 passenger seats per RC (Captain excluded)',
    permitRequired: true
  },
  {
    id: 'cab_xl',
    name: 'Cab XL',
    subtitle: 'SUV or 6–7 seater MUV',
    description: 'Spacious family & group travel with extra luggage room.',
    minSeats: 1,
    maxSeats: 7,
    defaultSeats: 6,
    isFixedCapacity: false,
    capacityNote: '1–7 passenger seats per RC (Captain excluded)',
    permitRequired: true
  }
];

export function validateIndianVehiclePlate(rawPlate) {
  const normalized = String(rawPlate || '')
    .toUpperCase()
    .replace(/[\s-]+/g, '');

  if (normalized.length < 6 || normalized.length > 12) {
    return { valid: false, normalized, error: 'Enter a valid registration number (e.g. UP16AB1234 or 22BH1234AA).' };
  }

  const stateRegex = /^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{1,4}$/;
  const bhRegex = /^\d{2}BH\d{4}[A-Z]{1,2}$/;

  if (!stateRegex.test(normalized) && !bhRegex.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Format should match Indian RC plates such as UP16AB1234, DL01C1234, or 22BH1234AA.'
    };
  }

  return { valid: true, normalized, error: '' };
}

export function maskRegistrationPlate(plate) {
  const clean = String(plate || '').toUpperCase().replace(/[\s-]+/g, '');
  if (clean.length < 5) return clean || 'PENDING';
  return `${clean.slice(0, 4)}****${clean.slice(-2)}`;
}

export function validatePassengerCapacity(categoryId, requestedSeats) {
  const cat = CAPTAIN_VEHICLE_CATEGORIES.find((c) => c.id === categoryId) || CAPTAIN_VEHICLE_CATEGORIES[2];
  const seatsNum = Number(requestedSeats);
  if (!Number.isInteger(seatsNum) || seatsNum < cat.minSeats || seatsNum > cat.maxSeats) {
    return {
      valid: false,
      error:
        categoryId === 'bike'
          ? 'Bike passenger capacity must be exactly 1 (excluding Captain).'
          : `${cat.name} passenger capacity must be between ${cat.minSeats} and ${cat.maxSeats} (excluding Captain).`
    };
  }
  return { valid: true, seats: seatsNum, error: '' };
}

export function resolveCaptainNextScreen({ profile, vehicles = [], verificationStatus }) {
  if (verificationStatus === CAPTAIN_VERIFICATION_STATES.APPROVED) {
    return 22;
  }

  if (
    verificationStatus === CAPTAIN_VERIFICATION_STATES.DOCUMENTS_SUBMITTED ||
    verificationStatus === CAPTAIN_VERIFICATION_STATES.VERIFICATION_PENDING ||
    verificationStatus === CAPTAIN_VERIFICATION_STATES.REJECTED ||
    verificationStatus === CAPTAIN_VERIFICATION_STATES.INFO_REQUIRED
  ) {
    return 37;
  }

  if (!vehicles || vehicles.length === 0) {
    return 34;
  }

  const docs = profile?.captainDocuments || {};
  const hasSubmittedCoreDocs = Boolean(docs.drivingLicence?.uploadedAt && docs.rc?.uploadedAt && docs.insurance?.uploadedAt);
  if (!hasSubmittedCoreDocs) {
    return 36;
  }

  return 37;
}
