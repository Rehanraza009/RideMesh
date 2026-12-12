// ==============================================================================
// CAPTAIN SERVICE (STAGE 1+: REGISTRATION, VEHICLES, PRIVATE DOCS & VERIFICATION)
// Uses existing Firebase helpers, storage.rules (/verification/{uid}, /vehicles/{id}),
// and Firestore collections ('users', 'vehicles') without modifying Passenger flows.
// ==============================================================================
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import {
  firestoreGetDoc,
  firestoreSetDoc,
  firestoreAddDoc,
  firestoreQueryDocs,
  COLLECTIONS
} from '../firebase/firestore';
import { auth, storage, isFirebaseConfigured } from '../firebase/config';
import { getFirebaseStorageStatus } from './profilePhotoService';
import {
  CAPTAIN_VERIFICATION_STATES,
  CAPTAIN_VEHICLE_CATEGORIES,
  validateIndianVehiclePlate,
  maskRegistrationPlate,
  validatePassengerCapacity,
  resolveCaptainNextScreen
} from './captainRules';

export {
  CAPTAIN_VERIFICATION_STATES,
  CAPTAIN_VEHICLE_CATEGORIES,
  validateIndianVehiclePlate,
  maskRegistrationPlate,
  validatePassengerCapacity,
  resolveCaptainNextScreen
};

const DRAFT_STORAGE_PREFIX = 'ridemesh_captain_draft_';

const getDraftKey = (uid) => `${DRAFT_STORAGE_PREFIX}${uid || 'pending'}`;

