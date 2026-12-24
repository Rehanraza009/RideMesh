// ==============================================================================
// SCREEN 15: LIVE TRACKING & ACTIVE RIDE
// Role-aware Screen matching BOTH Screen 6 (Passenger) & Screen 10 (Driver) from reference poster:
//
// PASSENGER MODE (Screen 6):
// - Header: "Live Tracking" + Share
// - Bottom Sheet: "Driver arriving in 5 min • 1.2 km"
// - Rahul Sharma ⭐ 4.8 | Hyundai i20 - UP16AB1234
// - Buttons: [Chat] and [Cancel]
//
// DRIVER MODE (Screen 10):
// - Header: "Active Ride"
// - Map: Pickup Badge "Pickup Galgotias University", Drop Badge "Drop Noida Sector 62"
// - Bottom Sheet: "2 Passengers Onboard"
// - Passenger list: Aman Kumar (Call, Chat), Sneha Singh (Call, Chat)
// - Buttons: [Navigate] (Solid Blue) and [End Ride] (Solid Red)
// ==============================================================================
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { auth, isFirebaseConfigured } from '../../firebase/config';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { GoogleMapView } from '../common/GoogleMapView';
import {
  ArrowLeft,
  MessageSquare,
  X,
  Share2,
  ShieldCheck,
  Star,
  CheckCircle2,
  AlertTriangle,
  Phone,
  ShieldAlert,
  Navigation,
  MapPin,
  Flag,
  ChevronRight,
  Radio,
  WifiOff,
  Settings,
  KeyRound,
  RefreshCw
} from 'lucide-react';
import { rideService, RIDE_STATUS } from '../../services/rideService';
import { rideRequestService, REQUEST_STATUS } from '../../services/rideRequestService';
import { CaptainPaymentConfirmationList } from '../captain/CaptainPaymentConfirmationList';
import { formatVehicleLabel } from '../../services/captainService';
import { usePassengerLiveTracking } from '../../hooks/useRideTracking';
import { LOCATION_PERMISSION_STATES } from '../../services/locationService';
import { resolveThrottledTrackingEta, TRACKING_FRESHNESS } from '../../services/rideTrackingService';
import {
  computeTrackingProgressMetrics,
  extractCoordsFromSample,
  resolveDriverTrackingView,
  summarizeCaptainCompletedBookings
} from '../../services/trackingRules';
import { formatInrFromPaise } from '../../services/paymentService';
import {
  createOtpClient,
  createVerifyIdempotencyKey,
  getOtpBackendBaseUrl,
  isValidFourDigitOtpInput
} from '../../services/otpApiClient';
import { resolveCoordinates } from '../../services/geoUtils';

const mapRequestOrRideStatusToStage = (status) => {
  if (!status) return 1;
  const normalized = String(status).toUpperCase();
  if (normalized === REQUEST_STATUS.CANCELLED || normalized === REQUEST_STATUS.DECLINED || normalized === 'CANCELLED') {
    return 0; // Cancelled / Declined
  }
  if (normalized === 'COMPLETED' || normalized === RIDE_STATUS.COMPLETED) return 6;
  if (normalized === 'IN_PROGRESS' || normalized === 'STARTED' || normalized === RIDE_STATUS.STARTED) return 5;
  if (normalized === 'ARRIVED' || normalized === 'REACHED_PICKUP') return 4;
  if (normalized === 'ARRIVING' || normalized === 'EN_ROUTE') return 3;
  if (normalized === REQUEST_STATUS.ACCEPTED || normalized === 'ASSIGNED') return 2;
  return 1;
};

