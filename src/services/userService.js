// ==============================================================================
// USER SERVICE (FIRESTORE USERS REPOSITORY)
// ==============================================================================
import {
  firestoreGetDoc,
  firestoreSetDoc,
  firestoreListenDoc,
  COLLECTIONS
} from '../firebase/firestore';
import {
  firebaseUpdateAuthProfile,
  firebaseRequestEmailChange
} from '../firebase/auth';

const calculateAgeFromDob = (dobStr) => {
  if (!dobStr) return null;
  const parsed = new Date(dobStr);
  if (Number.isNaN(parsed.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - parsed.getFullYear();
  const monthDiff = today.getMonth() - parsed.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < parsed.getDate())) {
    age -= 1;
  }
  return age;
};

export const userService = {
  // Get user profile by UID
  async getProfile(uid) {
    if (!uid) return null;
    return firestoreGetDoc(COLLECTIONS.USERS, uid);
  },

  // Create or update user profile
  async createOrUpdateProfile(uid, data) {
    if (!uid) throw new Error('User UID is required');
    return firestoreSetDoc(COLLECTIONS.USERS, uid, data);
  },

  // Safely update personal profile details without altering verified status, role, or vehicle/KYC documents
  async updatePersonalInfo(uid, role = 'passenger', updates = {}, currentUser = {}) {
    if (!uid) {
      throw new Error('Authenticated user ID is required to update profile details.');
    }

    const isDriver = role === 'driver';
    const fullName = String(updates.fullName ?? '').trim();
    const phoneNumber = String(updates.phoneNumber ?? '').trim();
    const newEmail = String(updates.email ?? '').trim();
    const dateOfBirth = String(updates.dateOfBirth ?? '').trim();
    const address = String(updates.address ?? '').trim();
    const gender = !isDriver ? String(updates.gender ?? '').trim() : undefined;

    if (fullName.length < 2) {
      throw new Error('Full name must be at least 2 characters.');
    }
    const cleanPhone = phoneNumber.replace(/\s+/g, '');
    if (!/^[+\d][\d-]{8,14}$/.test(cleanPhone)) {
      throw new Error('Please enter a valid mobile number.');
    }
    if (dateOfBirth) {
      const age = calculateAgeFromDob(dateOfBirth);
      if (age === null || age < 13) {
        throw new Error('Please enter a valid date of birth.');
      }
      if (isDriver && age < 18) {
        throw new Error('Captains must be at least 18 years old.');
      }
    }

    const currentEmail = String(currentUser?.email || '').trim();
    let emailNotice = '';
    let pendingEmailVerification = currentUser?.pendingEmailVerification || '';

    if (newEmail && newEmail.toLowerCase() !== currentEmail.toLowerCase()) {
      const emailRes = await firebaseRequestEmailChange(newEmail);
      if (!emailRes.success) {
        throw new Error(emailRes.error);
      }
      pendingEmailVerification = newEmail;
      emailNotice = emailRes.message;
    }

    const currentPhone = String(currentUser?.phoneNumber || currentUser?.phone || '').replace(/\s+/g, '');
    const phoneChanged = cleanPhone !== currentPhone;

    const payload = {
      fullName,
      phoneNumber: phoneNumber,
      phoneVerified: phoneChanged ? false : Boolean(currentUser?.phoneVerified),
      dateOfBirth,
      address,
      updatedAt: new Date().toISOString()
    };

    if (!isDriver) {
      payload.gender = gender || '';
    }
    if (pendingEmailVerification) {
      payload.pendingEmailVerification = pendingEmailVerification;
    }

    await firestoreSetDoc(COLLECTIONS.USERS, uid, payload);
    await firebaseUpdateAuthProfile({ displayName: fullName });

    return {
      success: true,
      profilePatch: {
        ...payload,
        name: fullName,
        phone: phoneNumber,
        email: currentEmail
      },
      emailNotice
    };
  },

  // Switch role: PASSENGER, DRIVER, or BOTH
  async updateRole(uid, role) {
    return firestoreSetDoc(COLLECTIONS.USERS, uid, { role });
  },

  // Update ride preferences
  async updatePreferences(uid, preferences) {
    return firestoreSetDoc(COLLECTIONS.USERS, uid, { preferences });
  },

  // Update emergency contacts
  async updateEmergencyContacts(uid, emergencyContacts) {
    return firestoreSetDoc(COLLECTIONS.USERS, uid, { emergencyContacts });
  },

  // Real-time listener for profile changes
  subscribeProfile(uid, callback) {
    return firestoreListenDoc(COLLECTIONS.USERS, uid, callback);
  }
};
