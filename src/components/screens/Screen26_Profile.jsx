// ==============================================================================
// SCREEN 26: ROLE-SPECIFIC PROFILES (PASSENGER & DRIVER FULLY SEPARATED)
// Meets Section 5 & 6 requirements:
// - Passenger Profile: Name, Photo, Email, Phone, Rating, Completed rides,
//   Saved locations, Payment methods, Ride history, Safety/Emergency, Notifications,
//   Settings, Help & Support, About RideMesh, Logout.
//   (NO driver earnings, NO vehicle management, NO mode switch banner)
// - Driver Profile: Name, Photo, Email, Phone, Driver rating, Completed rides,
//   Earnings, Vehicle details, Vehicle number, Verification, Settlement, Safety,
//   Notifications, Settings, Help & Support, About RideMesh, Logout.
//   (NO passenger booking controls, NO mode switch banner)
// - Changing account type is done via Settings -> Logout -> Login.
// ==============================================================================
import React, { useState } from 'react';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { AndroidBottomNav } from '../common/AndroidBottomNav';
import { RideMeshLogo } from '../common/RideMeshLogo';
import {
  User,
  Car,
  MapPin,
  CreditCard,
  Bell,
  Shield,
  HelpCircle,
  FileText,
  LogOut,
  ChevronRight,
  Star,
  ShieldCheck,
  CheckCircle2,
  TrendingUp,
  Wallet,
  Calendar,
  Phone,
  Mail,
  Award,
  AlertTriangle,
  Settings,
  BarChart3,
  Leaf
} from 'lucide-react';

