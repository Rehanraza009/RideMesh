// ==============================================================================
// SCREEN 8: PASSENGER HOME / RIDE DISCOVERY & MATCHING (PRODUCTION EXPERIENCE)
//
// Complete 5-Step Architecture:
// Step 1 - Select Locations (Pickup & Destination with swap, quick hubs & validation)
// Step 2 - Show Ride Results Immediately (Automatic discovery, route on map, loading/empty states)
// Step 3 - Vehicle Selection Interface (Bike, Auto, Cab with fares, ETAs, durations & live counts)
// Step 4 - Search & Best Ride Matching ("Find Best Ride", algorithmic ranking, highlighted Best Match)
// Step 5 - Ride Summary & Explicit Booking Confirmation (Only creates booking when confirmed)
// ==============================================================================

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { AndroidBottomNav } from '../common/AndroidBottomNav';
import { GoogleMapView } from '../common/GoogleMapView';
import { RideMeshLogo } from '../common/RideMeshLogo';
import { rideService } from '../../services/rideService';
import { resolveCoordinates, estimateRoadDistanceKm, estimateDrivingMinutes } from '../../services/geoUtils';
import {
  Bell,
  MapPin,
  Clock,
  ArrowUpDown,
  Search,
  Sparkles,
  Check,
  AlertCircle,
  Star,
  ShieldCheck,
  ChevronRight,
  Car,
  Bike,
  CheckCircle2,
  X,
  CreditCard,
  Navigation,
  Info,
  DollarSign
} from 'lucide-react';

/**
 * Custom Auto-Rickshaw SVG Icon matching Indian Mobility Standards
 */
