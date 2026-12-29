// ==============================================================================
// RIDEMESH CENTRAL APPLICATION CONTEXT & REAL-TIME MOBILITY STATE
// Production Two-Mode Architecture: Passenger Mode | Driver Mode | Both Mode
// ==============================================================================
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { authService, DEMO_ACCOUNTS } from '../services/authService';
import { isFirebaseConfigured } from '../firebase/config';
import { userService } from '../services/userService';
import { rideService, RIDE_STATUS } from '../services/rideService';
import { rideRequestService, REQUEST_STATUS } from '../services/rideRequestService';
import { chatService } from '../services/chatService';
import { aiService } from '../services/aiService';
import { sustainabilityService } from '../services/sustainabilityService';
import {
  earningsService,
  computeCaptainEarningsDashboard,
  clearCaptainEarningsCache,
  getIstPeriodBounds
} from '../services/earningsService';
import { paymentService } from '../services/paymentService';
import { razorpayTestService } from '../services/razorpayTestService';
import {
  transactionService,
  clearPassengerTransactionCache
} from '../services/transactionService';
import { runRideMatching } from '../services/matchingEngine';
import { optimizePickupPoints } from '../services/pickupOptimizer';
import { calculateRouteSummary } from '../services/geoUtils';
import { RIDE_STATES, validateStateTransition } from '../services/rideLifecycle';
import { useCaptainGpsPublisher } from '../hooks/useRideTracking';
import { isCaptainApproved } from '../services/captainRules';
import { isEligibleCaptainTrackingStatus } from '../services/trackingRules';
import { stopAllForegroundGpsWatches } from '../services/locationService';
import { clearAllTrackingCaches } from '../services/rideTrackingService';
import i18n, { applyLanguageDocumentAttrs } from '../i18n';
import { stopSpeaking } from '../services/voiceService';
import { pushNotificationService } from '../services/pushNotificationService';
import {
  PUSH_PERMISSION_STATES,
  getUserNotificationPreference,
  resolveProtectedNotificationNavigation
} from '../services/pushNotificationRules';

const RideMeshContext = createContext(null);

