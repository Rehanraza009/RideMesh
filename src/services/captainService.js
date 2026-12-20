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
  ALLOWED_DOCUMENT_MIME_TYPES,
  DOCUMENT_MIN_BYTES,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_MIN_LONG_EDGE,
  DOCUMENT_MIN_SHORT_EDGE,
  validateIndianVehiclePlate,
  maskRegistrationPlate,
  validatePassengerCapacity,
  validateVehicleRegistrationInput,
  getCaptainDocumentSpecs,
  validateCaptainDocumentFile,
  validateCaptainDocumentDimensions,
  isCaptainApproved,
  getCaptainAccessState,
  resolveCaptainNextScreen,
  formatVehicleLabel
} from './captainRules';

export {
  CAPTAIN_VERIFICATION_STATES,
  CAPTAIN_VEHICLE_CATEGORIES,
  ALLOWED_DOCUMENT_MIME_TYPES,
  DOCUMENT_MIN_BYTES,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_MIN_LONG_EDGE,
  DOCUMENT_MIN_SHORT_EDGE,
  validateIndianVehiclePlate,
  maskRegistrationPlate,
  validatePassengerCapacity,
  validateVehicleRegistrationInput,
  getCaptainDocumentSpecs,
  validateCaptainDocumentFile,
  validateCaptainDocumentDimensions,
  isCaptainApproved,
  getCaptainAccessState,
  resolveCaptainNextScreen,
  formatVehicleLabel
};

const DRAFT_STORAGE_PREFIX = 'ridemesh_captain_draft_';

const getDraftKey = (uid) => `${DRAFT_STORAGE_PREFIX}${uid || 'pending'}`;

