// ==============================================================================
// SCREEN 8: PASSENGER HOME / FIND A RIDE (MAP-FIRST EXPERIENCE)
// Aligned with user prompt & Android mobility standards:
// 1. Top Bar: RideMesh Emblem + "Find a Ride" + Tagline + Notification Bell ONLY
//    (REMOVED "Driver Mode" and REMOVED top profile avatar)
// 2. LARGE GOOGLE MAP in the MAIN UPPER AREA:
//    - Real, interactive Google Maps view with Pan & Zoom
//    - Current user location marker
//    - Pickup marker (Green) & Destination marker (Red)
//    - Corridor route polyline
//    - Nearby available driver cars with live tags
//    - Locate-me button & Zoom controls
// 3. BOTTOM FLOATING SEARCH PANEL:
//    - "Where are you going?"
//    - Interactive From (Pickup) & To (Destination) inputs
//    - Date & Time cards
//    - Preferences: Cheapest | Fastest | Fewer Stops
//    - Seats Needed: [— 1 +]
//    - Primary CTA: "Search Rides"
// 4. Role-based 4-Tab Bottom Navigation: Home | My Rides | Bookings | Profile
// ==============================================================================
import React, { useState } from 'react';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { AndroidBottomNav } from '../common/AndroidBottomNav';
import { GoogleMapView } from '../common/GoogleMapView';
import { RideMeshLogo } from '../common/RideMeshLogo';
import {
  Bell,
  MapPin,
  Calendar,
  Clock,
  Users,
  ArrowRight,
  ArrowUpDown,
  Search,
  DollarSign,
  Zap,
  Milestone,
  Check,
  AlertCircle
} from 'lucide-react';

