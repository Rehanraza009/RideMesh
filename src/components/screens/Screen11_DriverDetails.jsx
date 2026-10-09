// ==============================================================================
// SCREEN 11: RIDE DETAILS & SEAT BOOKING (PASSENGER FLOW - SCREEN 4 IN REFERENCE POSTER)
// Exactly matches reference poster:
// Top: Back arrow + "Ride Details" + Share icon
// Driver Strip: Avatar + Rahul Sharma + ⭐ 4.8 (120 rides)
// Route Map Card: Route line from start (green dot) to destination (red pin)
// Fare strip: 08:30 AM | ₹60 Per seat
// 3 Metrics: 15 min (est.) | 12 km (est.) | 2 seats left
// Primary CTA: "Book Seat" -> Navigates to Payment (Screen 30)
// ==============================================================================
import React, { useState } from 'react';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { ScreenHeader } from '../common/ScreenHeader';
import { GoogleMapView } from '../common/GoogleMapView';
import {
  Star,
  ShieldCheck,
  Clock,
  Navigation,
  MapPin,
  Share2,
  Users,
  Car,
  ChevronRight,
  Shield,
  Sparkles
} from 'lucide-react';

export const Screen11_DriverDetails = () => {
  const { selectedDriver, searchParams, goToScreen } = useRideMesh();
  const [copiedShare, setCopiedShare] = useState(false);

  const driver = selectedDriver || {
    id: 'ride_1',
    driverName: 'Rahul Sharma',
    avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150',
    rating: 4.8,
    reviewCount: 120,
    vehicle: 'Hyundai i20',
    plate: 'UP16AB1234',
    from: searchParams?.from || 'Galgotias University',
    to: searchParams?.to || 'Knowledge Park',
    pickup: 'Galgotias Gate 1',
    time: '08:30 AM',
    etaMins: 15,
    distanceKm: 12,
    seatsLeft: 2,
    cost: 60,
    matchScore: 92
  };

  const fare = driver.cost || 60;
  const time = driver.time || '08:30 AM';
  const etaMins = driver.etaMins || 15;
  const distanceKm = driver.distanceKm || 12;
  const seatsLeft = driver.seatsLeft ?? 2;

  const handleShareTrip = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `RideMesh Trip with ${driver.driverName}`,
          text: `Check out this verified ride on RideMesh with ${driver.driverName} from ${driver.from} to ${driver.to} for ₹${fare}.`,
          url: window.location.href
        });
      } catch {}
    } else {
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    }
  };

  const handleBookSeat = () => {
    goToScreen(30); // Screen 30: Payment Gateway (Screen 5 in Reference Poster)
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
      <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 16 }}>
        <AndroidStatusBar />
        <ScreenHeader
          title="Ride Details"
          showBack={true}
          onBack={() => goToScreen(10)} // Back to Available Rides
          rightAction={
            <button
              onClick={handleShareTrip}
              style={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                background: '#F1F5F9',
                border: '1px solid #E2E8F0',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#2563EB'
              }}
              aria-label="Share Ride"
            >
              <Share2 size={17} />
            </button>
          }
        />

        {copiedShare && (
          <div
            style={{
              margin: '0 20px 8px 20px',
              padding: '8px 12px',
              background: '#DCFCE7',
              border: '1px solid #86EFAC',
              borderRadius: 12,
              color: '#15803D',
              fontSize: '0.78rem',
              fontWeight: '700',
              textAlign: 'center'
            }}
          >
            Ride link copied to clipboard!
          </div>
        )}

        <div style={{ padding: '12px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Driver Mini Bar (Exact match to reference poster) */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: 18,
              padding: '14px 16px',
              border: '1px solid #E2E8F0',
              boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
              display: 'flex',
              alignItems: 'center',
              gap: 12
            }}
          >
            <img
              src={driver.avatar || 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150'}
              alt={driver.driverName}
              style={{
                width: 50,
                height: 50,
                borderRadius: 16,
                objectFit: 'cover',
                border: '2px solid #2563EB'
              }}
            />

            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <h3
                  style={{
                    fontFamily: 'var(--rm-font-display)',
                    fontSize: '1.08rem',
                    fontWeight: '800',
                    color: '#0F172A',
                    margin: 0
                  }}
                >
                  {driver.driverName || 'Rahul Sharma'}
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', color: '#10B981' }}>
                  <ShieldCheck size={16} />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: '0.84rem', fontWeight: '800', color: '#B45309' }}>
                  <Star size={13} fill="#F59E0B" color="#F59E0B" /> {driver.rating || '4.8'}
                </span>
                <span style={{ fontSize: '0.78rem', color: '#64748B' }}>
                  ({driver.reviewCount || 120} rides)
                </span>
              </div>
            </div>

            {/* Vehicle Chip */}
            <div
              style={{
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: 10,
                padding: '6px 10px',
                textAlign: 'right'
              }}
            >
              <div style={{ fontSize: '0.76rem', fontWeight: '800', color: '#0F172A' }}>
                {driver.vehicle || 'Hyundai i20'}
              </div>
              <div style={{ fontSize: '0.68rem', color: '#64748B', fontFamily: 'monospace' }}>
                {driver.plate || 'UP16AB1234'}
              </div>
            </div>
          </div>

          {/* Route Map Card (Poster visual: start green dot, curved route line, end red pin) */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: 20,
              border: '1px solid #E2E8F0',
              overflow: 'hidden',
              boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)'
            }}
          >
            {/* Interactive / Vector Route Map */}
            <div style={{ width: '100%', height: 210, position: 'relative' }}>
              <GoogleMapView
                mode="route-preview"
                origin={driver.from}
                destination={driver.to}
                height="100%"
              />
            </div>

            {/* Time & Fare Strip directly below map */}
            <div
              style={{
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderTop: '1px solid #E2E8F0',
                background: '#FFFFFF'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Clock size={18} color="#2563EB" />
                <span style={{ fontSize: '1.05rem', fontWeight: '800', color: '#0F172A' }}>
                  {time}
                </span>
              </div>

              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: '1.45rem', fontWeight: '900', color: '#0F172A' }}>
                  ₹{fare}
                </span>
                <span style={{ fontSize: '0.8rem', color: '#64748B', marginLeft: 4 }}>
                  Per seat
                </span>
              </div>
            </div>

            {/* 3 Metrics Row: Duration, Distance, Seats remaining */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                borderTop: '1px solid #F1F5F9',
                background: '#F8FAFC',
                padding: '12px 14px',
                textAlign: 'center'
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#64748B', fontSize: '0.74rem' }}>
                  <Clock size={13} />
                  <span>Duration</span>
                </div>
                <span style={{ fontSize: '0.88rem', fontWeight: '800', color: '#0F172A' }}>
                  {etaMins} min <span style={{ fontSize: '0.72rem', color: '#64748B' }}>(est.)</span>
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, borderLeft: '1px solid #E2E8F0', borderRight: '1px solid #E2E8F0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#64748B', fontSize: '0.74rem' }}>
                  <Navigation size={13} />
                  <span>Distance</span>
                </div>
                <span style={{ fontSize: '0.88rem', fontWeight: '800', color: '#0F172A' }}>
                  {distanceKm} km <span style={{ fontSize: '0.72rem', color: '#64748B' }}>(est.)</span>
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#64748B', fontSize: '0.74rem' }}>
                  <Users size={13} />
                  <span>Available</span>
                </div>
                <span style={{ fontSize: '0.88rem', fontWeight: '800', color: '#16A34A' }}>
                  {seatsLeft} seats left
                </span>
              </div>
            </div>
          </div>

          {/* Dynamic Pickup Point Suggestion Card */}
          <div
            onClick={() => goToScreen(12)} // Screen 12: Dynamic Pickup Selection
            style={{
              background: '#EFF6FF',
              border: '1.5px solid #BFDBFE',
              borderRadius: 16,
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  background: '#2563EB',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <MapPin size={17} />
              </div>

              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: '800', color: '#1E3A8A' }}>
                  Optimized Pickup: {driver.pickup || 'Galgotias Gate 1'}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#3B82F6' }}>
                  Tap to view dynamic meeting points on map
                </div>
              </div>
            </div>

            <ChevronRight size={18} color="#2563EB" />
          </div>

          {/* Safety Standards Strip */}
          <div
            style={{
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: 14,
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: 10
            }}
          >
            <Shield size={20} color="#10B981" />
            <div style={{ fontSize: '0.78rem', color: '#475569', lineHeight: 1.4 }}>
              <strong>RideMesh Safe Commute:</strong> Real-time GPS tracking, masked calling, and SOS assistance are active for this ride.
            </div>
          </div>
        </div>
      </div>

      {/* Primary CTA Button: "Book Seat" (Exact match to reference poster Screen 4) */}
      <div
        style={{
          padding: '14px 20px 24px 20px',
          background: '#FFFFFF',
          borderTop: '1px solid #E2E8F0'
        }}
      >
        <button
          className="rm-btn rm-btn-primary"
          onClick={handleBookSeat}
          style={{
            height: 52,
            borderRadius: 26,
            fontSize: '1.05rem',
            fontWeight: '800',
            letterSpacing: '0.01em',
            boxShadow: '0 8px 24px rgba(37, 99, 235, 0.35)'
          }}
        >
          <span>Book Seat</span>
        </button>
      </div>
    </div>
  );
};