export function loadCaptainDraft(uid) {
  try {
    if (uid) {
      const uidRaw = localStorage.getItem(getDraftKey(uid));
      if (uidRaw) return JSON.parse(uidRaw);
    }
    const pendingRaw = localStorage.getItem(getDraftKey('pending'));
    if (!pendingRaw) return {};
    const parsedPending = JSON.parse(pendingRaw);
    // Never inherit persisted vehicle IDs across unauthenticated -> authenticated sessions
    if (uid && parsedPending?.vehicleForm?.id) {
      return {
        ...parsedPending,
        vehicleForm: { ...parsedPending.vehicleForm, id: undefined }
      };
    }
    return parsedPending;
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

  // Demo account override ONLY when disconnected in local DEV mode and marked isDemo + verified
  if (
    import.meta.env.DEV &&
    !isFirebaseConfigured &&
    profile?.isDemo &&
    profile?.verified &&
    !profile?.captainVerificationStatus
  ) {
    verificationStatus = CAPTAIN_VERIFICATION_STATES.APPROVED;
  }

  const accessState = getCaptainAccessState(profile, verificationStatus);

  return {
    profile,
    vehicles: resolvedVehicles,
    draft,
    verificationStatus,
    accessState,
    nextStepScreen: resolveCaptainNextScreen({ profile, vehicles: resolvedVehicles, verificationStatus })
  };
}

/**
 * Saves Captain vehicle details into Firestore 'vehicles' collection (and user activeVehicleId).
 * Enforces real Firebase Auth UID ownership, Spark-safe photo handling, and never auto-approves verification.
 */
export async function saveCaptainVehicle(uid, vehicleInput) {
  const liveUid = isFirebaseConfigured ? auth?.currentUser?.uid : uid;
  const activeUid = liveUid || uid;

  if (!activeUid) {
    throw new Error('Your Captain session is not active. Please log in again.');
  }
  if (isFirebaseConfigured && (!auth?.currentUser || (uid && auth.currentUser.uid !== uid))) {
    throw new Error('Authentication session mismatch. Please log out and sign back in as Captain.');
  }

  const validation = validateVehicleRegistrationInput(vehicleInput);
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  const { normalized } = validation;

  // Spark plan / security: never write Base64 blobs into Firestore
  const safePhotoUrl =
    typeof vehicleInput.photoURL === 'string' && vehicleInput.photoURL.startsWith('https://')
      ? vehicleInput.photoURL
      : '';

  const payload = {
    ownerId: activeUid,
    category: normalized.category,
    brand: normalized.brand,
    model: normalized.model,
    color: normalized.color,
    year: normalized.year,
    registrationNumber: normalized.plate,
    registrationMasked: maskRegistrationPlate(normalized.plate),
    seatCapacity: normalized.passengerCapacity,
    passengerCapacity: normalized.passengerCapacity,
    rcNumber: normalized.rcNumber,
    insuranceNumber: normalized.insuranceNumber,
    photoURL: safePhotoUrl,
    verified: false,
    verificationStatus: CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE
  };

  // Prevent updating another account's vehicle or duplicate creation on double submit
  let targetVehicleId = vehicleInput.id || '';
  if (targetVehicleId) {
    const existingDoc = await firestoreGetDoc(COLLECTIONS.VEHICLES, targetVehicleId).catch(() => null);
    if (existingDoc && existingDoc.ownerId !== activeUid) {
      targetVehicleId = '';
    }
  } else {
    const ownedVehicles = await firestoreQueryDocs(COLLECTIONS.VEHICLES, [
      { field: 'ownerId', op: '==', value: activeUid }
    ]).catch(() => []);
    const duplicate = (ownedVehicles || []).find(
      (v) => v.registrationNumber === normalized.plate
    );
    if (duplicate?.id) {
      targetVehicleId = duplicate.id;
    }
  }

  const saved = targetVehicleId
    ? await firestoreSetDoc(COLLECTIONS.VEHICLES, targetVehicleId, payload)
    : await firestoreAddDoc(COLLECTIONS.VEHICLES, payload);

  // Ensure users/{activeUid} exists cleanly and updates Captain metadata without violating security rules
  const existingProfile = await firestoreGetDoc(COLLECTIONS.USERS, activeUid).catch(() => null);
  if (!existingProfile) {
    await firestoreSetDoc(
      COLLECTIONS.USERS,
      activeUid,
      {
        uid: activeUid,
        email: auth?.currentUser?.email || '',
        fullName: auth?.currentUser?.displayName || 'RideMesh Captain',
        phoneNumber: '',
        photoURL: '',
        role: 'driver',
        activeMode: 'driver',
        emailVerified: Boolean(auth?.currentUser?.emailVerified),
        phoneVerified: false,
        verified: false,
        isOnline: false,
        totalRides: 0,
        activeVehicleId: saved.id,
        vehicleCategory: payload.category,
        vehicle: `${payload.brand} ${payload.model} (${payload.registrationMasked})`,
        captainVerificationStatus: CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE,
        createdAt: new Date().toISOString()
      },
      false
    );
  } else {
    await firestoreSetDoc(COLLECTIONS.USERS, activeUid, {
      role: 'driver',
      activeMode: 'driver',
      verified: false,
      isOnline: false,
      activeVehicleId: saved.id,
      vehicleCategory: payload.category,
      vehicle: `${payload.brand} ${payload.model} (${payload.registrationMasked})`,
      captainVerificationStatus: CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE
    });
  }

  saveCaptainDraft(activeUid, { activeVehicle: saved, vehicleCategory: payload.category });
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
 * Records Captain document staging or cloud submission metadata on the user profile.
 * Strictly distinguishes local-only previews (Spark plan) from actual Firebase Storage uploads:
 * never marks documents as submitted or reviewed when Firebase Storage is unavailable.
 */
export async function submitCaptainVerification(uid, { documentsMeta = {}, verificationNotes = '' }) {
  const activeUid = isFirebaseConfigured ? auth?.currentUser?.uid : uid;
  if (!activeUid) {
    throw new Error('Authenticated Captain ID required.');
  }
  if (isFirebaseConfigured && (!auth?.currentUser || (uid && auth.currentUser.uid !== uid))) {
    throw new Error('Authentication session mismatch. Please log out and sign back in.');
  }

  const storageStatus = getFirebaseStorageStatus();
  const sanitizedDocs = {};
  let allCoreDocsUploadedToCloud = storageStatus.configured;

  ['drivingLicence', 'rc', 'insurance', 'permit'].forEach((key) => {
    const entry = documentsMeta[key];
    if (!entry) return;
    const isCloudUploaded = Boolean(storageStatus.configured && entry.cloudUploaded && entry.storagePath);
    if (key !== 'permit' && !isCloudUploaded) {
      allCoreDocsUploadedToCloud = false;
    }
    sanitizedDocs[key] = {
      title: entry.title || key,
      storagePath: isCloudUploaded ? entry.storagePath : '',
      cloudUploaded: isCloudUploaded,
      submitted: isCloudUploaded,
      reviewed: false,
      localSelectedOnly: !isCloudUploaded,
      uploadStatus: isCloudUploaded ? 'UPLOADED' : 'LOCAL_ONLY_STORAGE_UNAVAILABLE',
      fileName: entry.fileName || '',
      mimeType: entry.mimeType || '',
      sizeKb: entry.sizeKb || 0,
      ...(isCloudUploaded && entry.uploadedAt ? { uploadedAt: entry.uploadedAt } : {}),
      ...(entry.localSelectedAt ? { localSelectedAt: entry.localSelectedAt } : {})
    };
  });

  if (
    storageStatus.configured &&
    (!sanitizedDocs.drivingLicence?.cloudUploaded ||
      !sanitizedDocs.rc?.cloudUploaded ||
      !sanitizedDocs.insurance?.cloudUploaded)
  ) {
    throw new Error('Required documents (DL, RC, and Insurance) must finish uploading before submitting.');
  }

  const statusToSet = CAPTAIN_VERIFICATION_STATES.VERIFICATION_PENDING;
  const nowIso = new Date().toISOString();
  const documentsSubmitted = Boolean(storageStatus.configured && allCoreDocsUploadedToCloud);

  await firestoreSetDoc(COLLECTIONS.USERS, activeUid, {
    captainDocuments: sanitizedDocs,
    captainVerificationStatus: statusToSet,
    captainDocumentsSubmitted: documentsSubmitted,
    captainDocumentsCloudUploaded: documentsSubmitted,
    captainDocumentsReviewed: false,
    ...(documentsSubmitted ? { captainSubmittedAt: nowIso } : { captainDocumentsLocalStagedAt: nowIso }),
    verificationNotes:
      verificationNotes ||
      (documentsSubmitted
        ? 'Encrypted documents uploaded to private storage; awaiting administrator review.'
        : 'Firebase Storage is unavailable on the Spark plan; document previews remain staged locally only (not submitted or reviewed).'),
    verified: false, // Must await authorized admin verification
    isOnline: false
  });

  saveCaptainDraft(activeUid, {
    documentsMeta: sanitizedDocs,
    documentsSubmitted,
    verificationStatus: statusToSet,
    updatedAt: nowIso
  });

  return {
    verificationStatus: statusToSet,
    documentsSubmitted,
    cloudUploaded: documentsSubmitted,
    updatedAt: nowIso
  };
}

/**
 * Toggles Captain online availability only when authorized verification is approved.
 * Enforces both client validation and Firestore security rule protection.
 */
export async function setCaptainOnlineStatus(uid, nextOnline) {
  const activeUid = isFirebaseConfigured ? auth?.currentUser?.uid : uid;
  if (!activeUid) {
    throw new Error('Please sign in again to update online availability.');
  }
  const desired = Boolean(nextOnline);
  const profile = await firestoreGetDoc(COLLECTIONS.USERS, activeUid).catch(() => null);

  if (desired && !isCaptainApproved(profile)) {
    throw new Error('Go Online is disabled until your Captain verification is approved.');
  }

  await firestoreSetDoc(COLLECTIONS.USERS, activeUid, {
    isOnline: desired
  });

  return { isOnline: desired };
}