export const RideMeshProvider = ({ children }) => {
  // Screen Navigation State
  // 1: Splash, 2-4: Onboarding, 5: Login, 6: Signup, 7: ChooseRole, 8: Home (Passenger), 22: Home (Driver)
  const [currentScreen, setCurrentScreen] = useState(1);
  const [history, setHistory] = useState([1]);

  // Language, Easy Mode & Voice Assistance (Stages 3 & 4)
  const [language, setLanguageState] = useState(() => {
    return localStorage.getItem('ridemesh_lang') || i18n.language || 'en';
  });
  const [isLanguagePickerOpen, setIsLanguagePickerOpen] = useState(false);

  const [easyMode, setEasyMode] = useState(() => {
    return localStorage.getItem('ridemesh_easy_mode') === 'true';
  });

  const [ttsEnabled, setTtsEnabled] = useState(() => {
    const saved = localStorage.getItem('ridemesh_tts_enabled');
    return saved === null ? true : saved === 'true';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('rm-easy-mode', easyMode);
    localStorage.setItem('ridemesh_easy_mode', String(easyMode));
  }, [easyMode]);

  useEffect(() => {
    localStorage.setItem('ridemesh_tts_enabled', String(ttsEnabled));
    if (!ttsEnabled) stopSpeaking();
  }, [ttsEnabled]);

  const toggleEasyMode = useCallback(() => {
    setEasyMode(prev => !prev);
  }, []);

  const toggleTtsEnabled = useCallback(() => {
    setTtsEnabled(prev => !prev);
  }, []);

  // Dark Mode Theme (persisted)
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('ridemesh_theme') || 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ridemesh_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme(prev => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  // UI Modals & Sheets
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [activePaymentBookingId, setActivePaymentBookingIdState] = useState(null);
  const [isGooglePickerOpen, setIsGooglePickerOpen] = useState(false);
  const [isDestinationSearchOpen, setIsDestinationSearchOpen] = useState(false);
  const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);
  const [isLocationPermissionModalOpen, setIsLocationPermissionModalOpen] = useState(false);

  // Driver Active Confirmed Ride State (Section 14 & 24)
  const [hasActiveRide, setHasActiveRide] = useState(false);
  const [confirmedRide, setConfirmedRide] = useState(null);

  // AI Matching Loading State
  const [isAILoading, setIsAILoading] = useState(false);
  const [aiLoadingStep, setAiLoadingStep] = useState(1);

  // Authenticated User Profile
  const [user, setUser] = useState(null);
  const userRef = useRef(null);
  userRef.current = user;
  const [authInitialized, setAuthInitialized] = useState(false);

  // Stage D2.2 Native Push Permission, Per-User Preference & Tap Navigation Queue
  const [pushPermissionStatus, setPushPermissionStatus] = useState({
    permissionState: PUSH_PERMISSION_STATES.PROMPT,
    systemNotificationsEnabled: true,
    canRequestPrompt: false,
    shouldOpenSettings: false
  });
  const [notificationsPreferenceEnabled, setNotificationsPreferenceEnabled] = useState(true);
  const [pendingNotificationIntent, setPendingNotificationIntent] = useState(null);
  const [foregroundPushToast, setForegroundPushToast] = useState(null);

  const changeLanguage = useCallback(async (langCode) => {
    const meta = applyLanguageDocumentAttrs(langCode);
    await i18n.changeLanguage(meta.code);
    setLanguageState(meta.code);
    if (user?.uid) {
      userService.createOrUpdateProfile(user.uid, { preferredLanguage: meta.code }).catch(() => { });
    }
  }, [user?.uid]);

  // User Role & Active Mode
  // role: 'passenger' | 'driver' | 'both'
  const [role, setRoleState] = useState(() => {
    return localStorage.getItem('ridemesh_role') || 'passenger';
  });

  // activeMode: 'passenger' | 'driver' (determines which dashboard/tabs render)
  const [activeMode, setActiveModeState] = useState(() => {
    const saved = localStorage.getItem('ridemesh_active_mode');
    if (saved) return saved;
    const initialRole = localStorage.getItem('ridemesh_role');
    return initialRole === 'driver' ? 'driver' : 'passenger';
  });

  const setRole = useCallback((newRole) => {
    setRoleState(newRole);
    localStorage.setItem('ridemesh_role', newRole);
    const targetMode = newRole === 'driver' ? 'driver' : 'passenger';
    setActiveModeState(targetMode);
    localStorage.setItem('ridemesh_active_mode', targetMode);
    if (user?.uid) {
      userService.updateRole(user.uid, newRole).catch(() => { });
    }
  }, [user?.uid]);

  // Instant seamless mode switcher (for users who choose "Both")
  const toggleActiveMode = useCallback(() => {
    setActiveModeState(prev => {
      const next = prev === 'passenger' ? 'driver' : 'passenger';
      localStorage.setItem('ridemesh_active_mode', next);
      setCurrentScreen(next === 'driver' ? 22 : 8);
      return next;
    });
  }, []);

  const setActiveMode = useCallback((newMode) => {
    setActiveModeState(newMode);
    localStorage.setItem('ridemesh_active_mode', newMode);
    setCurrentScreen(newMode === 'driver' ? 22 : 8);
  }, []);

  // Check saved session or listen to Firebase
  useEffect(() => {
    if (!isFirebaseConfigured) {
      const savedSession = localStorage.getItem('ridemesh_user_session');
      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession);
          if (parsed?.user) {
            const resolvedPhoto = parsed.profile?.photoURL !== undefined
              ? parsed.profile.photoURL
              : (parsed.user.photoURL || '');
            setUser({
              uid: parsed.user.uid,
              name: parsed.profile?.fullName || parsed.user.displayName || 'RideMesh User',
              fullName: parsed.profile?.fullName || parsed.user.displayName || 'RideMesh User',
              email: parsed.user.email || '',
              phone: parsed.profile?.phoneNumber || '',
              phoneNumber: parsed.profile?.phoneNumber || '',
              phoneVerified: parsed.profile?.phoneVerified ?? false,
              dateOfBirth: parsed.profile?.dateOfBirth || '',
              gender: parsed.profile?.gender || '',
              address: parsed.profile?.address || '',
              pendingEmailVerification: parsed.profile?.pendingEmailVerification || '',
              avatar: resolvedPhoto,
              emailVerified: Boolean(parsed.user.emailVerified ?? parsed.profile?.emailVerified ?? false),
              rating: parsed.profile?.rating ?? null,
              rides: parsed.profile?.totalRides ?? 0,
              totalRides: parsed.profile?.totalRides ?? 0,
              verified: Boolean(parsed.profile?.verified),
              captainVerificationStatus: parsed.profile?.captainVerificationStatus || null,
              vehicle: parsed.profile?.vehicle || null,
              upiId: parsed.profile?.upiId || null,
              upiPayeeName: parsed.profile?.upiPayeeName || null,
              isDemo: parsed.profile?.isDemo || false
            });
            if (parsed.user?.uid) {
              try {
                const persistedPayId = localStorage.getItem(`ridemesh_active_payment_${parsed.user.uid}`);
                if (persistedPayId) setActivePaymentBookingIdState(persistedPayId);
              } catch { }
            }
            if (parsed.profile?.role) {
              setRoleState(parsed.profile.role);
            }
            if (parsed.profile?.activeMode) {
              setActiveModeState(parsed.profile.activeMode);
            }
          }
        } catch { }
      }
    }

    const unsub = authService.onAuthStateChange(async (authData) => {
      if (authData?.user) {
        const profile = authData.profile || {};
        const resolvedPhoto = profile.photoURL !== undefined ? profile.photoURL : (authData.user.photoURL || '');
        const resolvedRole = profile.role === 'driver' ? 'driver' : 'passenger';
        setUser({
          uid: authData.user.uid,
          name: profile.fullName || authData.user.displayName || 'RideMesh User',
          fullName: profile.fullName || authData.user.displayName || 'RideMesh User',
          email: authData.user.email || profile.email || '',
          phone: profile.phoneNumber || authData.user.phoneNumber || '',
          phoneNumber: profile.phoneNumber || authData.user.phoneNumber || '',
          phoneVerified: profile.phoneVerified ?? false,
          dateOfBirth: profile.dateOfBirth || '',
          gender: profile.gender || '',
          address: profile.address || '',
          pendingEmailVerification: profile.pendingEmailVerification || '',
          avatar: resolvedPhoto,
          emailVerified: Boolean(authData.user.emailVerified ?? profile.emailVerified ?? false),
          rating: profile.rating ?? null,
          rides: profile.totalRides ?? 0,
          totalRides: profile.totalRides ?? 0,
          verified: Boolean(profile.verified),
          captainVerificationStatus: profile.captainVerificationStatus || null,
          vehicle: profile.vehicle || null,
          vehicleCategory: profile.vehicleCategory || null,
          upiId: profile.upiId || null,
          upiPayeeName: profile.upiPayeeName || null,
          createdAt: profile.createdAt || authData.user.metadata?.creationTime || '',
          updatedAt: profile.updatedAt || ''
        });
        try {
          const persistedPayId = localStorage.getItem(`ridemesh_active_payment_${authData.user.uid}`);
          if (persistedPayId) setActivePaymentBookingIdState(persistedPayId);
        } catch { }

        setRoleState(resolvedRole);
        localStorage.setItem('ridemesh_role', resolvedRole);
        const targetMode = profile.activeMode === 'driver' || resolvedRole === 'driver' ? 'driver' : 'passenger';
        setActiveModeState(targetMode);
        localStorage.setItem('ridemesh_active_mode', targetMode);
        try {
          localStorage.setItem(
            'ridemesh_user_session',
            JSON.stringify({
              user: {
                uid: authData.user.uid,
                email: authData.user.email,
                displayName: authData.user.displayName,
                photoURL: authData.user.photoURL,
                emailVerified: Boolean(authData.user.emailVerified)
              },
              profile
            })
          );
        } catch {
          // ignore storage quota errors
        }
      } else if (isFirebaseConfigured) {
        setUser(null);
        localStorage.removeItem('ridemesh_user_session');
      }
      setAuthInitialized(true);
    });

    return () => unsub();
  }, []);

  // Demo Google Login Helper
  const loginWithDemo = useCallback(async (accountKey) => {
    const res = await authService.loginWithDemoAccount(accountKey);
    if (res.success) {
      setUser({
        uid: res.user.uid,
        name: res.profile.fullName,
        fullName: res.profile.fullName,
        email: res.user.email,
        phone: res.profile.phoneNumber,
        phoneNumber: res.profile.phoneNumber,
        avatar: res.profile.photoURL,
        rating: res.profile.rating,
        rides: res.profile.totalRides,
        totalRides: res.profile.totalRides,
        verified: true,
        vehicle: res.profile.vehicle,
        isDemo: true
      });
      setRoleState(res.profile.role);
      localStorage.setItem('ridemesh_role', res.profile.role);
      const targetMode = res.profile.activeMode || (res.profile.role === 'driver' ? 'driver' : 'passenger');
      setActiveModeState(targetMode);
      localStorage.setItem('ridemesh_active_mode', targetMode);
      localStorage.setItem('ridemesh_onboarded', 'true');
      setIsGooglePickerOpen(false);
      // Direct navigation to home based on mode
      setCurrentScreen(targetMode === 'driver' ? 22 : 8);
      setHistory([targetMode === 'driver' ? 22 : 8]);
    }
  }, []);

  // Sync context state right after real email/password or Google Login/Signup
  const setAuthSession = useCallback((authUser, profile = null, targetRole = null) => {
    if (!authUser) return;
    const resolvedRole = targetRole || profile?.role || localStorage.getItem('ridemesh_role') || 'passenger';
    const normalizedRole = resolvedRole === 'driver' ? 'driver' : 'passenger';

    setUser({
      uid: authUser.uid,
      name: profile?.fullName || authUser.displayName || 'RideMesh Commuter',
      fullName: profile?.fullName || authUser.displayName || 'RideMesh Commuter',
      email: authUser.email || '',
      phone: profile?.phoneNumber || authUser.phoneNumber || '',
      phoneNumber: profile?.phoneNumber || authUser.phoneNumber || '',
      phoneVerified: profile?.phoneVerified ?? false,
      dateOfBirth: profile?.dateOfBirth || '',
      gender: profile?.gender || '',
      address: profile?.address || '',
      pendingEmailVerification: profile?.pendingEmailVerification || '',
      avatar: profile?.photoURL !== undefined ? profile.photoURL : (authUser.photoURL || ''),
      emailVerified: Boolean(authUser.emailVerified ?? profile?.verified ?? false),
      rating: profile?.rating ?? null,
      rides: profile?.totalRides ?? 0,
      totalRides: profile?.totalRides ?? 0,
      verified: profile?.verified ?? false,
      captainVerificationStatus: profile?.captainVerificationStatus || null,
      vehicle: profile?.vehicle || null,
      vehicleCategory: profile?.vehicleCategory || null,
      upiId: profile?.upiId || null,
      upiPayeeName: profile?.upiPayeeName || null
    });

    setRoleState(normalizedRole);
    setActiveModeState(normalizedRole);
    setNotificationsPreferenceEnabled(getUserNotificationPreference(authUser.uid, localStorage));
    try {
      localStorage.setItem('ridemesh_role', normalizedRole);
      localStorage.setItem('ridemesh_active_mode', normalizedRole);
      localStorage.setItem('ridemesh_onboarded', 'true');
      localStorage.setItem('ridemesh_user_session', JSON.stringify({ user: authUser, profile: { ...(profile || {}), role: normalizedRole } }));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  // Sync updated profile avatar immediately across Profile, Home Header & session persistence
  const updateUserAvatar = useCallback((photoURL) => {
    const nextUrl = photoURL || '';
    setUser(prev => (prev ? { ...prev, avatar: nextUrl } : prev));
    try {
      const raw = localStorage.getItem('ridemesh_user_session');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed) {
          parsed.user = { ...(parsed.user || {}), photoURL: nextUrl };
          parsed.profile = { ...(parsed.profile || {}), photoURL: nextUrl };
          localStorage.setItem('ridemesh_user_session', JSON.stringify(parsed));
        }
      }
    } catch {
      // ignore storage quota error
    }
  }, []);

  // Sync updated personal info across Profile, Home Header & persistent session storage
  const updateUserPersonalInfo = useCallback((profilePatch = {}) => {
    setUser(prev => (prev ? { ...prev, ...profilePatch } : prev));
    try {
      const raw = localStorage.getItem('ridemesh_user_session');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed) {
          if (profilePatch.fullName) {
            parsed.user = { ...(parsed.user || {}), displayName: profilePatch.fullName };
          }
          parsed.profile = { ...(parsed.profile || {}), ...profilePatch };
          localStorage.setItem('ridemesh_user_session', JSON.stringify(parsed));
        }
      }
    } catch {
      // ignore storage quota error
    }
  }, []);

  // Logout action (Clears all role-specific session and active ride states)
  const logout = useCallback(async () => {
    const activeUid = userRef.current?.uid || '';
    await pushNotificationService.cleanupOnLogout(activeUid).catch(() => {});
    try {
      await authService.logout();
    } catch { }
    stopAllForegroundGpsWatches();
    clearAllTrackingCaches();
    if (activeUid) {
      localStorage.removeItem(`ridemesh_active_payment_${activeUid}`);
      clearCaptainEarningsCache(activeUid);
      clearPassengerTransactionCache(activeUid);
    }
    setPendingNotificationIntent(null);
    setForegroundPushToast(null);
    setNotificationsPreferenceEnabled(true);
    setDeviceLocation({
      latitude: 28.4744,
      longitude: 77.5040,
      accuracy: 10,
      permissionGranted: false
    });
    setDriverEarningsDataset(null);
    setPassengerPayments([]);
    setPassengerTestPayments([]);
    setPassengerTransactionsDataset(null);
    setSelectedTransactionId(null);
    setSelectedTransactionScope('production');
    setRideHistoryInitialTab(null);
    localStorage.removeItem('ridemesh_user_session');
    localStorage.removeItem('ridemesh_role');
    localStorage.removeItem('ridemesh_active_mode');
    setUser(null);
    setActivePaymentBookingIdState(null);
    setHasActiveRide(false);
    setConfirmedRide(null);
    setSelectedDriver(null);
    setActiveRide(null);
    setMatchedRides([]);
    setCurrentScreen(5); // Return to Login
    setHistory([5]);
  }, []);

  // Search Parameters (destination starts empty so user chooses explicitly)
  const [selectedVehicleCategory, setSelectedVehicleCategory] = useState('cab'); // 'bike' | 'auto' | 'cab' | 'cab_xl'
  const [searchParams, setSearchParams] = useState({
    from: 'Galgotias University',
    to: '',
    date: 'Today',
    time: '08:30 AM',
    passengers: 1,
    preference: 'best',
    vehicleCategory: 'cab',
    rideFor: 'myself',
    travellerName: '',
    travellerPhone: ''
  });

  const [recentPlaces, setRecentPlaces] = useState(() => {
    try {
      const saved = localStorage.getItem('ridemesh_recent_places');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [savedPlaces, setSavedPlaces] = useState(() => {
    try {
      const saved = localStorage.getItem('ridemesh_saved_places');
      const parsed = saved ? JSON.parse(saved) : null;
      return parsed && typeof parsed === 'object' ? { home: parsed.home || null, work: parsed.work || null } : { home: null, work: null };
    } catch {
      return { home: null, work: null };
    }
  });

  const addRecentPlace = useCallback((place) => {
    const entry = typeof place === 'string'
      ? { name: place, subtitle: '' }
      : place;
    if (!entry?.name || !entry.name.trim()) return;
    setRecentPlaces((prev) => {
      const filtered = prev.filter((item) => item.name?.toLowerCase() !== entry.name.toLowerCase());
      const next = [entry, ...filtered].slice(0, 6);
      try {
        localStorage.setItem('ridemesh_recent_places', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const saveNamedPlace = useCallback((slot, place) => {
    if (slot !== 'home' && slot !== 'work') return;
    const entry = !place
      ? null
      : (typeof place === 'string' ? { name: place, subtitle: '' } : place);
    setSavedPlaces((prev) => {
      const next = { ...prev, [slot]: entry };
      try {
        localStorage.setItem('ridemesh_saved_places', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const selectDestination = useCallback((place) => {
    const placeName = typeof place === 'string' ? place : place?.name;
    const coords = typeof place === 'object' && place?.lat && place?.lng
      ? { lat: place.lat, lng: place.lng }
      : undefined;
    if (placeName) {
      addRecentPlace(typeof place === 'string' ? { name: placeName } : place);
    }
    setSearchParams(prev => ({
      ...prev,
      to: placeName || prev.to,
      ...(coords ? { toCoords: coords } : {})
    }));
    setIsDestinationSearchOpen(false);
  }, [addRecentPlace]);

  // Filter settings
  const [filters, setFilters] = useState({
    maxDetour: 4.5,
    maxWalking: 1.0,
    timePreference: 30,
    acRequired: true,
    musicAllowed: true,
    noSmoking: true,
    femaleDriverPreferred: false
  });

  // AI Matching & Live Firestore Discovery State
  const [matchedRides, setMatchedRides] = useState([]);
  const [matchingMetadata, setMatchingMetadata] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [selectedDriver, setSelectedDriver] = useState(null);
  const [liveAvailableRides, setLiveAvailableRides] = useState([]);
  const [driverRides, setDriverRides] = useState([]);
  const [driverRequests, setDriverRequests] = useState([]);
  const [driverEarningsRecords, setDriverEarningsRecords] = useState([]);
  const [driverPayments, setDriverPayments] = useState([]);
  const [driverEarningsDataset, setDriverEarningsDataset] = useState(null);
  const [driverSummarySyncing, setDriverSummarySyncing] = useState(false);
  const [driverEarningsLoading, setDriverEarningsLoading] = useState(false);
  const [driverEarningsError, setDriverEarningsError] = useState('');
  const [driverPaymentsError, setDriverPaymentsError] = useState('');
  const [passengerRequests, setPassengerRequests] = useState([]);
  const [passengerPayments, setPassengerPayments] = useState([]);
  const [passengerTestPayments, setPassengerTestPayments] = useState([]);
  const [passengerTransactionsDataset, setPassengerTransactionsDataset] = useState(null);
  const [passengerTransactionsLoading, setPassengerTransactionsLoading] = useState(false);
  const [passengerTransactionsError, setPassengerTransactionsError] = useState('');
  const [selectedTransactionId, setSelectedTransactionId] = useState(null);
  const [selectedTransactionScope, setSelectedTransactionScope] = useState('production');
  const [selectedTransactionInitialTab, setSelectedTransactionInitialTab] = useState('details');
  const [rideHistoryInitialTab, setRideHistoryInitialTab] = useState(null);
  const [realtimeError, setRealtimeError] = useState('');

  // Dynamic Pickup Point State
  const [selectedPickup, setSelectedPickup] = useState({
    name: 'Pari Chowk Metro (Gate 1)',
    passengerWalk: '350 m',
    driverDetour: '0.2 km',
    timeSaved: '5 min',
    matchScore: 95
  });

  const [pickupOptions, setPickupOptions] = useState(() => optimizePickupPoints('Galgotias University'));

  const performRideSearch = useCallback(async (params = searchParams) => {
    setIsSearching(true);
    setSearchError('');
    try {
      const category = params?.vehicleCategory || 'all';
      const availableDrivers = await rideService.searchAvailableRides(params?.from, params?.to, category);

      const matchOutput = await runRideMatching({ ...params, vehicleCategory: category }, availableDrivers, {
        filterPolicy: params?.preference || 'best',
        config: filters
      });

      if (import.meta.env.DEV) {
        console.info('[RideMesh] Firestore ride pool & matching summary:', {
          fetchedOpenRides: availableDrivers.length,
          feasibleMatches: matchOutput.feasibleMatches.length,
          rejectedCount: matchOutput.rejectedCandidates.length
        });
      }

      setMatchedRides(matchOutput.feasibleMatches);
      setMatchingMetadata({
        computationTimeMs: matchOutput.computationTimeMs,
        totalEvaluated: matchOutput.totalEvaluated,
        rejectedCount: matchOutput.rejectedCandidates.length,
        algorithmVersion: matchOutput.algorithmVersion
      });

      if (matchOutput.feasibleMatches.length > 0) {
        setSelectedDriver(matchOutput.feasibleMatches[0]);
      } else {
        setSelectedDriver(null);
      }

      // Re-evaluate dynamic pickup options based on actual Passenger origin + coords
      const originInput = params?.fromCoords?.lat
        ? { name: params?.from || 'Exact Pickup', lat: params.fromCoords.lat, lng: params.fromCoords.lng }
        : (params?.from || 'Galgotias University');
      const dynamicPickups = optimizePickupPoints(originInput);
      setPickupOptions(dynamicPickups);
      if (dynamicPickups.length > 0) {
        const top = dynamicPickups[0];
        setSelectedPickup({
          name: top.name,
          lat: top.lat,
          lng: top.lng,
          coords: { lat: top.lat, lng: top.lng },
          passengerWalk: `${top.walkMeters} m`,
          driverDetour: `${top.detourKm} km`,
          timeSaved: `${top.driverTimeSavedMin} min`,
          matchScore: top.utilityScore
        });
      }
      return matchOutput.feasibleMatches;
    } catch (err) {
      console.warn('[RideMesh] Search error:', err);
      setSearchError(err?.message || 'Unable to fetch available rides right now. Check connection and retry.');
      setMatchedRides([]);
      setSelectedDriver(null);
      return [];
    } finally {
      setIsSearching(false);
    }
  }, [searchParams, filters]);

  // Explicit User Booking Confirmation (Only creates booking when user clicks Confirm on a real ride)
  const confirmRideBooking = useCallback(async (rideToConfirm) => {
    const targetRide = rideToConfirm || selectedDriver;
    if (!targetRide || !targetRide.id || !targetRide.driverId) {
      return { success: false, error: 'Please select an available Captain ride before confirming.' };
    }

    const fromLoc = (targetRide.passengerFrom || targetRide.from || searchParams.from || '').trim();
    const toLoc = (targetRide.passengerTo || targetRide.to || searchParams.to || '').trim();
    if (!fromLoc || !toLoc) {
      return { success: false, error: 'Please select both pickup and destination locations.' };
    }
    if (fromLoc.toLowerCase() === toLoc.toLowerCase()) {
      return { success: false, error: 'Pickup and destination cannot be the same location.' };
    }

    const effectiveFromCoords = targetRide.fromCoords?.lat ? targetRide.fromCoords : (searchParams.fromCoords || null);
    const effectiveToCoords = targetRide.toCoords?.lat ? targetRide.toCoords : (searchParams.toCoords || null);
    const effectivePickupName = (targetRide.pickupPointName || selectedPickup?.name || fromLoc).trim();
    const effectivePickupCoords = targetRide.pickupCoords?.lat
      ? targetRide.pickupCoords
      : (selectedPickup?.coords?.lat ? selectedPickup.coords : effectiveFromCoords);

    const routeSummary = calculateRouteSummary(
      fromLoc,
      toLoc,
      effectiveFromCoords,
      effectiveToCoords
    );
    const bookingDistanceKm = targetRide.distanceKm || routeSummary.distanceKm || 0;
    const bookingDurationMin = targetRide.durationMin || routeSummary.durationMin || 0;

    try {
      const req = await rideRequestService.sendRequest({
        rideId: targetRide.id,
        passengerId: user?.uid,
        passengerName: user?.name || 'RideMesh Passenger',
        passengerAvatar: user?.avatar || '',
        driverId: targetRide.driverId,
        driverName: targetRide.driverName || targetRide.driver || 'Assigned Captain',
        pickupPoint: effectivePickupName,
        from: fromLoc,
        destination: toLoc,
        fromCoords: effectiveFromCoords || routeSummary.fromCoords || null,
        toCoords: effectiveToCoords || routeSummary.toCoords || null,
        pickupCoords: effectivePickupCoords || routeSummary.fromCoords || null,
        matchScore: targetRide.matchScore || 0,
        routeMatch: targetRide.subScores?.routeMatchPercent ?? targetRide.routeMatch ?? 0,
        timeMatch: targetRide.subScores?.timeMatchPercent ?? targetRide.timeMatch ?? 0,
        detour: targetRide.detourKm || 0,
        estimatedCost: targetRide.cost || 0,
        vehicle: targetRide.vehicle || targetRide.vehicleCategory || 'Cab',
        vehicleCategory: targetRide.vehicleCategory || selectedVehicleCategory,
        plate: targetRide.plate || '',
        seatsRequested: Math.max(1, Number(targetRide.seatsRequested || searchParams.passengers || 1)),
        paymentMethod: targetRide.paymentMethod || 'DIRECT_UPI',
        distanceKm: bookingDistanceKm,
        durationMin: bookingDurationMin
      });

      if (!req || !req.id) {
        return { success: false, error: 'Booking request did not return a confirmation ID. Please try again.' };
      }

      const bookingId = req.id;
      const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const dateLabel = new Date().toLocaleDateString([], { day: 'numeric', month: 'short' });

      setConfirmedRide({
        ...targetRide,
        bookingId,
        paymentMethod: req.paymentMethod || targetRide.paymentMethod || 'DIRECT_UPI',
        from: fromLoc,
        to: toLoc,
        fromCoords: req.fromCoords || effectiveFromCoords || routeSummary.fromCoords || null,
        toCoords: req.toCoords || effectiveToCoords || routeSummary.toCoords || null,
        pickup: effectivePickupName,
        pickupCoords: req.pickupCoords || effectivePickupCoords || null,
        captainFrom: targetRide.captainFrom || req.captainFrom || '',
        captainTo: targetRide.captainTo || req.captainTo || '',
        distanceKm: bookingDistanceKm,
        durationMin: bookingDurationMin
      });
      setHasActiveRide(true);
      setActiveRide({
        id: bookingId,
        rideId: targetRide.id,
        status: RIDE_STATES.REQUESTED,
        paymentMethod: req.paymentMethod || targetRide.paymentMethod || 'DIRECT_UPI',
        driver: targetRide,
        pickup: {
          ...(selectedPickup || {}),
          name: effectivePickupName,
          coords: req.pickupCoords || effectivePickupCoords || routeSummary.fromCoords || null
        },
        from: fromLoc,
        to: toLoc,
        fromCoords: req.fromCoords || effectiveFromCoords || routeSummary.fromCoords || null,
        toCoords: req.toCoords || effectiveToCoords || routeSummary.toCoords || null,
        captainFrom: targetRide.captainFrom || req.captainFrom || '',
        captainTo: targetRide.captainTo || req.captainTo || '',
        etaMins: targetRide.etaMins || 4,
        distanceKm: bookingDistanceKm,
        durationMin: bookingDurationMin,
        cost: targetRide.cost || 0,
        isDeviated: false,
        progress: 0,
        createdAt: new Date().toISOString()
      });

      setRideHistory((prev) => ({
        ...prev,
        upcoming: [
          {
            id: bookingId,
            rideId: targetRide.id,
            date: targetRide.date || dateLabel,
            route: `${fromLoc} → ${toLoc}`,
            pickupPoint: effectivePickupName,
            time: targetRide.time || nowLabel,
            status: REQUEST_STATUS.PENDING,
            driver: targetRide.driverName || targetRide.driver || 'Assigned Captain',
            vehicle: targetRide.vehicle || targetRide.vehicleCategory || 'Cab',
            cost: targetRide.cost || 0
          },
          ...(prev.upcoming || []).filter((r) => r.id !== bookingId)
        ]
      }));

      return { success: true, bookingId, ride: targetRide };
    } catch (err) {
      console.error('[RideMesh] Booking confirmation failed:', err);
      return {
        success: false,
        error: err?.message || 'Unable to confirm booking right now. Please check your connection and try again.'
      };
    }
  }, [selectedDriver, selectedPickup, searchParams, user, selectedVehicleCategory]);

  // Section 7 Requirement: App opens in an IDLE state.
  // NO automatic search on mount. Search only runs when user clicks "Search Rides".

  // Progressive AI Match Finder Trigger
  const triggerAIFindRides = useCallback(async (customParams) => {
    setIsDestinationSearchOpen(false);
    setIsAILoading(true);
    setAiLoadingStep(1); // 1: Finding your best matches...

    await new Promise(r => setTimeout(r, 350));
    setAiLoadingStep(2); // 2: Checking route compatibility...

    await new Promise(r => setTimeout(r, 350));
    setAiLoadingStep(3); // 3: Optimizing pickup points...

    await new Promise(r => setTimeout(r, 350));
    setAiLoadingStep(4); // 4: Calculating the best ride...

    await new Promise(r => setTimeout(r, 300));
    setIsAILoading(false);
    await performRideSearch(customParams || searchParams);
    setCurrentScreen(10); // Navigate to AI Matches Screen
    setHistory(prev => [...prev, 10]);
  }, [performRideSearch, searchParams]);

  // Active Ride & Live GPS State (Initialized to null - only populated upon explicit booking)
  const [activeRide, setActiveRide] = useState(null);

  // Transition ride state through validated state machine
  const transitionRideState = useCallback((targetState, actorRole = activeMode) => {
    const currentState = activeRide?.status || RIDE_STATES.DRAFT;
    const check = validateStateTransition(currentState, targetState, actorRole);

    if (!check.allowed) {
      console.warn(`[RideMesh FSM Guard] Denied transition: ${check.reason}`);
      return { success: false, reason: check.reason };
    }

    setActiveRide(prev => {
      if (!prev) {
        return {
          id: `RM-${Date.now().toString(36).toUpperCase()}`,
          status: targetState,
          driver: selectedDriver,
          pickup: selectedPickup,
          etaMins: selectedDriver?.etaMins || 10,
          distanceKm: 18.4,
          isDeviated: false,
          progress: 0
        };
      }
      return {
        ...prev,
        status: targetState,
        lastTrigger: check.trigger,
        updatedAt: new Date().toISOString()
      };
    });

    return { success: true, trigger: check.trigger };
  }, [activeRide, activeMode, selectedDriver, selectedPickup]);

  // Real-time Firestore subscriptions for Rides, Requests, and Synchronized History
  useEffect(() => {
    if (!authInitialized || !user?.uid) {
      setLiveAvailableRides([]);
      setDriverRides([]);
      setDriverRequests([]);
      setDriverEarningsRecords([]);
      setDriverPayments([]);
      setDriverEarningsDataset(null);
      setDriverSummarySyncing(false);
      setDriverEarningsLoading(false);
      setDriverEarningsError('');
      setDriverPaymentsError('');
      setPassengerRequests([]);
      setPassengerPayments([]);
      setPassengerTestPayments([]);
      setPassengerTransactionsDataset(null);
      setPassengerTransactionsLoading(false);
      setPassengerTransactionsError('');
      setSelectedTransactionId(null);
      setSelectedTransactionScope('production');
      return undefined;
    }

    setRealtimeError('');
    const unsubs = [];

    const onListenerError = (err) => {
      setRealtimeError(err?.message || 'Realtime sync interrupted.');
    };

    // 1. Real-time open ride discovery pool
    unsubs.push(
      rideService.subscribeAvailableRides(
        (rides) => setLiveAvailableRides(Array.isArray(rides) ? rides : []),
        onListenerError
      )
    );

    // 2. Role-specific booking & ride history synchronization
    if (activeMode === 'driver') {
      unsubs.push(
        rideService.subscribeDriverRides(
          user.uid,
          (rides) => {
            const list = Array.isArray(rides) ? rides : [];
            setDriverRides(list);

            const statusPriority = {
              IN_PROGRESS: 5,
              ARRIVED: 4,
              ARRIVING: 3,
              CONFIRMED: 2,
              SCHEDULED: 1
            };
            const eligibleCaptainRides = list
              .filter((r) => ['SCHEDULED', 'CONFIRMED', 'ARRIVING', 'ARRIVED', 'IN_PROGRESS'].includes(r.status))
              .sort((a, b) => (statusPriority[b.status] || 0) - (statusPriority[a.status] || 0));
            const activeCaptainRide = eligibleCaptainRides[0] || null;
            setHasActiveRide(Boolean(activeCaptainRide));
            setConfirmedRide(activeCaptainRide);

            const upcoming = list
              .filter((r) => ['SCHEDULED', 'CONFIRMED', 'ARRIVING', 'ARRIVED', 'IN_PROGRESS'].includes(r.status))
              .map((r) => ({
                id: r.id,
                rideId: r.id,
                date: r.date || 'Today',
                route: `${r.from} → ${r.to}`,
                pickupPoint: r.from,
                time: r.departureTime || r.time || '',
                status: r.status,
                driver: user.name || 'You',
                vehicle: r.vehicle || 'Registered Vehicle',
                cost: r.pricePerPassenger || r.cost || 0
              }));
            const completed = list
              .filter((r) => r.status === RIDE_STATUS.COMPLETED)
              .map((r) => ({
                id: r.id,
                date: r.date || 'Completed',
                route: `${r.from} → ${r.to}`,
                time: r.departureTime || r.time || '',
                cost: (r.pricePerPassenger || 0) * Math.max(1, r.occupiedSeats || 1),
                rating: user.rating || null,
                driver: user.name || 'You'
              }));
            const cancelled = list
              .filter((r) => r.status === RIDE_STATUS.CANCELLED)
              .map((r) => ({
                id: r.id,
                date: r.date || '',
                route: `${r.from} → ${r.to}`,
                time: r.departureTime || r.time || '',
                driver: user.name || 'You',
                cost: r.pricePerPassenger || 0,
                reason: r.cancelReason || 'Cancelled by Captain'
              }));

            setRideHistory({ upcoming, completed, cancelled });
          },
          onListenerError
        )
      );

      unsubs.push(
        rideRequestService.subscribeDriverRequests(
          user.uid,
          (reqs) => setDriverRequests(Array.isArray(reqs) ? reqs : []),
          onListenerError
        )
      );

      setDriverEarningsLoading(true);
      setDriverEarningsError('');
      setDriverPaymentsError('');
      unsubs.push(
        earningsService.subscribeCaptainEarningsRecords(
          user.uid,
          (docs) => {
            setDriverEarningsRecords(Array.isArray(docs) ? docs : []);
            setDriverEarningsLoading(false);
            setDriverEarningsError('');
          },
          (err) => {
            setDriverEarningsLoading(false);
            setDriverEarningsError(err?.message || 'Unable to sync confirmed earnings ledger.');
          }
        )
      );

      unsubs.push(
        paymentService.subscribeCaptainPayments(
          user.uid,
          (docs) => {
            setDriverPayments(Array.isArray(docs) ? docs : []);
            setDriverPaymentsError('');
          },
          (err) => {
            setDriverPaymentsError(err?.message || 'Unable to sync live payment updates.');
          }
        )
      );
    } else {
      setDriverEarningsRecords([]);
      setDriverPayments([]);
      setDriverEarningsDataset(null);
      setDriverSummarySyncing(false);
      setDriverEarningsLoading(false);
      setDriverEarningsError('');
      setDriverPaymentsError('');
      setPassengerTransactionsLoading(true);
      unsubs.push(
        paymentService.subscribePassengerPayments(
          user.uid,
          (docs) => {
            setPassengerPayments(Array.isArray(docs) ? docs : []);
            setPassengerTransactionsLoading(false);
            setPassengerTransactionsError('');
          },
          (err) => {
            setPassengerTransactionsLoading(false);
            setPassengerTransactionsError(err?.message || 'Unable to sync passenger payment records.');
          }
        )
      );
      unsubs.push(
        razorpayTestService.subscribePassengerTestPayments(
          user.uid,
          (docs) => setPassengerTestPayments(Array.isArray(docs) ? docs : []),
          () => {}
        )
      );
      unsubs.push(
        rideRequestService.subscribePassengerRequests(
          user.uid,
          (reqs) => {
            const list = Array.isArray(reqs) ? reqs : [];
            setPassengerRequests(list);

            const activeReq = list.find((r) =>
              ['PENDING', 'ACCEPTED', 'ARRIVING', 'ARRIVED', 'IN_PROGRESS'].includes(r.status)
            );
            if (activeReq) {
              setHasActiveRide(true);
              setActiveRide((prev) => ({
                ...(prev || {}),
                id: activeReq.id,
                rideId: activeReq.rideId,
                status: activeReq.status,
                paymentMethod: activeReq.paymentMethod || 'DIRECT_UPI',
                captainUpiId: activeReq.captainUpiId || null,
                captainUpiName: activeReq.captainUpiName || null,
                driver: {
                  ...(prev?.driver || {}),
                  id: activeReq.rideId,
                  driverId: activeReq.driverId,
                  driverName: activeReq.driverName,
                  vehicle: activeReq.vehicle,
                  plate: activeReq.plate,
                  cost: activeReq.estimatedCost,
                  captainFrom: activeReq.captainFrom || prev?.driver?.from || '',
                  captainTo: activeReq.captainTo || prev?.driver?.to || ''
                },
                pickup: {
                  ...(prev?.pickup || {}),
                  name: activeReq.pickupPoint || activeReq.from,
                  coords: activeReq.pickupCoords || activeReq.fromCoords || prev?.pickup?.coords || null
                },
                from: activeReq.from || activeReq.pickupPoint || '',
                to: activeReq.destination || '',
                fromCoords: activeReq.fromCoords || prev?.fromCoords || null,
                toCoords: activeReq.toCoords || prev?.toCoords || null,
                captainFrom: activeReq.captainFrom || prev?.captainFrom || '',
                captainTo: activeReq.captainTo || prev?.captainTo || '',
                distanceKm: activeReq.distanceKm || prev?.distanceKm || 0,
                durationMin: activeReq.durationMin || prev?.durationMin || 0,
                cost: activeReq.estimatedCost || 0
              }));
            } else {
              setActiveRide(null);
              setHasActiveRide(false);
            }

            const upcoming = list
              .filter((r) => ['PENDING', 'ACCEPTED', 'ARRIVING', 'ARRIVED', 'IN_PROGRESS'].includes(r.status))
              .map((r) => ({
                id: r.id,
                rideId: r.rideId,
                date: r.date || 'Today',
                route: `${r.from || r.pickupPoint} → ${r.destination}`,
                pickupPoint: r.pickupPoint || r.from,
                time: r.time || '',
                status: r.status,
                driver: r.driverName || 'Assigned Captain',
                vehicle: r.vehicle || 'Cab',
                cost: r.estimatedCost || 0
              }));
            const completed = list
              .filter((r) => r.status === REQUEST_STATUS.COMPLETED)
              .map((r) => ({
                id: r.id,
                rideId: r.rideId,
                date: r.date || 'Completed',
                route: `${r.from || r.pickupPoint} → ${r.destination}`,
                time: r.time || '',
                cost: r.estimatedCost || 0,
                paymentMethod: r.paymentMethod || 'DIRECT_UPI',
                rating: r.passengerRating || null,
                driver: r.driverName || 'Captain'
              }));
            const cancelled = list
              .filter((r) => r.status === REQUEST_STATUS.CANCELLED || r.status === REQUEST_STATUS.DECLINED)
              .map((r) => ({
                id: r.id,
                date: r.date || '',
                route: `${r.from || r.pickupPoint} → ${r.destination}`,
                time: r.time || '',
                driver: r.driverName || 'Captain',
                cost: r.estimatedCost || 0,
                reason: r.cancelReason || (r.status === REQUEST_STATUS.DECLINED ? 'Declined by Captain' : 'Cancelled')
              }));

            setRideHistory({ upcoming, completed, cancelled });
          },
          onListenerError
        )
      );
    }

    return () => {
      unsubs.forEach((fn) => {
        try {
          if (typeof fn === 'function') fn();
        } catch {
          // ignore cleanup
        }
      });
    };
  }, [authInitialized, user?.uid, user?.name, user?.rating, activeMode]);

  // Nearby Drivers & Requests backed by live Firestore state (zero hardcoded fake fleet)
  const nearbyDrivers = liveAvailableRides;
  const nearbyPassengerRequests = driverRequests;

  // Device Geolocation State
  const [deviceLocation, setDeviceLocation] = useState({
    latitude: 28.4744,
    longitude: 77.5040,
    accuracy: 10,
    permissionGranted: false
  });

  const requestDeviceLocation = useCallback(async () => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setDeviceLocation({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            permissionGranted: true
          });
        },
        (err) => {
          console.warn('[RideMesh Geolocation]:', err.message);
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    }
  }, []);

  // Stage D1: Single Foreground Captain GPS Publisher for Eligible Active Ride
  const captainActiveBookingCount = useMemo(() => {
    if (!confirmedRide?.id) return 0;
    return (driverRequests || []).filter(
      (r) =>
        r.rideId === confirmedRide.id &&
        ['ACCEPTED', 'ARRIVING', 'ARRIVED', 'IN_PROGRESS'].includes(r.status)
    ).length;
  }, [confirmedRide?.id, driverRequests]);

  const captainTrackingEnabled = Boolean(
    authInitialized &&
      user?.uid &&
      activeMode === 'driver' &&
      isCaptainApproved(user) &&
      confirmedRide?.id &&
      isEligibleCaptainTrackingStatus(confirmedRide?.status) &&
      (captainActiveBookingCount > 0 ||
        Number(confirmedRide?.occupiedSeats || 0) > 0 ||
        ['ARRIVING', 'ARRIVED', 'IN_PROGRESS'].includes(
          String(confirmedRide?.status || '').toUpperCase()
        ))
  );

  const handleCaptainGpsFix = useCallback((sample) => {
    if (!sample) return;
    setDeviceLocation({
      latitude: sample.latitude,
      longitude: sample.longitude,
      accuracy: sample.accuracy ?? 15,
      permissionGranted: true
    });
  }, []);

  // Clear per-account tracking watchers/caches cleanly if authenticated UID switches
  useEffect(() => {
    stopAllForegroundGpsWatches();
    clearAllTrackingCaches();
  }, [user?.uid]);

  const captainTracking = useCaptainGpsPublisher({
    enabled: captainTrackingEnabled,
    rideId: confirmedRide?.id || '',
    captainId: user?.uid || '',
    rideStatus: confirmedRide?.status || '',
    onValidFix: handleCaptainGpsFix
  });

  // Real-time Chat Messages
  const [chatMessages, setChatMessages] = useState([]);

  useEffect(() => {
    if (!authInitialized || !user?.uid) {
      setChatMessages([]);
      return undefined;
    }
    const unsub = chatService.subscribeMessages('default_chat', (msgs) => {
      setChatMessages(msgs);
    });
    return () => unsub();
  }, [authInitialized, user?.uid]);

  const sendChatMessage = useCallback(async (text) => {
    if (!text.trim()) return;
    const msg = await chatService.sendMessage(
      'default_chat',
      user?.uid || 'passenger',
      activeMode === 'driver' ? 'driver' : 'passenger',
      text
    );
    if (msg) {
      setChatMessages(prev => [...prev, msg]);
    }
  }, [user?.uid, activeMode]);

  // Ride History (Persisted real bookings only — no fake pre-populated history)
  const [rideHistory, setRideHistory] = useState(() => {
    try {
      const saved = localStorage.getItem('ridemesh_ride_history');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          upcoming: Array.isArray(parsed.upcoming) ? parsed.upcoming : [],
          completed: Array.isArray(parsed.completed) ? parsed.completed : [],
          cancelled: Array.isArray(parsed.cancelled) ? parsed.cancelled : []
        };
      }
    } catch {
      // ignore parse errors
    }
    return { upcoming: [], completed: [], cancelled: [] };
  });

  useEffect(() => {
    try {
      localStorage.setItem('ridemesh_ride_history', JSON.stringify(rideHistory));
    } catch {
      // ignore storage errors
    }
  }, [rideHistory]);

  const cancelActiveBooking = useCallback(async (reason = 'Cancelled by passenger') => {
    const current = activeRide;
    if (current?.id) {
      try {
        await rideRequestService.cancelRequest(current.id);
      } catch (err) {
        console.warn('[RideMesh] Request cancellation sync warning:', err);
      }
      const routeText = `${current.from || 'Pickup'} → ${current.to || 'Destination'}`;
      setRideHistory((prev) => ({
        ...prev,
        upcoming: (prev.upcoming || []).filter((r) => r.id !== current.id),
        cancelled: [
          {
            id: current.id,
            date: new Date().toLocaleDateString([], { day: 'numeric', month: 'short' }),
            route: routeText,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            driver: current.driver?.driverName || current.driver?.driver || 'Captain',
            cost: current.cost || current.driver?.cost || 0,
            reason
          },
          ...(prev.cancelled || []).filter((r) => r.id !== current.id)
        ]
      }));
    }
    setActiveRide(null);
    setHasActiveRide(false);
    setConfirmedRide(null);
  }, [activeRide]);

  const completeActiveBooking = useCallback((ratingValue = null) => {
    const current = activeRide || confirmedRide;
    if (current) {
      const bookingId = current.id || current.bookingId || `RM-${Date.now().toString(36).toUpperCase()}`;
      const routeText = `${current.from || 'Pickup'} → ${current.to || 'Destination'}`;
      setRideHistory((prev) => {
        const exists = (prev.completed || []).some((r) => r.id === bookingId);
        const updatedCompleted = exists
          ? (prev.completed || []).map((r) => (r.id === bookingId && ratingValue ? { ...r, rating: ratingValue } : r))
          : [
            {
              id: bookingId,
              date: new Date().toLocaleDateString([], { day: 'numeric', month: 'short' }),
              route: routeText,
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              cost: current.cost || current.driver?.cost || 0,
              rating: ratingValue,
              driver: current.driver?.driverName || current.driverName || current.driver?.driver || 'Captain'
            },
            ...(prev.completed || [])
          ];
        return {
          ...prev,
          upcoming: (prev.upcoming || []).filter((r) => r.id !== bookingId),
          completed: updatedCompleted
        };
      });
    }
    setActiveRide(null);
    setHasActiveRide(false);
  }, [activeRide, confirmedRide]);

  // Sustainability Data
  const [sustainabilityData] = useState(() => sustainabilityService.calculateImpact(24, 480));

  // Resolve complete summary dataset (server aggregates + cached cursor backfill beyond 150/50)
  const refreshCaptainEarningsSummary = useCallback(
    async (forceRefresh = false) => {
      if (!authInitialized || !user?.uid || activeMode !== 'driver') {
        setDriverEarningsDataset(null);
        return null;
      }
      setDriverSummarySyncing(true);
      try {
        const dataset = await earningsService.fetchCaptainEarningsSummaryDataset(user.uid, {
          liveEarnings: driverEarningsRecords,
          livePayments: driverPayments,
          liveRequests: driverRequests,
          liveRides: driverRides,
          periodBounds: getIstPeriodBounds('today'),
          forceRefresh
        });
        setDriverEarningsDataset(dataset);
        return dataset;
      } catch (err) {
        setDriverEarningsError((prev) => prev || err?.message || 'Unable to verify full earnings summary.');
        return null;
      } finally {
        setDriverSummarySyncing(false);
      }
    },
    [authInitialized, user?.uid, activeMode, driverEarningsRecords, driverPayments, driverRequests, driverRides]
  );

  useEffect(() => {
    if (!authInitialized || !user?.uid || activeMode !== 'driver' || driverEarningsLoading) {
      return undefined;
    }
    let active = true;
    setDriverSummarySyncing(true);
    earningsService
      .fetchCaptainEarningsSummaryDataset(user.uid, {
        liveEarnings: driverEarningsRecords,
        livePayments: driverPayments,
        liveRequests: driverRequests,
        liveRides: driverRides,
        periodBounds: getIstPeriodBounds('today'),
        forceRefresh: false
      })
      .then((dataset) => {
        if (active) setDriverEarningsDataset(dataset);
      })
      .catch((err) => {
        if (active) {
          setDriverEarningsError((prev) => prev || err?.message || 'Unable to verify full earnings summary.');
        }
      })
      .finally(() => {
        if (active) setDriverSummarySyncing(false);
      });
    return () => {
      active = false;
    };
  }, [
    authInitialized,
    user?.uid,
    activeMode,
    driverEarningsLoading,
    driverEarningsRecords,
    driverPayments,
    driverRequests,
    driverRides
  ]);

  const driverEarningsSummary = useMemo(
    () =>
      activeMode === 'driver' && user?.uid
        ? computeCaptainEarningsDashboard({
            captainId: user.uid,
            earningsDocs: driverEarningsDataset?.earningsDocs || driverEarningsRecords,
            paymentDocs: driverEarningsDataset?.paymentDocs || driverPayments,
            bookingDocs: driverEarningsDataset?.bookingDocs || driverRequests,
            rideDocs: driverEarningsDataset?.rideDocs || driverRides,
            serverAggregates: driverEarningsDataset?.serverAggregates || null,
            completeness: driverEarningsDataset?.completeness || {
              earningsComplete: false,
              bookingsComplete: false,
              paymentsComplete: false,
              ridesComplete: false
            },
            period: 'today'
          })
        : null,
    [
      activeMode,
      user?.uid,
      driverEarningsDataset,
      driverEarningsRecords,
      driverPayments,
      driverRequests,
      driverRides
    ]
  );

  // Driver Dashboard Summary derived strictly from real Firestore state & confirmed earnings
  const driverData = {
    name: user?.name || 'Captain',
    todayRide: confirmedRide
      ? {
        from: confirmedRide.from,
        to: confirmedRide.to,
        time: confirmedRide.departureTime || confirmedRide.time || '',
        seatsFilled: `${confirmedRide.occupiedSeats || 0} / ${confirmedRide.totalSeats || confirmedRide.availableSeats || 0} seats filled`,
        estimatedContribution: (confirmedRide.pricePerPassenger || 0) * Math.max(0, confirmedRide.occupiedSeats || 0)
      }
      : null,
    todayEarnings: Math.round((driverEarningsSummary?.todayConfirmedInPaise || 0) / 100),
    totalPassengers: driverRequests.filter((r) => ['ACCEPTED', 'COMPLETED'].includes(r.status)).length,
    weeklyEarnings: Math.round((driverEarningsSummary?.weeklyConfirmedInPaise || 0) / 100),
    monthlyEarnings: Math.round((driverEarningsSummary?.monthlyConfirmedInPaise || 0) / 100),
    yearlyEarnings: Math.round((driverEarningsSummary?.totalConfirmedInPaise || 0) / 100)
  };

  const setActivePaymentBookingId = useCallback(
    (bookingId) => {
      setActivePaymentBookingIdState(bookingId || null);
      if (user?.uid) {
        try {
          if (bookingId) {
            localStorage.setItem(`ridemesh_active_payment_${user.uid}`, bookingId);
          } else {
            localStorage.removeItem(`ridemesh_active_payment_${user.uid}`);
          }
        } catch {
          // ignore storage quota errors
        }
      }
    },
    [user?.uid]
  );

  // Navigation Handlers
  const goToScreen = useCallback((screenNumber) => {
    setHistory(prev => [...prev, screenNumber]);
    setCurrentScreen(screenNumber);
  }, []);

  // Resolve complete Passenger transactions dataset across >50 bookings/payments
  const refreshPassengerTransactions = useCallback(
    async (forceRefresh = false) => {
      if (!authInitialized || !user?.uid || activeMode === 'driver') {
        setPassengerTransactionsDataset(null);
        return null;
      }
      setPassengerTransactionsLoading(true);
      try {
        const dataset = await transactionService.fetchPassengerTransactionsDataset(user.uid, {
          livePayments: passengerPayments,
          liveTestPayments: passengerTestPayments,
          liveRequests: passengerRequests,
          forceRefresh
        });
        setPassengerTransactionsDataset(dataset);
        return dataset;
      } catch (err) {
        setPassengerTransactionsError((prev) => prev || err?.message || 'Unable to load full transaction history.');
        return null;
      } finally {
        setPassengerTransactionsLoading(false);
      }
    },
    [authInitialized, user?.uid, activeMode, passengerPayments, passengerTestPayments, passengerRequests]
  );

  useEffect(() => {
    if (!authInitialized || !user?.uid || activeMode === 'driver') {
      return undefined;
    }
    let active = true;
    transactionService
      .fetchPassengerTransactionsDataset(user.uid, {
        livePayments: passengerPayments,
        liveTestPayments: passengerTestPayments,
        liveRequests: passengerRequests,
        forceRefresh: false
      })
      .then((dataset) => {
        if (active) setPassengerTransactionsDataset(dataset);
      })
      .catch((err) => {
        if (active) {
          setPassengerTransactionsError((prev) => prev || err?.message || 'Unable to verify full transaction history.');
        }
      });
    return () => {
      active = false;
    };
  }, [authInitialized, user?.uid, activeMode, passengerPayments, passengerTestPayments, passengerRequests]);

  const openPaymentForBooking = useCallback(
    (bookingId) => {
      if (bookingId) setActivePaymentBookingId(bookingId);
      setHistory((prev) => [...prev, 30]);
      setCurrentScreen(30);
    },
    [setActivePaymentBookingId]
  );

  const openTransactionHistory = useCallback(() => {
    if (activeMode === 'driver') {
      setHistory((prev) => [...prev, 25]);
      setCurrentScreen(25);
    } else {
      setRideHistoryInitialTab('transactions');
      setHistory((prev) => [...prev, 21]);
      setCurrentScreen(21);
    }
  }, [activeMode]);

  const openTransactionDetails = useCallback((bookingId, initialTab = 'details', txScope = 'production') => {
    if (!bookingId) return;
    setSelectedTransactionId(bookingId);
    setSelectedTransactionScope(txScope === 'test' ? 'test' : 'production');
    setSelectedTransactionInitialTab(initialTab === 'receipt' ? 'receipt' : 'details');
    setHistory((prev) => [...prev, 38]);
    setCurrentScreen(38);
  }, []);

  const goBack = useCallback(() => {
    if (isLocationPickerOpen) {
      setIsLocationPickerOpen(false);
      return;
    }
    if (isLocationPermissionModalOpen) {
      setIsLocationPermissionModalOpen(false);
      return;
    }
    if (isGooglePickerOpen) {
      setIsGooglePickerOpen(false);
      return;
    }
    if (isDestinationSearchOpen) {
      setIsDestinationSearchOpen(false);
      return;
    }
    if (isNotificationOpen) {
      setIsNotificationOpen(false);
      return;
    }

    setHistory(prev => {
      if (prev.length > 1) {
        const nextHistory = [...prev];
        nextHistory.pop();
        const prevScreen = nextHistory[nextHistory.length - 1];
        setCurrentScreen(prevScreen);
        return nextHistory;
      }
      const homeScreen = activeMode === 'driver' ? 22 : 8;
      setCurrentScreen(homeScreen);
      return [homeScreen];
    });
  }, [isLocationPickerOpen, isLocationPermissionModalOpen, isGooglePickerOpen, isDestinationSearchOpen, isNotificationOpen, activeMode]);

  // Stage D2.2: Initialize native push listeners once per app lifecycle & clean up on unmount
  useEffect(() => {
    let active = true;
    pushNotificationService.ensureInitialized().catch(() => {});
    const unsubPerm = pushNotificationService.onPermissionStatus((status) => {
      if (active && status) setPushPermissionStatus(status);
    });
    const unsubFg = pushNotificationService.onForegroundMessage((notif) => {
      if (active && notif) setForegroundPushToast(notif);
    });
    const unsubTap = pushNotificationService.onNotificationTap((intent) => {
      if (active && intent) setPendingNotificationIntent(intent);
    });
    return () => {
      active = false;
      unsubPerm();
      unsubFg();
      unsubTap();
      pushNotificationService.teardownListeners().catch(() => {});
    };
  }, []);

  // Stage D2.2: Sync authenticated push session & per-user notification preference safely
  useEffect(() => {
    if (!authInitialized) return;
    if (!user?.uid) {
      setNotificationsPreferenceEnabled(true);
      pushNotificationService.syncAuthenticatedSession({ uid: '', requestContextualPermission: false }).catch(() => {});
      return;
    }
    setNotificationsPreferenceEnabled(getUserNotificationPreference(user.uid, localStorage));
    pushNotificationService
      .syncAuthenticatedSession({
        uid: user.uid,
        requestContextualPermission: pushNotificationService.isFeatureEnabled()
      })
      .catch(() => {});
  }, [authInitialized, user?.uid]);

  // Stage D2.2: Protected notification tap navigation after auth & booking ownership checks
  useEffect(() => {
    if (!pendingNotificationIntent) return;
    const resolution = resolveProtectedNotificationNavigation({
      intent: pendingNotificationIntent,
      authInitialized,
      userUid: user?.uid || '',
      activeRole: activeMode || role,
      passengerRequests,
      driverRequests,
      driverRides
    });
    if (resolution.status === 'DEFER_AUTH_WAIT') return;

    if (resolution.status === 'ALLOW' && resolution.targetScreen) {
      setPendingNotificationIntent(null);
      if (resolution.targetScreen === 30 && resolution.bookingId) {
        openPaymentForBooking(resolution.bookingId);
      } else {
        goToScreen(resolution.targetScreen);
      }
      return;
    }

    if (
      resolution.status === 'BLOCKED_UNAUTHENTICATED' ||
      resolution.status === 'REJECTED_USER_MISMATCH' ||
      resolution.status === 'INVALID_INTENT' ||
      resolution.status === 'UNSUPPORTED_EVENT_TYPE' ||
      resolution.status === 'BLOCKED_ROLE_MISMATCH'
    ) {
      setPendingNotificationIntent(null);
    }
  }, [
    pendingNotificationIntent,
    authInitialized,
    user?.uid,
    activeMode,
    role,
    passengerRequests,
    driverRequests,
    driverRides,
    goToScreen,
    openPaymentForBooking
  ]);

  const toggleNotificationPreference = useCallback(async () => {
    const targetUid = userRef.current?.uid || user?.uid;
    if (!targetUid) return true;
    const nextEnabled = !notificationsPreferenceEnabled;
    const saved = await pushNotificationService.updateUserPreference(targetUid, nextEnabled);
    setNotificationsPreferenceEnabled(saved);
    if (saved) {
      await pushNotificationService.requestPermission({ contextual: true }).catch(() => {});
    }
    return saved;
  }, [user?.uid, notificationsPreferenceEnabled]);

  const requestPushPermissionContextual = useCallback(async () => {
    return pushNotificationService.requestPermission({ contextual: true });
  }, []);

  const openAndroidNotificationSettings = useCallback(async () => {
    return pushNotificationService.openNotificationSettings();
  }, []);

  return (
    <RideMeshContext.Provider
      value={{
        currentScreen,
        setCurrentScreen,
        goToScreen,
        goBack,
        theme,
        toggleTheme,
        language,
        changeLanguage,
        isLanguagePickerOpen,
        setIsLanguagePickerOpen,
        easyMode,
        toggleEasyMode,
        ttsEnabled,
        toggleTtsEnabled,
        role,
        setRole,
        activeMode,
        setActiveMode,
        toggleActiveMode,
        user,
        setUser,
        updateUserAvatar,
        updateUserPersonalInfo,
        setAuthSession,
        logout,
        authInitialized,
        isGooglePickerOpen,
        setIsGooglePickerOpen,
        isLocationPickerOpen,
        setIsLocationPickerOpen,
        isLocationPermissionModalOpen,
        setIsLocationPermissionModalOpen,
        hasActiveRide,
        setHasActiveRide,
        confirmedRide,
        setConfirmedRide,
        loginWithDemo,
        demoAccounts: DEMO_ACCOUNTS,
        isDestinationSearchOpen,
        setIsDestinationSearchOpen,
        recentPlaces,
        addRecentPlace,
        savedPlaces,
        saveNamedPlace,
        selectDestination,
        isAILoading,
        setIsAILoading,
        aiLoadingStep,
        triggerAIFindRides,
        isNotificationOpen,
        setIsNotificationOpen,
        pushPermissionStatus,
        notificationsPreferenceEnabled,
        toggleNotificationPreference,
        requestPushPermissionContextual,
        openAndroidNotificationSettings,
        pendingNotificationIntent,
        clearPendingNotificationIntent: () => setPendingNotificationIntent(null),
        foregroundPushToast,
        dismissForegroundPushToast: () => setForegroundPushToast(null),
        activePaymentBookingId,
        setActivePaymentBookingId,
        openPaymentForBooking,
        searchParams,
        setSearchParams,
        filters,
        setFilters,
        matchedRides,
        matchingMetadata,
        isSearching,
        searchError,
        realtimeError,
        liveAvailableRides,
        driverRides,
        driverRequests,
        driverEarningsRecords,
        driverPayments,
        driverEarningsDataset,
        driverSummarySyncing,
        refreshCaptainEarningsSummary,
        driverEarningsLoading,
        driverEarningsError,
        driverPaymentsError,
        driverEarningsSummary,
        passengerRequests,
        passengerPayments,
        passengerTestPayments,
        passengerTransactionsDataset,
        passengerTransactionsLoading,
        passengerTransactionsError,
        refreshPassengerTransactions,
        selectedTransactionId,
        setSelectedTransactionId,
        selectedTransactionScope,
        setSelectedTransactionScope,
        selectedTransactionInitialTab,
        setSelectedTransactionInitialTab,
        rideHistoryInitialTab,
        setRideHistoryInitialTab,
        openTransactionHistory,
        openTransactionDetails,
        selectedVehicleCategory,
        setSelectedVehicleCategory,
        confirmRideBooking,
        cancelActiveBooking,
        completeActiveBooking,
        performRideSearch,
        selectedDriver: selectedDriver || matchedRides[0],
        setSelectedDriver,
        selectedPickup,
        setSelectedPickup,
        pickupOptions,
        activeRide,
        setActiveRide,
        transitionRideState,
        RIDE_STATES,
        nearbyDrivers,
        nearbyPassengerRequests,
        deviceLocation,
        setDeviceLocation,
        requestDeviceLocation,
        captainTracking,
        chatMessages,
        sendChatMessage,
        rideHistory,
        setRideHistory,
        sustainabilityData,
        driverData
      }}
    >
      {children}
    </RideMeshContext.Provider>
  );
};

export const useRideMesh = () => {
  const context = useContext(RideMeshContext);
  if (!context) {
    throw new Error('useRideMesh must be used within a RideMeshProvider');
  }
  return context;
};
