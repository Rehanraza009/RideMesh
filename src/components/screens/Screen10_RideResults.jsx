// ==============================================================================
// SCREEN 10: AVAILABLE RIDES (ALGORITHM-DRIVEN MULTI-FACTOR RESULTS)
// Layer 1 & 2 (User & Application Layer) - Matched Commuter Selection
//
// Displays verified algorithm outputs calculated by matchingEngine.js:
// - Compatibility score (%) & contributing factors
// - Driver credentials & verification badge
// - Transparent cost sharing (₹) & estimated pickup ETA
// - Interactive sorting & filtering
// - Core principle: AI recommends; the user decides.
// ==============================================================================
import React, { useState, useMemo } from 'react';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { ScreenHeader } from '../common/ScreenHeader';
import {
  Star,
  Clock,
  Sparkles,
  SlidersHorizontal,
  ShieldCheck,
  ChevronRight,
  Info,
  Car,
  TrendingDown,
  Navigation,
  RotateCcw
} from 'lucide-react';

export const Screen10_RideResults = () => {
  const {
    matchedRides,
    matchingMetadata,
    setSelectedDriver,
    searchParams,
    performRideSearch,
    isSearching,
    goToScreen
  } = useRideMesh();

  const [filterMode, setFilterMode] = useState('best'); // 'best' | 'cheapest' | 'fastest' | 'closest'
  const [expandedExplanationId, setExpandedExplanationId] = useState(null);

  // Fallback default rides if search hasn't been run yet
  const effectiveRides = useMemo(() => {
    if (matchedRides && matchedRides.length > 0) {
      return matchedRides;
    }
    // Deterministic starter candidates matching reference poster
    return [
      {
        id: 'ride_1',
        driverName: 'Rahul Sharma',
        avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150',
        rating: 4.8,
        reviewCount: 120,
        cost: 60,
        time: '08:30 AM',
        etaMins: 15,
        route: 'Galgotias -> Knowledge Park',
        from: 'Galgotias University',
        to: 'Knowledge Park',
        pickup: 'Galgotias Gate 1',
        seatsLeft: 2,
        vehicle: 'Hyundai i20',
        plate: 'UP16AB1234',
        matchScore: 92,
        detourKm: 0.4,
        subScores: { routeMatchPercent: 96, timeMatchPercent: 94, pickupFeasibilityPercent: 92 },
        explanation: '92% Match: High corridor alignment along the Expressway, 0.4 km detour.',
        verified: true
      },
      {
        id: 'ride_2',
        driverName: 'Priya Mehta',
        avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150',
        rating: 4.6,
        reviewCount: 85,
        cost: 70,
        time: '08:00 AM',
        etaMins: 18,
        route: 'Via Pari Chowk',
        from: 'Galgotias University',
        to: 'Pari Chowk',
        pickup: 'Pari Chowk Roundabout',
        seatsLeft: 3,
        vehicle: 'Tata Nexon EV',
        plate: 'UP16BC5678',
        matchScore: 87,
        detourKm: 0.8,
        subScores: { routeMatchPercent: 88, timeMatchPercent: 90, pickupFeasibilityPercent: 85 },
        explanation: '87% Match: Close timing schedule with green electric vehicle.',
        verified: true
      },
      {
        id: 'ride_3',
        driverName: 'Amit Verma',
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
        rating: 4.9,
        reviewCount: 210,
        cost: 80,
        time: '08:15 AM',
        etaMins: 20,
        route: 'Galgotias -> Noida Sec 62',
        from: 'Galgotias University',
        to: 'Noida Sector 62',
        pickup: 'Alpha 1 Ramp',
        seatsLeft: 1,
        vehicle: 'Honda City',
        plate: 'DL8CA9902',
        matchScore: 81,
        detourKm: 1.2,
        subScores: { routeMatchPercent: 82, timeMatchPercent: 85, pickupFeasibilityPercent: 80 },
        explanation: '81% Match: Direct destination corridor match with 1.2 km detour.',
        verified: true
      }
    ];
  }, [matchedRides]);

  // Sort candidates dynamically based on active filter policy
  const sortedRides = useMemo(() => {
    const list = [...effectiveRides];
    if (filterMode === 'cheapest') {
      return list.sort((a, b) => a.cost - b.cost || b.matchScore - a.matchScore);
    } else if (filterMode === 'fastest') {
      return list.sort((a, b) => a.etaMins - b.etaMins || b.matchScore - a.matchScore);
    } else if (filterMode === 'closest') {
      return list.sort((a, b) => (a.detourKm || 0) - (b.detourKm || 0) || b.matchScore - a.matchScore);
    }
    // Default: 'best' match score descending
    return list.sort((a, b) => b.matchScore - a.matchScore);
  }, [effectiveRides, filterMode]);

  const handleSelectRide = (ride) => {
    setSelectedDriver(ride);
    goToScreen(11); // Screen 11: Ride Details
  };

  const toggleExplanation = (e, id) => {
    e.stopPropagation();
    setExpandedExplanationId(prev => (prev === id ? null : id));
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#F8FAFC',
        justifyContent: 'space-between',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 20 }}>
        <AndroidStatusBar />
        <ScreenHeader
          title="Available Rides"
          showBack={true}
          onBack={() => goToScreen(8)} // Back to Find a Ride
          rightAction={
            <button
              onClick={() => goToScreen(9)} // Screen 9: Search Filters
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#2563EB',
                cursor: 'pointer'
              }}
              aria-label="Filter"
            >
              <SlidersHorizontal size={17} />
            </button>
          }
        />

        {/* Search Context & Algorithm Metadata Bar */}
        <div
          style={{
            margin: '8px 18px 10px 18px',
            padding: '10px 14px',
            background: '#FFFFFF',
            border: '1.5px solid #E2E8F0',
            borderRadius: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)'
          }}
        >
          <div>
            <div style={{ fontSize: '0.86rem', fontWeight: '800', color: '#0F172A' }}>
              {searchParams?.from || 'Galgotias University'} → {searchParams?.to || 'Noida Sector 62'}
            </div>
            <div style={{ fontSize: '0.70rem', color: '#64748B', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>{searchParams?.date || 'Mon, 13 Oct 2026'} • {searchParams?.time || '08:30 AM'}</span>
              <span>•</span>
              <span style={{ color: '#059669', fontWeight: '700' }}>
                Algorithm: {matchingMetadata?.computationTimeMs ? `${matchingMetadata.computationTimeMs}ms` : 'Multi-Factor v2.4'}
              </span>
            </div>
          </div>

          <button
            onClick={() => goToScreen(8)}
            style={{
              background: '#EFF6FF',
              border: '1px solid #BFDBFE',
              color: '#2563EB',
              fontSize: '0.74rem',
              fontWeight: '800',
              padding: '4px 10px',
              borderRadius: 10,
              cursor: 'pointer'
            }}
          >
            Edit
          </button>
        </div>

        {/* Filter / Sort Strategy Pills */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            padding: '0 18px 12px 18px',
            overflowX: 'auto',
            scrollbarWidth: 'none'
          }}
        >
          {[
            { id: 'best', label: 'Best Match' },
            { id: 'cheapest', label: 'Cheapest' },
            { id: 'fastest', label: 'Fastest' },
            { id: 'closest', label: 'Closest Detour' }
          ].map(f => {
            const isActive = filterMode === f.id;
            return (
              <button
                key={f.id}
                onClick={() => setFilterMode(f.id)}
                style={{
                  padding: '7px 14px',
                  borderRadius: 20,
                  border: isActive ? '1.5px solid #2563EB' : '1px solid #E2E8F0',
                  background: isActive ? '#EFF6FF' : '#FFFFFF',
                  color: isActive ? '#2563EB' : '#475569',
                  fontSize: '0.78rem',
                  fontWeight: isActive ? '800' : '600',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease'
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Matched Ride Cards List */}
        <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {sortedRides.map((ride) => {
            const isExpanded = expandedExplanationId === ride.id;
            const sub = ride.subScores || {};

            return (
              <div
                key={ride.id}
                onClick={() => handleSelectRide(ride)}
                style={{
                  background: '#FFFFFF',
                  borderRadius: 20,
                  padding: '16px',
                  border: '1.5px solid #E2E8F0',
                  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease'
                }}
              >
                {/* Top Row: Driver Avatar + Name + Rating + Price */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <img
                      src={ride.avatar}
                      alt={ride.driverName}
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 16,
                        objectFit: 'cover',
                        border: '2px solid #2563EB'
                      }}
                    />
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <h3 style={{ fontSize: '1.02rem', fontWeight: '800', color: '#0F172A', margin: 0 }}>
                          {ride.driverName}
                        </h3>
                        {ride.verified && <ShieldCheck size={16} color="#10B981" />}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                        <Star size={13} fill="#F59E0B" color="#F59E0B" />
                        <span style={{ fontSize: '0.82rem', fontWeight: '800', color: '#B45309' }}>
                          {ride.rating}
                        </span>
                        <span style={{ fontSize: '0.74rem', color: '#64748B' }}>
                          ({ride.reviewCount || 100} rides)
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Price */}
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '1.55rem', fontWeight: '900', color: '#0F172A', lineHeight: 1 }}>
                      ₹{ride.cost}
                    </div>
                    <div style={{ fontSize: '0.67rem', color: '#64748B', fontWeight: '700', marginTop: 3 }}>
                      Per seat
                    </div>
                  </div>
                </div>

                {/* Middle Row: Schedule • ETA • Corridor */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: '#F8FAFC',
                    borderRadius: 12,
                    padding: '8px 12px',
                    border: '1px solid #F1F5F9',
                    marginBottom: 10
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.80rem', fontWeight: '700', color: '#1E293B' }}>
                    <Clock size={15} color="#2563EB" />
                    <span>{ride.time} • {ride.etaMins} min</span>
                    {ride.seatsLeft && (
                      <span style={{ color: '#64748B', fontWeight: '600', marginLeft: 4 }}>
                        • {ride.seatsLeft} seat(s) left
                      </span>
                    )}
                  </div>

                  <div style={{ fontSize: '0.76rem', color: '#64748B', fontWeight: '600' }}>
                    {ride.vehicle || 'Tata Nexon EV'}
                  </div>
                </div>

                {/* Bottom Row: Score Badge + Factors Toggle + Select CTA */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <div
                      style={{
                        background: '#DCFCE7',
                        color: '#15803D',
                        fontSize: '0.75rem',
                        fontWeight: '800',
                        padding: '4px 10px',
                        borderRadius: 20,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        border: '1px solid #86EFAC'
                      }}
                    >
                      <Sparkles size={12} />
                      <span>{ride.matchScore}% Route Match</span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => toggleExplanation(e, ride.id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#64748B',
                        cursor: 'pointer',
                        padding: '4px',
                        display: 'flex',
                        alignItems: 'center'
                      }}
                      title="Inspect match calculation breakdown"
                    >
                      <Info size={15} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#2563EB', fontSize: '0.84rem', fontWeight: '800' }}>
                    <span>Select</span>
                    <ChevronRight size={16} />
                  </div>
                </div>

                {/* Explainable AI Match Factor Drawer (Section 4 & 31) */}
                {isExpanded && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: '10px 12px',
                      background: '#F0FDF4',
                      borderRadius: 12,
                      border: '1px solid #BBF7D0',
                      fontSize: '0.74rem',
                      color: '#166534',
                      lineHeight: 1.45
                    }}
                  >
                    <div style={{ fontWeight: '800', marginBottom: 4, color: '#14532D' }}>
                      Why this match was recommended:
                    </div>
                    <div style={{ marginBottom: 6 }}>
                      {ride.explanation || `${ride.matchScore}% weighted compatibility score.`}
                    </div>
                    {sub.routeMatchPercent && (
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: '0.70rem', color: '#15803D', fontWeight: '700' }}>
                        <span>Corridor: {sub.routeMatchPercent}%</span>
                        <span>•</span>
                        <span>Timing: {sub.timeMatchPercent}%</span>
                        <span>•</span>
                        <span>Detour: {ride.detourKm || 0.4} km</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