export function loadCaptainDraft(uid) {
  try {
    const raw = localStorage.getItem(getDraftKey(uid)) || localStorage.getItem(getDraftKey('pending'));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveCaptainDraft(uid, patch) {
  try {
    const current = loadCaptainDraft(uid);
    const merged = { ...current, ...patch, updatedAt: new Date().toISOString() };
    localStorage.setItem(getDraftKey(uid), JSON.stringify(merged));
    return merged;
  } catch {
    return patch;
  }
}

export function clearCaptainDraft(uid) {
  try {
    localStorage.removeItem(getDraftKey(uid));
    if (uid) localStorage.removeItem(getDraftKey('pending'));
  } catch {
    // ignore storage failures
  }
}

/**
 * Fetches full Captain profile, registered vehicles, and verification status from backend/local cache.
 */
export async function getCaptainAccountState(uid) {
  if (!uid) {
    return {
      profile: null,
      vehicles: [],
      verificationStatus: CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE
    };
  }

  const [profile, vehicles] = await Promise.all([
    firestoreGetDoc(COLLECTIONS.USERS, uid).catch(() => null),
    firestoreQueryDocs(COLLECTIONS.VEHICLES, [{ field: 'ownerId', op: '==', value: uid }]).catch(() => [])
  ]);

  const draft = loadCaptainDraft(uid);
  const resolvedVehicles = Array.isArray(vehicles) ? vehicles : [];

  let verificationStatus =
    profile?.captainVerificationStatus ||
    draft?.verificationStatus ||
    CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE;

  // Demo account override ONLY when account itself is marked isDemo + verified
  if (profile?.isDemo && profile?.verified && !profile?.captainVerificationStatus) {
    verificationStatus = CAPTAIN_VERIFICATION_STATES.APPROVED;
  }

  return {
    profile,
    vehicles: resolvedVehicles,
    draft,
    verificationStatus,
    nextStepScreen: resolveCaptainNextScreen({ profile, vehicles: resolvedVehicles, verificationStatus })
  };
}

/**
 * Saves Captain vehicle details into Firestore 'vehicles' collection (and user activeVehicleId).
 * Never auto-approves verification.
 */
export async function saveCaptainVehicle(uid, vehicleInput) {
  if (!uid) throw new Error('Authenticated Captain ID is required.');
  if (isFirebaseConfigured && auth?.currentUser && auth.currentUser.uid !== uid) {
    throw new Error('Unauthorized: cannot register vehicle for another user.');
  }

  const plateCheck = validateIndianVehiclePlate(vehicleInput.plate);
  if (!plateCheck.valid) {
    throw new Error(plateCheck.error);
  }

  const capCheck = validatePassengerCapacity(vehicleInput.category, vehicleInput.passengerCapacity);
  if (!capCheck.valid) {
    throw new Error(capCheck.error);
  }

  const payload = {
    ownerId: uid,
    category: vehicleInput.category,
    brand: vehicleInput.brand.trim(),
    model: vehicleInput.model.trim(),
    color: vehicleInput.color.trim(),
    year: String(vehicleInput.year || '').trim(),
    registrationNumber: plateCheck.normalized,
    registrationMasked: maskRegistrationPlate(plateCheck.normalized),
    seatCapacity: capCheck.seats,
    passengerCapacity: capCheck.seats,
    rcNumber: String(vehicleInput.rcNumber || '').trim().toUpperCase(),
    insuranceNumber: String(vehicleInput.insuranceNumber || '').trim().toUpperCase(),
    photoURL: vehicleInput.photoURL || '',
    verified: false,
    verificationStatus: CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE
  };

  const saved = vehicleInput.id
    ? await firestoreSetDoc(COLLECTIONS.VEHICLES, vehicleInput.id, payload)
    : await firestoreAddDoc(COLLECTIONS.VEHICLES, payload);

  await firestoreSetDoc(COLLECTIONS.USERS, uid, {
    activeVehicleId: saved.id,
    vehicleCategory: payload.category,
    vehicle: `${payload.brand} ${payload.model} (${payload.registrationMasked})`,
    captainVerificationStatus: CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE
  });

  saveCaptainDraft(uid, { activeVehicle: saved, vehicleCategory: payload.category });
  return saved;
}

/**
 * Uploads a vehicle photo to /vehicles/{vehicleId}/photo.jpg or verification doc to /verification/{uid}/{docKey}.jpg.
 * Explicitly fails with missing configuration if Firebase Storage is not configured in .env (no fake cloud upload).
 */
export async function uploadCaptainScopedFile({ uid, scope, targetId, fileKey, blob, onProgress }) {
  if (!uid) {
    return { success: false, error: 'Authentication required before uploading files.' };
  }
  if (isFirebaseConfigured && auth?.currentUser && auth.currentUser.uid !== uid) {
    return { success: false, error: 'Unauthorized upload attempt rejected.' };
  }

  const status = getFirebaseStorageStatus();
  if (!status.configured) {
    return {
      success: false,
      code: 'STORAGE_NOT_CONFIGURED',
      error: status.message
    };
  }

  if (!blob) {
    return { success: false, error: 'No image selected for upload.' };
  }

  // Strictly match storage.rules paths:
  // - verification/{userId}/{fileName} (private, owner-only read/write)
  // - vehicles/{vehicleId}/{fileName}
  const storagePath =
    scope === 'vehicle'
      ? `vehicles/${targetId || uid}/vehicle_${Date.now()}.jpg`
      : `verification/${uid}/${fileKey}_${Date.now()}.jpg`;

  try {
    const storageRef = ref(storage, storagePath);
    const task = uploadBytesResumable(storageRef, blob, { contentType: 'image/jpeg' });

    const downloadUrl = await new Promise((resolve, reject) => {
      task.on(
        'state_changed',
        (snap) => {
          if (onProgress && snap.totalBytes > 0) {
            onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          }
        },
        (err) => reject(err),
        async () => {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        }
      );
    });

    return {
      success: true,
      storagePath,
      url: scope === 'vehicle' ? downloadUrl : undefined // Private verification doc paths stay internal, never exposed publicly
    };
  } catch (err) {
    return {
      success: false,
      error: err?.message || 'Upload failed. Please check network connection and retry.'
    };
  }
}

/**
 * Records submitted Captain verification document metadata on the user profile and moves state
 * cleanly to DOCUMENTS_SUBMITTED / VERIFICATION_PENDING (never auto-approved!).
 */
export async function submitCaptainVerification(uid, { documentsMeta, verificationNotes = '' }) {
  if (!uid) throw new Error('Authenticated Captain ID required.');

  const statusToSet = CAPTAIN_VERIFICATION_STATES.VERIFICATION_PENDING;
  const submittedAt = new Date().toISOString();

  await firestoreSetDoc(COLLECTIONS.USERS, uid, {
    captainDocuments: documentsMeta,
    captainVerificationStatus: statusToSet,
    captainSubmittedAt: submittedAt,
    verificationNotes,
    verified: false // Must await admin/server-side review
  });

  saveCaptainDraft(uid, {
    documentsMeta,
    verificationStatus: statusToSet,
    submittedAt
  });

  return {
    verificationStatus: statusToSet,
    submittedAt
  };
}