export const Screen15_ActiveRideTracking = () => {
  const { t } = useTranslation();
  const {
    selectedDriver,
    user,
    goToScreen,
    activeMode,
    setHasActiveRide,
    confirmedRide,
    activeRide,
    driverRides = [],
    driverRequests = [],
    driverPayments = [],
    selectedPickup,
    cancelActiveBooking,
    completeActiveBooking,
    openPaymentForBooking,
    searchParams,
    captainTracking
  } = useRideMesh();

  const isDriver = activeMode === 'driver';

  const bookedCandidate = confirmedRide || activeRide?.driver || selectedDriver;
  const hasRealDriverAssigned = Boolean(bookedCandidate?.driverName || bookedCandidate?.driver);
  const rawDriver = bookedCandidate || (isDriver
    ? {
        driverName: user?.name || 'Captain',
        avatar: user?.avatar || '',
        rating: user?.rating ?? null,
        vehicle: formatVehicleLabel(user?.vehicle, 'RideMesh Vehicle'),
        plate: '',
        cost: 0
      }
    : {
        driverName: '',
        avatar: '',
        rating: null,
        vehicle: formatVehicleLabel(bookedCandidate?.vehicle, 'RideMesh Vehicle'),
        plate: '',
        cost: bookedCandidate?.cost || 0
      });
  const driver = {
    ...rawDriver,
    vehicle: formatVehicleLabel(rawDriver?.vehicle, 'RideMesh Vehicle')
  };

  const [etaMins, setEtaMins] = useState(driver.etaMins || activeRide?.etaMins || 4);
  const [distanceKm, setDistanceKm] = useState(driver.distanceKm || activeRide?.distanceKm || 0);
  const [followCaptain, setFollowCaptain] = useState(true);
  const [captainLiveMetrics, setCaptainLiveMetrics] = useState(null);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showEndRideModal, setShowEndRideModal] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const [completedDriverRideId, setCompletedDriverRideId] = useState(null);
  const [selectedDriverBookingId, setSelectedDriverBookingId] = useState('');
  const [liveStatusLabel, setLiveStatusLabel] = useState('');
  const [isCancelledByRemote, setIsCancelledByRemote] = useState(false);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [lifecycleError, setLifecycleError] = useState('');
  const [activeBookingDoc, setActiveBookingDoc] = useState(null);
  const [activeRideDoc, setActiveRideDoc] = useState(null);
  // Authoritative Firestore lifecycle statuses (shared-ride safe: Passenger uses own booking status first)
  const [authoritativeBookingStatus, setAuthoritativeBookingStatus] = useState(null);
  const [authoritativeRideStatus, setAuthoritativeRideStatus] = useState(null);
  const isAuthoritativelyCompleted = authoritativeBookingStatus
    ? authoritativeBookingStatus === REQUEST_STATUS.COMPLETED
    : authoritativeRideStatus === RIDE_STATUS.COMPLETED;
  const isAuthoritativelyStarted = authoritativeBookingStatus
    ? (authoritativeBookingStatus === REQUEST_STATUS.IN_PROGRESS &&
        (!isFirebaseConfigured || activeBookingDoc?.otpVerified === true)) ||
      isAuthoritativelyCompleted
    : authoritativeRideStatus === RIDE_STATUS.IN_PROGRESS || isAuthoritativelyCompleted;

  // Stage D1 Hosted Dynamic OTP state (Passenger retrieval + Captain verification)
  const [passengerOtpState, setPassengerOtpState] = useState({
    otp: '',
    loading: false,
    wakingService: false,
    error: '',
    expiresAtMs: 0,
    bookingGeneration: 1
  });
  const [captainOtpInput, setCaptainOtpInput] = useState('');
  const [captainOtpBusy, setCaptainOtpBusy] = useState(false);
  const [captainOtpWaking, setCaptainOtpWaking] = useState(false);
  const [captainOtpError, setCaptainOtpError] = useState('');
  const [captainOtpSuccess, setCaptainOtpSuccess] = useState('');
  const otpVerifyLockRef = useRef(false);
  const otpVerifyIdemKeyRef = useRef('');
  const captainOtpInputRef = useRef(null);
  const otpClient = useMemo(() => createOtpClient(() => auth?.currentUser || null), []);

  // Live Captain Ride record from Firestore driverRides (pinned to completed ride when finished)
  const activeDriverRideId =
    completedDriverRideId || confirmedRide?.id || activeRideDoc?.id || driver?.id || driverRides[0]?.id || '';
  const liveDriverRide =
    driverRides.find((r) => r.id === activeDriverRideId) ||
    confirmedRide ||
    null;
  const authoritativeDriverStatus = String(
    completedDriverRideId ? REQUEST_STATUS.COMPLETED : (liveDriverRide?.status || activeRideDoc?.status || 'CONFIRMED')
  ).toUpperCase();
  const isDriverRideStarted = ['IN_PROGRESS', 'STARTED', 'COMPLETED'].includes(authoritativeDriverStatus);
  const isDriverRideCompleted = authoritativeDriverStatus === 'COMPLETED';

  // 6-Stage Ride Status Progression:
  // 1: Finding Ride, 2: Captain Assigned, 3: Captain Arriving,
  // 4: Captain Reached Pickup, 5: Ride Started, 6: Ride Completed
  const [rideStage, setRideStage] = useState(() => {
    if (isDriver) return mapRequestOrRideStatusToStage(liveDriverRide?.status || 'CONFIRMED');
    return hasRealDriverAssigned ? 2 : 1;
  });

  // Keep Captain UI stage strictly synchronized with Firestore ride status
  useEffect(() => {
    if (!isDriver) return;
    const mapped = mapRequestOrRideStatusToStage(authoritativeDriverStatus);
    if (mapped > 0) setRideStage(mapped);
  }, [isDriver, authoritativeDriverStatus]);

  // Subscribe to live ride doc on Driver mode as well (covers transition immediately after publish/accept)
  useEffect(() => {
    if (!isDriver || !activeDriverRideId) return undefined;
    const unsub = rideService.subscribeRide(activeDriverRideId, (rideDoc) => {
      if (rideDoc) setActiveRideDoc(rideDoc);
    });
    return () => {
      try { if (typeof unsub === 'function') unsub(); } catch { }
    };
  }, [isDriver, activeDriverRideId]);

  // Passenger real-time status subscription from backend/Firestore (NO fake simulation)
  useEffect(() => {
    if (isDriver) return;
    setAuthoritativeBookingStatus(null);
    setAuthoritativeRideStatus(null);
    setActiveBookingDoc(null);
    setActiveRideDoc(null);
    const unsubs = [];

    if (activeRide?.id) {
      const unsubReq = rideRequestService.subscribeRequest(activeRide.id, (docData) => {
        if (!docData) return;
        setActiveBookingDoc(docData);
        setAuthoritativeBookingStatus(docData.status || null);
        const nextStage = mapRequestOrRideStatusToStage(docData.status);
        if (nextStage === 0) {
          setIsCancelledByRemote(true);
          setLiveStatusLabel('Ride request cancelled');
          return;
        }
        setIsCancelledByRemote(false);
        setRideStage(nextStage);
        if (docData.etaMins != null) setEtaMins(docData.etaMins);
        if (docData.distanceKm != null) setDistanceKm(docData.distanceKm);
        if (docData.status === REQUEST_STATUS.ACCEPTED) {
          setLiveStatusLabel('Captain accepted your booking');
        } else if (docData.status === REQUEST_STATUS.ARRIVING) {
          setLiveStatusLabel('Captain is on the way to pickup');
        } else if (docData.status === REQUEST_STATUS.ARRIVED) {
          setLiveStatusLabel('Captain arrived at pickup');
        } else if (docData.status === REQUEST_STATUS.IN_PROGRESS) {
          setLiveStatusLabel('Ride started • En route');
        } else if (docData.status === REQUEST_STATUS.COMPLETED) {
          setLiveStatusLabel('Ride completed');
        }
      });
      if (typeof unsubReq === 'function') unsubs.push(unsubReq);
    }

    const rideDocId = activeRide?.rideId || driver?.id;
    if (rideDocId) {
      const unsubRide = rideService.subscribeRide(rideDocId, (rideDoc) => {
        if (!rideDoc) return;
        setActiveRideDoc(rideDoc);
        setAuthoritativeRideStatus(rideDoc.status || null);
        const mappedStage = mapRequestOrRideStatusToStage(rideDoc.status);
        if (mappedStage === 0) {
          setIsCancelledByRemote(true);
          setLiveStatusLabel('Ride cancelled by captain');
          return;
        }
        if (mappedStage > 1 && !authoritativeBookingStatus) {
          setRideStage((prev) => Math.max(prev, mappedStage));
        }
        if (rideDoc.etaMins != null) setEtaMins(rideDoc.etaMins);
      });
      if (typeof unsubRide === 'function') unsubs.push(unsubRide);
    }

    return () => {
      unsubs.forEach((fn) => {
        try { fn(); } catch { /* ignore cleanup errors */ }
      });
    };
  }, [isDriver, activeRide?.id, activeRide?.rideId, driver?.id]);

  // Captain route & passenger booking resolver: separates booked Passenger route(s) from Captain corridor
  // and keeps completed booking routes visible after trip completion.
  const driverTrackingView = useMemo(
    () =>
      isDriver
        ? resolveDriverTrackingView({
            rideId: activeDriverRideId,
            rideDoc: liveDriverRide,
            driverRequests,
            selectedBookingId: selectedDriverBookingId,
            isRideCompleted: isDriverRideCompleted
          })
        : {
            activeBookings: [],
            completedBookings: [],
            displayedPassengers: [],
            focusedPassenger: null,
            isMultiPassenger: false,
            corridorFrom: '',
            corridorTo: '',
            fromLabel: '',
            toLabel: '',
            fromCoords: null,
            toCoords: null,
            hasValidCoords: true
          },
    [isDriver, activeDriverRideId, liveDriverRide, driverRequests, selectedDriverBookingId, isDriverRideCompleted]
  );

  const passengersOnboard = driverTrackingView.displayedPassengers;

  const driverCompletedSummary = useMemo(
    () =>
      isDriver && isDriverRideCompleted
        ? summarizeCaptainCompletedBookings({
            bookings: driverTrackingView.completedBookings,
            paymentDocs: driverPayments
          })
        : {
            completedCount: 0,
            totalFarePaise: 0,
            receivedPaise: 0,
            pendingPaise: 0
          },
    [isDriver, isDriverRideCompleted, driverTrackingView.completedBookings, driverPayments]
  );

  // Passenger vs Captain route locations & coordinates (never replace Passenger pickup with Captain route origin)
  const trackingFromLocation = isDriver
    ? driverTrackingView.fromLabel
    : (activeBookingDoc?.from || activeRide?.from || activeBookingDoc?.pickupPoint || searchParams?.from || '');
  const trackingPickupLabel = isDriver
    ? (driverTrackingView.fromLabel || 'Confirmed Pickup')
    : (activeBookingDoc?.pickupPoint || activeBookingDoc?.from || activeRide?.pickup?.name || activeRide?.from || searchParams?.from || 'Confirmed Pickup');
  const trackingToLocation = isDriver
    ? driverTrackingView.toLabel
    : (activeBookingDoc?.destination || activeRide?.to || searchParams?.to || activeRideDoc?.to || '');
  const trackingFromCoords = useMemo(() => {
    if (isDriver) {
      return (
        driverTrackingView.fromCoords ||
        (trackingFromLocation ? resolveCoordinates(trackingFromLocation) : null)
      );
    }
    return (
      activeBookingDoc?.pickupCoords ||
      activeBookingDoc?.fromCoords ||
      activeRide?.fromCoords ||
      searchParams?.fromCoords ||
      (trackingFromLocation ? resolveCoordinates(trackingFromLocation) : null)
    );
  }, [
    isDriver,
    driverTrackingView.fromCoords,
    activeBookingDoc?.pickupCoords,
    activeBookingDoc?.fromCoords,
    activeRide?.fromCoords,
    searchParams?.fromCoords,
    trackingFromLocation
  ]);
  const trackingToCoords = useMemo(() => {
    if (isDriver) {
      return (
        driverTrackingView.toCoords ||
        (trackingToLocation ? resolveCoordinates(trackingToLocation) : null)
      );
    }
    return (
      activeBookingDoc?.toCoords ||
      activeRide?.toCoords ||
      searchParams?.toCoords ||
      activeRideDoc?.toCoords ||
      (trackingToLocation ? resolveCoordinates(trackingToLocation) : null)
    );
  }, [
    isDriver,
    driverTrackingView.toCoords,
    activeBookingDoc?.toCoords,
    activeRide?.toCoords,
    searchParams?.toCoords,
    activeRideDoc?.toCoords,
    trackingToLocation
  ]);
  const trackingVehicleCategory = isDriver
    ? (liveDriverRide?.vehicleCategory || user?.vehicle?.vehicleCategory || driver?.vehicleCategory || '')
    : (activeBookingDoc?.vehicleCategory || activeRideDoc?.vehicleCategory || driver?.vehicleCategory || '');
  const trackingVehicleLabel = isDriver
    ? (formatVehicleLabel(liveDriverRide?.vehicle || user?.vehicle, '') || driver.vehicle || '')
    : (activeBookingDoc?.vehicleType || activeBookingDoc?.vehicle || driver.vehicle || '');
  const trackingDistanceKm = isDriver
    ? (liveDriverRide?.distanceKm || driver.distanceKm || distanceKm || 0)
    : (activeBookingDoc?.distanceKm || activeRide?.distanceKm || distanceKm || 0);
  const trackingDurationMin = isDriver
    ? (liveDriverRide?.durationMins || driver.durationMin || 20)
    : (activeBookingDoc?.durationMin || activeRide?.durationMin || driver.durationMin || 20);

  // Scoped Passenger Real-Time Tracking Subscription
  const passengerTracking = usePassengerLiveTracking({
    enabled: Boolean(!isDriver && activeRide?.rideId && !isCancelledByRemote && !isAuthoritativelyCompleted),
    rideId: !isDriver ? (activeRide?.rideId || driver?.id || '') : '',
    rideStatus: authoritativeRideStatus || '',
    bookingStatus: authoritativeBookingStatus || activeRide?.status || '',
    pickupCoords: trackingFromCoords,
    destinationCoords: trackingToCoords
  });

  // Captain Live Distance & ETA (throttled OSRM or explicit Haversine fallback)
  const captainSampleCoords = captainTracking?.latestSample
    ? extractCoordsFromSample(captainTracking.latestSample)
    : null;

  useEffect(() => {
    let active = true;
    if (!isDriver || !captainSampleCoords || !activeDriverRideId) {
      setCaptainLiveMetrics(null);
      return undefined;
    }
    resolveThrottledTrackingEta({
      cacheKey: `cap_${activeDriverRideId}`,
      captainCoords: captainSampleCoords,
      pickupCoords: trackingFromCoords,
      destinationCoords: trackingToCoords,
      rideStatus: authoritativeDriverStatus
    }).then((res) => {
      if (active) setCaptainLiveMetrics(res);
    });
    return () => {
      active = false;
    };
  }, [
    isDriver,
    activeDriverRideId,
    captainSampleCoords?.lat,
    captainSampleCoords?.lng,
    trackingFromCoords?.lat,
    trackingFromCoords?.lng,
    trackingToCoords?.lat,
    trackingToCoords?.lng,
    authoritativeDriverStatus
  ]);

  const mapCaptainLocation = isDriver
    ? (captainSampleCoords
        ? {
            lat: captainSampleCoords.lat,
            lng: captainSampleCoords.lng,
            accuracy: captainTracking?.latestSample?.accuracy ?? null,
            heading: captainTracking?.latestSample?.heading ?? null,
            isLive: captainTracking?.isOnline !== false && !captainTracking?.gpsError
          }
        : null)
    : (passengerTracking?.captainCoords
        ? {
            lat: passengerTracking.captainCoords.lat,
            lng: passengerTracking.captainCoords.lng,
            accuracy: passengerTracking.trackingDoc?.accuracy ?? null,
            heading: passengerTracking.trackingDoc?.heading ?? null,
            isLive: passengerTracking.freshness?.isLive === true
          }
        : null);

  const liveMetrics = isDriver
    ? (captainLiveMetrics ||
        computeTrackingProgressMetrics({
          captainCoords: captainSampleCoords,
          pickupCoords: trackingFromCoords,
          destinationCoords: trackingToCoords,
          rideStatus: authoritativeDriverStatus
        }))
    : passengerTracking.metrics;

  const formatLastUpdated = (ms) => {
    if (!ms) return 'Not yet received';
    const sec = Math.max(0, Math.round((Date.now() - ms) / 1000));
    const clock = new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (sec < 10) return `Just now • ${clock}`;
    if (sec < 60) return `${sec}s ago • ${clock}`;
    const min = Math.round(sec / 60);
    return `${min}m ago • ${clock}`;
  };

  const handleShareTrip = async () => {
    const shareText = `Tracking live ride on RideMesh: ${trackingPickupLabel || trackingFromLocation || 'Pickup'} -> ${trackingToLocation || 'Destination'}.`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'RideMesh Live Ride',
          text: shareText,
          url: window.location.href
        });
      } catch { }
    } else {
      alert('Live tracking link copied to clipboard.');
    }
  };

  const handleConfirmCancel = async () => {
    setShowCancelModal(false);
    if (!isDriver && cancelActiveBooking) {
      await cancelActiveBooking('Cancelled by passenger');
      goToScreen(8);
    } else {
      if (activeDriverRideId && user?.uid) {
        await rideRequestService
          .advanceRideLifecycle({
            rideId: activeDriverRideId,
            nextStatus: REQUEST_STATUS.CANCELLED,
            driverId: user.uid
          })
          .catch(() => {});
      }
      setHasActiveRide(false);
      goToScreen(22);
    }
  };

  // Eligible Passenger OTP lifecycle fetch & app-restart recovery
  const passengerBookingId = !isDriver ? (activeBookingDoc?.id || activeRide?.id || '') : '';
  const isPassengerOtpEligible =
    Boolean(!isDriver && passengerBookingId && isFirebaseConfigured) &&
    ['ACCEPTED', 'ARRIVING', 'ARRIVED'].includes(String(authoritativeBookingStatus || '').toUpperCase()) &&
    activeBookingDoc?.otpVerified !== true &&
    !isCancelledByRemote &&
    !isAuthoritativelyStarted &&
    !isAuthoritativelyCompleted;

  const loadPassengerOtp = useCallback(
    async (replace = false) => {
      if (!isPassengerOtpEligible || !passengerBookingId) return;
      if (!getOtpBackendBaseUrl()) {
        setPassengerOtpState((prev) => ({
          ...prev,
          otp: '',
          loading: false,
          wakingService: false,
          error: 'Hosted OTP verification service (VITE_OTP_API_BASE_URL) is not configured yet.'
        }));
        return;
      }

      setPassengerOtpState((prev) => ({ ...prev, loading: true, error: '' }));
      const onConnectingChange = ({ wakingService }) => {
        setPassengerOtpState((prev) => ({ ...prev, wakingService: Boolean(wakingService) }));
      };

      try {
        let res;
        if (replace) {
          res = await otpClient.replacePassengerOtp({
            bookingId: passengerBookingId,
            onConnectingChange
          });
        } else {
          try {
            res = await otpClient.getPassengerOtp({
              bookingId: passengerBookingId,
              onConnectingChange
            });
            if (!res?.otp && res?.otpStatus === 'EXPIRED') {
              res = await otpClient.issueOrGetPassengerOtp({
                bookingId: passengerBookingId,
                onConnectingChange
              });
            }
          } catch (getErr) {
            if (getErr?.code === 'OTP_NOT_ISSUED' || getErr?.code === 'OTP_REISSUANCE_REQUIRED' || getErr?.status === 404 || getErr?.status === 410) {
              res = await otpClient.issueOrGetPassengerOtp({
                bookingId: passengerBookingId,
                onConnectingChange
              });
            } else {
              throw getErr;
            }
          }
        }

        setPassengerOtpState({
          otp: res?.otp ? String(res.otp) : '',
          loading: false,
          wakingService: false,
          error: '',
          expiresAtMs: Number(res?.expiresAtMs || 0),
          bookingGeneration: Number(res?.bookingGeneration || 1)
        });
      } catch (err) {
        setPassengerOtpState((prev) => ({
          ...prev,
          loading: false,
          wakingService: false,
          error: err?.message || 'Unable to load boarding OTP right now.'
        }));
      }
    },
    [isPassengerOtpEligible, passengerBookingId, otpClient]
  );

  useEffect(() => {
    if (!isPassengerOtpEligible) {
      setPassengerOtpState((prev) =>
        prev.otp || prev.error || prev.loading
          ? { otp: '', loading: false, wakingService: false, error: '', expiresAtMs: 0, bookingGeneration: 1 }
          : prev
      );
      return;
    }
    loadPassengerOtp(false);
  }, [isPassengerOtpEligible, passengerBookingId, activeBookingDoc?.bookingGeneration, loadPassengerOtp]);

  const arrivedPassengersOnRide = useMemo(
    () =>
      isDriver
        ? passengersOnboard.filter((p) => String(p.status || '').toUpperCase() === REQUEST_STATUS.ARRIVED)
        : [],
    [isDriver, passengersOnboard]
  );
  const activeOtpTargetBooking = useMemo(() => {
    if (!arrivedPassengersOnRide.length) return null;
    if (
      driverTrackingView?.focusedPassenger &&
      String(driverTrackingView.focusedPassenger.status || '').toUpperCase() === REQUEST_STATUS.ARRIVED
    ) {
      return driverTrackingView.focusedPassenger;
    }
    return arrivedPassengersOnRide[0];
  }, [arrivedPassengersOnRide, driverTrackingView?.focusedPassenger]);

  const handleCaptainVerifyOtp = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!isDriver || !activeOtpTargetBooking?.id || otpVerifyLockRef.current || captainOtpBusy) return;
    const cleanOtp = String(captainOtpInput || '').trim();
    if (!isValidFourDigitOtpInput(cleanOtp)) {
      setCaptainOtpError('Enter the exact 4-digit numeric OTP shared by the Passenger.');
      return;
    }
    if (!otpVerifyIdemKeyRef.current) {
      otpVerifyIdemKeyRef.current = createVerifyIdempotencyKey(activeOtpTargetBooking.id);
    }

    otpVerifyLockRef.current = true;
    setCaptainOtpBusy(true);
    setCaptainOtpError('');
    setCaptainOtpSuccess('');

    try {
      await otpClient.verifyOtpAndStartBooking({
        bookingId: activeOtpTargetBooking.id,
        otp: cleanOtp,
        idempotencyKey: otpVerifyIdemKeyRef.current,
        onConnectingChange: ({ wakingService }) => setCaptainOtpWaking(Boolean(wakingService))
      });
      otpVerifyIdemKeyRef.current = '';
      setCaptainOtpInput('');
      setCaptainOtpSuccess(`OTP verified for ${activeOtpTargetBooking.name}. Ride started!`);
    } catch (err) {
      const isTransientGateway =
        err?.code === 'COLD_START_TIMEOUT' ||
        err?.code === 'OTP_NETWORK_ERROR' ||
        Number(err?.status) >= 500;
      if (!isTransientGateway) {
        otpVerifyIdemKeyRef.current = '';
      }
      setCaptainOtpError(err?.message || 'Unable to verify OTP. Please try again.');
    } finally {
      otpVerifyLockRef.current = false;
      setCaptainOtpBusy(false);
      setCaptainOtpWaking(false);
    }
  };

  const handleAdvanceDriverStage = async (nextStatus, nextStageNum) => {
    if (!isDriver || !activeDriverRideId || !user?.uid || lifecycleBusy) return;
    if (nextStatus === REQUEST_STATUS.IN_PROGRESS) {
      setLifecycleError('Enter the Passenger 4-digit OTP below to verify boarding and start the ride.');
      if (captainOtpInputRef.current) {
        captainOtpInputRef.current.focus();
      }
      return;
    }
    setLifecycleBusy(true);
    setLifecycleError('');
    try {
      await rideRequestService.advanceRideLifecycle({
        rideId: activeDriverRideId,
        nextStatus,
        driverId: user.uid
      });
      setRideStage(nextStageNum);
    } catch (err) {
      setLifecycleError(err?.message || 'Unable to update ride stage right now.');
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleConfirmEndRide = async () => {
    if (!isDriver && !isAuthoritativelyCompleted) {
      setShowEndRideModal(false);
      return;
    }
    if (isDriver && !isDriverRideStarted) {
      setLifecycleError('Start the ride (IN_PROGRESS) before ending the trip.');
      setShowEndRideModal(false);
      return;
    }
    setShowEndRideModal(false);
    if (!isDriver) {
      const targetBookingId = activeRide?.id || confirmedRide?.bookingId || null;
      if (completeActiveBooking) {
        completeActiveBooking();
      }
      if (targetBookingId && openPaymentForBooking) {
        openPaymentForBooking(targetBookingId);
      } else {
        goToScreen(19);
      }
      return;
    }

    if (activeDriverRideId && user?.uid) {
      setLifecycleBusy(true);
      setLifecycleError('');
      try {
        await rideRequestService.advanceRideLifecycle({
          rideId: activeDriverRideId,
          nextStatus: REQUEST_STATUS.COMPLETED,
          driverId: user.uid
        });
        setCompletedDriverRideId(activeDriverRideId);
        setHasActiveRide(false);
      } catch (err) {
        setLifecycleError(err?.message || 'Unable to complete ride right now.');
      } finally {
        setLifecycleBusy(false);
      }
    }
  };

  const handleOpenNavigation = () => {
    setIsNavigating(true);
    const navOrigin = encodeURIComponent(trackingFromLocation || 'Pickup');
    const navDest = encodeURIComponent(trackingToLocation || 'Destination');
    const url = `https://www.google.com/maps/dir/?api=1&origin=${navOrigin}&destination=${navDest}`;
    window.open(url, '_blank');
  };

  const driverHeaderTitle = isDriver
    ? (isDriverRideCompleted
        ? t('status.rideCompleted')
        : isDriverRideStarted
          ? t('status.rideStarted')
          : 'Active Ride')
    : t('status.liveTracking');

  const driverStatusSubtitle = isDriver
    ? (authoritativeDriverStatus === 'COMPLETED'
        ? 'Ride Completed'
        : authoritativeDriverStatus === 'IN_PROGRESS'
          ? 'Ride In Progress • Navigating Corridor'
          : authoritativeDriverStatus === 'ARRIVED'
            ? 'At Pickup Point'
            : authoritativeDriverStatus === 'ARRIVING'
              ? 'Arriving at Pickup'
              : 'Booking Confirmed • Head to Pickup')
    : (isCancelledByRemote
        ? 'Booking Cancelled'
        : (liveStatusLabel || (hasRealDriverAssigned ? 'Live Booking Status' : 'Matching Request')));

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--rm-bg, #F8FAFC)',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      {/* Floating Top App Bar (No duplicate simulated AndroidStatusBar; respects native safe-area inset) */}
      <div
        style={{
          position: 'absolute',
          top: 'calc(12px + env(safe-area-inset-top, 0px))',
          left: 16,
          right: 16,
          zIndex: 35,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--rm-surface, rgba(255, 255, 255, 0.96))',
          backdropFilter: 'blur(12px)',
          borderRadius: 20,
          padding: '8px 14px',
          boxShadow: '0 4px 20px rgba(15, 23, 42, 0.12)',
          border: '1px solid var(--rm-border, rgba(226, 232, 240, 0.9))'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={() => goToScreen(isDriver ? 22 : 8)}
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              background: 'var(--rm-surface-subtle, #F8FAFC)',
              border: '1px solid var(--rm-border, #E2E8F0)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: 'var(--rm-text-primary, #0F172A)'
            }}
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>

          <div>
            <span style={{ fontSize: '0.94rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F172A)' }}>
              {driverHeaderTitle}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#10B981' }} className="rm-pulse-anim" />
              <span style={{ fontSize: '0.68rem', color: '#16A34A', fontWeight: '700' }}>
                {driverStatusSubtitle}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={handleShareTrip}
            style={{
              padding: '6px 12px',
              borderRadius: 14,
              background: '#EFF6FF',
              border: '1px solid #BFDBFE',
              color: '#2563EB',
              fontSize: '0.74rem',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4
            }}
          >
            <Share2 size={13} />
            <span>Share</span>
          </button>

          <button
            onClick={() => goToScreen(17)} // Emergency SOS
            style={{
              background: '#DC2626',
              color: 'white',
              border: 'none',
              borderRadius: 14,
              padding: '6px 10px',
              fontSize: '0.74rem',
              fontWeight: '800',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4
            }}
          >
            <ShieldAlert size={13} />
            <span>SOS</span>
          </button>
        </div>
      </div>

      {/* Dominant Live Map Area */}
      <div style={{ flex: 1, minHeight: 0, width: '100%', position: 'relative' }}>
        <GoogleMapView
          mode="tracking"
          captainLocation={mapCaptainLocation}
          followCaptain={followCaptain}
          onFollowChange={setFollowCaptain}
          routeActive={true}
          controlsTopOffset={82}
          fromLocation={trackingFromLocation}
          toLocation={trackingToLocation}
          fromCoords={trackingFromCoords}
          toCoords={trackingToCoords}
          vehicleCategory={trackingVehicleCategory}
          vehicleLabel={trackingVehicleLabel}
          approachRouteCoords={
            (!isCancelledByRemote && !isAuthoritativelyCompleted && !isDriverRideCompleted)
              ? liveMetrics?.approachCoords
              : null
          }
          approachTargetKind={liveMetrics?.targetKind || 'pickup'}
          badgeLabel={
            (!isCancelledByRemote && !isAuthoritativelyCompleted && !isDriverRideCompleted && liveMetrics?.hasDistance)
              ? liveMetrics.etaSummaryText
              : null
          }
          distanceKm={liveMetrics?.distanceKm || trackingDistanceKm || undefined}
          durationMin={liveMetrics?.etaMinutes || trackingDurationMin || undefined}
          height="100%"
        />

        {/* Driver Map Badges: Dynamic Pickup & Drop Markers positioned clear of zoom controls and bottom sheet */}
        {isDriver && (
          <>
            {/* Pickup Badge */}
            <div
              style={{
                position: 'absolute',
                top: 118,
                left: 12,
                maxWidth: 'calc(100% - 76px)',
                background: '#2563EB',
                color: '#FFFFFF',
                borderRadius: 12,
                padding: '5px 10px',
                fontSize: '0.72rem',
                fontWeight: '800',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: '0 4px 12px rgba(37, 99, 235, 0.35)',
                zIndex: 25,
                pointerEvents: 'none'
              }}
            >
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#FFFFFF', flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Pickup: {trackingPickupLabel}
              </span>
            </div>

            {/* Drop Badge */}
            <div
              style={{
                position: 'absolute',
                bottom: 12,
                left: 12,
                maxWidth: 'calc(100% - 24px)',
                background: '#DC2626',
                color: '#FFFFFF',
                borderRadius: 12,
                padding: '5px 10px',
                fontSize: '0.72rem',
                fontWeight: '800',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: '0 4px 12px rgba(220, 38, 38, 0.35)',
                zIndex: 25,
                pointerEvents: 'none'
              }}
            >
              <MapPin size={13} style={{ flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Drop: {trackingToLocation || 'Destination'}
              </span>
            </div>
          </>
        )}
      </div>

      {/* ==================================================================== */}
      {/* CASE A: DRIVER MODE ACTIVE RIDE BOTTOM SHEET (POSTER SCREEN 10)     */}
      {/* ==================================================================== */}
      {isDriver ? (
        <div
          style={{
            background: 'var(--rm-surface, #FFFFFF)',
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            boxShadow: '0 -10px 30px rgba(0, 0, 0, 0.14)',
            padding: '16px 20px calc(20px + env(safe-area-inset-bottom, 0px)) 20px',
            zIndex: 30,
            borderTop: '1px solid var(--rm-border, #E2E8F0)',
            maxHeight: '55%',
            overflowY: 'auto',
            flexShrink: 0,
            touchAction: 'pan-y'
          }}
        >
          {/* Handle */}
          <div style={{ width: 36, height: 4, borderRadius: 2, background: 'var(--rm-border, #CBD5E1)', margin: '0 auto 12px auto' }} />

          {/* Stage D1: Captain Foreground GPS Sharing Status, Permission & Network Recovery */}
          {!isDriverRideCompleted && (
            <div
              style={{
                background: captainTracking?.gpsError ? '#FEF2F2' : '#ECFDF5',
                border: captainTracking?.gpsError ? '1px solid #FECACA' : '1px solid #A7F3D0',
                borderRadius: 14,
                padding: '9px 12px',
                marginBottom: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 6
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  {captainTracking?.isOnline === false ? (
                    <WifiOff size={15} color="#B45309" />
                  ) : (
                    <Radio size={15} color={captainTracking?.gpsError ? '#B91C1C' : '#047857'} />
                  )}
                  <span style={{ fontSize: '0.76rem', fontWeight: '800', color: captainTracking?.gpsError ? '#991B1B' : '#065F46' }}>
                    {captainTracking?.gpsError
                      ? captainTracking.gpsError.message
                      : captainTracking?.isOnline === false
                        ? 'Offline • Latest GPS position held until network returns'
                        : captainTracking?.enabled
                          ? (captainTracking?.latestSample
                              ? `Sharing Foreground GPS${captainTracking?.isApproximateOnly ? ' (Approx.)' : ''} • ±${captainTracking.latestSample.accuracy ?? '?'} m`
                              : 'Waiting for first device GPS fix...')
                          : 'GPS sharing activates once a booking is accepted/active'}
                  </span>
                </div>
                <span style={{ fontSize: '0.68rem', fontWeight: '700', color: '#475569', flexShrink: 0 }}>
                  {liveMetrics?.hasDistance
                    ? `${liveMetrics.distanceLabel} • ${liveMetrics.etaLabel}`
                    : 'Foreground only'}
                </span>
              </div>

              {(captainTracking?.permissionState === LOCATION_PERMISSION_STATES.DENIED ||
                captainTracking?.permissionState === LOCATION_PERMISSION_STATES.PERMANENTLY_DENIED ||
                captainTracking?.locationServicesEnabled === false ||
                captainTracking?.isApproximateOnly) && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {captainTracking?.permissionState === LOCATION_PERMISSION_STATES.DENIED && (
                    <button
                      type="button"
                      onClick={() => captainTracking.retryLocationPermission()}
                      style={{
                        padding: '5px 10px',
                        borderRadius: 10,
                        background: '#235347',
                        color: '#FFFFFF',
                        border: 'none',
                        fontSize: '0.72rem',
                        fontWeight: '800',
                        cursor: 'pointer'
                      }}
                    >
                      Allow Foreground Location
                    </button>
                  )}
                  {(captainTracking?.permissionState === LOCATION_PERMISSION_STATES.PERMANENTLY_DENIED ||
                    captainTracking?.isApproximateOnly) && (
                    <button
                      type="button"
                      onClick={() => captainTracking.openAppSettings()}
                      style={{
                        padding: '5px 10px',
                        borderRadius: 10,
                        background: '#FFFFFF',
                        color: '#0F172A',
                        border: '1px solid #CBD5E1',
                        fontSize: '0.72rem',
                        fontWeight: '800',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        cursor: 'pointer'
                      }}
                    >
                      <Settings size={12} />
                      <span>{captainTracking?.isApproximateOnly ? 'Enable Precise in Settings' : 'Open App Settings'}</span>
                    </button>
                  )}
                  {captainTracking?.locationServicesEnabled === false && (
                    <button
                      type="button"
                      onClick={() => captainTracking.openLocationSettings()}
                      style={{
                        padding: '5px 10px',
                        borderRadius: 10,
                        background: '#FFFFFF',
                        color: '#B91C1C',
                        border: '1px solid #FCA5A5',
                        fontSize: '0.72rem',
                        fontWeight: '800',
                        cursor: 'pointer'
                      }}
                    >
                      Turn On Device GPS
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Missing Coordinates Honest Fallback Notice */}
          {!driverTrackingView.hasValidCoords && (
            <div
              style={{
                background: 'var(--rm-surface-subtle, #FEF3C7)',
                border: '1px solid #FDE68A',
                color: '#92400E',
                borderRadius: 12,
                padding: '8px 12px',
                fontSize: '0.74rem',
                fontWeight: '700',
                marginBottom: 10
              }}
            >
              Route coordinates unavailable for one or more stops. Distance & ETA fallback disabled.
            </div>
          )}

          {/* Published Corridor Context (only when distinct from focused booking route or multi-passenger) */}
          {(driverTrackingView.corridorFrom || driverTrackingView.corridorTo) &&
            (driverTrackingView.isMultiPassenger ||
              (driverTrackingView.focusedPassenger &&
                (driverTrackingView.corridorFrom !== driverTrackingView.focusedPassenger.pickup ||
                  driverTrackingView.corridorTo !== driverTrackingView.focusedPassenger.destination))) && (
            <div
              style={{
                background: 'var(--rm-surface-subtle, #F8FAFC)',
                border: '1px solid var(--rm-border, #E2E8F0)',
                borderRadius: 12,
                padding: '7px 11px',
                marginBottom: 10,
                fontSize: '0.72rem',
                fontWeight: '700',
                color: 'var(--rm-text-secondary, #475569)'
              }}
            >
              Published Corridor: {driverTrackingView.corridorFrom || 'Origin'} → {driverTrackingView.corridorTo || 'Destination'}
            </div>
          )}

          {/* Heading: Dynamic Onboard OR Completed Passenger Summary */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8 }}>
            <h3 style={{ fontSize: '1.02rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F172A)', margin: 0 }}>
              {isDriverRideCompleted
                ? `${driverCompletedSummary.completedCount} Completed Passenger(s)`
                : `${passengersOnboard.length} Passenger(s) Onboard`}
            </h3>
            {isDriverRideCompleted ? (
              <span style={{ fontSize: '0.74rem', color: '#047857', fontWeight: '800', background: '#DCFCE7', padding: '3px 9px', borderRadius: 8 }}>
                Completed Trip
              </span>
            ) : (
              <span style={{ fontSize: '0.76rem', color: '#16A34A', fontWeight: '800', background: '#DCFCE7', padding: '3px 8px', borderRadius: 8 }}>
                Fare Split: ₹{passengersOnboard.reduce((acc, p) => acc + Number(p.fare || 0), 0)}
              </span>
            )}
          </div>

          {/* Completed Trip Fare & Settlement Breakdown */}
          {isDriverRideCompleted && driverCompletedSummary.completedCount > 0 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 8,
                marginBottom: 12,
                background: 'var(--rm-surface-subtle, #F8FAFC)',
                border: '1px solid var(--rm-border, #E2E8F0)',
                borderRadius: 14,
                padding: '9px 10px'
              }}
            >
              <div>
                <div style={{ fontSize: '0.64rem', fontWeight: '700', color: 'var(--rm-text-secondary, #64748B)' }}>Total Fare</div>
                <div style={{ fontSize: '0.86rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F172A)' }}>
                  {formatInrFromPaise(driverCompletedSummary.totalFarePaise)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.64rem', fontWeight: '700', color: 'var(--rm-text-secondary, #64748B)' }}>Received</div>
                <div style={{ fontSize: '0.86rem', fontWeight: '900', color: '#047857' }}>
                  {formatInrFromPaise(driverCompletedSummary.receivedPaise)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.64rem', fontWeight: '700', color: 'var(--rm-text-secondary, #64748B)' }}>Pending</div>
                <div style={{ fontSize: '0.86rem', fontWeight: '900', color: driverCompletedSummary.pendingPaise > 0 ? '#D97706' : 'var(--rm-text-primary, #0F172A)' }}>
                  {formatInrFromPaise(driverCompletedSummary.pendingPaise)}
                </div>
              </div>
            </div>
          )}

          {/* Compact Passenger Route Switcher on Shared Rides */}
          {passengersOnboard.length > 1 && (
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 8, marginBottom: 4 }}>
              {passengersOnboard.map((passenger) => {
                const isFocused = driverTrackingView.focusedPassenger?.id === passenger.id;
                return (
                  <button
                    key={`focus_${passenger.id}`}
                    type="button"
                    onClick={() => setSelectedDriverBookingId(passenger.id)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: 999,
                      border: isFocused ? '1.5px solid #235347' : '1px solid var(--rm-border, #CBD5E1)',
                      background: isFocused ? '#DAF1DE' : 'var(--rm-surface-subtle, #F8FAFC)',
                      color: isFocused ? '#0B2B26' : 'var(--rm-text-primary, #334155)',
                      fontSize: '0.70rem',
                      fontWeight: '800',
                      whiteSpace: 'nowrap',
                      cursor: 'pointer'
                    }}
                  >
                    {passenger.name.split(' ')[0]} · {passenger.pickup}
                  </button>
                );
              })}
            </div>
          )}

          {/* Real Passenger List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
            {passengersOnboard.length === 0 ? (
              <div style={{ background: 'var(--rm-surface-subtle, #F8FAFC)', borderRadius: 14, padding: '12px 14px', border: '1px solid var(--rm-border, #E2E8F0)', fontSize: '0.80rem', color: 'var(--rm-text-secondary, #64748B)', fontWeight: '700' }}>
                {isDriverRideCompleted
                  ? 'Trip completed with no onboard passenger bookings.'
                  : 'No passengers accepted yet for this ride. Accept requests from Ride Requests to confirm seats.'}
              </div>
            ) : passengersOnboard.map((passenger) => (
              <div
                key={passenger.id}
                onClick={() => passengersOnboard.length > 1 && setSelectedDriverBookingId(passenger.id)}
                style={{
                  background: driverTrackingView.focusedPassenger?.id === passenger.id && passengersOnboard.length > 1
                    ? 'var(--rm-surface-tint, #ECFDF5)'
                    : 'var(--rm-surface-subtle, #F8FAFC)',
                  borderRadius: 16,
                  padding: '10px 14px',
                  border: driverTrackingView.focusedPassenger?.id === passenger.id && passengersOnboard.length > 1
                    ? '1.5px solid #235347'
                    : '1px solid var(--rm-border, #E2E8F0)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: passengersOnboard.length > 1 ? 'pointer' : 'default'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <img
                    src={passenger.avatar}
                    alt={passenger.name}
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 14,
                      objectFit: 'cover',
                      border: '2px solid #2563EB',
                      flexShrink: 0
                    }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>
                      {passenger.name}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-secondary, #64748B)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {passenger.pickup} → {passenger.destination} • {passenger.seats} seat(s) • ₹{passenger.fare}
                    </div>
                  </div>
                </div>

                {/* Chat Tool */}
                <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      goToScreen(18);
                    }} // In-App Chat
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 12,
                      background: 'var(--rm-primary-light, #EFF6FF)',
                      border: '1px solid var(--rm-primary-border, #BFDBFE)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--rm-primary, #2563EB)',
                      cursor: 'pointer'
                    }}
                    aria-label="Chat passenger"
                  >
                    <MessageSquare size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {lifecycleError && (
            <div
              role="alert"
              style={{
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#B91C1C',
                borderRadius: 12,
                padding: '8px 12px',
                fontSize: '0.76rem',
                fontWeight: '700',
                marginBottom: 10
              }}
            >
              {lifecycleError}
            </div>
          )}

          {/* Live Trip Stage Controls for Captain (Hidden once Completed) */}
          {!isDriverRideCompleted && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 10 }}>
              {[
                {
                  label: 'Arriving',
                  status: REQUEST_STATUS.ARRIVING,
                  stage: 3,
                  enabled:
                    ['SCHEDULED', 'CONFIRMED', 'ACCEPTED'].includes(authoritativeDriverStatus) ||
                    passengersOnboard.some((p) => p.status === REQUEST_STATUS.ACCEPTED)
                },
                {
                  label: 'At Pickup',
                  status: REQUEST_STATUS.ARRIVED,
                  stage: 4,
                  enabled:
                    ['SCHEDULED', 'CONFIRMED', 'ACCEPTED', 'ARRIVING'].includes(authoritativeDriverStatus) ||
                    passengersOnboard.some((p) => [REQUEST_STATUS.ACCEPTED, REQUEST_STATUS.ARRIVING].includes(p.status))
                },
                {
                  label: isDriverRideStarted ? 'Ride Started' : 'Start Ride',
                  status: REQUEST_STATUS.IN_PROGRESS,
                  stage: 5,
                  enabled: authoritativeDriverStatus === REQUEST_STATUS.ARRIVED || Boolean(activeOtpTargetBooking)
                }
              ].map((stepBtn) => {
                const isCompletedOrCurrent = rideStage >= stepBtn.stage;
                const isDisabled = lifecycleBusy || !stepBtn.enabled || isDriverRideCompleted;
                return (
                  <button
                    key={stepBtn.status}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleAdvanceDriverStage(stepBtn.status, stepBtn.stage)}
                    style={{
                      height: 38,
                      borderRadius: 12,
                      border: rideStage === stepBtn.stage ? '1.5px solid #235347' : '1px solid var(--rm-border, #CBD5E1)',
                      background: isCompletedOrCurrent ? '#DAF1DE' : 'var(--rm-surface-subtle, #F8FAFC)',
                      color: isCompletedOrCurrent ? '#0B2B26' : (isDisabled ? '#94A3B8' : 'var(--rm-text-primary, #334155)'),
                      fontSize: '0.74rem',
                      fontWeight: '800',
                      cursor: isDisabled ? 'not-allowed' : 'pointer',
                      opacity: isDisabled && !isCompletedOrCurrent ? 0.65 : 1
                    }}
                  >
                    {lifecycleBusy && stepBtn.enabled ? 'Updating...' : stepBtn.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Live Trip Stage Controls for Captain (Hidden once Completed) */}
          {!isDriverRideCompleted && activeOtpTargetBooking && (
            <form
              onSubmit={handleCaptainVerifyOtp}
              style={{
                background: 'var(--rm-surface-tint, #ECFDF5)',
                border: '1.5px solid #235347',
                borderRadius: 16,
                padding: '12px 14px',
                marginBottom: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 8
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <KeyRound size={15} color="#235347" />
                  <span style={{ fontSize: '0.80rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F172A)' }}>
                    Verify Boarding OTP • {activeOtpTargetBooking.name}
                  </span>
                </div>
                <span style={{ fontSize: '0.68rem', fontWeight: '700', color: '#047857' }}>
                  4 Digits
                </span>
              </div>

              <div style={{ fontSize: '0.70rem', fontWeight: '600', color: 'var(--rm-text-secondary, #475569)' }}>
                Ask {activeOtpTargetBooking.name.split(' ')[0]} for their 4-digit OTP at pickup ({activeOtpTargetBooking.pickup}) to start this booking.
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  ref={captainOtpInputRef}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  autoComplete="one-time-code"
                  placeholder="0000"
                  aria-label="Enter 4-digit Passenger OTP"
                  value={captainOtpInput}
                  disabled={captainOtpBusy}
                  onChange={(e) => {
                    const digits = String(e.target.value || '').replace(/\D/g, '').slice(0, 4);
                    setCaptainOtpInput(digits);
                    otpVerifyIdemKeyRef.current = '';
                    if (captainOtpError) setCaptainOtpError('');
                  }}
                  style={{
                    width: 112,
                    height: 44,
                    borderRadius: 12,
                    border: '1.5px solid var(--rm-border, #CBD5E1)',
                    background: 'var(--rm-surface, #FFFFFF)',
                    color: 'var(--rm-text-primary, #0F172A)',
                    fontSize: '1.20rem',
                    fontWeight: '900',
                    fontFamily: 'monospace',
                    letterSpacing: '0.24em',
                    textAlign: 'center',
                    outline: 'none'
                  }}
                />
                <button
                  type="submit"
                  disabled={captainOtpBusy || !isValidFourDigitOtpInput(captainOtpInput)}
                  style={{
                    flex: 1,
                    height: 44,
                    borderRadius: 12,
                    border: 'none',
                    background:
                      captainOtpBusy || !isValidFourDigitOtpInput(captainOtpInput)
                        ? '#94A3B8'
                        : '#235347',
                    color: '#FFFFFF',
                    fontSize: '0.84rem',
                    fontWeight: '900',
                    cursor:
                      captainOtpBusy || !isValidFourDigitOtpInput(captainOtpInput)
                        ? 'not-allowed'
                        : 'pointer'
                  }}
                >
                  {captainOtpBusy
                    ? captainOtpWaking
                      ? 'Waking Server...'
                      : 'Verifying...'
                    : 'Verify & Start Ride'}
                </button>
              </div>

              {captainOtpError && (
                <div role="alert" style={{ fontSize: '0.72rem', fontWeight: '800', color: '#B91C1C' }}>
                  {captainOtpError}
                </div>
              )}
            </form>
          )}

          {captainOtpSuccess && !isDriverRideCompleted && (
            <div
              style={{
                background: '#ECFDF5',
                border: '1px solid #A7F3D0',
                color: '#047857',
                borderRadius: 12,
                padding: '7px 12px',
                fontSize: '0.74rem',
                fontWeight: '800',
                marginBottom: 10
              }}
            >
              {captainOtpSuccess}
            </div>
          )}

          {/* Post-Completion Captain Settlement View OR Active Trip Controls */}
          {(completedDriverRideId || isDriverRideCompleted) ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  borderRadius: 14,
                  padding: '10px 14px',
                  color: '#047857',
                  fontSize: '0.82rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                <CheckCircle2 size={18} />
                <span>Ride marked COMPLETED. Confirm payment receipt from your passenger(s) below.</span>
              </div>

              <CaptainPaymentConfirmationList
                captainUid={user?.uid}
                isApproved={true}
                driverRequests={driverRequests}
                rideIdFilter={completedDriverRideId || activeDriverRideId}
                showAlreadyPaid={true}
                compact={true}
              />

              <button
                type="button"
                className="rm-btn rm-btn-primary"
                onClick={() => {
                  setCompletedDriverRideId(null);
                  goToScreen(22);
                }}
                style={{ height: 46, borderRadius: 22, fontWeight: 800 }}
              >
                Back to Captain Dashboard
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* Navigate Button (Solid Blue) */}
              <button
                onClick={handleOpenNavigation}
                style={{
                  width: '100%',
                  height: 50,
                  borderRadius: 25,
                  background: '#2563EB',
                  color: '#FFFFFF',
                  border: 'none',
                  fontSize: '1rem',
                  fontWeight: '800',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  cursor: 'pointer',
                  boxShadow: '0 6px 18px rgba(37, 99, 235, 0.35)'
                }}
              >
                <Navigation size={18} />
                <span>Navigate</span>
              </button>

              {/* End Ride Button (Enabled strictly after Captain starts ride -> IN_PROGRESS) */}
              <button
                type="button"
                disabled={!isDriverRideStarted || isDriverRideCompleted || lifecycleBusy}
                onClick={() => {
                  if (isDriverRideStarted && !isDriverRideCompleted) setShowEndRideModal(true);
                }}
                style={{
                  width: '100%',
                  height: 48,
                  borderRadius: 24,
                  background: isDriverRideStarted && !isDriverRideCompleted ? '#DC2626' : '#CBD5E1',
                  color: isDriverRideStarted && !isDriverRideCompleted ? '#FFFFFF' : '#475569',
                  border: 'none',
                  fontSize: '0.96rem',
                  fontWeight: '800',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  cursor: isDriverRideStarted && !isDriverRideCompleted && !lifecycleBusy ? 'pointer' : 'not-allowed',
                  boxShadow: isDriverRideStarted && !isDriverRideCompleted ? '0 6px 18px rgba(220, 38, 38, 0.3)' : 'none'
                }}
              >
                <Flag size={18} />
                <span>{isDriverRideStarted ? 'End Ride' : 'Tap Start Ride First'}</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        /* ==================================================================== */
        /* CASE B: PASSENGER MODE LIVE TRACKING BOTTOM SHEET (FIGMA P-11)       */
        /* ==================================================================== */
        <div
          style={{
            background: 'var(--rm-surface, #FFFFFF)',
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            boxShadow: '0 -10px 30px rgba(0, 0, 0, 0.14)',
            padding: '14px 18px calc(18px + env(safe-area-inset-bottom, 0px)) 18px',
            zIndex: 30,
            borderTop: '1px solid var(--rm-border, #E2E8F0)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            maxHeight: '54%',
            overflowY: 'auto',
            flexShrink: 0,
            touchAction: 'pan-y'
          }}
        >
          {/* Drag Handle */}
          <div style={{ width: 36, height: 4, borderRadius: 2, background: 'var(--rm-border, #CBD5E1)', margin: '0 auto 4px auto' }} />

          {/* 6-Stage Live Status Stepper (Read-only backend state sync) */}
          <div
            style={{
              background: 'var(--rm-surface-subtle, #F5F7FB)',
              borderRadius: 14,
              padding: '8px 10px',
              border: '1px solid var(--rm-border, #E2E8F0)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: '0.70rem', fontWeight: '800', color: isCancelledByRemote ? '#EF4444' : 'var(--rm-primary, #235347)', textTransform: 'uppercase' }}>
                {isCancelledByRemote ? t('status.cancelled') : `${
                  rideStage === 1 ? t('status.findingCaptain') :
                    rideStage === 2 ? t('status.captainAssigned') :
                      rideStage === 3 ? t('status.captainArriving') :
                        rideStage === 4 ? t('status.reachedPickup') :
                          rideStage === 5 ? t('status.rideStarted') : t('status.rideCompleted')
                }`}
              </span>
              <span style={{ fontSize: '0.70rem', fontWeight: '800', color: isCancelledByRemote ? '#EF4444' : 'var(--rm-green-text, #235347)' }}>
                {isCancelledByRemote
                  ? t('status.cancelled')
                  : liveMetrics?.hasDistance
                    ? `${liveMetrics.etaLabel} • ${liveMetrics.distanceLabel}`
                    : rideStage < 4
                      ? `~${etaMins} ${t('booking.min')} (est.)`
                      : rideStage === 4
                        ? t('status.reachedPickup')
                        : rideStage === 5
                          ? t('status.rideStarted')
                          : t('status.rideCompleted')}
              </span>
            </div>

            {/* Stepper Dots & Line */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
              <div
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: 8,
                  right: 8,
                  height: 2,
                  background: 'var(--rm-border, #E2E8F0)',
                  zIndex: 1,
                  transform: 'translateY(-50%)'
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: 8,
                  width: `${Math.min(100, ((rideStage - 1) / 5) * 100)}%`,
                  height: 2,
                  background: 'var(--rm-primary, #2864F0)',
                  zIndex: 2,
                  transform: 'translateY(-50%)',
                  transition: 'width 0.3s ease'
                }}
              />

              {[
                { id: 1, label: 'Finding' },
                { id: 2, label: 'Assigned' },
                { id: 3, label: 'Arriving' },
                { id: 4, label: 'Pickup' },
                { id: 5, label: 'Started' },
                { id: 6, label: 'Done' }
              ].map(st => {
                const isDone = rideStage > st.id;
                const isActive = rideStage === st.id;
                return (
                  <div
                    key={st.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      zIndex: 3,
                      gap: 2
                    }}
                    title={`Stage ${st.id}: ${st.label}`}
                  >
                    <div
                      style={{
                        width: isActive ? 14 : 10,
                        height: isActive ? 14 : 10,
                        borderRadius: '50%',
                        background: isDone ? 'var(--rm-primary, #2864F0)' : isActive ? '#35D6B0' : 'var(--rm-border, #CBD5E1)',
                        border: isActive ? '3px solid #D1FAE5' : 'none',
                        boxShadow: isActive ? '0 0 0 2px #35D6B0' : 'none',
                        transition: 'all 0.2s ease'
                      }}
                    />
                    <span
                      style={{
                        fontSize: '0.55rem',
                        fontWeight: isActive ? '800' : '600',
                        color: isActive ? 'var(--rm-text-primary, #101B35)' : 'var(--rm-text-secondary, #64748B)'
                      }}
                    >
                      {st.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Contextual Status Heading & Confirmed Pickup Point Review */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: isCancelledByRemote ? '#EF4444' : '#35D6B0', flexShrink: 0 }} className="rm-pulse-anim" />
                <span style={{ fontSize: '0.94rem', fontWeight: '900', color: 'var(--rm-text-primary, #101B35)' }}>
                  {isCancelledByRemote ? (liveStatusLabel || 'Ride Cancelled') : (
                    <>
                      {rideStage === 1 && 'Finding Ride Match...'}
                      {(rideStage === 2 || rideStage === 3) &&
                        (liveMetrics?.isNearbyPickup ? 'Captain is nearby' : 'Captain is on the way')}
                      {rideStage === 4 && 'Your Captain has arrived'}
                      {rideStage === 5 && `Ride Started • En route to ${trackingToLocation || 'Destination'}`}
                      {rideStage === 6 && 'Ride Completed'}
                    </>
                  )}
                </span>
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-secondary, #64748B)', fontWeight: '600', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Pickup: {trackingPickupLabel} → {trackingToLocation || 'Destination'}
              </div>
            </div>

            {activeRide?.id && (
              <div
                style={{
                  background: 'var(--rm-primary-light, #EFF6FF)',
                  border: '1px solid var(--rm-primary-border, #BFDBFE)',
                  borderRadius: 10,
                  padding: '4px 8px',
                  fontSize: '0.68rem',
                  fontWeight: '800',
                  color: 'var(--rm-primary, #2864F0)',
                  flexShrink: 0
                }}
              >
                {String(activeRide.id).slice(-6).toUpperCase()}
              </div>
            )}
          </div>

          {/* Stage D1: Passenger Live Tracking Telemetry Bar */}
          {!isCancelledByRemote && !isAuthoritativelyCompleted && (
            <div
              style={{
                background:
                  passengerTracking.freshness?.state === TRACKING_FRESHNESS.LIVE
                    ? 'var(--rm-surface-tint, #ECFDF5)'
                    : 'var(--rm-surface-subtle, #F8FAFC)',
                border: '1px solid var(--rm-border, #CBD5E1)',
                borderRadius: 12,
                padding: '7px 10px',
                display: 'flex',
                flexDirection: 'column',
                gap: 3
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Radio
                    size={13}
                    color={
                      passengerTracking.freshness?.state === TRACKING_FRESHNESS.LIVE
                        ? '#10B981'
                        : passengerTracking.freshness?.state === TRACKING_FRESHNESS.DELAYED
                          ? '#D97706'
                          : '#64748B'
                    }
                  />
                  <span>
                    {rideStage < 2
                      ? 'Waiting for Captain confirmation'
                      : (passengerTracking.freshness?.label || 'Waiting for Captain GPS')}
                  </span>
                </span>
                <span style={{ fontSize: '0.66rem', fontWeight: '700', color: 'var(--rm-text-secondary, #64748B)', flexShrink: 0 }}>
                  Updated: {formatLastUpdated(passengerTracking.freshness?.lastCapturedAtMs)}
                </span>
              </div>
              {rideStage >= 2 && (
                <div style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--rm-green-text, #235347)' }}>
                  {liveMetrics?.hasDistance
                    ? liveMetrics.targetKind === 'destination'
                      ? `To drop: ${liveMetrics.etaSummaryText}${liveMetrics.isApproximateStraightLine ? ' (Approx.)' : ''}`
                      : `${liveMetrics.etaSummaryText}${liveMetrics.isApproximateStraightLine ? ' (Approx.)' : ''}`
                    : 'ETA unavailable (waiting for live Captain location)'}
                </div>
              )}
              {(passengerTracking.freshness?.state === TRACKING_FRESHNESS.STALE ||
                passengerTracking.freshness?.state === TRACKING_FRESHNESS.DELAYED) && (
                <div style={{ fontSize: '0.65rem', color: '#B45309', fontWeight: '600' }}>
                  Live sharing pauses if Captain&apos;s app is minimized or device GPS/network drops.
                </div>
              )}
              {passengerTracking.listenerError && (
                <div style={{ fontSize: '0.65rem', color: '#B91C1C', fontWeight: '700' }}>
                  {passengerTracking.listenerError}
                </div>
              )}
            </div>
          )}

          {/* Stage D1 Hosted Dynamic 4-Digit Boarding OTP Card (Passenger only; hidden once started/completed/cancelled) */}
          {isPassengerOtpEligible && (
            <div
              style={{
                background: 'var(--rm-surface-tint, #ECFDF5)',
                border: '1.5px solid #235347',
                borderRadius: 16,
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <KeyRound size={15} color="#235347" />
                  <span style={{ fontSize: '0.78rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F172A)' }}>
                    Ride Start OTP
                  </span>
                </div>

                {passengerOtpState.otp ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }} aria-label={`Ride Start OTP ${passengerOtpState.otp}`}>
                    {String(passengerOtpState.otp)
                      .padStart(4, '0')
                      .slice(0, 4)
                      .split('')
                      .map((digit, idx) => (
                        <span
                          key={`otp_digit_${idx}`}
                          style={{
                            width: 28,
                            height: 32,
                            borderRadius: 8,
                            background: '#235347',
                            color: '#FFFFFF',
                            fontFamily: 'monospace',
                            fontSize: '1.05rem',
                            fontWeight: '900',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                        >
                          {digit}
                        </span>
                      ))}
                  </div>
                ) : (
                  <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#235347' }}>
                    {passengerOtpState.loading
                      ? passengerOtpState.wakingService
                        ? 'Waking service...'
                        : 'Connecting...'
                      : 'Unavailable'}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: '0.67rem', fontWeight: '700', color: 'var(--rm-text-secondary, #475569)' }}>
                  Share this 4-digit OTP with your Captain only when ready to board.
                </span>
                <button
                  type="button"
                  disabled={passengerOtpState.loading}
                  onClick={() => loadPassengerOtp(Boolean(passengerOtpState.otp))}
                  style={{
                    border: '1px solid var(--rm-border, #CBD5E1)',
                    background: 'var(--rm-surface, #FFFFFF)',
                    color: 'var(--rm-text-primary, #0F172A)',
                    borderRadius: 8,
                    padding: '4px 8px',
                    fontSize: '0.66rem',
                    fontWeight: '800',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    cursor: passengerOtpState.loading ? 'not-allowed' : 'pointer',
                    flexShrink: 0
                  }}
                >
                  <RefreshCw size={11} />
                  <span>{passengerOtpState.otp ? 'New OTP' : 'Retry'}</span>
                </button>
              </div>

              {passengerOtpState.error && (
                <div role="alert" style={{ fontSize: '0.67rem', fontWeight: '800', color: '#B91C1C' }}>
                  {passengerOtpState.error}
                </div>
              )}
            </div>
          )}

          {/* Assigned Captain / Booking Details Card (no invented fake captain) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--rm-surface-subtle, #F5F7FB)',
              borderRadius: 16,
              padding: '10px 12px',
              border: '1px solid var(--rm-border, #E2E8F0)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              {driver.avatar ? (
                <img
                  src={driver.avatar}
                  alt={driver.driverName || 'Captain'}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    objectFit: 'cover',
                    border: '2px solid var(--rm-primary, #2864F0)'
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: 'var(--rm-primary-light, #EFF6FF)',
                    color: 'var(--rm-primary, #2864F0)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: '900',
                    fontSize: '1rem',
                    flexShrink: 0
                  }}
                >
                  {(driver.driverName || driver.vehicle || 'RM').slice(0, 2).toUpperCase()}
                </div>
              )}

              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: '0.92rem', fontWeight: '800', color: 'var(--rm-text-primary, #101B35)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {driver.driverName || 'Waiting for Captain confirmation'}
                  </span>
                  {hasRealDriverAssigned && <ShieldCheck size={15} color="#35D6B0" style={{ flexShrink: 0 }} />}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 1 }}>
                  {driver.rating && (
                    <>
                      <Star size={11} fill="#F59E0B" color="#F59E0B" />
                      <span style={{ fontSize: '0.74rem', fontWeight: '800', color: '#D97706' }}>
                        {driver.rating}
                      </span>
                      <span style={{ color: 'var(--rm-text-muted, #94A3B8)', fontSize: '0.70rem' }}>•</span>
                    </>
                  )}
                  <span style={{ fontSize: '0.74rem', color: 'var(--rm-text-secondary, #64748B)', fontWeight: '600' }}>
                    {driver.vehicle || 'RideMesh Vehicle'} {distanceKm ? `• ${distanceKm} km` : ''}
                  </span>
                </div>
              </div>
            </div>

            {/* Vehicle Plate & Fare */}
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              {driver.plate && (
                <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-primary, #101B35)', fontWeight: '800', background: 'var(--rm-surface, #FFFFFF)', padding: '2px 6px', borderRadius: 6, border: '1px solid var(--rm-border, #CBD5E1)', fontFamily: 'monospace' }}>
                  {driver.plate}
                </div>
              )}
              {Number(driver.cost) > 0 && (
                <div style={{ fontSize: '0.80rem', color: 'var(--rm-green-text, #059669)', fontWeight: '800', marginTop: 3 }}>
                  ₹{driver.cost}
                </div>
              )}
            </div>
          </div>

          {/* 4 Clean Action Buttons: Call | Chat | SOS | Cancel */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            <a
              href={driver.phone ? `tel:${driver.phone}` : '#call'}
              onClick={(e) => {
                if (!driver.phone) {
                  e.preventDefault();
                  alert('Captain phone contact becomes available once your captain accepts the booking.');
                }
              }}
              style={{
                height: 42,
                borderRadius: 14,
                background: 'var(--rm-primary-light, #EFF6FF)',
                border: '1px solid var(--rm-primary-border, #BFDBFE)',
                color: 'var(--rm-primary, #2563EB)',
                fontSize: '0.76rem',
                fontWeight: '800',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textDecoration: 'none',
                gap: 2
              }}
              aria-label="Call Captain"
            >
              <Phone size={15} />
              <span>Call</span>
            </a>

            <button
              onClick={() => goToScreen(18)}
              style={{
                height: 42,
                borderRadius: 14,
                background: 'var(--rm-surface, #FFFFFF)',
                border: '1.5px solid var(--rm-border, #CBD5E1)',
                color: 'var(--rm-text-primary, #0F172A)',
                fontSize: '0.76rem',
                fontWeight: '800',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                gap: 2
              }}
              aria-label="Chat Captain"
            >
              <MessageSquare size={15} color="#2563EB" />
              <span>Chat</span>
            </button>

            <button
              onClick={() => goToScreen(17)}
              style={{
                height: 42,
                borderRadius: 14,
                background: 'var(--rm-danger-bg, #FEF2F2)',
                border: '1px solid var(--rm-danger-border, #FECACA)',
                color: '#EF4444',
                fontSize: '0.76rem',
                fontWeight: '800',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                gap: 2
              }}
              aria-label="Emergency SOS"
            >
              <ShieldAlert size={15} />
              <span>SOS</span>
            </button>

            <button
              onClick={() => setShowCancelModal(true)}
              style={{
                height: 42,
                borderRadius: 14,
                background: 'var(--rm-surface, #FFFFFF)',
                border: '1.5px solid var(--rm-danger-border, #FCA5A5)',
                color: '#EF4444',
                fontSize: '0.76rem',
                fontWeight: '800',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                gap: 2
              }}
              aria-label="Cancel Ride"
            >
              <X size={15} />
              <span>Cancel</span>
            </button>
          </div>

          {/* Complete Trip Action / Back Home if Cancelled */}
          <div style={{ display: 'flex', gap: 8 }}>
            {isCancelledByRemote ? (
              <button
                onClick={handleConfirmCancel}
                className="rm-btn rm-btn-primary"
                style={{ flex: 1, height: 40, borderRadius: 12, fontSize: '0.80rem', fontWeight: '800' }}
              >
                <span>Return to Passenger Home</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!isAuthoritativelyCompleted}
                onClick={() => {
                  if (isAuthoritativelyCompleted) setShowEndRideModal(true);
                }}
                style={{
                  flex: 1,
                  height: 38,
                  borderRadius: 12,
                  background: isAuthoritativelyCompleted ? '#ECFDF5' : 'var(--rm-surface-subtle, #F1F5F9)',
                  border: isAuthoritativelyCompleted ? '1px solid #A7F3D0' : '1px solid var(--rm-border, #CBD5E1)',
                  color: isAuthoritativelyCompleted ? '#059669' : 'var(--rm-text-muted, #64748B)',
                  fontSize: '0.76rem',
                  fontWeight: '800',
                  cursor: isAuthoritativelyCompleted ? 'pointer' : 'not-allowed',
                  opacity: isAuthoritativelyCompleted ? 1 : 0.78,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5
                }}
              >
                <CheckCircle2 size={15} />
                <span>
                  {isAuthoritativelyCompleted
                    ? 'Settle Payment & Complete'
                    : isAuthoritativelyStarted
                      ? 'Ride Started • Captain Ends Trip'
                      : 'Waiting for Captain to Start Ride'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Dialog: Cancel Ride */}
      {showCancelModal && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            zIndex: 100
          }}
          onClick={() => setShowCancelModal(false)}
        >
          <div
            style={{
              width: '100%',
              background: '#FFFFFF',
              borderRadius: 24,
              padding: '24px 20px',
              textAlign: 'center',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                background: '#FEE2E2',
                color: '#DC2626',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px auto'
              }}
            >
              <AlertTriangle size={26} />
            </div>

            <h3 style={{ fontSize: '1.2rem', fontWeight: '800', color: '#0F172A', marginBottom: 6 }}>
              Cancel Ride?
            </h3>
            <p style={{ fontSize: '0.84rem', color: '#64748B', lineHeight: 1.45, marginBottom: 20 }}>
              Are you sure you want to cancel your ride with {driver.driverName || 'Rahul Sharma'}? Full refund will be credited to your payment source.
            </p>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="rm-btn rm-btn-secondary"
                onClick={() => setShowCancelModal(false)}
                style={{ flex: 1, height: 46, fontSize: '0.9rem', fontWeight: '700' }}
              >
                Keep Ride
              </button>
              <button
                className="rm-btn rm-btn-danger"
                onClick={handleConfirmCancel}
                style={{ flex: 1.2, height: 46, fontSize: '0.9rem', fontWeight: '800' }}
              >
                Yes, Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog: End Ride */}
      {showEndRideModal && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            zIndex: 100
          }}
          onClick={() => setShowEndRideModal(false)}
        >
          <div
            style={{
              width: '100%',
              background: '#FFFFFF',
              borderRadius: 24,
              padding: '24px 20px',
              textAlign: 'center',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                background: '#DCFCE7',
                color: '#16A34A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px auto'
              }}
            >
              <CheckCircle2 size={28} />
            </div>

            <h3 style={{ fontSize: '1.25rem', fontWeight: '800', color: '#0F172A', marginBottom: 6 }}>
              Complete this trip?
            </h3>
            <p style={{ fontSize: '0.84rem', color: '#64748B', lineHeight: 1.45, marginBottom: 20 }}>
              {isDriver
                ? 'End ride for all passengers and proceed to confirm Cash or Direct UPI payment receipt.'
                : 'Proceed to settle your ride fare via Cash or Direct UPI and view your completion receipt.'}
            </p>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="rm-btn rm-btn-secondary"
                onClick={() => setShowEndRideModal(false)}
                style={{ flex: 1, height: 46, fontSize: '0.9rem', fontWeight: '700' }}
              >
                Cancel
              </button>
              <button
                className="rm-btn rm-btn-primary"
                onClick={handleConfirmEndRide}
                style={{ flex: 1.4, height: 46, fontSize: '0.92rem', fontWeight: '800' }}
              >
                End Ride
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
