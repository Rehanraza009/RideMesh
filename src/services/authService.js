// ==============================================================================
// AUTH SERVICE (REUSABLE AUTH & SESSION MANAGEMENT)
// Strictly uses real Firebase Auth when configured / in production builds.
// ==============================================================================
import {
  firebaseSignIn,
  firebaseSignUp,
  firebaseSignOut,
  firebaseResetPassword,
  firebaseSendVerificationEmail,
  firebaseRefreshCurrentUser,
  firebaseSubscribeAuth,
  firebaseGoogleSignIn,
  firebaseAppleSignIn
} from '../firebase/auth';
import { isFirebaseConfigured } from '../firebase/config';
import { userService } from './userService';
import { CAPTAIN_VERIFICATION_STATES } from './captainRules';

export const isDemoModeAvailable = Boolean(import.meta.env.DEV && !isFirebaseConfigured);

export const authService = {
  // Register with email and password and create initial UID profile in Firestore
  async register(email, password, fullName, phone = '', role = 'passenger') {
    const normalizedRole = role === 'driver' ? 'driver' : 'passenger';
    try {
      const user = await firebaseSignUp(email, password, fullName);
      const nowIso = new Date().toISOString();
      const profilePayload = {
        uid: user.uid,
        email: user.email,
        fullName: fullName || user.displayName || 'RideMesh User',
        phoneNumber: phone || '',
        photoURL: user.photoURL || '',
        role: normalizedRole,
        activeMode: normalizedRole,
        emailVerified: Boolean(user.emailVerified),
        phoneVerified: false,
        verified: false,
        captainVerificationStatus: normalizedRole === 'driver' ? CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE : null,
        totalRides: 0,
        preferences: {
          acRequired: true,
          musicAllowed: true,
          noSmoking: true,
          femaleDriverPreferred: false
        },
        emergencyContacts: [],
        createdAt: nowIso
      };

      const savedProfile = await userService.createOrUpdateProfile(user.uid, profilePayload, false);
      return { success: true, user, profile: savedProfile };
    } catch (error) {
      return { success: false, error: this._formatError(error) };
    }
  },

  // Log in with email and password via Firebase Auth
  async login(email, password) {
    const cleanEmail = (email || '').trim().toLowerCase();

    if (import.meta.env.DEV && isDemoModeAvailable) {
      if (cleanEmail === 'passenger@ridemesh.demo') {
        if (password === 'RideMesh@123') return this.loginWithDemoAccount('passenger');
        return { success: false, error: 'Incorrect password.' };
      }
      if (cleanEmail === 'driver@ridemesh.demo') {
        if (password === 'RideMesh@123') return this.loginWithDemoAccount('driver');
        return { success: false, error: 'Incorrect password.' };
      }
    }

    try {
      const user = await firebaseSignIn(email, password);
      let profile = await userService.getProfile(user.uid);
      if (!profile) {
        const savedRole = localStorage.getItem('ridemesh_role');
        const resolvedRole = savedRole === 'driver' ? 'driver' : 'passenger';
        profile = await userService.createOrUpdateProfile(
          user.uid,
          {
            uid: user.uid,
            email: user.email,
            fullName: user.displayName || 'RideMesh User',
            phoneNumber: user.phoneNumber || '',
            photoURL: user.photoURL || '',
            role: resolvedRole,
            activeMode: resolvedRole,
            emailVerified: Boolean(user.emailVerified),
            phoneVerified: false,
            verified: false,
            captainVerificationStatus: resolvedRole === 'driver' ? CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE : null,
            totalRides: 0,
            createdAt: new Date().toISOString()
          },
          false
        );
      } else if (Boolean(user.emailVerified) !== Boolean(profile.emailVerified)) {
        profile = await userService.createOrUpdateProfile(user.uid, {
          emailVerified: Boolean(user.emailVerified)
        });
      }
      return { success: true, user, profile };
    } catch (error) {
      return { success: false, error: this._formatError(error) };
    }
  },

  async loginWithGoogle() {
    try {
      const user = await firebaseGoogleSignIn();
      let profile = await userService.getProfile(user.uid);
      if (!profile) {
        profile = await userService.createOrUpdateProfile(
          user.uid,
          {
            uid: user.uid,
            email: user.email,
            fullName: user.displayName || 'RideMesh User',
            photoURL: user.photoURL || '',
            role: 'passenger',
            activeMode: 'passenger',
            emailVerified: Boolean(user.emailVerified),
            phoneVerified: false,
            verified: false,
            totalRides: 0,
            createdAt: new Date().toISOString()
          },
          false
        );
      }
      return { success: true, user, profile };
    } catch (error) {
      return { success: false, error: this._formatError(error) };
    }
  },

  async loginWithApple() {
    return this.loginWithGoogle();
  },

  async forgotPassword(email) {
    try {
      await firebaseResetPassword(email);
      return { success: true, message: 'Password reset link sent to your email.' };
    } catch (error) {
      return { success: false, error: this._formatError(error) };
    }
  },

  async sendVerificationEmail() {
    try {
      const res = await firebaseSendVerificationEmail();
      return { success: true, message: `Verification email sent to ${res.email}.` };
    } catch (error) {
      return { success: false, error: this._formatError(error) };
    }
  },

  async refreshVerificationStatus() {
    try {
      const currentUser = await firebaseRefreshCurrentUser();
      if (!currentUser) return { success: false, emailVerified: false };
      if (currentUser.emailVerified) {
        await userService.createOrUpdateProfile(currentUser.uid, { emailVerified: true }).catch(() => {});
      }
      return { success: true, emailVerified: Boolean(currentUser.emailVerified), user: currentUser };
    } catch (error) {
      return { success: false, error: this._formatError(error), emailVerified: false };
    }
  },

  async logout() {
    await firebaseSignOut();
    return { success: true };
  },

  onAuthStateChange(callback) {
    return firebaseSubscribeAuth(async (user) => {
      if (user) {
        try {
          const profile = await userService.getProfile(user.uid);
          callback({ user, profile });
        } catch {
          callback({ user, profile: null });
        }
      } else {
        callback(null);
      }
    });
  },

  // Blocked in live Firebase / production builds
  async loginWithDemoAccount(emailOrKey) {
    if (!isDemoModeAvailable) {
      return {
        success: false,
        error: 'Demo quick login is disabled while connected to live Firebase. Please sign in with your real account.'
      };
    }

    const key = (emailOrKey || '').toLowerCase();
    let account = DEMO_ACCOUNTS.find((a) => a.email.toLowerCase() === key || a.id === key);
    if (!account) account = DEMO_ACCOUNTS[0];

    const uid = `demo_${account.id}`;
    let savedProfile = null;
    try {
      savedProfile = await userService.getProfile(uid);
    } catch {
      // ignore local read issue
    }
    const persistedPhoto = savedProfile?.photoURL !== undefined ? savedProfile.photoURL : account.avatar;

    const mockUser = {
      uid,
      email: account.email,
      displayName: account.name,
      photoURL: persistedPhoto
    };

    const mockProfile = {
      uid: mockUser.uid,
      email: account.email,
      fullName: account.name,
      phoneNumber: account.phone,
      photoURL: persistedPhoto,
      role: account.role,
      activeMode: account.defaultMode,
      rating: account.rating,
      totalRides: account.totalRides,
      verified: true,
      vehicle: account.vehicle || null,
      isDemo: true
    };

    localStorage.setItem('ridemesh_user_session', JSON.stringify({ user: mockUser, profile: mockProfile }));
    localStorage.setItem('ridemesh_role', account.role);
    localStorage.setItem('ridemesh_active_mode', account.defaultMode);
    return { success: true, user: mockUser, profile: mockProfile };
  },

  _formatError(error) {
    if (!error) return 'An unexpected error occurred. Please try again.';
    const code = error.code || '';
    if (code.includes('user-not-found') || code.includes('wrong-password') || code.includes('invalid-credential')) {
      return 'Incorrect email or password. Please verify your details.';
    }
    if (code.includes('email-already-in-use')) {
      return 'An account with this email address already exists. Please login.';
    }
    if (code.includes('network-request-failed')) {
      return 'Network error. Please check your internet connection and retry.';
    }
    if (code.includes('too-many-requests')) {
      return 'Too many attempts. Please wait a few moments before trying again.';
    }
    if (code.includes('user-disabled')) {
      return 'This account has been disabled. Please contact RideMesh support.';
    }
    if (code.includes('weak-password')) {
      return 'Password should be at least 6 characters long.';
    }
    if (code.includes('invalid-email')) {
      return 'Please enter a valid email address.';
    }
    if (code.includes('permission-denied')) {
      return 'Access denied by Firestore security rules. Please verify your account permissions.';
    }
    return error.message || 'Authentication failed. Please try again.';
  }
};

export const DEMO_ACCOUNTS =
  import.meta.env.DEV && isDemoModeAvailable
    ? [
      {
        id: 'passenger',
        email: 'passenger@ridemesh.demo',
        name: 'Mohd Rehan',
        phone: '+91 98765 43210',
        role: 'passenger',
        defaultMode: 'passenger',
        roleLabel: 'Passenger Demo',
        desc: 'Find and book rides',
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
        rating: 4.9,
        totalRides: 28,
        vehicle: null
      },
      {
        id: 'driver',
        email: 'driver@ridemesh.demo',
        name: 'Rahul Sharma',
        phone: '+91 98111 22334',
        role: 'driver',
        defaultMode: 'driver',
        roleLabel: 'Driver Demo',
        desc: 'Offer rides and earn',
        avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150',
        rating: 4.8,
        totalRides: 142,
        vehicle: 'Hyundai i20 (UP16AB1234)'
      }
    ]
  : [];
