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

/**
 * Validates all Captain vehicle registration fields with specific per-field errors.
 * Note: Format validation checks syntax only and does NOT claim RTO / Vahan verification.
 */
export function validateVehicleRegistrationInput(input = {}) {
  const errors = {};
  const category = String(input.category || 'cab');
  const brand = String(input.brand || '').trim();
  const model = String(input.model || '').trim();
  const color = String(input.color || '').trim();
  const yearNum = Number(input.year);
  const maxYear = new Date().getFullYear() + 1;
  const rcNumber = String(input.rcNumber || '').trim().toUpperCase().replace(/\s+/g, '');
  const insuranceNumber = String(input.insuranceNumber || '').trim().toUpperCase().replace(/\s+/g, '');

  if (brand.length < 2 || !/[a-zA-Z]/.test(brand)) {
    errors.brand = 'Enter a valid vehicle manufacturer (e.g., Maruti, Hyundai, Honda).';
  }
  if (model.length < 1) {
    errors.model = 'Enter your vehicle model name (e.g., Dzire, Splendor, RE).';
  }

  const plateCheck = validateIndianVehiclePlate(input.plate);
  if (!plateCheck.valid) {
    errors.plate = plateCheck.error;
  }

  if (color.length < 2 || !/^[a-zA-Z\s-]+$/.test(color)) {
    errors.color = 'Enter a valid vehicle colour (letters only, e.g., Polar White).';
  }

  if (!Number.isInteger(yearNum) || yearNum < 2005 || yearNum > maxYear) {
    errors.year = `Manufacturing year must be between 2005 and ${maxYear}.`;
  }

  const capCheck = validatePassengerCapacity(category, input.passengerCapacity);
  if (!capCheck.valid) {
    errors.passengerCapacity = capCheck.error;
  }

  if (!/^[A-Z0-9/-]{5,24}$/.test(rcNumber)) {
    errors.rcNumber = 'Enter a valid RC number (5–24 alphanumeric characters).';
  }

  if (!/^[A-Z0-9/-]{5,32}$/.test(insuranceNumber)) {
    errors.insuranceNumber = 'Enter a valid Insurance policy number (5–32 alphanumeric characters).';
  }

  const valid = Object.keys(errors).length === 0;
  const firstError = valid ? '' : errors[Object.keys(errors)[0]];

  return {
    valid,
    errors,
    error: firstError,
    normalized: {
      category,
      brand,
      model,
      plate: plateCheck.normalized,
      color,
      year: String(yearNum || ''),
      passengerCapacity: capCheck.seats || 1,
      rcNumber,
      insuranceNumber
    }
  };
}

export const ALLOWED_DOCUMENT_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
export const ALLOWED_DOCUMENT_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
export const DOCUMENT_MIN_BYTES = 5 * 1024; // 5 KB minimum to reject blank/corrupt files
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB upper bound before compression
export const DOCUMENT_MIN_LONG_EDGE = 300;
export const DOCUMENT_MIN_SHORT_EDGE = 200;

export function getCaptainDocumentSpecs(categoryMeta = {}) {
  const catName = categoryMeta?.name || 'Cab';
  const permitRequired = Boolean(categoryMeta?.permitRequired);
  return [
    {
      key: 'drivingLicence',
      title: 'Driving Licence (DL)',
      subtitle: 'Clear front photo showing licence number, photo & validity',
      instructions:
        'Place original DL on a flat surface in bright light. Ensure DL number, name, and expiry date are legible with all 4 corners inside the frame.',
      required: true
    },
    {
      key: 'rc',
      title: 'Vehicle Registration Certificate (RC)',
      subtitle: 'Original RC card or official DigiLocker RC image',
      instructions:
        'Registration number and owner details on the RC must match your registered vehicle. Avoid glare or cropped edges.',
      required: true
    },
    {
      key: 'insurance',
      title: 'Vehicle Insurance Certificate',
      subtitle: 'Active third-party or comprehensive motor policy',
      instructions:
        'Policy number, vehicle number, and valid coverage expiry date must be clearly readable.',
      required: true
    },
    {
      key: 'permit',
      title: 'Commercial / State Permit',
      subtitle: permitRequired
        ? `Required for ${catName} commercial operations`
        : 'Optional for private two-wheeler sharing',
      instructions: permitRequired
        ? 'Capture the active state or commercial carriage permit clearly showing validity dates.'
        : 'Upload only if your state requires a transport permit for two-wheeler ride sharing.',
      required: permitRequired
    }
  ];
}

