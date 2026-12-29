// ==============================================================================
// RIDEMESH APPLICATION ROUTER & ROLE-BASED ACCESS SHELL (Phase 2 Architecture)
// Uses React Router HashRouter synced bidirectionally with RideMeshContext.
// ==============================================================================
import React, { useEffect, useRef } from 'react';
import { HashRouter, useLocation, useNavigate } from 'react-router-dom';
import { RideMeshProvider, useRideMesh } from './context/RideMeshContext';
import { App as CapApp } from '@capacitor/app';

// Stage 1 Authentication & Onboarding Screens
import { Screen1_Splash } from './components/screens/Screen1_Splash';
import { Screen2_Onboarding1 } from './components/screens/Screen2_Onboarding1';
import { Screen3_Onboarding2 } from './components/screens/Screen3_Onboarding2';
import { Screen4_Onboarding3 } from './components/screens/Screen4_Onboarding3';
import { Screen5_Login } from './components/screens/Screen5_Login';
import { Screen6_Signup } from './components/screens/Screen6_Signup';
import { Screen7_ChooseRole } from './components/screens/Screen7_ChooseRole';

// Passenger Screens (Stages 2–8)
import { Screen8_HomePassenger } from './components/screens/Screen8_HomePassenger';
import { Screen9_SearchFilters } from './components/screens/Screen9_SearchFilters';
import { Screen10_RideResults } from './components/screens/Screen10_RideResults';
import { Screen11_DriverDetails } from './components/screens/Screen11_DriverDetails';
import { Screen12_PickupPointMap } from './components/screens/Screen12_PickupPointMap';
import { Screen13_ConfirmRequest } from './components/screens/Screen13_ConfirmRequest';
import { Screen15_ActiveRideTracking } from './components/screens/Screen15_ActiveRideTracking';
import { Screen16_RouteDeviationAlert } from './components/screens/Screen16_RouteDeviationAlert';
import { Screen17_EmergencySOS } from './components/screens/Screen17_EmergencySOS';
import { Screen18_Chat } from './components/screens/Screen18_Chat';
import { Screen19_RideCompleted } from './components/screens/Screen19_RideCompleted';
import { Screen20_RatingScreen } from './components/screens/Screen20_RatingScreen';
import { Screen21_RideHistory } from './components/screens/Screen21_RideHistory';
import { Screen24_AIInsights } from './components/screens/Screen24_AIInsights';
import { Screen25_SustainabilityDashboard } from './components/screens/Screen25_SustainabilityDashboard';
import { Screen26_Profile } from './components/screens/Screen26_Profile';
import { Screen27_Settings } from './components/screens/Screen27_Settings';
import { Screen30_Payment } from './components/screens/Screen30_Payment';
import { Screen38_TransactionDetails } from './components/screens/Screen38_TransactionDetails';
import { Screen39_NotificationSettings } from './components/screens/Screen39_NotificationSettings';

// Captain Screens
import { Screen14_RequestReceived } from './components/screens/Screen14_RequestReceived';
import { Screen22_DriverDashboard } from './components/screens/Screen22_DriverDashboard';
import { Screen23_CreateRide } from './components/screens/Screen23_CreateRide';
import { CaptainWelcomeScreen } from './components/screens/captain/CaptainWelcomeScreen';
import { CaptainLoginScreen } from './components/screens/captain/CaptainLoginScreen';
import { CaptainRegisterScreen } from './components/screens/captain/CaptainRegisterScreen';
import { CaptainVehicleCategoryScreen } from './components/screens/captain/CaptainVehicleCategoryScreen';
import { CaptainVehicleRegistrationScreen } from './components/screens/captain/CaptainVehicleRegistrationScreen';
import { CaptainDocumentUploadScreen } from './components/screens/captain/CaptainDocumentUploadScreen';
import { CaptainVerificationStatusScreen } from './components/screens/captain/CaptainVerificationStatusScreen';

