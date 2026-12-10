// ==============================================================================
// SCREEN 22: DRIVER DASHBOARD (DRIVER FLOW - SCREEN 7 IN REFERENCE POSTER)
// Exactly matches reference poster:
// Header: Driver photo + "Hello, Rahul" + Online toggle switch
// Banner: "Go Online to receive ride requests" + "Go Online" [Green toggle ON]
// Stats Row:
//   Card 1: 12 Rides Completed
//   Card 2: ₹1,250 Total Earnings
// Menu List:
//   - My Rides: View upcoming & past
//   - Earnings: View your earnings
//   - Profile: Manage your profile
// Quick Actions: "Create Ride" & "View Requests"
// Bottom Navigation: Home | Rides | Earnings | Profile
// ==============================================================================
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { AndroidBottomNav } from '../common/AndroidBottomNav';
import { GoogleMapView } from '../common/GoogleMapView';
import {
  Bell,
  Calendar,
  Wallet,
  User,
  PlusCircle,
  Repeat,
  ChevronRight,
  Car,
  TrendingUp,
  Sparkles,
  Users,
  Navigation,
  CheckCircle2,
  Inbox
} from 'lucide-react';

export const Screen22_DriverDashboard = () => {
  const { t } = useTranslation();
  const {
    user,
    role,
    toggleActiveMode,
    goToScreen,
    setIsNotificationOpen,
    setIsLanguagePickerOpen,
    hasActiveRide,
    confirmedRide
  } = useRideMesh();

  const [isOnline, setIsOnline] = useState(true);

  const driverName = user?.name ? (user.name.split(' ')[1] || user.name.split(' ')[0]) : 'Rahul';
  const displayAvatar = user?.avatar || 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150';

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

      {/* Top Header Bar matching Reference Poster */}
      <div
        style={{
          padding: '12px 20px',
          background: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          zIndex: 30
        }}
      >
        {/* Driver Photo & Greeting */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            onClick={() => goToScreen(26)}
            style={{
              width: 44,
              height: 44,
              borderRadius: 16,
              border: '2px solid #2563EB',
              padding: 0,
              overflow: 'hidden',
              cursor: 'pointer',
              background: 'none'
            }}
            aria-label="Profile"
          >
            <img
              src={displayAvatar}
              alt={driverName}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </button>

          <div>
            <h2
              style={{
                fontFamily: 'var(--rm-font-display)',
                fontSize: '1.18rem',
                fontWeight: '900',
                color: '#0F172A',
                margin: 0,
                lineHeight: 1.1
              }}
            >
              {t('home.greeting', { name: driverName })}
            </h2>
            <span style={{ fontSize: '0.72rem', color: isOnline ? '#16A34A' : '#64748B', fontWeight: '700' }}>
              {isOnline ? `● ${t('captain.goOnline')}` : `○ ${t('captain.offline')}`}
            </span>
          </div>
        </div>

        {/* Right Actions: Notifications ONLY (No Passenger Mode Switch) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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
              position: 'relative'
            }}
            aria-label="Notifications"
          >
            <Bell size={18} />
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: '#2563EB', position: 'absolute', top: 8, right: 8 }} />
          </button>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px 20px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Go Online Banner Card (Exact match to reference poster Screen 7) */}
        <div
          style={{
            background: '#FFFFFF',
            borderRadius: 20,
            border: '1.5px solid #E2E8F0',
            padding: '16px 18px',
            boxShadow: '0 4px 14px rgba(15, 23, 42, 0.04)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}
        >
          <div>
            <div style={{ fontSize: '0.96rem', fontWeight: '800', color: '#0F172A' }}>
              {t('captain.goOnline')}
            </div>
            <div style={{ fontSize: '0.76rem', color: '#64748B', marginTop: 2 }}>
              Receive carpool ride requests along your route
            </div>
          </div>

          {/* Green Interactive Toggle Switch */}
          <div
            onClick={() => setIsOnline(!isOnline)}
            style={{
              width: 54,
              height: 30,
              borderRadius: 15,
              background: isOnline ? '#10B981' : '#CBD5E1',
              padding: 3,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: isOnline ? 'flex-end' : 'flex-start',
              transition: 'all 0.2s ease',
              flexShrink: 0
            }}
          >
            <div
              style={{
                width: 24,
                height: 24,
                borderRadius: '50%',
                background: '#FFFFFF',
                boxShadow: '0 2px 6px rgba(0,0,0,0.2)'
              }}
            />
          </div>
        </div>

        {/* Stats Row (Exact match to reference poster Screen 7: 12 Rides Completed | ₹1,250 Total Earnings) */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {/* Card 1: 12 Rides Completed */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: 18,
              border: '1.5px solid #E2E8F0',
              padding: '16px',
              boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
              textAlign: 'center'
            }}
          >
            <div style={{ fontSize: '1.9rem', fontWeight: '900', color: '#0F172A', lineHeight: 1 }}>
              12
            </div>
            <div style={{ fontSize: '0.78rem', fontWeight: '700', color: '#64748B', marginTop: 6 }}>
              Rides Completed
            </div>
          </div>

          {/* Card 2: ₹1,250 Total Earnings */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: 18,
              border: '1.5px solid #E2E8F0',
              padding: '16px',
              boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
              textAlign: 'center'
            }}
          >
            <div style={{ fontSize: '1.9rem', fontWeight: '900', color: '#16A34A', lineHeight: 1 }}>
              ₹1,250
            </div>
            <div style={{ fontSize: '0.78rem', fontWeight: '700', color: '#64748B', marginTop: 6 }}>
              Total Earnings
            </div>
          </div>
        </div>

        {/* Quick Actions Strip: Create Ride & View Requests */}
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            className="rm-btn rm-btn-primary"
            onClick={() => goToScreen(23)} // Screen 23: Create Ride (Screen 8 in poster)
            style={{
              flex: 1,
              height: 48,
              borderRadius: 24,
              fontSize: '0.94rem',
              fontWeight: '800',
              gap: 6
            }}
          >
            <PlusCircle size={18} />
            <span>{t('captain.createRide')}</span>
          </button>

          <button
            onClick={() => goToScreen(14)} // Screen 14: Ride Requests (Screen 9 in poster)
            style={{
              flex: 1,
              height: 48,
              borderRadius: 24,
              background: '#EFF6FF',
              border: '1.5px solid #BFDBFE',
              color: '#2563EB',
              fontSize: '0.94rem',
              fontWeight: '800',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              cursor: 'pointer'
            }}
          >
            <Inbox size={18} />
            <span>{t('captain.requests')} (3)</span>
          </button>
        </div>

        {/* Confirmed / Active Ride Banner (if driver has confirmed ride) */}
        {hasActiveRide && (
          <div
            style={{
              background: 'linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%)',
              borderRadius: 18,
              padding: '16px',
              color: '#FFFFFF',
              boxShadow: '0 8px 24px rgba(37, 99, 235, 0.25)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: '0.74rem', fontWeight: '800', color: '#BFDBFE', textTransform: 'uppercase' }}>
                Active Ride Scheduled
              </span>
              <span style={{ fontSize: '0.78rem', fontWeight: '800', color: '#93C5FD' }}>
                Mon, 13 Oct • 08:30 AM
              </span>
            </div>

            <div style={{ fontSize: '1.02rem', fontWeight: '800', marginBottom: 12 }}>
              Galgotias University → Noida Sector 62
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => goToScreen(15)} // Active Ride Navigation
                style={{
                  flex: 1,
                  height: 40,
                  borderRadius: 20,
                  background: '#FFFFFF',
                  color: '#1E3A8A',
                  border: 'none',
                  fontSize: '0.86rem',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
              >
                <Navigation size={16} />
                <span>Navigate & Complete</span>
              </button>
            </div>
          </div>
        )}

        {/* Live Route Corridor Map Card (Section 14 & 18) */}
        <div
          style={{
            height: 135,
            borderRadius: 18,
            overflow: 'hidden',
            border: '1.5px solid #E2E8F0',
            position: 'relative',
            boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)'
          }}
        >
          <GoogleMapView
            mode="home-driver"
            height="100%"
          />
          <div
            style={{
              position: 'absolute',
              bottom: 8,
              left: 10,
              background: 'rgba(255, 255, 255, 0.94)',
              backdropFilter: 'blur(4px)',
              padding: '3px 9px',
              borderRadius: 8,
              fontSize: '0.68rem',
              fontWeight: '700',
              color: '#0F2E5C',
              border: '1px solid rgba(226, 232, 240, 0.9)'
            }}
          >
            Corridor Route: Galgotias ↔ Noida Sec 62
          </div>
        </div>

        {/* Menu Items (Exact match to reference poster Screen 7) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* 1. My Rides */}
          <div
            onClick={() => goToScreen(21)} // Screen 21: Ride History / My Rides
            style={{
              background: '#FFFFFF',
              borderRadius: 18,
              border: '1px solid #E2E8F0',
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background: '#EFF6FF',
                  color: '#2563EB',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Car size={20} />
              </div>

              <div>
                <div style={{ fontSize: '0.94rem', fontWeight: '800', color: '#0F172A' }}>
                  {t('nav.rides')}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                  View upcoming & past
                </div>
              </div>
            </div>

            <ChevronRight size={18} color="#94A3B8" />
          </div>

          {/* 2. Earnings */}
          <div
            onClick={() => goToScreen(25)} // Screen 25: Earnings Dashboard
            style={{
              background: '#FFFFFF',
              borderRadius: 18,
              border: '1px solid #E2E8F0',
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background: '#FEF3C7',
                  color: '#D97706',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Wallet size={20} />
              </div>

              <div>
                <div style={{ fontSize: '0.94rem', fontWeight: '800', color: '#0F172A' }}>
                  Earnings
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                  View your earnings
                </div>
              </div>
            </div>

            <ChevronRight size={18} color="#94A3B8" />
          </div>

          {/* 3. Profile */}
          <div
            onClick={() => goToScreen(26)} // Screen 26: Driver Profile
            style={{
              background: '#FFFFFF',
              borderRadius: 18,
              border: '1px solid #E2E8F0',
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background: '#EFF6FF',
                  color: '#2563EB',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <User size={20} />
              </div>

              <div>
                <div style={{ fontSize: '0.94rem', fontWeight: '800', color: '#0F172A' }}>
                  Profile
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                  Manage your profile
                </div>
              </div>
            </div>

            <ChevronRight size={18} color="#94A3B8" />
          </div>
        </div>
      </div>

      {/* Driver 4-Tab Bottom Navigation */}
      <AndroidBottomNav />
    </div>
  );
};
