// ==============================================================================
// SCREEN 8: PASSENGER HOME & UBER-INSPIRED JOURNEY ORCHESTRATOR
//
// Journey:
// 1. 'home'       -> Clean minimal Uber Home (Map + "Where do you want to go?" + Shortcuts + Recents)
// 2. 'search'     -> Dedicated Location Search (Pickup + Drop, Swap, Clear, Saved, Recents)
// 3. 'plan'       -> Trip Planning (Route preview, Distance/Duration, Ride Now/Schedule, Stop, SmartShare)
// 4. 'vehicles'   -> Vehicle Selection (Bike, Auto, Cab Go, Cab XL + Skeleton loader + Find Best Ride)
// 5. 'matches'    -> Best Ride Matching (Algorithmic ranking, Best Match, Compare, Empty State)
// 6. 'smartshare' -> Dedicated RideMesh SmartShare Carpool Experience
// 7. 'pickup'     -> Dynamic Pickup Point Optimisation (Map + Walk/Detour trade-offs)
// 8. 'confirm'    -> Explicit Ride Confirmation (Double-tap protected -> Active Ride Screen 15)
// ==============================================================================

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { AndroidBottomNav } from '../common/AndroidBottomNav';
import { GoogleMapView } from '../common/GoogleMapView';
import { RideMeshLogo } from '../common/RideMeshLogo';
import { PassengerHomeDashboard } from '../passenger/PassengerHomeDashboard';
import { LocationSearchPanel } from '../passenger/LocationSearchPanel';
import { TripPlanningSheet } from '../passenger/TripPlanningSheet';
import { VehicleSelectionSheet } from '../passenger/VehicleSelectionSheet';
import {
  BestMatchResultsPanel,
  SmartSharePanel,
  PickupOptimizationPanel,
  RideConfirmationPanel
} from '../passenger/MatchingAndSmartShareView';
import { rideService } from '../../services/rideService';
import { normalizeVehicleCategory, formatLocalTime12h } from '../../services/matchingEngine';
import { calculateRouteSummary, resolveCoordinates } from '../../services/geoUtils';
import { startVoiceRecognition, speakText, stopSpeaking } from '../../services/voiceService';
import {
  Bell,
  MapPin,
  ChevronDown,
  LocateFixed,
  Globe,
  Mic,
  MicOff,
  Users,
  X
} from 'lucide-react';