// Overlays & Sheets
import { NotificationCenter } from './components/common/NotificationCenter';
import { GoogleAccountPickerModal } from './components/common/GoogleAccountPickerModal';
import { DestinationSearchSheet } from './components/common/DestinationSearchSheet';
import { LocationPickerModal } from './components/common/LocationPickerModal';
import { LocationPermissionModal } from './components/common/LocationPermissionModal';
import { AIMatchingLoader } from './components/common/AIMatchingLoader';
import { LanguageSelectionModal, Screen29_LanguageSelection } from './components/common/LanguageSelectionModal';

const ForgotPasswordScreen = () => <Screen5_Login initialView="forgot" />;

const SCREEN_COMPONENTS = {
  1: Screen1_Splash,
  2: Screen2_Onboarding1,
  3: Screen3_Onboarding2,
  4: Screen4_Onboarding3,
  5: Screen5_Login,
  6: Screen6_Signup,
  7: Screen7_ChooseRole,
  8: Screen8_HomePassenger,
  9: Screen9_SearchFilters,
  10: Screen10_RideResults,
  11: Screen11_DriverDetails,
  12: Screen12_PickupPointMap,
  13: Screen13_ConfirmRequest,
  14: Screen14_RequestReceived,
  15: Screen15_ActiveRideTracking,
  16: Screen16_RouteDeviationAlert,
  17: Screen17_EmergencySOS,
  18: Screen18_Chat,
  19: Screen19_RideCompleted,
  20: Screen20_RatingScreen,
  21: Screen21_RideHistory,
  22: Screen22_DriverDashboard,
  23: Screen23_CreateRide,
  24: Screen24_AIInsights,
  25: Screen25_SustainabilityDashboard,
  26: Screen26_Profile,
  27: Screen27_Settings,
  28: ForgotPasswordScreen,
  29: Screen29_LanguageSelection,
  30: Screen30_Payment,
  31: CaptainWelcomeScreen,
  32: CaptainLoginScreen,
  33: CaptainRegisterScreen,
  34: CaptainVehicleCategoryScreen,
  35: CaptainVehicleRegistrationScreen,
  36: CaptainDocumentUploadScreen,
  37: CaptainVerificationStatusScreen,
  38: Screen38_TransactionDetails,
  39: Screen39_NotificationSettings
};

export const SCREEN_PATHS = {
  1: '/splash',
  2: '/welcome',
  3: '/onboarding-2',
  4: '/onboarding-3',
  5: '/login',
  6: '/signup',
  7: '/role-selection',
  8: '/passenger/home',
  9: '/passenger/filters',
  10: '/passenger/matching',
  11: '/passenger/ride-details',
  12: '/passenger/pickup-optimization',
  13: '/passenger/confirmation',
  14: '/captain/requests',
  15: '/passenger/active-ride',
  16: '/passenger/deviation',
  17: '/passenger/sos',
  18: '/passenger/chat',
  19: '/passenger/ride-completed',
  20: '/passenger/rating',
  21: '/passenger/rides',
  22: '/captain/home',
  23: '/captain/create-listing',
  24: '/passenger/activity',
  25: '/passenger/smartshare',
  26: '/passenger/profile',
  27: '/passenger/settings',
  28: '/forgot-password',
  29: '/languages',
  30: '/passenger/payment',
  31: '/captain/welcome',
  32: '/captain/login',
  33: '/captain/register',
  34: '/captain/vehicle-category',
  35: '/captain/vehicle-registration',
  36: '/captain/documents',
  37: '/captain/verification',
  38: '/transaction-details',
  39: '/notification-settings'
};