export const Screen8_HomePassenger = () => {
  const {
    searchParams,
    setSearchParams,
    setIsDestinationSearchOpen,
    setIsLocationPickerOpen,
    goToScreen,
    setIsNotificationOpen,
    deviceLocation,
    performRideSearch
  } = useRideMesh();

  const [fromLocation, setFromLocation] = useState(searchParams?.from || 'Galgotias University');
  const [toLocation, setToLocation] = useState(searchParams?.to || 'Noida Sector 62');
  const [dateStr, setDateStr] = useState(searchParams?.date || 'Mon, 13 Oct 2026');
  const [timeStr, setTimeStr] = useState(searchParams?.time || '08:30 AM');
  const [passengers, setPassengers] = useState(searchParams?.passengers || 1);
  const [selectedPref, setSelectedPref] = useState(searchParams?.preference || 'cheapest'); // 'cheapest' | 'fastest' | 'fewer_stops'
  const [errorMessage, setErrorMessage] = useState('');

  const handleSwapLocations = (e) => {
    e.stopPropagation();
    const temp = fromLocation;
    setFromLocation(toLocation);
    setToLocation(temp);
  };

  const handleSearchRides = () => {
    if (!fromLocation.trim()) {
      setErrorMessage('Please specify your pickup location.');
      return;
    }
    if (!toLocation.trim()) {
      setErrorMessage('Please specify your destination.');
      return;
    }

    setErrorMessage('');
    const params = {
      from: fromLocation.trim(),
      to: toLocation.trim(),
      date: dateStr,
      time: timeStr,
      passengers,
      preference: selectedPref
    };

    setSearchParams(params);
    performRideSearch(params);
    goToScreen(10); // Screen 10: Available Matched Rides
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#F8FAFC',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <AndroidStatusBar />

      {/* 1. TOP APP BAR: RideMesh Branding + Tagline + Notification Bell ONLY */}
      <div
        style={{
          padding: '10px 18px',
          background: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          zIndex: 30
        }}
      >
        {/* Left: RideMesh Emblem + Title + Tagline */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <RideMeshLogo variant="emblem" size="sm" />
          <div>
            <h2
              style={{
                fontFamily: 'var(--rm-font-display)',
                fontSize: '1.16rem',
                fontWeight: '900',
                color: '#0F2E5C',
                margin: 0,
                lineHeight: 1.15
              }}
            >
              Find a Ride
            </h2>
            <span style={{ fontSize: '0.67rem', color: '#64748B', fontWeight: '700', letterSpacing: '0.02em' }}>
              SHARE • SAVE • MOVE TOGETHER
            </span>
          </div>
        </div>

        {/* Right: Notification Bell Action ONLY (No Driver Mode, No Profile Avatar) */}
        <button
          onClick={() => setIsNotificationOpen(true)}
          style={{
            width: 38,
            height: 38,
            borderRadius: 12,
            background: '#F8FAFC',
            border: '1.5px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#1E293B',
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

      {/* 2. MAIN UPPER AREA: LARGE INTERACTIVE GOOGLE MAP */}
      <div
        style={{
          flex: '1 1 45%',
          minHeight: '260px',
          position: 'relative',
          overflow: 'hidden',
          background: '#E2E8F0'
        }}
      >
        <GoogleMapView
          mode="home-passenger"
          center={deviceLocation?.latitude ? { lat: deviceLocation.latitude, lng: deviceLocation.longitude } : undefined}
          height="100%"
        />

        {/* Floating Corridor Status Pill on Map */}
        <div
          style={{
            position: 'absolute',
            top: 12,
            left: 14,
            background: 'rgba(255, 255, 255, 0.94)',
            backdropFilter: 'blur(8px)',
            padding: '5px 11px',
            borderRadius: 20,
            fontSize: '0.72rem',
            fontWeight: '700',
            color: '#0F2E5C',
            border: '1px solid rgba(226, 232, 240, 0.9)',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            zIndex: 10
          }}
        >
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#10B981' }} />
          <span>Live Expressway Corridor • 3 Verified Drivers</span>
        </div>
      </div>

      {/* 3. BOTTOM FLOATING SEARCH PANEL */}
      <div
        style={{
          flex: '1 1 55%',
          maxHeight: '56%',
          background: '#FFFFFF',
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          boxShadow: '0 -6px 20px rgba(15, 23, 42, 0.07)',
          borderTop: '1px solid #E2E8F0',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 25,
          overflow: 'hidden'
        }}
      >
        {/* Subtle Panel Drag Indicator */}
        <div style={{ padding: '8px 0 2px 0', display: 'flex', justifyContent: 'center' }}>
          <div style={{ width: 36, height: 4, borderRadius: 2, background: '#CBD5E1' }} />
        </div>

        {/* Scrollable Form Content */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '6px 18px 12px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10
          }}
        >
          {errorMessage && (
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
                gap: 6
              }}
            >
              <AlertCircle size={15} flexShrink={0} />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Location Selection Input Card (From / To with Swap) */}
          <div
            style={{
              background: '#F8FAFC',
              borderRadius: 18,
              border: '1.5px solid #E2E8F0',
              padding: '10px 14px',
              position: 'relative'
            }}
          >
            {/* FROM Input */}
            <div
              onClick={() => setIsLocationPickerOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                paddingBottom: 8,
                borderBottom: '1px solid #E2E8F0',
                cursor: 'pointer'
              }}
            >
              <div
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: '50%',
                  background: '#10B981',
                  boxShadow: '0 0 0 3px #DCFCE7',
                  flexShrink: 0
                }}
              />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '0.64rem', color: '#64748B', fontWeight: '800', letterSpacing: '0.04em' }}>
                  FROM (PICKUP)
                </div>
                <div
                  style={{
                    fontSize: '0.90rem',
                    fontWeight: '800',
                    color: '#0F172A',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  {fromLocation}
                </div>
              </div>
            </div>

            {/* Swap Button */}
            <button
              type="button"
              onClick={handleSwapLocations}
              style={{
                position: 'absolute',
                right: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 32,
                height: 32,
                borderRadius: 10,
                background: '#FFFFFF',
                border: '1px solid #CBD5E1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#2563EB',
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
                zIndex: 5
              }}
              aria-label="Swap pickup and destination"
            >
              <ArrowUpDown size={15} />
            </button>

            {/* TO Input */}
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
                  width: 11,
                  height: 11,
                  borderRadius: '50%',
                  background: '#EF4444',
                  boxShadow: '0 0 0 3px #FEE2E2',
                  flexShrink: 0
                }}
              />
              <div style={{ flex: 1, paddingRight: 36 }}>
                <div style={{ fontSize: '0.64rem', color: '#64748B', fontWeight: '800', letterSpacing: '0.04em' }}>
                  TO (DESTINATION)
                </div>
                <div
                  style={{
                    fontSize: '0.90rem',
                    fontWeight: '800',
                    color: '#0F172A',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  {toLocation}
                </div>
              </div>
            </div>
          </div>

          {/* Date & Time Row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {/* Date Card */}
            <div
              style={{
                background: '#FFFFFF',
                borderRadius: 14,
                border: '1.5px solid #E2E8F0',
                padding: '9px 12px',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <Calendar size={16} color="#2563EB" flexShrink={0} />
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <div style={{ fontSize: '0.64rem', color: '#64748B', fontWeight: '700' }}>Date</div>
                <input
                  type="text"
                  value={dateStr}
                  onChange={e => setDateStr(e.target.value)}
                  style={{
                    width: '100%',
                    background: 'none',
                    border: 'none',
                    outline: 'none',
                    fontSize: '0.82rem',
                    fontWeight: '800',
                    color: '#0F172A',
                    padding: 0
                  }}
                />
              </div>
            </div>

            {/* Time Card */}
            <div
              style={{
                background: '#FFFFFF',
                borderRadius: 14,
                border: '1.5px solid #E2E8F0',
                padding: '9px 12px',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <Clock size={16} color="#2563EB" flexShrink={0} />
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <div style={{ fontSize: '0.64rem', color: '#64748B', fontWeight: '700' }}>Time</div>
                <input
                  type="text"
                  value={timeStr}
                  onChange={e => setTimeStr(e.target.value)}
                  style={{
                    width: '100%',
                    background: 'none',
                    border: 'none',
                    outline: 'none',
                    fontSize: '0.82rem',
                    fontWeight: '800',
                    color: '#0F172A',
                    padding: 0
                  }}
                />
              </div>
            </div>
          </div>

          {/* Preferences & Seats Row */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {/* Preferences Chips */}
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '0.70rem', fontWeight: '800', color: '#0F172A', marginBottom: 5 }}>
                Preferences
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {[
                  { id: 'cheapest', label: 'Cheapest', icon: <DollarSign size={13} /> },
                  { id: 'fastest', label: 'Fastest', icon: <Zap size={13} /> },
                  { id: 'fewer_stops', label: 'Direct', icon: <Milestone size={13} /> }
                ].map(pref => {
                  const isSel = selectedPref === pref.id;
                  return (
                    <button
                      key={pref.id}
                      type="button"
                      onClick={() => setSelectedPref(pref.id)}
                      style={{
                        padding: '6px 4px',
                        borderRadius: 12,
                        background: isSel ? '#EFF6FF' : '#FFFFFF',
                        border: `1.5px solid ${isSel ? '#2563EB' : '#E2E8F0'}`,
                        color: isSel ? '#2563EB' : '#475569',
                        fontSize: '0.68rem',
                        fontWeight: '800',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 3,
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {pref.icon}
                      <span>{pref.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Seats Needed Counter */}
            <div style={{ width: '105px' }}>
              <div style={{ fontSize: '0.70rem', fontWeight: '800', color: '#0F172A', marginBottom: 5 }}>
                Seats
              </div>
              <div
                style={{
                  background: '#FFFFFF',
                  borderRadius: 12,
                  border: '1.5px solid #E2E8F0',
                  padding: '4px 6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <button
                  type="button"
                  onClick={() => setPassengers(Math.max(1, passengers - 1))}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 8,
                    background: '#F1F5F9',
                    border: 'none',
                    fontSize: '0.90rem',
                    fontWeight: '900',
                    color: '#1E293B',
                    cursor: 'pointer'
                  }}
                >
                  —
                </button>
                <span style={{ fontSize: '0.90rem', fontWeight: '900', color: '#0F172A' }}>
                  {passengers}
                </span>
                <button
                  type="button"
                  onClick={() => setPassengers(Math.min(4, passengers + 1))}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 8,
                    background: '#2563EB',
                    border: 'none',
                    fontSize: '0.90rem',
                    fontWeight: '900',
                    color: '#FFFFFF',
                    cursor: 'pointer'
                  }}
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Primary CTA Button: "Search Rides" */}
        <div
          style={{
            padding: '10px 18px 12px 18px',
            background: '#FFFFFF',
            borderTop: '1px solid #F1F5F9'
          }}
        >
          <button
            className="rm-btn rm-btn-primary"
            onClick={handleSearchRides}
            style={{
              height: 48,
              borderRadius: 24,
              fontSize: '0.98rem',
              fontWeight: '800',
              letterSpacing: '0.01em',
              boxShadow: '0 6px 18px rgba(37, 99, 235, 0.35)'
            }}
          >
            <span>Search Rides</span>
            <ArrowRight size={17} strokeWidth={2.5} />
          </button>
        </div>
      </div>

      {/* 4. Role-based 4-Tab Android Bottom Navigation (Home | My Rides | Bookings | Profile) */}
      <AndroidBottomNav />
    </div>
  );
};
