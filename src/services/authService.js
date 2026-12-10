// ==============================================================================
// AUTH SERVICE (REUSABLE AUTH & SESSION MANAGEMENT)
// ==============================================================================
import {
  firebaseSignIn,
  firebaseSignUp,
  firebaseSignOut,
  firebaseResetPassword,
  firebaseSubscribeAuth,
  firebaseGoogleSignIn,
  firebaseAppleSignIn
} from '../firebase/auth';
import { userService } from './userService';

export const authService = {
  // Register with email and password
  async register(email, password, fullName, phone = '', role = 'passenger') {
    try {
      const user = await firebaseSignUp(email, password, fullName);
      // Create user profile in Firestore
      await userService.createOrUpdateProfile(user.uid, {
        uid: user.uid,
        email: user.email,
        fullName: fullName || user.displayName || 'RideMesh User',
        phoneNumber: phone || '',
        photoURL: user.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
        role: role, // 'PASSENGER', 'DRIVER', or 'BOTH'
        rating: 5.0,
        totalRides: 0,
        verified: true,
        preferences: {
          acRequired: true,
          musicAllowed: true,
          noSmoking: true,
          femaleDriverPreferred: false
        },
        emergencyContacts: [
          { name: 'Family', phone: '+91 98111 22334', relation: 'Family' }
        ]
      });
      return { success: true, user };
    } catch (error) {
      return { success: false, error: this._formatError(error) };
    }
  },

  // Log in with email and password
  async login(email, password) {
    const cleanEmail = (email || '').trim().toLowerCase();

    // Check for development/demo accounts
    if (cleanEmail === 'passenger@ridemesh.demo') {
      if (password === 'RideMesh@123') {
        return this.loginWithDemoAccount('passenger');
      } else {
        return { success: false, error: 'Incorrect password. Demo password is RideMesh@123' };
      }
    }

    if (cleanEmail === 'driver@ridemesh.demo') {
      if (password === 'RideMesh@123') {
        return this.loginWithDemoAccount('driver');
      } else {
        return { success: false, error: 'Incorrect password. Demo password is RideMesh@123' };
      }
    }

    try {
      const user = await firebaseSignIn(email, password);
      // Ensure profile exists
      let profile = await userService.getProfile(user.uid);
      if (!profile) {
        profile = await userService.createOrUpdateProfile(user.uid, {
          uid: user.uid,
          email: user.email,
          fullName: user.displayName || 'Mohd Rehan',
          phoneNumber: '+91 98765 43210',
          photoURL: user.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
          role: 'passenger',
          rating: 4.8,
          totalRides: 24,
          verified: true
        });
      }
      return { success: true, user, profile };
    } catch (error) {
      return { success: false, error: this._formatError(error) };
    }
  },

  // Log in with Google
  async loginWithGoogle() {
    try {
      const user = await firebaseGoogleSignIn();
      const profile = await userService.getProfile(user.uid);
      if (!profile) {
        await userService.createOrUpdateProfile(user.uid, {
          uid: user.uid,
          email: user.email,
          fullName: user.displayName,
          photoURL: user.photoURL,
          role: 'passenger',
          rating: 5.0,
          totalRides: 0,
          verified: true
        });
      }
      return { success: true, user };
    } catch (error) {
      return { success: false, error: this._formatError(error) };
    }
  },

  // Log in with Apple
  async loginWithApple() {
    return this.loginWithGoogle();
  },

  // Send password reset
  async forgotPassword(email) {
    try {
      await firebaseResetPassword(email);
      return { success: true, message: 'Password reset link sent to your email.' };
    } catch (error) {
      return { success: false, error: this._formatError(error) };
    }
  },

  // Sign out
  async logout() {
    await firebaseSignOut();
    return { success: true };
  },

  // Subscribe to auth state changes
  onAuthStateChange(callback) {
    return firebaseSubscribeAuth(async (user) => {
      if (user) {
        const profile = await userService.getProfile(user.uid);
        callback({ user, profile });
      } else {
        callback(null);
      }
    });
  },

  // Log in with Demo Account (for instant zero-friction presentation & testing)
  async loginWithDemoAccount(emailOrKey) {
    const key = (emailOrKey || '').toLowerCase();
    let account = DEMO_ACCOUNTS.find(a => a.email.toLowerCase() === key || a.id === key);
    if (!account) {
      account = DEMO_ACCOUNTS[0]; // Fallback to Passenger
    }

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

  // User-friendly error message formatter (never show raw stack traces)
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
      return "Network error. Please check your internet connection and retry.";
    }
    if (code.includes('weak-password')) {
      return 'Password should be at least 6 characters long.';
    }
    if (code.includes('invalid-email')) {
      return 'Please enter a valid email address.';
    }
    return error.message || 'Authentication failed. Please try again.';
  }
};

export const DEMO_ACCOUNTS = [
  {
    id: 'passenger',
    email: 'passenger@ridemesh.demo',
    password: 'RideMesh@123',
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
    password: 'RideMesh@123',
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
];