const PATH_TO_SCREEN = {
  '/': 1,
  '/splash': 1,
  '/welcome': 2,
  '/onboarding-2': 3,
  '/onboarding-3': 4,
  '/login': 5,
  '/signup': 6,
  '/verify': 7,
  '/role-selection': 7,
  '/forgot-password': 28,
  '/passenger/home': 8,
  '/passenger/filters': 9,
  '/passenger/matching': 10,
  '/passenger/ride-details': 11,
  '/passenger/pickup-optimization': 12,
  '/passenger/confirmation': 13,
  '/captain/requests': 14,
  '/passenger/active-ride': 15,
  '/passenger/deviation': 16,
  '/passenger/sos': 17,
  '/passenger/chat': 18,
  '/passenger/ride-completed': 19,
  '/passenger/rating': 20,
  '/passenger/rides': 21,
  '/captain/home': 22,
  '/captain/create-listing': 23,
  '/passenger/activity': 24,
  '/passenger/smartshare': 25,
  '/passenger/profile': 26,
  '/passenger/settings': 27,
  '/languages': 29,
  '/passenger/payment': 30,
  '/captain/welcome': 31,
  '/captain/login': 32,
  '/captain/register': 33,
  '/captain/vehicle-category': 34,
  '/captain/vehicle-registration': 35,
  '/captain/documents': 36,
  '/captain/verification': 37,
  '/transaction-details': 38,
  '/notification-settings': 39
};

const PUBLIC_SCREENS = new Set([1, 2, 3, 4, 5, 6, 28, 29, 31, 32, 33]);
const CAPTAIN_ONLY_SCREENS = new Set([14, 22, 23, 34, 35, 36, 37]);

