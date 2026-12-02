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
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { AndroidBottomNav } from '../common/AndroidBottomNav';
import { GoogleMapView } from '../common/GoogleMapView';
import { RideMeshLogo } from '../common/RideMeshLogo';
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
import { calculateRouteSummary } from '../../services/geoUtils';
import {
  Bell,
  MapPin,
  Search,
  ChevronDown,
  LocateFixed,
  Navigation,
  Home,
  Briefcase,
  Clock
} from 'lucide-react';

export const Screen8_HomePassenger = () => {
  const {
    user,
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
    isSearching,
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
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [isCalculatingFares, setIsCalculatingFares] = useState(false);
  const [fareError, setFareError] = useState('');

  // Selected Ride & Idempotent Confirmation Lock
  const [chosenRide, setChosenRide] = useState(null);
  const [isConfirmingBooking, setIsConfirmingBooking] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const confirmLockRef = useRef(false);
  const fareTimerRef = useRef(null);

  // Sync pickup when external LocationPickerModal updates searchParams.from
  useEffect(() => {
    if (searchParams?.from && searchParams.from !== fromLocation) {
      setFromLocationState(searchParams.from);
    }
  }, [searchParams?.from]);

  useEffect(() => {
    return () => {
      if (fareTimerRef.current) clearTimeout(fareTimerRef.current);
    };
  }, []);

  const setFromLocation = useCallback((val, coords = null) => {
    setFromLocationState(val);
    setSearchParams(prev => ({
      ...prev,
      from: val,
      ...(coords ? { fromCoords: coords } : {})
    }));
  }, [setSearchParams]);

  const setToLocation = useCallback((val, coords = null) => {
    setToLocationState(val);
    setSearchParams(prev => ({
      ...prev,
      to: val,
      ...(coords ? { toCoords: coords } : {})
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

  // Dynamic distance & time category estimates
  const categoryEstimates = useMemo(() => {
    if (!routeMetrics.isValid) return [];
    return rideService.getVehicleCategoryEstimates(
      fromLocation,
      toLocation,
      matchedRides,
      searchParams?.fromCoords,
      searchParams?.toCoords
    );
  }, [routeMetrics.isValid, fromLocation, toLocation, matchedRides, searchParams?.fromCoords, searchParams?.toCoords]);

  const selectedCategoryObj = useMemo(() => {
    return categoryEstimates.find(c => c.id === activeCategory) || categoryEstimates[0] || null;
  }, [categoryEstimates, activeCategory]);

  // Filtered matches for the chosen vehicle category
  const categoryMatches = useMemo(() => {
    if (!matchedRides || matchedRides.length === 0) return [];
    const target = activeCategory.toLowerCase();
    return matchedRides.filter((r) => {
      const cat = (
        r.vehicleCategory ||
        (r.vehicle?.toLowerCase().includes('bike')
          ? 'bike'
          : r.vehicle?.toLowerCase().includes('auto')
            ? 'auto'
            : r.vehicle?.toLowerCase().includes('ertiga') || r.vehicle?.toLowerCase().includes('xl')
              ? 'cab_xl'
              : 'cab')
      ).toLowerCase();
      return cat === target;
    });
  }, [matchedRides, activeCategory]);

  // Shared carpool matches for SmartShare screen
  const smartShareRides = useMemo(() => {
    return (matchedRides || []).filter((r) => (r.availableSeats ?? r.seatsLeft ?? 1) >= passengerCount);
  }, [matchedRides, passengerCount]);

  const handleUseCurrentGps = useCallback(() => {
    requestDeviceLocation();
    const lat = deviceLocation?.latitude || 28.4744;
    const lng = deviceLocation?.longitude || 77.5040;
    const label = `Current Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    setFromLocation(label, { lat, lng });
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

  // Confirm Route from Search -> Trip Plan (Section 5)
  const handleConfirmRouteToPlan = useCallback((fromVal, toVal, toCoords = null) => {
    const cleanFrom = (fromVal || '').trim();
    const cleanTo = (toVal || '').trim();
    if (!cleanFrom || !cleanTo || cleanFrom.toLowerCase() === cleanTo.toLowerCase()) {
      setSearchInitialFocus('to');
      setSearchReturnStep('home');
      setHomeStep('search');
      return;
    }
    setFromLocationState(cleanFrom);
    setToLocationState(cleanTo);
    addRecentPlace({ name: cleanTo, ...(toCoords || {}) });
    setSearchParams(prev => ({
      ...prev,
      from: cleanFrom,
      to: cleanTo,
      ...(toCoords ? { toCoords } : {})
    }));
    setHomeStep('plan');
  }, [setSearchParams, addRecentPlace]);

  // Transition to Vehicle Selection with skeleton fare calculation (Never shows ₹0)
  const handleContinueToVehicles = useCallback(() => {
    if (!routeMetrics.isValid) {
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
    }, 260);
  }, [routeMetrics.isValid]);

  // Run RideMesh AI Matching Engine for selected vehicle category (Section 8)
  const handleFindBestRide = useCallback(async () => {
    setHomeStep('matches');
    await performRideSearch({
      from: fromLocation,
      to: toLocation,
      fromCoords: routeMetrics.fromCoords,
      toCoords: routeMetrics.toCoords,
      date: scheduledDate,
      time: rideTimingMode === 'now' ? '08:30 AM' : scheduledTime,
      passengers: passengerCount,
      preference: 'best',
      vehicleCategory: 'all'
    });
  }, [performRideSearch, fromLocation, toLocation, routeMetrics, scheduledDate, rideTimingMode, scheduledTime, passengerCount]);

  // Open Dedicated SmartShare Experience (Section 9)
  const handleOpenSmartShare = useCallback(async () => {
    setHomeStep('smartshare');
    await performRideSearch({
      from: fromLocation,
      to: toLocation,
      fromCoords: routeMetrics.fromCoords,
      toCoords: routeMetrics.toCoords,
      date: scheduledDate,
      time: rideTimingMode === 'now' ? '08:30 AM' : scheduledTime,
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

  // Explicit Confirm Booking (Double-click / duplicate booking guarded)
  const handleConfirmBooking = useCallback(async () => {
    if (confirmLockRef.current || isConfirmingBooking) return;
    confirmLockRef.current = true;
    setIsConfirmingBooking(true);
    setBookingError('');

    try {
      const targetRide = chosenRide || {
        id: `ride_${activeCategory}`,
        driverId: `drv_${activeCategory}`,
        driverName: 'Assigned Captain',
        vehicle: selectedCategoryObj?.name || 'Cab Go',
        vehicleCategory: activeCategory,
        cost: selectedCategoryObj?.estimatedFare || 0,
        etaMins: selectedCategoryObj?.etaMins || 4,
        from: fromLocation,
        to: toLocation,
        distanceKm: routeMetrics.distanceKm,
        durationMin: selectedCategoryObj?.durationMins || routeMetrics.durationMin,
        paymentMethod
      };

      const res = await confirmRideBooking({
        ...targetRide,
        from: fromLocation,
        to: toLocation,
        distanceKm: routeMetrics.distanceKm,
        durationMin: selectedCategoryObj?.durationMins || routeMetrics.durationMin,
        paymentMethod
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
    setPaymentMethod(prev => (prev === 'UPI' ? 'Cash' : prev === 'Cash' ? 'Card' : 'UPI'));
  }, []);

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

      {/* 1. TOP SECTION: RideMesh Branding + Current Location Dropdown + Notification + Profile */}
      <div
        style={{
          padding: '8px 14px',
          background: 'var(--rm-surface, #FFFFFF)',
          borderBottom: '1px solid var(--rm-border, #E2E8F0)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexShrink: 0,
          zIndex: 30
        }}
      >
        {/* Left: Brand + Current Location Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
          <RideMeshLogo variant="emblem" size="sm" />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: '0.96rem', fontWeight: '900', color: 'var(--rm-text-primary, #0F2E5C)', lineHeight: 1.1 }}>
              RideMesh
            </div>
            <button
              type="button"
              onClick={() => openLocationSearch('from')}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                display: 'flex',
                alignItems: 'center',
                gap: 3,
                color: 'var(--rm-primary, #2563EB)',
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

        {/* Right: Notification & Profile Shortcut */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setIsNotificationOpen(true)}
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              background: 'var(--rm-surface-subtle, #F8FAFC)',
              border: '1px solid var(--rm-border, #E2E8F0)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--rm-text-primary, #1E293B)',
              cursor: 'pointer',
              position: 'relative'
            }}
            aria-label="Notifications"
          >
            <Bell size={17} />
            <div
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: 'var(--rm-primary, #2563EB)',
                position: 'absolute',
                top: 7,
                right: 7
              }}
            />
          </button>

          <button
            type="button"
            onClick={() => goToScreen(26)}
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              border: '1.5px solid var(--rm-primary, #2563EB)',
              padding: 0,
              overflow: 'hidden',
              cursor: 'pointer',
              background: 'var(--rm-primary-light, #EFF6FF)'
            }}
            aria-label="Profile"
          >
            <img
              src={user?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120'}
              alt="Profile"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </button>
        </div>
      </div>

      {/* 2. MAP AREA: Large on Initial Home; Clean Upper Half during Planning/Discovery */}
      <div
        style={{
          flex: homeStep === 'home' ? '1 1 60%' : '0 0 40%',
          minHeight: homeStep === 'home' ? '260px' : '185px',
          position: 'relative',
          overflow: 'hidden',
          background: '#E2E8F0',
          transition: 'flex 0.22s ease'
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
          distanceKm={isRoutePreviewActive ? routeMetrics.distanceKm : null}
          durationMin={isRoutePreviewActive ? routeMetrics.durationMin : null}
          pickupPoints={mapPoints}
          selectedPickup={selectedPickup?.name}
          onSelectPickup={handleSelectPickupOption}
        />

        {/* Minimal Floating GPS Recenter Button */}
        <button
          type="button"
          onClick={handleUseCurrentGps}
          style={{
            position: 'absolute',
            bottom: 18,
            right: 14,
            width: 40,
            height: 40,
            borderRadius: '50%',
            background: 'var(--rm-surface, #FFFFFF)',
            border: '1px solid var(--rm-border, #CBD5E1)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.16)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--rm-primary, #2563EB)',
            cursor: 'pointer',
            zIndex: 35
          }}
          title="Recenter to Current Location"
          aria-label="Current Location"
        >
          <LocateFixed size={19} />
        </button>
      </div>

      {/* 3. BOTTOM SHEET CONTENT BY JOURNEY STAGE */}
      <div
        style={{
          flex: homeStep === 'home' ? '0 0 auto' : '1 1 60%',
          minHeight: 0,
          background: 'var(--rm-surface, #FFFFFF)',
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          marginTop: -12,
          boxShadow: '0 -8px 24px rgba(15, 23, 42, 0.08)',
          borderTop: '1px solid var(--rm-border, #E2E8F0)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 25,
          overflow: 'hidden'
        }}
      >
        {/* Drag Handle */}
        <div style={{ padding: '8px 0 4px 0', display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
          <div style={{ width: 36, height: 4, borderRadius: 2, background: 'var(--rm-border, #CBD5E1)' }} />
        </div>

        {/* STAGE 1: MINIMAL UBER-INSPIRED HOME (SECTION 3) */}
        {homeStep === 'home' && (
          <div style={{ padding: '4px 16px 14px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Prominent Destination Search Trigger */}
            <button
              type="button"
              onClick={() => openLocationSearch('to')}
              style={{
                width: '100%',
                background: 'var(--rm-surface-subtle, #F1F5F9)',
                border: '1.5px solid var(--rm-border, #E2E8F0)',
                borderRadius: 16,
                padding: '13px 14px',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                cursor: 'pointer',
                textAlign: 'left'
              }}
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: 'var(--rm-primary, #2563EB)',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                <Search size={18} />
              </div>
              <span style={{ fontSize: '0.96rem', fontWeight: '800', color: 'var(--rm-text-primary, #101B35)' }}>
                Where to?
              </span>
            </button>

            {/* Quick Shortcuts: Current Location + Only User-Saved Places */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  handleUseCurrentGps();
                  openLocationSearch('to');
                }}
                style={{
                  flex: '1 1 0',
                  minWidth: 110,
                  padding: '9px 10px',
                  borderRadius: 12,
                  background: 'var(--rm-surface, #FFFFFF)',
                  border: '1px solid var(--rm-border, #E2E8F0)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  fontSize: '0.74rem',
                  fontWeight: '700',
                  color: 'var(--rm-text-primary, #101B35)',
                  cursor: 'pointer'
                }}
              >
                <Navigation size={13} color="#35D6B0" />
                <span>Current Loc</span>
              </button>

              {savedPlaces?.home?.name && (
                <button
                  type="button"
                  onClick={() => {
                    const h = savedPlaces.home;
                    handleConfirmRouteToPlan(
                      fromLocation,
                      h.name,
                      h.lat && h.lng ? { lat: h.lat, lng: h.lng } : null
                    );
                  }}
                  style={{
                    flex: '1 1 0',
                    minWidth: 90,
                    padding: '9px 10px',
                    borderRadius: 12,
                    background: 'var(--rm-surface, #FFFFFF)',
                    border: '1px solid var(--rm-border, #E2E8F0)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    fontSize: '0.74rem',
                    fontWeight: '700',
                    color: 'var(--rm-text-primary, #101B35)',
                    cursor: 'pointer'
                  }}
                >
                  <Home size={13} color="#2864F0" />
                  <span>Home</span>
                </button>
              )}

              {savedPlaces?.work?.name && (
                <button
                  type="button"
                  onClick={() => {
                    const w = savedPlaces.work;
                    handleConfirmRouteToPlan(
                      fromLocation,
                      w.name,
                      w.lat && w.lng ? { lat: w.lat, lng: w.lng } : null
                    );
                  }}
                  style={{
                    flex: '1 1 0',
                    minWidth: 90,
                    padding: '9px 10px',
                    borderRadius: 12,
                    background: 'var(--rm-surface, #FFFFFF)',
                    border: '1px solid var(--rm-border, #E2E8F0)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    fontSize: '0.74rem',
                    fontWeight: '700',
                    color: 'var(--rm-text-primary, #101B35)',
                    cursor: 'pointer'
                  }}
                >
                  <Briefcase size={13} color="#2864F0" />
                  <span>Work</span>
                </button>
              )}

              {!savedPlaces?.home?.name && !savedPlaces?.work?.name && (
                <button
                  type="button"
                  onClick={() => openLocationSearch('to')}
                  style={{
                    flex: '1 1 0',
                    minWidth: 110,
                    padding: '9px 10px',
                    borderRadius: 12,
                    background: 'var(--rm-surface, #FFFFFF)',
                    border: '1px dashed var(--rm-border, #CBD5E1)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    fontSize: '0.74rem',
                    fontWeight: '700',
                    color: 'var(--rm-text-secondary, #64748B)',
                    cursor: 'pointer'
                  }}
                >
                  <MapPin size={13} color="#2864F0" />
                  <span>Set Saved Places</span>
                </button>
              )}
            </div>

            {/* Recent Destinations (only rendered when real searches exist) */}
            {recentPlaces && recentPlaces.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: '0.68rem', fontWeight: '800', color: 'var(--rm-text-muted, #64748B)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Recent Searches
                </span>
                {recentPlaces.slice(0, 2).map((place, idx) => (
                  <button
                    key={`${place.name}_${idx}`}
                    type="button"
                    onClick={() =>
                      handleConfirmRouteToPlan(
                        fromLocation,
                        place.name,
                        place.lat && place.lng ? { lat: place.lat, lng: place.lng } : null
                      )
                    }
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 10px',
                      borderRadius: 12,
                      background: 'var(--rm-surface-subtle, #F5F7FB)',
                      border: '1px solid var(--rm-border, #E2E8F0)',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <Clock size={15} color="#64748B" style={{ flexShrink: 0 }} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '0.80rem', fontWeight: '700', color: 'var(--rm-text-primary, #101B35)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {place.name}
                      </div>
                      {(place.category || place.subtitle) && (
                        <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-secondary, #64748B)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {[place.category, place.subtitle].filter(Boolean).join(' • ')}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STAGE 3: TRIP PLANNING SCREEN (SECTION 5) */}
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
            passengerCount={passengerCount}
            setPassengerCount={setPassengerCount}
            onEditLocations={() => openLocationSearch('to', 'plan')}
            onOpenSmartShare={handleOpenSmartShare}
            onContinueToVehicles={handleContinueToVehicles}
          />
        )}

        {/* STAGE 4: VEHICLE SELECTION & FARE DISCOVERY (SECTIONS 6 & 7) */}
        {homeStep === 'vehicles' && (
          <VehicleSelectionSheet
            categoryEstimates={categoryEstimates}
            activeCategory={activeCategory}
            onSelectCategory={(id) => {
              setActiveCategory(id);
              setSelectedVehicleCategory(id);
            }}
            routeMetrics={routeMetrics}
            isCalculatingFares={isCalculatingFares}
            fareError={fareError}
            onRetryFares={handleContinueToVehicles}
            paymentMethod={paymentMethod}
            onCyclePaymentMethod={cyclePaymentMethod}
            onBackToPlan={() => setHomeStep('plan')}
            onFindBestRide={handleFindBestRide}
          />
        )}

        {/* STAGE 5: BEST MATCHING RESULTS (SECTION 8) */}
        {homeStep === 'matches' && (
          <BestMatchResultsPanel
            categoryName={selectedCategoryObj?.name || 'Ride'}
            rides={categoryMatches}
            isSearching={isSearching}
            selectedPickup={selectedPickup}
            routeMetrics={routeMetrics}
            onBackToVehicles={() => setHomeStep('vehicles')}
            onSelectRide={handleSelectRideCandidate}
            onOpenPickupOptimizer={() => setHomeStep('pickup')}
            onOpenSmartShare={handleOpenSmartShare}
            onSwitchCategory={() => setHomeStep('vehicles')}
          />
        )}

        {/* STAGE 6: DEDICATED SMARTSHARE CARPOOL EXPERIENCE (SECTION 9) */}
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

        {/* STAGE 7: PICKUP POINT OPTIMISATION (SECTION 10) */}
        {homeStep === 'pickup' && (
          <PickupOptimizationPanel
            pickupOptions={pickupOptions || []}
            selectedPickup={selectedPickup}
            onSelectPickupOption={handleSelectPickupOption}
            onBack={() => setHomeStep(chosenRide ? 'matches' : 'vehicles')}
            onConfirmPickup={() => setHomeStep('confirm')}
          />
        )}

        {/* STAGE 8: EXPLICIT RIDE CONFIRMATION (SECTION 11) */}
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

      {/* DEDICATED LOCATION SEARCH OVERLAY (SECTION 4) */}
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
          onBack={() => setHomeStep(searchReturnStep)}
          onConfirmRoute={handleConfirmRouteToPlan}
          initialFocus={searchInitialFocus}
        />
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