const AutoRickshawIcon = ({ size = 22, color = 'currentColor' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 17h16" />
    <circle cx="7" cy="18" r="3" />
    <circle cx="17" cy="18" r="3" />
    <path d="M4 14V8a2 2 0 0 1 2-2h8l4 6v5" />
    <path d="M6 10h5" />
    <path d="M14 6v6" />
  </svg>
);

export const Screen8_HomePassenger = () => {
  const {
    searchParams,
    setSearchParams,
    setIsDestinationSearchOpen,
    setIsLocationPickerOpen,
    setIsNotificationOpen,
    goToScreen,
    deviceLocation,
    performRideSearch,
    matchedRides,
    isSearching,
    selectedDriver,
    setSelectedDriver,
    selectedVehicleCategory,
    setSelectedVehicleCategory,
    confirmRideBooking
  } = useRideMesh();

  // Location inputs - synchronized with global searchParams
  const [fromLocation, setFromLocation] = useState(searchParams?.from || 'Galgotias University');
  const [toLocation, setToLocation] = useState(searchParams?.to || 'Noida Sector 62');
  const [locationError, setLocationError] = useState('');

  // Active Vehicle Category: 'bike' | 'auto' | 'cab'
  const [activeCategory, setActiveCategory] = useState(selectedVehicleCategory || 'cab');

  // Selected ride for Review & Booking Confirmation sheet
  const [rideToReview, setRideToReview] = useState(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isBookingSuccessModalOpen, setIsBookingSuccessModalOpen] = useState(false);
  const [confirmedBookingDetails, setConfirmedBookingDetails] = useState(null);
  const [isConfirmingBooking, setIsConfirmingBooking] = useState(false);

  // Sync state when context searchParams change (e.g. from DestinationSearchSheet or LocationPickerModal)
  useEffect(() => {
    if (searchParams?.from && searchParams.from !== fromLocation) {
      setFromLocation(searchParams.from);
    }
  }, [searchParams?.from]);

  useEffect(() => {
    if (searchParams?.to && searchParams.to !== toLocation) {
      setToLocation(searchParams.to);
    }
  }, [searchParams?.to]);

  // Synchronize category with context
  const handleSelectCategory = (catId) => {
    setActiveCategory(catId);
    setSelectedVehicleCategory(catId);
    setSearchParams(prev => ({ ...prev, vehicleCategory: catId }));
  };

  // Route journey metrics calculation
  const routeMetrics = useMemo(() => {
    if (!fromLocation || !toLocation || fromLocation.trim().toLowerCase() === toLocation.trim().toLowerCase()) {
      return { isValid: false, distanceKm: 0, durationMin: 0 };
    }
    const p1 = resolveCoordinates(fromLocation);
    const p2 = resolveCoordinates(toLocation);
    const dist = estimateRoadDistanceKm(p1, p2) || 18.4;
    const dur = estimateDrivingMinutes(dist, true) || 26;
    return {
      isValid: true,
      distanceKm: dist,
      durationMin: dur
    };
  }, [fromLocation, toLocation]);

  // Validation: Check if pickup and destination are the same
  const isSameLocation = useMemo(() => {
    if (!fromLocation || !toLocation) return false;
    return fromLocation.trim().toLowerCase() === toLocation.trim().toLowerCase();
  }, [fromLocation, toLocation]);

  // Step 2 – Automatic Immediate Ride Discovery
  // As soon as both locations are selected and valid, automatically fetch available rides
  useEffect(() => {
    if (!fromLocation.trim()) {
      setLocationError('Please select a pickup location.');
      return;
    }
    if (!toLocation.trim()) {
      setLocationError('Please select a destination.');
      return;
    }
    if (isSameLocation) {
      setLocationError('Pickup and destination cannot be the same. Please choose different locations.');
      return;
    }

    setLocationError('');

    // Debounced automatic discovery to avoid duplicate API requests
    const timer = setTimeout(() => {
      const params = {
        from: fromLocation.trim(),
        to: toLocation.trim(),
        date: searchParams?.date || 'Today',
        time: searchParams?.time || '08:30 AM',
        passengers: searchParams?.passengers || 1,
        preference: 'best',
        vehicleCategory: activeCategory
      };
      setSearchParams(params);
      performRideSearch(params);
    }, 280);

    return () => clearTimeout(timer);
  }, [fromLocation, toLocation, isSameLocation, activeCategory]);

  // Swap pickup and destination
  const handleSwapLocations = (e) => {
    e.stopPropagation();
    const temp = fromLocation;
    setFromLocation(toLocation);
    setToLocation(temp);
    setSearchParams(prev => ({ ...prev, from: toLocation, to: temp }));
  };

  // Vehicle Category Data with realistic fares, ETAs, and available ride counts
  const categoryEstimates = useMemo(() => {
    return rideService.getVehicleCategoryEstimates(fromLocation, toLocation, matchedRides);
  }, [fromLocation, toLocation, matchedRides]);

  // Filter matched rides for the selected category
  const filteredCategoryRides = useMemo(() => {
    if (!matchedRides || matchedRides.length === 0) return [];
    const cat = activeCategory.toLowerCase();
    return matchedRides.filter(r => {
      const rCat = (r.vehicleCategory || (r.vehicle?.toLowerCase().includes('bike') ? 'bike' : r.vehicle?.toLowerCase().includes('auto') ? 'auto' : 'cab')).toLowerCase();
      return rCat === cat;
    });
  }, [matchedRides, activeCategory]);

  // Highlighted Best Match (Top ranked result)
  const bestMatch = useMemo(() => {
    return filteredCategoryRides.length > 0 ? filteredCategoryRides[0] : null;
  }, [filteredCategoryRides]);

  // Other available rides in category
  const otherRides = useMemo(() => {
    return filteredCategoryRides.length > 1 ? filteredCategoryRides.slice(1) : [];
  }, [filteredCategoryRides]);

  // Quick verified preset hubs
  const quickHubs = [
    { name: 'Pari Chowk', address: 'Pari Chowk Metro, Greater Noida' },
    { name: 'Noida Sector 62', address: 'Electronic City, Noida' },
    { name: 'Galgotias University', address: 'Yamuna Expressway Campus' },
    { name: 'Botanical Garden', address: 'Blue / Magenta Line Metro' },
    { name: 'Connaught Place', address: 'Inner Circle, New Delhi' }
  ];

  // Open confirmation review sheet
  const handleOpenReview = (ride) => {
    setRideToReview(ride);
    setIsReviewModalOpen(true);
  };

  // Explicit confirmation: user confirms booking
  const handleConfirmBookingAction = async () => {
    if (!rideToReview) return;
    setIsConfirmingBooking(true);
    try {
      const result = await confirmRideBooking(rideToReview);
      setIsReviewModalOpen(false);
      setConfirmedBookingDetails({
        ride: rideToReview,
        bookingId: result?.bookingId || `RM-${Date.now().toString(36).toUpperCase()}`
      });
      setIsBookingSuccessModalOpen(true);
    } finally {
      setIsConfirmingBooking(false);
    }
  };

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

      {/* 1. TOP APP BAR: RideMesh Brand + Move Smarter + Notifications */}
      <div
        style={{
          padding: '10px 18px',
          background: 'var(--rm-surface, #FFFFFF)',
          borderBottom: '1px solid var(--rm-border, #E2E8F0)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          zIndex: 30
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <RideMeshLogo variant="emblem" size="sm" />
          <div>
            <h2
              style={{
                fontFamily: 'var(--rm-font-display, inherit)',
                fontSize: '1.14rem',
                fontWeight: '900',
                color: 'var(--rm-text-primary, #0F2E5C)',
                margin: 0,
                lineHeight: 1.15
              }}
            >
              RideMesh
            </h2>
            <span
              style={{
                fontSize: '0.67rem',
                color: '#2563EB',
                fontWeight: '800',
                letterSpacing: '0.04em',
                textTransform: 'uppercase'
              }}
            >
              Move Smarter • Indian Mobility
            </span>
          </div>
        </div>

        {/* Right: Notifications & Live Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={() => setIsNotificationOpen(true)}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'var(--rm-surface-subtle, #F8FAFC)',
              border: '1.5px solid var(--rm-border, #E2E8F0)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--rm-text-primary, #1E293B)',
              cursor: 'pointer',
              position: 'relative',
              transition: 'all 0.15s ease'
            }}
            aria-label="Notifications"
          >
            <Bell size={18} />
            <div
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: '#2563EB',
                position: 'absolute',
                top: 8,
                right: 8
              }}
            />
          </button>
        </div>
      </div>

      {/* 2. MAIN UPPER AREA: MAP REMAINS VISIBLE AND FUNCTIONAL */}
      <div
        style={{
          flex: '1 1 42%',
          minHeight: '230px',
          position: 'relative',
          overflow: 'hidden',
          background: '#E2E8F0'
        }}
      >
        <GoogleMapView
          mode="home-passenger"
          center={deviceLocation?.latitude ? { lat: deviceLocation.latitude, lng: deviceLocation.longitude } : undefined}
          height="100%"
          routeActive={routeMetrics.isValid && !isSameLocation}
          fromLocation={fromLocation}
          toLocation={toLocation}
          distanceKm={routeMetrics.distanceKm}
          durationMin={routeMetrics.durationMin}
        />
      </div>

      {/* 3. MODERN BOTTOM SHEET: LOCATION SELECTION & RIDE DISCOVERY */}
      <div
        style={{
          flex: '1 1 58%',
          maxHeight: '60%',
          background: 'var(--rm-surface, #FFFFFF)',
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          boxShadow: '0 -6px 24px rgba(15, 23, 42, 0.08)',
          borderTop: '1px solid var(--rm-border, #E2E8F0)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 25,
          overflow: 'hidden'
        }}
      >
        {/* Drag Handle */}
        <div style={{ padding: '8px 0 2px 0', display: 'flex', justifyContent: 'center' }}>
          <div style={{ width: 38, height: 4, borderRadius: 2, background: '#CBD5E1' }} />
        </div>

        {/* Scrollable Flow Content */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '4px 16px 14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12
          }}
        >
          {/* Validation Warning Alert */}
          {locationError && (
            <div
              style={{
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#DC2626',
                borderRadius: 12,
                padding: '8px 12px',
                fontSize: '0.80rem',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <AlertCircle size={16} flexShrink={0} />
              <span>{locationError}</span>
            </div>
          )}

          {/* STEP 1: LOCATION SELECTION CARD */}
          <div
            style={{
              background: 'var(--rm-surface-subtle, #F8FAFC)',
              borderRadius: 18,
              border: '1.5px solid var(--rm-border, #E2E8F0)',
              padding: '10px 14px',
              position: 'relative'
            }}
          >
            {/* Pickup Row */}
            <div
              onClick={() => setIsLocationPickerOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                paddingBottom: 8,
                borderBottom: '1px solid var(--rm-border, #E2E8F0)',
                cursor: 'pointer'
              }}
            >
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  background: '#10B981',
                  border: '2px solid #FFFFFF',
                  boxShadow: '0 0 0 2px #10B981',
                  flexShrink: 0
                }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: '0.67rem', fontWeight: '800', color: '#059669', textTransform: 'uppercase' }}>
                  Pickup Location
                </span>
                <div
                  style={{
                    fontSize: '0.90rem',
                    fontWeight: '700',
                    color: 'var(--rm-text-primary, #0F172A)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {fromLocation || 'Select Pickup Location'}
                </div>
              </div>
            </div>

            {/* Destination Row */}
            <div
              onClick={() => setIsDestinationSearchOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                paddingTop: 8,
                cursor: 'pointer'
              }}
            >
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  background: '#EF4444',
                  border: '2px solid #FFFFFF',
                  boxShadow: '0 0 0 2px #EF4444',
                  flexShrink: 0
                }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: '0.67rem', fontWeight: '800', color: '#DC2626', textTransform: 'uppercase' }}>
                  Destination
                </span>
                <div
                  style={{
                    fontSize: '0.90rem',
                    fontWeight: '700',
                    color: 'var(--rm-text-primary, #0F172A)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {toLocation || 'Where to? (Select Destination)'}
                </div>
              </div>
            </div>

            {/* Swap Button */}
            <button
              onClick={handleSwapLocations}
              style={{
                position: 'absolute',
                right: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: '#FFFFFF',
                border: '1.5px solid #CBD5E1',
                color: '#2563EB',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
                zIndex: 10
              }}
              title="Swap pickup and destination"
              aria-label="Swap Locations"
            >
              <ArrowUpDown size={15} />
            </button>
          </div>

          {/* Quick Preset Transit Hubs */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              overflowX: 'auto',
              paddingBottom: 2,
              scrollbarWidth: 'none'
            }}
          >
            {quickHubs.map((hub, idx) => (
              <button
                key={idx}
                onClick={() => {
                  setToLocation(hub.name);
                  setSearchParams(prev => ({ ...prev, to: hub.name }));
                }}
                style={{
                  background: toLocation === hub.name ? '#EFF6FF' : '#FFFFFF',
                  border: toLocation === hub.name ? '1.5px solid #2563EB' : '1px solid #E2E8F0',
                  color: toLocation === hub.name ? '#2563EB' : '#475569',
                  borderRadius: 20,
                  padding: '5px 11px',
                  fontSize: '0.74rem',
                  fontWeight: '700',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5
                }}
              >
                <MapPin size={12} color={toLocation === hub.name ? '#2563EB' : '#94A3B8'} />
                <span>{hub.name}</span>
              </button>
            ))}
          </div>

          {/* STEP 2 & 3: VEHICLE SELECTION INTERFACE (Bike, Auto, Cab) */}
          {routeMetrics.isValid && !isSameLocation && (
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>
                    SELECT VEHICLE CATEGORY
                  </span>
                  <span style={{ fontSize: '0.70rem', color: '#64748B', fontWeight: '600' }}>
                    ({routeMetrics.distanceKm} km • ~{routeMetrics.durationMin}m)
                  </span>
                </div>
                <span style={{ fontSize: '0.70rem', fontWeight: '800', color: '#059669' }}>
                  Auto-Discovered
                </span>
              </div>

              {/* 3 Interactive Vehicle Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {categoryEstimates.map(cat => {
                  const isSelected = activeCategory === cat.id;
                  return (
                    <div
                      key={cat.id}
                      onClick={() => handleSelectCategory(cat.id)}
                      style={{
                        background: isSelected ? '#EFF6FF' : '#FFFFFF',
                        border: isSelected ? '2px solid #2563EB' : '1.5px solid #E2E8F0',
                        borderRadius: 16,
                        padding: '10px 8px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        textAlign: 'center',
                        position: 'relative',
                        transition: 'all 0.15s ease',
                        boxShadow: isSelected ? '0 4px 12px rgba(37, 99, 235, 0.14)' : 'none'
                      }}
                    >
                      {/* Active Checkmark Pill */}
                      {isSelected && (
                        <div
                          style={{
                            position: 'absolute',
                            top: 6,
                            right: 6,
                            width: 16,
                            height: 16,
                            borderRadius: '50%',
                            background: '#2563EB',
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                        >
                          <Check size={11} strokeWidth={3} />
                        </div>
                      )}

                      {/* Icon */}
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 12,
                          background: isSelected ? '#DBEAFE' : '#F1F5F9',
                          color: isSelected ? '#2563EB' : '#1E293B',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginBottom: 6
                        }}
                      >
                        {cat.id === 'bike' && <Bike size={22} />}
                        {cat.id === 'auto' && <AutoRickshawIcon size={22} color={isSelected ? '#2563EB' : '#1E293B'} />}
                        {cat.id === 'cab' && <Car size={22} />}
                      </div>

                      {/* Category Title */}
                      <span style={{ fontSize: '0.84rem', fontWeight: '800', color: '#0F172A', marginBottom: 2 }}>
                        {cat.name}
                      </span>

                      {/* Estimated Fare */}
                      <span style={{ fontSize: '1.05rem', fontWeight: '900', color: isSelected ? '#2563EB' : '#059669', lineHeight: 1.1 }}>
                        ₹{cat.estimatedFare}
                      </span>

                      {/* ETA & Duration */}
                      <span style={{ fontSize: '0.67rem', color: '#64748B', fontWeight: '700', marginTop: 4 }}>
                        {cat.etaMins}m away • ~{cat.durationMins}m
                      </span>

                      {/* Live Available Count Tag */}
                      <span
                        style={{
                          fontSize: '0.62rem',
                          fontWeight: '800',
                          color: cat.availableCount > 0 ? '#059669' : '#DC2626',
                          background: cat.availableCount > 0 ? '#ECFDF5' : '#FEF2F2',
                          borderRadius: 6,
                          padding: '2px 6px',
                          marginTop: 6
                        }}
                      >
                        {cat.availableCount > 0 ? `${cat.availableCount} available` : 'Busy now'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: FIND BEST RIDE BUTTON & RANKED BEST MATCH RESULTS */}
          {routeMetrics.isValid && !isSameLocation && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* Primary Action Button */}
              <button
                onClick={() => {
                  const params = {
                    from: fromLocation.trim(),
                    to: toLocation.trim(),
                    vehicleCategory: activeCategory
                  };
                  performRideSearch(params);
                }}
                disabled={isSearching}
                style={{
                  width: '100%',
                  height: 46,
                  borderRadius: 14,
                  background: '#2563EB',
                  color: '#FFFFFF',
                  border: 'none',
                  fontSize: '0.92rem',
                  fontWeight: '800',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  cursor: isSearching ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 14px rgba(37, 99, 235, 0.25)',
                  transition: 'background 0.15s ease'
                }}
              >
                <Sparkles size={17} />
                <span>
                  {isSearching
                    ? 'Matching Corridor Drivers...'
                    : `Find Best ${activeCategory.toUpperCase()} Ride (₹${categoryEstimates.find(c => c.id === activeCategory)?.estimatedFare || 82})`}
                </span>
              </button>

              {/* Loading State */}
              {isSearching && (
                <div
                  style={{
                    padding: '20px',
                    textAlign: 'center',
                    background: '#FFFFFF',
                    borderRadius: 16,
                    border: '1px solid #E2E8F0',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 8
                  }}
                >
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      border: '3px solid #DBEAFE',
                      borderTopColor: '#2563EB',
                      animation: 'rmSpin 0.8s linear infinite'
                    }}
                  />
                  <span style={{ fontSize: '0.82rem', fontWeight: '700', color: '#1E293B' }}>
                    Comparing available corridor captains & calculating match scores...
                  </span>
                </div>
              )}

              {/* RIDE RESULTS: HIGHLIGHTED BEST MATCH RESULT */}
              {!isSearching && bestMatch && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div
                    style={{
                      background: '#FFFFFF',
                      borderRadius: 18,
                      border: '2px solid #10B981',
                      boxShadow: '0 6px 18px rgba(16, 185, 129, 0.12)',
                      padding: '14px',
                      position: 'relative'
                    }}
                  >
                    {/* Best Match Header Ribbon */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingBottom: 10,
                        borderBottom: '1px solid #F1F5F9'
                      }}
                    >
                      <div
                        style={{
                          background: '#ECFDF5',
                          color: '#059669',
                          borderRadius: 20,
                          padding: '3px 10px',
                          fontSize: '0.72rem',
                          fontWeight: '800',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 5
                        }}
                      >
                        <Sparkles size={13} />
                        <span>BEST MATCH</span>
                      </div>

                      {/* Genuine Route Compatibility Calculated by Matching Engine */}
                      <div
                        style={{
                          background: '#EFF6FF',
                          border: '1px solid #BFDBFE',
                          color: '#2563EB',
                          borderRadius: 8,
                          padding: '3px 8px',
                          fontSize: '0.74rem',
                          fontWeight: '800'
                        }}
                      >
                        {bestMatch.matchScore || 94}% Compatibility
                      </div>
                    </div>

                    {/* Driver & Vehicle Information */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0' }}>
                      <img
                        src={bestMatch.avatar || 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150'}
                        alt={bestMatch.driverName}
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: '50%',
                          objectFit: 'cover',
                          border: '2px solid #10B981'
                        }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: '0.94rem', fontWeight: '800', color: '#0F172A' }}>
                            {bestMatch.driverName}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: '#059669' }}>
                            <ShieldCheck size={14} />
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                          <span style={{ display: 'flex', alignItems: 'center', color: '#D97706', fontSize: '0.75rem', fontWeight: '800' }}>
                            <Star size={12} fill="#D97706" style={{ marginRight: 2 }} />
                            {bestMatch.rating}
                          </span>
                          <span style={{ color: '#94A3B8', fontSize: '0.70rem' }}>•</span>
                          <span style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: '600' }}>
                            {bestMatch.vehicle} ({bestMatch.plate})
                          </span>
                        </div>
                      </div>

                      {/* Fare */}
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '1.25rem', fontWeight: '900', color: '#0F2E5C' }}>
                          ₹{bestMatch.cost}
                        </div>
                        <span style={{ fontSize: '0.66rem', color: '#059669', fontWeight: '800' }}>
                          Save ~55%
                        </span>
                      </div>
                    </div>

                    {/* Corridor Pickup & Detour Details */}
                    <div
                      style={{
                        background: '#F8FAFC',
                        borderRadius: 12,
                        padding: '8px 10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '0.72rem',
                        fontWeight: '700',
                        color: '#475569',
                        marginBottom: 12
                      }}
                    >
                      <span>📍 {bestMatch.pickupDistanceKm || 0.3} km to pickup ({bestMatch.pickup})</span>
                      <span style={{ color: '#2563EB' }}>ETA {bestMatch.etaMins || 2}m</span>
                    </div>

                    {/* SELECT RIDE BUTTON (Opens Confirmation Sheet) */}
                    <button
                      onClick={() => handleOpenReview(bestMatch)}
                      style={{
                        width: '100%',
                        height: 42,
                        borderRadius: 12,
                        background: '#059669',
                        color: '#FFFFFF',
                        border: 'none',
                        fontSize: '0.88rem',
                        fontWeight: '800',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        cursor: 'pointer',
                        boxShadow: '0 4px 10px rgba(5, 150, 105, 0.2)'
                      }}
                    >
                      <span>Select Ride</span>
                      <ChevronRight size={16} />
                    </button>
                  </div>

                  {/* OTHER AVAILABLE RIDES IN THIS CATEGORY FOR COMPARISON */}
                  {otherRides.length > 0 && (
                    <div>
                      <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#64748B', textTransform: 'uppercase' }}>
                        Other Available {activeCategory.toUpperCase()} Options ({otherRides.length})
                      </span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                        {otherRides.map(ride => (
                          <div
                            key={ride.id}
                            style={{
                              background: '#FFFFFF',
                              borderRadius: 14,
                              border: '1px solid #E2E8F0',
                              padding: '10px 14px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                              <img
                                src={ride.avatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150'}
                                alt={ride.driverName}
                                style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover' }}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: '0.86rem', fontWeight: '800', color: '#0F172A' }}>
                                  {ride.driverName}
                                </div>
                                <div style={{ fontSize: '0.70rem', color: '#64748B' }}>
                                  {ride.vehicle} • {ride.rating} ★ • {ride.etaMins}m away
                                </div>
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <span style={{ fontSize: '1rem', fontWeight: '900', color: '#0F2E5C' }}>
                                ₹{ride.cost}
                              </span>
                              <button
                                onClick={() => handleOpenReview(ride)}
                                style={{
                                  background: '#EFF6FF',
                                  border: '1px solid #BFDBFE',
                                  color: '#2563EB',
                                  borderRadius: 8,
                                  padding: '6px 12px',
                                  fontSize: '0.76rem',
                                  fontWeight: '800',
                                  cursor: 'pointer'
                                }}
                              >
                                Select
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Empty State: No Rides Available for this Category */}
              {!isSearching && !bestMatch && (
                <div
                  style={{
                    background: '#FFFFFF',
                    borderRadius: 16,
                    border: '1px solid #E2E8F0',
                    padding: '24px 16px',
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <Car size={32} color="#94A3B8" />
                  <span style={{ fontSize: '0.90rem', fontWeight: '800', color: '#1E293B' }}>
                    No {activeCategory.toUpperCase()} Rides Currently Available
                  </span>
                  <p style={{ fontSize: '0.75rem', color: '#64748B', maxWidth: 280, margin: 0 }}>
                    No drivers are currently offering carpools on this corridor for {activeCategory}. Please select another vehicle category above.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* STEP 5: RIDE SUMMARY & EXPLICIT BOOKING CONFIRMATION MODAL */}
      {isReviewModalOpen && rideToReview && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            animation: 'rmFadeIn 0.2s ease-out'
          }}
          onClick={() => setIsReviewModalOpen(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 480,
              background: '#FFFFFF',
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: '18px 20px 24px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              boxShadow: '0 -10px 30px rgba(0,0,0,0.2)'
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <span style={{ fontSize: '0.70rem', color: '#2563EB', fontWeight: '800', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                  STEP 5 • REVIEW & CONFIRM RIDE
                </span>
                <h3 style={{ fontSize: '1.14rem', fontWeight: '900', color: '#0F2E5C', margin: '2px 0 0 0' }}>
                  Ride Summary
                </h3>
              </div>
              <button
                onClick={() => setIsReviewModalOpen(false)}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: '#F1F5F9',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#64748B',
                  cursor: 'pointer'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Route Summary */}
            <div
              style={{
                background: '#F8FAFC',
                borderRadius: 14,
                border: '1px solid #E2E8F0',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: 8
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981' }} />
                <span style={{ fontSize: '0.80rem', fontWeight: '700', color: '#0F172A' }}>
                  Pickup: {fromLocation}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#EF4444' }} />
                <span style={{ fontSize: '0.80rem', fontWeight: '700', color: '#0F172A' }}>
                  Drop: {toLocation}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#64748B', paddingTop: 4, borderTop: '1px solid #E2E8F0' }}>
                <span>Distance: {routeMetrics.distanceKm} km</span>
                <span>Est. Duration: ~{routeMetrics.durationMin} min</span>
              </div>
            </div>

            {/* Captain & Vehicle Card */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '4px 0' }}>
              <img
                src={rideToReview.avatar || 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150'}
                alt={rideToReview.driverName}
                style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover' }}
              />
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: '0.94rem', fontWeight: '800', color: '#0F172A' }}>
                    {rideToReview.driverName}
                  </span>
                  <span style={{ color: '#059669', display: 'flex', alignItems: 'center' }}>
                    <ShieldCheck size={14} />
                  </span>
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                  {rideToReview.vehicle} ({rideToReview.plate}) • {rideToReview.rating} ★
                </div>
              </div>
            </div>

            {/* Fare Breakdown */}
            <div
              style={{
                background: '#FFFFFF',
                borderRadius: 14,
                border: '1px solid #E2E8F0',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: '#64748B' }}>
                <span>Shared Fuel & Operating Share</span>
                <span style={{ fontWeight: '700', color: '#0F172A' }}>₹{Math.round(rideToReview.cost * 0.82)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: '#64748B' }}>
                <span>Expressway Toll Allocation</span>
                <span style={{ fontWeight: '700', color: '#0F172A' }}>₹{Math.round(rideToReview.cost * 0.12)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: '#64748B' }}>
                <span>Platform & Safety Fee</span>
                <span style={{ fontWeight: '700', color: '#0F172A' }}>₹{Math.round(rideToReview.cost * 0.06)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1rem', fontWeight: '900', color: '#0F2E5C', paddingTop: 6, borderTop: '1px solid #F1F5F9' }}>
                <span>Total Payable</span>
                <span style={{ color: '#059669' }}>₹{rideToReview.cost}</span>
              </div>
            </div>

            {/* Explicit Notice */}
            <span style={{ fontSize: '0.70rem', color: '#64748B', textAlign: 'center' }}>
              ℹ️ Your booking is confirmed only after you tap the button below.
            </span>

            {/* Confirm Booking CTA */}
            <button
              onClick={handleConfirmBookingAction}
              disabled={isConfirmingBooking}
              style={{
                width: '100%',
                height: 48,
                borderRadius: 14,
                background: '#2563EB',
                color: '#FFFFFF',
                border: 'none',
                fontSize: '0.94rem',
                fontWeight: '800',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                cursor: isConfirmingBooking ? 'not-allowed' : 'pointer',
                boxShadow: '0 4px 14px rgba(37, 99, 235, 0.25)'
              }}
            >
              <CheckCircle2 size={18} />
              <span>{isConfirmingBooking ? 'Processing Request...' : `Confirm Booking • ₹${rideToReview.cost}`}</span>
            </button>
          </div>
        </div>
      )}

      {/* BOOKING SUCCESS NOTIFICATION MODAL */}
      {isBookingSuccessModalOpen && confirmedBookingDetails && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 1050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            animation: 'rmFadeIn 0.2s ease-out'
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 400,
              background: '#FFFFFF',
              borderRadius: 22,
              padding: '24px 20px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
              boxShadow: '0 12px 32px rgba(0,0,0,0.2)'
            }}
          >
            <div
              style={{
                width: 60,
                height: 60,
                borderRadius: '50%',
                background: '#ECFDF5',
                color: '#059669',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '2px solid #10B981'
              }}
            >
              <CheckCircle2 size={32} />
            </div>

            <h3 style={{ fontSize: '1.20rem', fontWeight: '900', color: '#0F2E5C', margin: 0 }}>
              Ride Request Sent!
            </h3>

            <p style={{ fontSize: '0.80rem', color: '#475569', margin: 0, lineHeight: 1.45 }}>
              Captain <strong>{confirmedBookingDetails.ride.driverName}</strong> has received your request for <strong>{confirmedBookingDetails.ride.vehicle}</strong> (₹{confirmedBookingDetails.ride.cost}).
            </p>

            <div
              style={{
                background: '#F8FAFC',
                borderRadius: 12,
                padding: '10px 14px',
                width: '100%',
                fontSize: '0.74rem',
                color: '#64748B',
                textAlign: 'left'
              }}
            >
              <div><strong>Booking ID:</strong> {confirmedBookingDetails.bookingId}</div>
              <div><strong>Pickup:</strong> {fromLocation}</div>
              <div><strong>Drop:</strong> {toLocation}</div>
            </div>

            <button
              onClick={() => {
                setIsBookingSuccessModalOpen(false);
                goToScreen(15); // Screen 15: Live Active Ride Tracking
              }}
              style={{
                width: '100%',
                height: 44,
                borderRadius: 12,
                background: '#059669',
                color: '#FFFFFF',
                border: 'none',
                fontSize: '0.88rem',
                fontWeight: '800',
                cursor: 'pointer',
                marginTop: 4
              }}
            >
              Track Ride Live (Screen 15)
            </button>

            <button
              onClick={() => setIsBookingSuccessModalOpen(false)}
              style={{
                background: 'none',
                border: 'none',
                color: '#64748B',
                fontSize: '0.78rem',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              Back to Home
            </button>
          </div>
        </div>
      )}

      {/* 4. ROLE-BASED BOTTOM NAVIGATION BAR */}
      <AndroidBottomNav
        currentScreen={8}
        activeMode="passenger"
        onNavigate={goToScreen}
      />
    </div>
  );
};