const MobileAppViewport = () => {
  const {
    currentScreen,
    setCurrentScreen,
    goToScreen,
    goBack,
    role,
    activeMode,
    user,
    authInitialized,
    isNotificationOpen,
    setIsNotificationOpen
  } = useRideMesh();

  const location = useLocation();
  const navigate = useNavigate();

  const currentScreenRef = useRef(currentScreen);
  currentScreenRef.current = currentScreen;
  const lastSyncedPathRef = useRef(location.pathname);
  const backStateRef = useRef({ currentScreen, isNotificationOpen, goBack, setIsNotificationOpen });
  backStateRef.current = { currentScreen, isNotificationOpen, goBack, setIsNotificationOpen };

  // Sync deep-linked public Captain entry paths on initial mount without altering Passenger Splash
  useEffect(() => {
    const initialMapped = PATH_TO_SCREEN[location.pathname];
    if (initialMapped && [31, 32, 33].includes(initialMapped) && currentScreenRef.current === 1) {
      setCurrentScreen(initialMapped);
    }
  }, []);

  // Sync URL hash path -> currentScreen ONLY when URL changes externally (browser/hardware back/forward)
  useEffect(() => {
    if (location.pathname === lastSyncedPathRef.current) return;
    lastSyncedPathRef.current = location.pathname;
    const mapped = PATH_TO_SCREEN[location.pathname];
    if (mapped && mapped !== currentScreenRef.current) {
      setCurrentScreen(mapped);
    }
  }, [location.pathname, setCurrentScreen]);

  // Sync currentScreen -> URL path cleanly without fighting Effect 1
  useEffect(() => {
    const targetPath = SCREEN_PATHS[currentScreen] || '/splash';
    if (location.pathname !== targetPath && !(location.pathname === '/verify' && currentScreen === 7)) {
      lastSyncedPathRef.current = targetPath;
      navigate(targetPath, { replace: currentScreen === 1 });
    }
  }, [currentScreen, location.pathname, navigate]);

  // Protected Role-Based Route Guard
  useEffect(() => {
    if (!authInitialized) return;

    const hasOnboarded = localStorage.getItem('ridemesh_onboarded') === 'true';
    const isAuthenticated = Boolean(user && user.uid);
    const resolvedMode = activeMode || (role === 'driver' ? 'driver' : 'passenger');

    // Unauthenticated users cannot enter protected screens (except public auth, forgot-password, languages & Captain auth)
    if (!isAuthenticated && !PUBLIC_SCREENS.has(currentScreen)) {
      const isCaptainRoute = CAPTAIN_ONLY_SCREENS.has(currentScreen) || location.pathname.startsWith('/captain/');
      goToScreen(isCaptainRoute ? 31 : (hasOnboarded ? 5 : 2));
      return;
    }

    // Prevent Passenger from landing on Captain-only routes
    if (isAuthenticated && resolvedMode !== 'driver' && CAPTAIN_ONLY_SCREENS.has(currentScreen)) {
      goToScreen(8);
    }
  }, [authInitialized, user, role, activeMode, currentScreen, goToScreen]);

  // Android Hardware Back Button Listener (Capacitor - registered once cleanly)
  useEffect(() => {
    let listenerHandler = null;

    const setupBackHandler = async () => {
      try {
        listenerHandler = await CapApp.addListener('backButton', () => {
          const {
            currentScreen: activeScreenNum,
            isNotificationOpen: notifOpen,
            goBack: handleBack,
            setIsNotificationOpen: setNotifOpen
          } = backStateRef.current;

          if (notifOpen) {
            setNotifOpen(false);
          } else if (activeScreenNum === 8 || activeScreenNum === 22) {
            CapApp.minimizeApp().catch(() => {});
          } else {
            handleBack();
          }
        });
      } catch {
        // Browser runtime fallback
      }
    };

    setupBackHandler();

    return () => {
      if (listenerHandler && typeof listenerHandler.remove === 'function') {
        listenerHandler.remove();
      }
    };
  }, []);

  const isAuthenticated = Boolean(user && user.uid);
  const resolvedMode = activeMode || (role === 'driver' ? 'driver' : 'passenger');
  let ActiveScreen = SCREEN_COMPONENTS[currentScreen];

  if (!authInitialized) {
    ActiveScreen = Screen1_Splash;
  } else if (!isAuthenticated && !PUBLIC_SCREENS.has(currentScreen)) {
    const hasOnboarded = localStorage.getItem('ridemesh_onboarded') === 'true';
    const isCaptainRoute = CAPTAIN_ONLY_SCREENS.has(currentScreen) || location.pathname.startsWith('/captain/');
    ActiveScreen = isCaptainRoute ? CaptainWelcomeScreen : (hasOnboarded ? Screen5_Login : Screen2_Onboarding1);
  } else if (isAuthenticated && resolvedMode !== 'driver' && CAPTAIN_ONLY_SCREENS.has(currentScreen)) {
    ActiveScreen = Screen8_HomePassenger;
  } else if (!ActiveScreen) {
    ActiveScreen = isAuthenticated
      ? (resolvedMode === 'driver' ? Screen22_DriverDashboard : Screen8_HomePassenger)
      : Screen1_Splash;
  }

  return (
    <div className="rm-app-container">
      <main className="rm-app-viewport" id="rm-main-viewport">
        <div
          key={currentScreen}
          className="w-100 h-100 rm-page-enter"
          style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}
        >
          <ScreenErrorBoundary
            key={`eb_${currentScreen}`}
            onRecover={() => goToScreen(resolvedMode === 'driver' ? 22 : 8)}
          >
            <ActiveScreen />
          </ScreenErrorBoundary>
        </div>
      </main>

      <NotificationCenter
        isOpen={isNotificationOpen}
        onClose={() => setIsNotificationOpen(false)}
      />
      <GoogleAccountPickerModal />
      <DestinationSearchSheet />
      <LocationPickerModal />
      <LocationPermissionModal />
      <AIMatchingLoader />
      <LanguageSelectionModal />
    </div>
  );
};

class ScreenErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected rendering error.' };
  }

  componentDidCatch(error, info) {
    console.error('[RideMesh ScreenErrorBoundary]:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            padding: 24,
            margin: 'auto 16px',
            borderRadius: 18,
            background: 'var(--rm-surface, #FFFFFF)',
            border: '1.5px solid var(--rm-border, #C8E2CF)',
            color: 'var(--rm-text-primary, #051F20)',
            textAlign: 'center'
          }}
        >
          <h3 style={{ margin: '0 0 8px 0', fontSize: '1.05rem', fontWeight: 800 }}>
            Unable to load this screen
          </h3>
          <p style={{ fontSize: '0.80rem', color: 'var(--rm-text-secondary, #527366)', marginBottom: 14 }}>
            {this.state.errorMessage}
          </p>
          <button
            type="button"
            className="rm-btn rm-btn-primary"
            onClick={() => {
              this.setState({ hasError: false, errorMessage: '' });
              this.props.onRecover?.();
            }}
          >
            Return to Home
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <HashRouter>
      <RideMeshProvider>
        <MobileAppViewport />
      </RideMeshProvider>
    </HashRouter>
  );
}