export function validateCaptainDocumentFile(file) {
  if (!file) {
    return { valid: false, error: 'No document file selected.' };
  }

  const mime = String(file.type || '').toLowerCase().trim();
  const name = String(file.name || '').toLowerCase().trim();
  const hasAllowedExt = ALLOWED_DOCUMENT_EXTENSIONS.some((ext) => name.endsWith(ext));
  const hasAllowedMime = mime ? ALLOWED_DOCUMENT_MIME_TYPES.includes(mime) : hasAllowedExt;

  if (!hasAllowedMime && !hasAllowedExt) {
    return {
      valid: false,
      error: 'Unsupported file format. Please choose a clear JPG, JPEG, PNG, or WebP image (no PDFs or videos).'
    };
  }

  const size = Number(file.size);
  if (!Number.isFinite(size) || size < DOCUMENT_MIN_BYTES) {
    return {
      valid: false,
      error: 'Selected file is too small or unreadable (minimum 5 KB). Please select a clear photo of your document.'
    };
  }

  if (size > DOCUMENT_MAX_BYTES) {
    return {
      valid: false,
      error: 'Selected image exceeds the 10 MB limit. Please choose a smaller photo under 10 MB.'
    };
  }

  return { valid: true, error: '' };
}

export function validateCaptainDocumentDimensions({ width, height } = {}) {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return { valid: false, error: 'Unable to read image dimensions. File may be corrupted.' };
  }

  const longEdge = Math.max(w, h);
  const shortEdge = Math.min(w, h);
  if (longEdge < DOCUMENT_MIN_LONG_EDGE || shortEdge < DOCUMENT_MIN_SHORT_EDGE) {
    return {
      valid: false,
      error: `Image resolution (${w}x${h}) is too low to read document text. Capture a clearer photo (at least ${DOCUMENT_MIN_LONG_EDGE}x${DOCUMENT_MIN_SHORT_EDGE}px).`
    };
  }

  return { valid: true, error: '' };
}

export function isCaptainApproved(profile) {
  if (!profile) return false;
  const normalizedStatus = String(profile.captainVerificationStatus || profile.verificationStatus || '').toUpperCase();
  return Boolean(profile.verified === true && normalizedStatus === CAPTAIN_VERIFICATION_STATES.APPROVED);
}

export function getCaptainAccessState(profile, overrideStatus = null) {
  const rawStatus =
    overrideStatus ||
    profile?.captainVerificationStatus ||
    profile?.verificationStatus ||
    CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE;
  const normalizedStatus = String(rawStatus).toUpperCase();
  const isApproved = Boolean(profile?.verified === true && normalizedStatus === CAPTAIN_VERIFICATION_STATES.APPROVED);

  return {
    verificationStatus: normalizedStatus,
    isApproved,
    canAccessLimitedDashboard: true,
    canGoOnline: isApproved,
    canPublishRides: isApproved,
    canAcceptBookings: isApproved,
    canAccessPayments: isApproved,
    isVerificationLocked: !isApproved
  };
}

export function resolveCaptainNextScreen({ profile, vehicles = [], verificationStatus }) {
  const normalizedStatus = String(verificationStatus || '').toUpperCase();
  const hasExplicitUnverified =
    profile && Object.prototype.hasOwnProperty.call(profile, 'verified') && profile.verified !== true;

  if (normalizedStatus === CAPTAIN_VERIFICATION_STATES.APPROVED && !hasExplicitUnverified) {
    return 22;
  }

  if (
    normalizedStatus === CAPTAIN_VERIFICATION_STATES.DOCUMENTS_SUBMITTED ||
    normalizedStatus === CAPTAIN_VERIFICATION_STATES.VERIFICATION_PENDING ||
    normalizedStatus === CAPTAIN_VERIFICATION_STATES.REJECTED ||
    normalizedStatus === CAPTAIN_VERIFICATION_STATES.INFO_REQUIRED ||
    (normalizedStatus === CAPTAIN_VERIFICATION_STATES.APPROVED && hasExplicitUnverified)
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

/**
 * Normalizes a vehicle string or structured object into a safe display label for React JSX.
 */
export function formatVehicleLabel(vehicle, fallback = 'No vehicle registered yet') {
  if (!vehicle) return fallback;
  if (typeof vehicle === 'string') return vehicle.trim() || fallback;
  if (typeof vehicle === 'object') {
    const brandModel = `${vehicle.brand || ''} ${vehicle.model || ''}`.trim();
    const plate = vehicle.registrationMasked || vehicle.registrationNumber || vehicle.plate || '';
    if (brandModel && plate) return `${brandModel} (${plate})`;
    if (brandModel) return brandModel;
    if (plate) return String(plate);
    if (vehicle.category) return String(vehicle.category).toUpperCase();
  }
  return fallback;
}