export const Screen26_Profile = () => {
  const { user, role, activeMode, logout, goToScreen, setIsNotificationOpen, savedPlaces, rideHistory } = useRideMesh();

  const isDriver = role === 'driver' || activeMode === 'driver';

  const handleLogout = async () => {
    await logout();
  };

  // Driver details
  const driverName = user?.name || 'Rahul Sharma';
  const driverAvatar = user?.avatar || 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150';
  const driverEmail = user?.email || 'driver@ridemesh.demo';
  const driverPhone = user?.phone || '+91 98111 22334';
  const driverRating = user?.rating || 4.8;
  const driverRides = user?.totalRides || 142;
  const vehicleName = user?.vehicle || 'Hyundai i20 (UP16AB1234)';

  // Passenger details
  const passengerName = user?.name || 'RideMesh Commuter';
  const passengerAvatar = user?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150';
  const passengerEmail = user?.email || 'passenger@ridemesh.demo';
  const passengerPhone = user?.phone || '+91 98765 43210';
  const passengerRating = user?.rating || 4.9;
  const passengerRides = (rideHistory?.completed?.length || 0) + (rideHistory?.upcoming?.length || 0);
  const savedPlaceSummary = [
    savedPlaces?.home?.name ? `Home: ${savedPlaces.home.name}` : null,
    savedPlaces?.work?.name ? `Work: ${savedPlaces.work.name}` : null
  ].filter(Boolean).join(' • ');

  // Driver profile menu sections
  const driverSections = [
    {
      id: 'personal',
      label: 'Personal Information',
      icon: <User size={18} color="#2563EB" />,
      detail: driverEmail,
      action: () => alert(`Driver: ${driverName}\nEmail: ${driverEmail}\nPhone: ${driverPhone}`)
    },
    {
      id: 'vehicle',
      label: 'Vehicle Details & RC',
      icon: <Car size={18} color="#2563EB" />,
      detail: vehicleName,
      action: () => alert(`Registered Vehicle:\n${vehicleName}\nRC Status: Verified & Compliant`)
    },
    {
      id: 'verification',
      label: 'Driver Verification & Documents',
      icon: <ShieldCheck size={18} color="#16A34A" />,
      detail: 'Driving License & KYC Verified',
      action: () => alert('DL Status: Verified (Valid till 2032)\nAadhaar KYC: Verified\nBackground Check: Cleared')
    },
    {
      id: 'earnings',
      label: 'Earnings & Settlement',
      icon: <TrendingUp size={18} color="#D97706" />,
      detail: 'Today: ₹1,250 • Weekly: ₹4,820',
      action: () => goToScreen(25)
    },
    {
      id: 'rides',
      label: 'Ride History & Drives',
      icon: <Calendar size={18} color="#2563EB" />,
      detail: `${driverRides} completed carpools`,
      action: () => goToScreen(21)
    },
    {
      id: 'safety',
      label: 'Safety & Incident Reporting',
      icon: <Shield size={18} color="#2563EB" />,
      detail: '24/7 Roadside SOS & Safety Kit',
      action: () => goToScreen(17)
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: <Bell size={18} color="#2563EB" />,
      detail: 'Trip alerts & passenger requests',
      action: () => setIsNotificationOpen(true)
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <Settings size={18} color="#64748B" />,
      detail: 'Route preferences & detour tolerance',
      action: () => goToScreen(27)
    },
    {
      id: 'help',
      label: 'Help & Driver Support',
      icon: <HelpCircle size={18} color="#2563EB" />,
      detail: 'Dedicated driver helpline 24/7',
      action: () => alert('RideMesh Driver Support:\nsupport@ridemesh.demo\nDriver Toll-Free: 1800-RIDE-DRV')
    },
    {
      id: 'research_eval',
      label: 'Research Benchmark (Layer 5)',
      icon: <BarChart3 size={18} color="#2563EB" />,
      detail: 'Benchmark 4 matching strategies & export CSV',
      action: () => goToScreen(24)
    },
    {
      id: 'terms',
      label: 'About RideMesh',
      icon: <FileText size={18} color="#64748B" />,
      detail: 'Carpooling policies & version v2.4',
      action: () => alert('RideMesh Mobility v2.4 (Android)\nIntelligent Carpooling & Community Mobility')
    }
  ];

  // Passenger profile menu sections
  const passengerSections = [
    {
      id: 'personal',
      label: 'Personal Information',
      icon: <User size={18} color="#2864F0" />,
      detail: passengerEmail,
      action: () => alert(`Passenger: ${passengerName}\nEmail: ${passengerEmail}\nPhone: ${passengerPhone}`)
    },
    {
      id: 'saved_places',
      label: 'Saved Locations',
      icon: <MapPin size={18} color="#2864F0" />,
      detail: savedPlaceSummary || 'No saved places yet — set Home or Work from Search',
      action: () => goToScreen(8)
    },
    {
      id: 'payment',
      label: 'Payment Methods',
      icon: <CreditCard size={18} color="#2864F0" />,
      detail: 'UPI (GPay/PhonePe) & Razorpay',
      action: () => goToScreen(30)
    },
    {
      id: 'rides',
      label: 'Ride History & Bookings',
      icon: <Calendar size={18} color="#2864F0" />,
      detail: passengerRides > 0 ? `${passengerRides} booked/completed trips` : 'No trips booked yet',
      action: () => goToScreen(21)
    },
    {
      id: 'sustainability',
      label: 'Eco Impact & CO₂ Dashboard',
      icon: <Leaf size={18} color="#35D6B0" />,
      detail: 'CO₂ emissions saved & green badges',
      action: () => goToScreen(25)
    },
    {
      id: 'research_eval',
      label: 'Research Benchmark (Layer 5)',
      icon: <BarChart3 size={18} color="#2864F0" />,
      detail: 'Benchmark 4 matching strategies & export CSV',
      action: () => goToScreen(24)
    },
    {
      id: 'safety',
      label: 'Safety & Emergency Contacts',
      icon: <Shield size={18} color="#35D6B0" />,
      detail: 'SOS trigger, Trusted Contacts',
      action: () => goToScreen(17)
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: <Bell size={18} color="#2864F0" />,
      detail: 'Captain arrival & booking updates',
      action: () => setIsNotificationOpen(true)
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <Settings size={18} color="#64748B" />,
      detail: 'Commute preferences & quiet ride',
      action: () => goToScreen(27)
    },
    {
      id: 'help',
      label: 'Help & Support',
      icon: <HelpCircle size={18} color="#2864F0" />,
      detail: '24/7 dedicated commuter care',
      action: () => alert('RideMesh Commuter Support:\nhelp@ridemesh.demo\nHelpline: 1800-RIDE-MESH')
    },
    {
      id: 'about',
      label: 'About RideMesh',
      icon: <FileText size={18} color="#64748B" />,
      detail: 'Connecting Mobility • v2.4',
      action: () => alert('RideMesh — Connecting Mobility (v2.4 Android)')
    }
  ];

  const sectionsToRender = isDriver ? driverSections : passengerSections;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--rm-bg, #F5F7FB)',
        justifyContent: 'space-between',
        position: 'relative'
      }}
    >
      <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 16 }}>
        <AndroidStatusBar />

        {/* Role-Specific Header Card */}
        <div
          style={{
            background: 'var(--rm-surface, #FFFFFF)',
            padding: '20px 20px 18px 20px',
            borderBottom: '1px solid var(--rm-border, #E2E8F0)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center'
          }}
        >
          {/* Avatar with Role Badge */}
          <div style={{ position: 'relative', width: 84, height: 84, marginBottom: 12 }}>
            <img
              src={isDriver ? driverAvatar : passengerAvatar}
              alt={isDriver ? driverName : passengerName}
              style={{
                width: '100%',
                height: '100%',
                borderRadius: 26,
                objectFit: 'cover',
                border: '3px solid var(--rm-primary, #2864F0)',
                boxShadow: '0 6px 18px rgba(40, 100, 240, 0.20)'
              }}
            />
            <div
              style={{
                position: 'absolute',
                bottom: -4,
                right: -4,
                background: 'var(--rm-accent, #35D6B0)',
                color: '#101B35',
                borderRadius: '50%',
                padding: 4,
                display: 'flex',
                boxShadow: '0 2px 6px rgba(0,0,0,0.15)'
              }}
            >
              <ShieldCheck size={16} />
            </div>
          </div>

          {/* User Name & Verification Badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <h2
              style={{
                fontFamily: 'var(--rm-font-display)',
                fontSize: '1.35rem',
                fontWeight: '900',
                color: 'var(--rm-text-primary, #101B35)',
                margin: 0
              }}
            >
              {isDriver ? driverName : passengerName}
            </h2>
            <CheckCircle2 size={17} color="#2864F0" />
          </div>

          {/* Role Pill Label */}
          <div style={{ marginTop: 4 }}>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: '800',
                padding: '3px 10px',
                borderRadius: 12,
                background: isDriver ? '#EFF6FF' : '#F0FDF4',
                color: isDriver ? '#1D4ED8' : '#15803D',
                border: `1px solid ${isDriver ? '#BFDBFE' : '#BBF7D0'}`
              }}
            >
              {isDriver ? '🚗 Verified Driver Account' : '👤 Verified Passenger Account'}
            </span>
          </div>

          {/* Rating & Stats Strip */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.86rem', fontWeight: '800', color: '#B45309' }}>
              <Star size={15} fill="#F59E0B" color="#F59E0B" />
              <span>{isDriver ? driverRating : passengerRating}</span>
            </div>
            <span style={{ color: '#CBD5E1' }}>•</span>
            <span style={{ fontSize: '0.82rem', color: '#64748B', fontWeight: '700' }}>
              {isDriver ? `${driverRides} Rides Offered` : `${passengerRides} Rides Taken`}
            </span>
            <span style={{ color: '#CBD5E1' }}>•</span>
            <span style={{ fontSize: '0.82rem', color: '#16A34A', fontWeight: '700' }}>
              100% Reliable
            </span>
          </div>

          {/* Driver-Specific Vehicle Bar (Only shown for Driver) */}
          {isDriver && (
            <div
              style={{
                width: '100%',
                marginTop: 14,
                padding: '10px 14px',
                borderRadius: 14,
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Car size={16} color="#2563EB" />
                <span style={{ fontSize: '0.82rem', fontWeight: '800', color: '#0F172A' }}>
                  {vehicleName}
                </span>
              </div>
              <span style={{ fontSize: '0.70rem', fontWeight: '800', color: '#16A34A', background: '#DCFCE7', padding: '2px 8px', borderRadius: 8 }}>
                RC Verified
              </span>
            </div>
          )}
        </div>

        {/* Menu Sections List */}
        <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: 18,
              border: '1.5px solid #E2E8F0',
              overflow: 'hidden',
              boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)'
            }}
          >
            {sectionsToRender.map((item, index) => (
              <div
                key={item.id}
                onClick={item.action}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '13px 14px',
                  cursor: 'pointer',
                  borderBottom: index < sectionsToRender.length - 1 ? '1px solid #F1F5F9' : 'none'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {item.icon}
                  </div>
                  <div>
                    <div style={{ fontSize: '0.88rem', fontWeight: '800', color: '#0F172A' }}>
                      {item.label}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: 1 }}>
                      {item.detail}
                    </div>
                  </div>
                </div>

                <ChevronRight size={16} color="#94A3B8" />
              </div>
            ))}
          </div>

          {/* Logout Button (Section 23: Reliably clears session state and routes to Login) */}
          <button
            onClick={handleLogout}
            style={{
              padding: '14px',
              borderRadius: 16,
              background: '#FEF2F2',
              border: '1.5px solid #FECACA',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              color: '#DC2626',
              fontSize: '0.94rem',
              fontWeight: '800',
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(220, 38, 38, 0.08)',
              marginTop: 4
            }}
          >
            <LogOut size={18} />
            <span>Logout Account</span>
          </button>

          {!isDriver && (
            <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 6, opacity: 0.9 }}>
              <RideMeshLogo variant="horizontal" size="sm" />
            </div>
          )}
        </div>
      </div>

      {/* Role-Specific Android Bottom Navigation */}
      <AndroidBottomNav />
    </div>
  );
};