export const Screen8_HomePassenger = () => {
  const { t } = useTranslation();
  const {
    user,
    language,
    setIsLanguagePickerOpen,
    easyMode,
    toggleEasyMode,
    ttsEnabled,
    toggleTtsEnabled,
    theme,
    toggleTheme,
    rideHistory,
    searchParams,
    setSearchParams,
    setIsLocationPickerOpen,
    setIsNotificationOpen,
    goToScreen,
    deviceLocation,
    requestDeviceLocation,
    recentPlaces,
    addRecentPlace,
    savedPlaces,
    saveNamedPlace,
    performRideSearch,
    matchedRides,
    liveAvailableRides,
    isSearching,
    searchError,
    selectedPickup,
    setSelectedPickup,
    pickupOptions,
    selectedVehicleCategory,
    setSelectedVehicleCategory,
    setSelectedDriver,
    confirmRideBooking
  } = useRideMesh();

  // Primary Passenger Flow Step
  const [homeStep, setHomeStep] = useState('home'); // 'home' | 'search' | 'plan' | 'vehicles' | 'matches' | 'smartshare' | 'pickup' | 'confirm'
  const [searchInitialFocus, setSearchInitialFocus] = useState('to');
  const [searchReturnStep, setSearchReturnStep] = useState('home');

  // Location & Trip Parameters
  const [fromLocation, setFromLocationState] = useState(searchParams?.from || 'Galgotias University');
  const [toLocation, setToLocationState] = useState(searchParams?.to || '');
  const [stopLocation, setStopLocation] = useState('');
  const [rideTimingMode, setRideTimingMode] = useState('now'); // 'now' | 'schedule'
  const [scheduledDate, setScheduledDate] = useState('Today');
  const [scheduledTime, setScheduledTime] = useState('08:30 AM');
  const [passengerCount, setPassengerCount] = useState(searchParams?.passengers || 1);

  // Vehicle & Payment Selection
  const [activeCategory, setActiveCategory] = useState(selectedVehicleCategory || 'cab');
  const [paymentMethod, setPaymentMethod] = useState('Direct UPI');
  const [isCalculatingFares, setIsCalculatingFares] = useState(false);
  const [fareError, setFareError] = useState('');

  // Selected Ride & Idempotent Confirmation Lock
  const [chosenRide, setChosenRide] = useState(null);
  const [isConfirmingBooking, setIsConfirmingBooking] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const confirmLockRef = useRef(false);
  const fareTimerRef = useRef(null);
  const voiceSessionRef = useRef(null);

  // Voice Input & Speech Assistance State (Stage 4)
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [voiceTargetField, setVoiceTargetField] = useState('to');
  const [voiceState, setVoiceState] = useState('idle'); // 'idle' | 'listening' | 'error'
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceStatusMsg, setVoiceStatusMsg] = useState('');
  const [voiceBannerFeedback, setVoiceBannerFeedback] = useState('');

  // Ride For Myself vs Someone Else State (Screen 7 flow integration)
  const [isRideForModalOpen, setIsRideForModalOpen] = useState(false);
  const [rideFor, setRideFor] = useState(searchParams?.rideFor || 'myself');
  const [travellerName, setTravellerName] = useState(searchParams?.travellerName || '');
  const [travellerPhone, setTravellerPhone] = useState(searchParams?.travellerPhone || '');
  const [rideForError, setRideForError] = useState('');

  // Sync pickup when external LocationPickerModal updates searchParams.from
  useEffect(() => {
    if (searchParams?.from && searchParams.from !== fromLocation) {
      setFromLocationState(searchParams.from);
    }
  }, [searchParams?.from]);

  useEffect(() => {
    return () => {
      if (fareTimerRef.current) clearTimeout(fareTimerRef.current);
      if (voiceSessionRef.current?.stop) voiceSessionRef.current.stop();
      stopSpeaking();
    };
  }, []);

  const setFromLocation = useCallback((val, coords = null) => {
    setFromLocationState(val);
    const resolvedCoords = coords && typeof coords.lat === 'number' ? coords : null;
    setSearchParams(prev => ({
      ...prev,
      from: val,
      fromCoords: resolvedCoords
    }));
    if (String(val || '').trim()) {
      const cleanVal = String(val).trim();
      setSelectedPickup({
        name: cleanVal,
        passengerWalk: '0 m',
        driverDetour: '0 km',
        timeSaved: '0 min',
        matchScore: 95,
        coords: resolvedCoords || resolveCoordinates(cleanVal)
      });
    }
  }, [setSearchParams, setSelectedPickup]);

  const setToLocation = useCallback((val, coords = null) => {
    setToLocationState(val);
    setSearchParams(prev => ({
      ...prev,
      to: val,
      toCoords: coords && typeof coords.lat === 'number' ? coords : null
    }));
  }, [setSearchParams]);

  // Synchronous route metrics
  const routeMetrics = useMemo(() => {
    return calculateRouteSummary(
      fromLocation,
      toLocation,
      searchParams?.fromCoords,
      searchParams?.toCoords
    );
  }, [fromLocation, toLocation, searchParams?.fromCoords, searchParams?.toCoords]);

  // Dynamic distance & time category estimates using real Firestore ride counts
  const categoryEstimates = useMemo(() => {
    if (!routeMetrics.isValid) return [];
    const pool = (matchedRides && matchedRides.length > 0) ? matchedRides : liveAvailableRides;
    return rideService.getVehicleCategoryEstimates(
      fromLocation,
      toLocation,
      pool,
      searchParams?.fromCoords,
      searchParams?.toCoords
    );
  }, [routeMetrics.isValid, fromLocation, toLocation, matchedRides, liveAvailableRides, searchParams?.fromCoords, searchParams?.toCoords]);

  const selectedCategoryObj = useMemo(() => {
    return categoryEstimates.find(c => c.id === activeCategory) || categoryEstimates[0] || null;
  }, [categoryEstimates, activeCategory]);

  // Filtered matches for the chosen vehicle category
  const categoryMatches = useMemo(() => {
    if (!matchedRides || matchedRides.length === 0) return [];
    const target = normalizeVehicleCategory(activeCategory);
    return matchedRides.filter((r) => normalizeVehicleCategory(r) === target);
  }, [matchedRides, activeCategory]);

  // Shared carpool matches for SmartShare screen
  const smartShareRides = useMemo(() => {
    return (matchedRides || []).filter((r) => (r.availableSeats ?? r.seatsLeft ?? 1) >= passengerCount);
  }, [matchedRides, passengerCount]);

  const handleUseCurrentGps = useCallback(() => {
    requestDeviceLocation();
    const lat = deviceLocation?.latitude || 28.4744;
    const lng = deviceLocation?.longitude || 77.5040;
    const coords = { lat, lng };
    const label = `Current Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    setFromLocation(label, coords);
    return { label, coords };
  }, [deviceLocation, requestDeviceLocation, setFromLocation]);

  const handleSwapLocations = useCallback(() => {
    const prevFrom = fromLocation;
    const prevTo = toLocation;
    setFromLocationState(prevTo);
    setToLocationState(prevFrom);
    setSearchParams(prev => ({
      ...prev,
      from: prevTo,
      to: prevFrom,
      fromCoords: prev.toCoords,
      toCoords: prev.fromCoords
    }));
  }, [fromLocation, toLocation, setSearchParams]);

  // Open Location Search
  const openLocationSearch = useCallback((focus = 'to', returnStep = 'home') => {
    setSearchInitialFocus(focus);
    setSearchReturnStep(returnStep);
    setHomeStep('search');
  }, []);

  // STAGE 1 FIX: Single synchronous route validation & direct navigation to Vehicle Selection
  const handleConfirmRouteToPlan = useCallback((fromVal, toVal, toCoords = undefined, fromCoords = undefined) => {
    const cleanFrom = (fromVal || '').trim();
    const cleanTo = (toVal || '').trim();
    if (!cleanFrom || !cleanTo || cleanFrom.toLowerCase() === cleanTo.toLowerCase()) {
      setSearchInitialFocus(!cleanFrom ? 'from' : 'to');
      setSearchReturnStep('home');
      setHomeStep('search');
      return;
    }

    const nextFromCoords = fromCoords !== undefined ? fromCoords : (searchParams?.fromCoords || null);
    const nextToCoords = toCoords !== undefined ? toCoords : (searchParams?.toCoords || null);
    const syncSummary = calculateRouteSummary(cleanFrom, cleanTo, nextFromCoords, nextToCoords);

    setFromLocationState(cleanFrom);
    setToLocationState(cleanTo);
    setSelectedPickup({
      name: cleanFrom,
      passengerWalk: '0 m',
      driverDetour: '0 km',
      timeSaved: '0 min',
      matchScore: 95,
      coords: nextFromCoords || resolveCoordinates(cleanFrom)
    });
    addRecentPlace({ name: cleanTo, ...(nextToCoords || {}) });
    setSearchParams(prev => ({
      ...prev,
      from: cleanFrom,
      to: cleanTo,
      fromCoords: nextFromCoords,
      toCoords: nextToCoords
    }));

    if (!syncSummary.isValid) {
      setFareError('Could not resolve route for these locations. Please edit and retry.');
      setIsCalculatingFares(false);
      setHomeStep('vehicles');
      return;
    }

    // Open Vehicle Selection immediately with skeleton loader while fares calculate
    setFareError('');
    setIsCalculatingFares(true);
    setHomeStep('vehicles');

    if (fareTimerRef.current) clearTimeout(fareTimerRef.current);
    fareTimerRef.current = setTimeout(() => {
      setIsCalculatingFares(false);
    }, 220);
  }, [searchParams?.fromCoords, searchParams?.toCoords, setSearchParams, addRecentPlace]);

  // Explicit transition to Vehicle Selection with skeleton fare calculation (Never shows ₹0)
  const handleContinueToVehicles = useCallback(() => {
    const syncSummary = calculateRouteSummary(
      fromLocation,
      toLocation,
      searchParams?.fromCoords,
      searchParams?.toCoords
    );
    if (!syncSummary.isValid) {
      setFareError('Please select a valid pickup and destination first.');
      setHomeStep('vehicles');
      return;
    }
    setFareError('');
    setIsCalculatingFares(true);
    setHomeStep('vehicles');

    if (fareTimerRef.current) clearTimeout(fareTimerRef.current);
    fareTimerRef.current = setTimeout(() => {
      setIsCalculatingFares(false);
    }, 220);
  }, [fromLocation, toLocation, searchParams?.fromCoords, searchParams?.toCoords]);

  // Run RideMesh AI Matching Engine for selected vehicle category (Section 8)
  const handleFindBestRide = useCallback(async () => {
    const liveTimeLabel = rideTimingMode === 'now' ? formatLocalTime12h() : scheduledTime;
    const searchQuery = {
      from: fromLocation,
      to: toLocation,
      fromCoords: routeMetrics.fromCoords,
      toCoords: routeMetrics.toCoords,
      date: rideTimingMode === 'now' ? 'Today' : scheduledDate,
      timingMode: rideTimingMode,
      time: liveTimeLabel,
      ...(rideTimingMode === 'now' ? { searchTimestampMs: Date.now() } : {}),
      passengers: passengerCount,
      preference: 'best',
      vehicleCategory: 'all'
    };
    setSearchParams(prev => ({
      ...prev,
      ...searchQuery,
      vehicleCategory: activeCategory
    }));
    setHomeStep('matches');
    await performRideSearch(searchQuery);
  }, [performRideSearch, setSearchParams, activeCategory, fromLocation, toLocation, routeMetrics, scheduledDate, rideTimingMode, scheduledTime, passengerCount]);

  // Open Dedicated SmartShare Experience (Section 9)
  const handleOpenSmartShare = useCallback(async () => {
    const liveTimeLabel = rideTimingMode === 'now' ? formatLocalTime12h() : scheduledTime;
    setHomeStep('smartshare');
    await performRideSearch({
      from: fromLocation,
      to: toLocation,
      fromCoords: routeMetrics.fromCoords,
      toCoords: routeMetrics.toCoords,
      date: rideTimingMode === 'now' ? 'Today' : scheduledDate,
      timingMode: rideTimingMode,
      time: liveTimeLabel,
      ...(rideTimingMode === 'now' ? { searchTimestampMs: Date.now() } : {}),
      passengers: passengerCount,
      preference: 'best',
      vehicleCategory: 'all'
    });
  }, [performRideSearch, fromLocation, toLocation, routeMetrics, scheduledDate, rideTimingMode, scheduledTime, passengerCount]);

  // Select a ride from Matches or SmartShare -> Confirmation
  const handleSelectRideCandidate = useCallback((ride) => {
    setChosenRide(ride);
    setSelectedDriver(ride);
    setHomeStep('confirm');
  }, [setSelectedDriver]);

  // Select alternative pickup option in Pickup Optimization
  const handleSelectPickupOption = useCallback((option) => {
    const walkMeters = option.walkMeters || parseInt(String(option.walk || '350').replace(/[^\d]/g, ''), 10) || 350;
    setSelectedPickup({
      name: option.name,
      passengerWalk: option.walk || `${walkMeters} m`,
      driverDetour: option.detour || `${option.detourKm || 0.2} km`,
      timeSaved: option.timeSaved || `${option.driverTimeSavedMin || 5} min`,
      matchScore: option.utilityScore || (option.recommended ? 96 : 88),
      coords: option.coords
    });
  }, [setSelectedPickup]);

  // Explicit Confirm Booking (Requires real selected Firestore ride; double-click guarded)
  const handleConfirmBooking = useCallback(async () => {
    if (confirmLockRef.current || isConfirmingBooking) return;
    if (!chosenRide || !chosenRide.id || !chosenRide.driverId) {
      setBookingError('No available Captain ride selected. Please choose a matched ride first.');
      return;
    }

    confirmLockRef.current = true;
    setIsConfirmingBooking(true);
    setBookingError('');

    try {
      const targetRide = chosenRide;

      const res = await confirmRideBooking({
        ...targetRide,
        captainFrom: targetRide.from,
        captainTo: targetRide.to,
        passengerFrom: fromLocation,
        passengerTo: toLocation,
        from: fromLocation,
        to: toLocation,
        fromCoords: routeMetrics.fromCoords,
        toCoords: routeMetrics.toCoords,
        pickupPointName: selectedPickup?.name || fromLocation,
        pickupCoords: selectedPickup?.coords || routeMetrics.fromCoords,
        distanceKm: routeMetrics.distanceKm,
        durationMin: selectedCategoryObj?.durationMins || routeMetrics.durationMin,
        seatsRequested: activeCategory === 'bike' ? 1 : passengerCount,
        paymentMethod,
        rideFor,
        ...(rideFor === 'someone_else'
          ? { travellerName: travellerName.trim(), travellerPhone: travellerPhone.trim() }
          : {})
      });

      if (!res?.success) {
        setBookingError(res?.error || 'Could not confirm booking. Please try again.');
        return;
      }

      setHomeStep('home');
      goToScreen(15); // Active Riding Experience (Screen 15)
    } finally {
      confirmLockRef.current = false;
      setIsConfirmingBooking(false);
    }
  }, [
    isConfirmingBooking,
    chosenRide,
    activeCategory,
    selectedCategoryObj,
    fromLocation,
    toLocation,
    routeMetrics,
    paymentMethod,
    confirmRideBooking,
    goToScreen
  ]);

  const cyclePaymentMethod = useCallback(() => {
    setPaymentMethod(prev => (prev === 'Direct UPI' ? 'Cash' : 'Direct UPI'));
  }, []);

  // Voice Search Trigger (Stage 4 - localized SpeechRecognition with safe fallbacks)
  const handleStartVoiceSearch = useCallback((targetField = 'to') => {
    if (voiceSessionRef.current?.stop) voiceSessionRef.current.stop();
    setVoiceTargetField(targetField);
    setVoiceTranscript('');
    setVoiceStatusMsg(t('voice.listening'));
    setVoiceState('listening');
    setIsVoiceModalOpen(true);

    voiceSessionRef.current = startVoiceRecognition({
      langCode: language,
      onResult: ({ rawTranscript, extractedQuery }) => {
        const cleanQuery = extractedQuery || rawTranscript;
        setVoiceTranscript(rawTranscript);
        setVoiceStatusMsg('');
        setVoiceState('idle');
        setIsVoiceModalOpen(false);
        if (targetField === 'from') {
          setFromLocation(cleanQuery);
        } else {
          setToLocation(cleanQuery);
        }
        // Always open LocationSearchPanel so user confirms real geocoded results (never auto-books)
        setSearchInitialFocus(targetField);
        setSearchReturnStep('home');
        setHomeStep('search');
      },
      onError: ({ message }) => {
        setVoiceState('error');
        setVoiceStatusMsg(message || t('voice.noSpeech'));
        setVoiceBannerFeedback(message || t('voice.noSpeech'));
      }
    });
  }, [language, t, setFromLocation, setToLocation]);

  const handleCloseVoiceModal = useCallback(() => {
    if (voiceSessionRef.current?.stop) voiceSessionRef.current.stop();
    setIsVoiceModalOpen(false);
    setVoiceState('idle');
  }, []);

  // Speak Home instructions in selected language (uses real Web Speech / device TTS)
  const handleSpeakHomeInstructions = useCallback(() => {
    if (!ttsEnabled) {
      setVoiceBannerFeedback(t('voice.ttsDisabled'));
      return;
    }
    speakText(t('voice.homeInstructions'), {
      langCode: language,
      enabled: ttsEnabled,
      onUnsupported: (msg) => setVoiceBannerFeedback(msg || t('voice.ttsUnsupported'))
    });
  }, [ttsEnabled, language, t]);

  // Speak actual calculated vehicle fare estimate (never hardcoded)
  const handleSpeakSelectedFare = useCallback(() => {
    if (!selectedCategoryObj || !selectedCategoryObj.estimatedFare) return;
    if (!ttsEnabled) {
      setVoiceBannerFeedback(t('voice.ttsDisabled'));
      return;
    }
    const text = t('voice.fareAnnouncement', {
      vehicle: selectedCategoryObj.name,
      fare: selectedCategoryObj.estimatedFare
    });
    speakText(text, {
      langCode: language,
      enabled: ttsEnabled,
      onUnsupported: (msg) => setVoiceBannerFeedback(msg || t('voice.ttsUnsupported'))
    });
  }, [selectedCategoryObj, ttsEnabled, language, t]);

  // Ride For Someone Else confirmation
  const handleConfirmRideFor = useCallback(() => {
    if (rideFor === 'someone_else') {
      const cleanName = travellerName.trim();
      const digits = travellerPhone.replace(/\D/g, '');
      if (cleanName.length < 2) {
        setRideForError('Please enter the passenger name.');
        return;
      }
      if (digits.length < 10) {
        setRideForError('Please enter a valid 10-digit mobile number.');
        return;
      }
    }
    setRideForError('');
    setSearchParams(prev => ({
      ...prev,
      rideFor,
      travellerName: rideFor === 'someone_else' ? travellerName.trim() : '',
      travellerPhone: rideFor === 'someone_else' ? travellerPhone.trim() : ''
    }));
    setIsRideForModalOpen(false);
    openLocationSearch('to', 'home');
  }, [rideFor, travellerName, travellerPhone, setSearchParams, openLocationSearch]);

  const isRoutePreviewActive = homeStep !== 'home' && routeMetrics.isValid;
  const mapMode = homeStep === 'pickup' ? 'pickup' : 'home-passenger';
  const pickupShortLabel = fromLocation?.includes('Current Location')
    ? 'Current Location'
    : (fromLocation?.split(',')[0] || 'Current Location');

  const mapPoints = useMemo(() => {
    return (pickupOptions || []).map((opt, idx) => ({
      name: opt.name,
      walk: opt.walk,
      detour: opt.detour,
      isBest: opt.recommended,
      coords: opt.coords,
      x: 160 + (idx * 50) % 150,
      y: 220 + (idx * 40) % 120
    }));
  }, [pickupOptions]);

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
      <AndroidStatusBar />

      {/* 1 & 2 & 3. INITIAL PASSENGER HOME DASHBOARD VS ACTIVE BOOKING WORKSPACE */}
      {homeStep === 'home' ? (
        <PassengerHomeDashboard
          user={user}
          pickupShortLabel={pickupShortLabel}
          recentPlaces={recentPlaces}
          savedPlaces={savedPlaces}
          rideHistory={rideHistory}
          easyMode={easyMode}
          ttsEnabled={ttsEnabled}
          theme={theme}
          onToggleTheme={toggleTheme}
          onToggleEasyMode={toggleEasyMode}
          onToggleTts={toggleTtsEnabled}
          onOpenSearch={(focus) => openLocationSearch(focus, 'home')}
          onStartVehicleFlow={(catId) => {
            setActiveCategory(catId);
            setSelectedVehicleCategory(catId);
            openLocationSearch('to', 'home');
          }}
          onOpenReserveFlow={() => {
            setRideTimingMode('schedule');
            openLocationSearch('to', 'home');
          }}
          onOpenRideForOthers={() => {
            setRideFor('someone_else');
            setRideForError('');
            setIsRideForModalOpen(true);
          }}
          onOpenSmartShareFlow={() => openLocationSearch('to', 'home')}
          onOpenQuickDestination={(place) =>
            handleConfirmRouteToPlan(
              fromLocation,
              place.name,
              place.lat && place.lng ? { lat: place.lat, lng: place.lng } : null
            )
          }
          onStartVoiceSearch={() => handleStartVoiceSearch('to')}
          onSpeakInstructions={handleSpeakHomeInstructions}
          onOpenLanguagePicker={() => setIsLanguagePickerOpen(true)}
          onOpenNotifications={() => setIsNotificationOpen(true)}
          onOpenProfile={() => goToScreen(26)}
          onOpenMyTrips={() => goToScreen(21)}
          voiceBannerFeedback={voiceBannerFeedback}
          onDismissVoiceBanner={() => setVoiceBannerFeedback('')}
        />
      ) : (
        <>
          {/* COMPACT TOP BAR DURING BOOKING STAGES */}
          <div
            style={{
              padding: '8px 14px',
              background: 'var(--rm-surface, #FFFFFF)',
              borderBottom: '1px solid var(--rm-border, #C8E2CF)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexShrink: 0,
              zIndex: 30
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
              <RideMeshLogo variant="emblem" size="sm" />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '0.94rem', fontWeight: '900', color: 'var(--rm-text-primary, #051F20)', lineHeight: 1.1 }}>
                  {t('brand.name')}
                </div>
                <button
                  type="button"
                  onClick={() => openLocationSearch('from', homeStep)}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3,
                    color: 'var(--rm-primary, #235347)',
                    fontSize: '0.72rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                    maxWidth: '100%'
                  }}
                >
                  <MapPin size={11} style={{ flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {pickupShortLabel}
                  </span>
                  <ChevronDown size={12} style={{ flexShrink: 0 }} />
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => setIsLanguagePickerOpen(true)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: 'var(--rm-surface-subtle, #E6F4E9)',
                  border: '1px solid var(--rm-border, #C8E2CF)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--rm-text-primary, #051F20)',
                  cursor: 'pointer'
                }}
                aria-label={t('home.language')}
              >
                <Globe size={16} />
              </button>

              <button
                type="button"
                onClick={() => setIsNotificationOpen(true)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: 'var(--rm-surface-subtle, #E6F4E9)',
                  border: '1px solid var(--rm-border, #C8E2CF)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--rm-text-primary, #051F20)',
                  cursor: 'pointer',
                  position: 'relative'
                }}
                aria-label={t('home.notifications')}
              >
                <Bell size={16} />
              </button>

              <button
                type="button"
                onClick={() => goToScreen(26)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  border: '1.5px solid var(--rm-primary, #235347)',
                  padding: 0,
                  overflow: 'hidden',
                  cursor: 'pointer',
                  background: 'var(--rm-primary-light, #DAF1DE)'
                }}
                aria-label={t('nav.account')}
              >
                <img
                  src={user?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120'}
                  alt="Profile"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </button>
            </div>
          </div>

          {/* 2. COMPACT HORIZONTAL 200PX ROUTE PREVIEW MAP */}
          <div
            style={{
              flex: '0 0 200px',
              minHeight: '195px',
              height: '200px',
              margin: '8px 14px 4px 14px',
              borderRadius: '16px',
              border: '1px solid var(--rm-border, #C8E2CF)',
              position: 'relative',
              overflow: 'hidden',
              background: 'var(--rm-surface-subtle, #E6F4E9)',
              transition: 'all 0.22s ease'
            }}
          >
            <GoogleMapView
              mode={mapMode}
              center={
                deviceLocation?.latitude
                  ? { lat: deviceLocation.latitude, lng: deviceLocation.longitude }
                  : undefined
              }
              height="100%"
              routeActive={isRoutePreviewActive}
              fromLocation={isRoutePreviewActive ? fromLocation : null}
              toLocation={isRoutePreviewActive ? toLocation : null}
              fromCoords={isRoutePreviewActive ? routeMetrics.fromCoords : null}
              toCoords={isRoutePreviewActive ? routeMetrics.toCoords : null}
              distanceKm={isRoutePreviewActive ? routeMetrics.distanceKm : null}
              durationMin={isRoutePreviewActive ? routeMetrics.durationMin : null}
              pickupPoints={mapPoints}
              selectedPickup={selectedPickup?.name}
              onSelectPickup={handleSelectPickupOption}
            />

            <button
              type="button"
              onClick={handleUseCurrentGps}
              style={{
                position: 'absolute',
                bottom: 12,
                right: 12,
                width: 38,
                height: 38,
                borderRadius: '50%',
                background: 'var(--rm-surface, #FFFFFF)',
                border: '1px solid var(--rm-border, #C8E2CF)',
                boxShadow: '0 4px 12px rgba(0,0,0,0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--rm-primary, #235347)',
                cursor: 'pointer',
                zIndex: 35
              }}
              title={t('home.currentLocation')}
              aria-label={t('home.currentLocation')}
            >
              <LocateFixed size={18} />
            </button>
          </div>

          {/* 3. BOTTOM SHEET CONTENT BY JOURNEY STAGE */}
          <div
            style={{
              flex: '1 1 60%',
              minHeight: 0,
              background: 'var(--rm-surface, #FFFFFF)',
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              marginTop: -6,
              boxShadow: '0 -8px 24px rgba(5, 31, 32, 0.08)',
              borderTop: '1px solid var(--rm-border, #C8E2CF)',
              display: 'flex',
              flexDirection: 'column',
              zIndex: 25,
              overflow: 'hidden'
            }}
          >
            <div style={{ padding: '8px 0 4px 0', display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
              <div style={{ width: 36, height: 4, borderRadius: 2, background: 'var(--rm-border, #C8E2CF)' }} />
            </div>

            {homeStep === 'plan' && (
              <TripPlanningSheet
                fromLocation={fromLocation}
                toLocation={toLocation}
                stopLocation={stopLocation}
                setStopLocation={setStopLocation}
                routeMetrics={routeMetrics}
                rideTimingMode={rideTimingMode}
                setRideTimingMode={setRideTimingMode}
                scheduledDate={scheduledDate}
                setScheduledDate={setScheduledDate}
                scheduledTime={scheduledTime}
                setScheduledTime={setScheduledTime}
                passengerCount={activeCategory === 'bike' ? 1 : passengerCount}
                setPassengerCount={(count) => {
                  const limit = activeCategory === 'bike' ? 1 : activeCategory === 'auto' ? 3 : activeCategory === 'cab' ? 4 : 6;
                  setPassengerCount(Math.max(1, Math.min(limit, count)));
                }}
                maxSeats={activeCategory === 'bike' ? 1 : activeCategory === 'auto' ? 3 : activeCategory === 'cab' ? 4 : 6}
                selectedVehicleName={selectedCategoryObj?.name || ''}
                ctaLabel={t('booking.findBestRide')}
                onEditLocations={() => openLocationSearch('to', 'vehicles')}
                onOpenSmartShare={handleOpenSmartShare}
                onContinueToVehicles={handleFindBestRide}
              />
            )}

            {homeStep === 'vehicles' && (
              <VehicleSelectionSheet
                fromLocation={fromLocation}
                toLocation={toLocation}
                categoryEstimates={categoryEstimates}
                activeCategory={activeCategory}
                onSelectCategory={(id) => {
                  setActiveCategory(id);
                  setSelectedVehicleCategory(id);
                  if (id === 'bike') setPassengerCount(1);
                }}
                routeMetrics={routeMetrics}
                isCalculatingFares={isCalculatingFares}
                fareError={fareError}
                onRetryFares={handleContinueToVehicles}
                onEditLocations={() => openLocationSearch('to', 'vehicles')}
                paymentMethod={paymentMethod}
                onCyclePaymentMethod={cyclePaymentMethod}
                onBackToPlan={() => openLocationSearch('to', 'home')}
                onContinueToTiming={() => setHomeStep('plan')}
                onFindBestRide={handleFindBestRide}
                onSpeakFare={handleSpeakSelectedFare}
              />
            )}

            {homeStep === 'matches' && (
              <BestMatchResultsPanel
                categoryName={selectedCategoryObj?.name || 'Ride'}
                rides={categoryMatches}
                isSearching={isSearching}
                searchError={searchError}
                onRetrySearch={handleFindBestRide}
                selectedPickup={selectedPickup}
                routeMetrics={routeMetrics}
                onBackToVehicles={() => setHomeStep('vehicles')}
                onSelectRide={handleSelectRideCandidate}
                onOpenPickupOptimizer={() => setHomeStep('pickup')}
                onOpenSmartShare={handleOpenSmartShare}
                onSwitchCategory={() => setHomeStep('vehicles')}
              />
            )}

            {homeStep === 'smartshare' && (
              <SmartSharePanel
                fromLocation={fromLocation}
                toLocation={toLocation}
                rideTimingMode={rideTimingMode}
                scheduledDate={scheduledDate}
                scheduledTime={scheduledTime}
                sharedRides={smartShareRides}
                selectedPickup={selectedPickup}
                routeMetrics={routeMetrics}
                onBack={() => setHomeStep('plan')}
                onSelectSharedRide={(ride) => {
                  setChosenRide(ride);
                  setSelectedDriver(ride);
                  setHomeStep('pickup');
                }}
              />
            )}

            {homeStep === 'pickup' && (
              <PickupOptimizationPanel
                pickupOptions={pickupOptions || []}
                selectedPickup={selectedPickup}
                onSelectPickupOption={handleSelectPickupOption}
                onBack={() => setHomeStep(chosenRide ? 'matches' : 'vehicles')}
                onConfirmPickup={() => setHomeStep('confirm')}
              />
            )}

            {homeStep === 'confirm' && (
              <RideConfirmationPanel
                selectedCategoryObj={selectedCategoryObj}
                selectedRide={chosenRide}
                fromLocation={fromLocation}
                stopLocation={stopLocation}
                toLocation={toLocation}
                optimizedPickup={selectedPickup}
                routeMetrics={routeMetrics}
                paymentMethod={paymentMethod}
                onCyclePaymentMethod={cyclePaymentMethod}
                isConfirmingBooking={isConfirmingBooking}
                bookingError={bookingError}
                onBack={() => {
                  setBookingError('');
                  setHomeStep('matches');
                }}
                onConfirmBooking={handleConfirmBooking}
              />
            )}
          </div>
        </>
      )}

      {/* DEDICATED LOCATION SEARCH OVERLAY */}
      {homeStep === 'search' && (
        <LocationSearchPanel
          fromLocation={fromLocation}
          toLocation={toLocation}
          setFromLocation={setFromLocation}
          setToLocation={setToLocation}
          recentPlaces={recentPlaces}
          savedPlaces={savedPlaces}
          onSavePlace={saveNamedPlace}
          onSwap={handleSwapLocations}
          onUseCurrentGps={handleUseCurrentGps}
          onOpenMapPicker={() => setIsLocationPickerOpen(true)}
          onStartVoiceSearch={handleStartVoiceSearch}
          onBack={() => setHomeStep(searchReturnStep)}
          onConfirmRoute={handleConfirmRouteToPlan}
          initialFocus={searchInitialFocus}
        />
      )}

      {/* VOICE INPUT MODAL (STAGE 4) */}
      {isVoiceModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 31, 32, 0.72)',
            zIndex: 9998,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 360,
              background: 'var(--rm-surface, #FFFFFF)',
              border: '1px solid var(--rm-border, #C8E2CF)',
              borderRadius: 24,
              padding: 22,
              textAlign: 'center',
              boxShadow: 'var(--rm-shadow-lg)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={handleCloseVoiceModal}
                style={{ background: 'none', border: 'none', color: 'var(--rm-text-muted)', cursor: 'pointer' }}
                aria-label={t('voice.cancelVoice')}
              >
                <X size={20} />
              </button>
            </div>
            <div
              style={{
                width: 68,
                height: 68,
                borderRadius: '50%',
                margin: '4px auto 14px auto',
                background: voiceState === 'error' ? 'var(--rm-danger-bg)' : 'var(--rm-primary)',
                color: voiceState === 'error' ? 'var(--rm-danger)' : '#DAF1DE',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              {voiceState === 'error' ? <MicOff size={28} /> : <Mic size={28} />}
            </div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: '800', marginBottom: 6 }}>
              {voiceState === 'listening'
                ? t('voice.listening')
                : voiceState === 'error'
                  ? t('voice.speakDestination')
                  : t('voice.recognized')}
            </h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--rm-text-secondary)', marginBottom: 14 }}>
              {voiceStatusMsg || voiceTranscript || t('voice.tryExample')}
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              {voiceState === 'error' && (
                <button
                  type="button"
                  onClick={() => handleStartVoiceSearch(voiceTargetField)}
                  className="btn btn-success flex-fill fw-bold"
                  style={{ background: '#235347', borderColor: '#235347' }}
                >
                  {t('booking.retry')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  handleCloseVoiceModal();
                  openLocationSearch(voiceTargetField, 'home');
                }}
                className="btn btn-outline-secondary flex-fill fw-bold"
              >
                {t('voice.manualSearchFallback')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RIDE FOR MYSELF VS SOMEONE ELSE MODAL (SCREEN 7 FLOW) */}
      {isRideForModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 31, 32, 0.68)',
            zIndex: 9997,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center'
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 440,
              background: 'var(--rm-surface, #FFFFFF)',
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderTop: '1px solid var(--rm-border)',
              padding: '18px 18px 24px 18px'
            }}
          >
            <div className="d-flex align-items-center justify-content-between mb-3">
              <div className="d-flex align-items-center gap-2">
                <Users size={20} color="var(--rm-primary)" />
                <h3 className="m-0 fw-bold" style={{ fontSize: '1.04rem' }}>
                  {t('home.services.rideForOthers')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsRideForModalOpen(false)}
                className="btn btn-sm btn-light rounded-circle"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="d-flex gap-2 mb-3">
              <button
                type="button"
                onClick={() => setRideFor('myself')}
                className="btn flex-fill fw-bold"
                style={{
                  background: rideFor === 'myself' ? '#235347' : 'var(--rm-surface-subtle)',
                  color: rideFor === 'myself' ? '#DAF1DE' : 'var(--rm-text-primary)',
                  border: '1px solid var(--rm-border)'
                }}
              >
                Myself
              </button>
              <button
                type="button"
                onClick={() => setRideFor('someone_else')}
                className="btn flex-fill fw-bold"
                style={{
                  background: rideFor === 'someone_else' ? '#235347' : 'var(--rm-surface-subtle)',
                  color: rideFor === 'someone_else' ? '#DAF1DE' : 'var(--rm-text-primary)',
                  border: '1px solid var(--rm-border)'
                }}
              >
                Someone Else
              </button>
            </div>

            {rideFor === 'someone_else' && (
              <div className="d-flex flex-column gap-2 mb-3">
                <input
                  type="text"
                  className="form-control"
                  value={travellerName}
                  onChange={(e) => setTravellerName(e.target.value)}
                  placeholder="Traveller full name"
                />
                <input
                  type="tel"
                  className="form-control"
                  value={travellerPhone}
                  onChange={(e) => setTravellerPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                />
                <div style={{ fontSize: '0.70rem', color: 'var(--rm-text-muted)' }}>
                  Your account stays the booking owner. Personal contact numbers are kept private.
                </div>
              </div>
            )}

            {rideForError && (
              <div className="text-danger fw-semibold mb-2" style={{ fontSize: '0.78rem' }}>
                {rideForError}
              </div>
            )}

            <button
              type="button"
              onClick={handleConfirmRideFor}
              className="btn w-100 fw-bold py-2"
              style={{ background: '#235347', color: '#DAF1DE', borderRadius: 14, minHeight: 46 }}
            >
              {t('booking.continue')}
            </button>
          </div>
        </div>
      )}

      {/* 4. BOTTOM NAVIGATION BAR (SECTION 14) */}
      <AndroidBottomNav
        currentScreen={8}
        activeMode="passenger"
        onNavigate={goToScreen}
      />
    </div>
  );
};
