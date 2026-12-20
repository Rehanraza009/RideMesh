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
import React, { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { AndroidBottomNav } from '../common/AndroidBottomNav';
import { RideMeshLogo } from '../common/RideMeshLogo';
import { EditPersonalInfoView } from '../profile/EditPersonalInfoView';
import { SUPPORTED_LANGUAGES } from '../../i18n/translations';
import { isCaptainApproved, formatVehicleLabel, CAPTAIN_VERIFICATION_STATES } from '../../services/captainService';
import { paymentService, isValidUpiId } from '../../services/paymentService';
import {
  getFirebaseStorageStatus,
  pickImageFromGallery,
  readImageFileAsDataUrl,
  compressImageDataUrl,
  uploadProfilePhoto,
  removeProfilePhoto
} from '../../services/profilePhotoService';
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
  Leaf,
  Globe,
  Camera,
  Image as ImageIcon,
  Trash2,
  X,
  Loader2,
  Edit3
} from 'lucide-react';

export const Screen26_Profile = () => {
  const { t } = useTranslation();
  const {
    user,
    updateUserAvatar,
    updateUserPersonalInfo,
    role,
    activeMode,
    logout,
    goToScreen,
    setIsNotificationOpen,
    savedPlaces,
    rideHistory,
    language,
    setIsLanguagePickerOpen,
    openPaymentForBooking,
    openTransactionHistory
  } = useRideMesh();
  const currentLang = SUPPORTED_LANGUAGES.find(l => l.code === language) || SUPPORTED_LANGUAGES[0];

  const isDriver = role === 'driver' || activeMode === 'driver';

  // Edit Personal Info screen state
  const [isEditingPersonalInfo, setIsEditingPersonalInfo] = useState(false);

  // Captain Direct UPI ID settings modal state
  const [isUpiSheetOpen, setIsUpiSheetOpen] = useState(false);
  const [upiInput, setUpiInput] = useState(user?.upiId || '');
  const [upiPayeeInput, setUpiPayeeInput] = useState(user?.upiPayeeName || user?.name || '');
  const [upiBusy, setUpiBusy] = useState(false);
  const [upiError, setUpiError] = useState('');

  // Profile photo picker/preview/upload states
  const fileInputRef = useRef(null);
  const [isPhotoSheetOpen, setIsPhotoSheetOpen] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(null); // { dataUrl, blob, width, height, sizeKb }
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoSuccess, setPhotoSuccess] = useState('');
  const storageStatus = getFirebaseStorageStatus();

  const handleOpenPhotoSheet = () => {
    setPhotoError('');
    setPhotoSuccess('');
    setPhotoPreview(null);
    setIsPhotoSheetOpen(true);
  };

  const handleClosePhotoSheet = () => {
    if (photoLoading) return;
    setIsPhotoSheetOpen(false);
    setPhotoPreview(null);
    setPhotoError('');
  };

  const handleChooseFromGallery = async () => {
    setPhotoError('');
    setPhotoSuccess('');
    const result = await pickImageFromGallery(fileInputRef);
    if (result?.deferredToFileInput || result?.cancelled) {
      return;
    }
    if (result?.error) {
      setPhotoError(result.error);
      return;
    }
    if (result?.dataUrl) {
      try {
        setPhotoLoading(true);
        const compressed = await compressImageDataUrl(result.dataUrl, { maxDimension: 512, quality: 0.8 });
        setPhotoPreview(compressed);
      } catch (err) {
        setPhotoError(err?.message || 'Unable to process selected image.');
      } finally {
        setPhotoLoading(false);
      }
    }
  };

  const handleWebFileSelected = async (e) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    setPhotoError('');
    try {
      setPhotoLoading(true);
      const rawDataUrl = await readImageFileAsDataUrl(file);
      const compressed = await compressImageDataUrl(rawDataUrl, { maxDimension: 512, quality: 0.8 });
      setPhotoPreview(compressed);
    } catch (err) {
      setPhotoError(err?.message || 'Unable to read selected image.');
    } finally {
      setPhotoLoading(false);
    }
  };

  const handleSavePreviewPhoto = async () => {
    if (!photoPreview?.blob || photoLoading) return;
    setPhotoLoading(true);
    setPhotoError('');
    setPhotoSuccess('');
    try {
      const targetUid = user?.uid;
      const res = await uploadProfilePhoto(targetUid, photoPreview.blob);
      if (!res?.success) {
        setPhotoError(res?.error || 'Failed to upload profile photo.');
        return;
      }
      updateUserAvatar(res.photoURL);
      setPhotoSuccess('Profile photo updated.');
      setPhotoPreview(null);
      setTimeout(() => setIsPhotoSheetOpen(false), 750);
    } finally {
      setPhotoLoading(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (photoLoading) return;
    setPhotoLoading(true);
    setPhotoError('');
    setPhotoSuccess('');
    try {
      const res = await removeProfilePhoto(user?.uid);
      if (!res?.success) {
        setPhotoError(res?.error || 'Failed to remove profile photo.');
        return;
      }
      updateUserAvatar('');
      setPhotoPreview(null);
      setPhotoSuccess('Profile photo removed. Reverted to default avatar.');
      setTimeout(() => setIsPhotoSheetOpen(false), 750);
    } finally {
      setPhotoLoading(false);
    }
  };

  const handleLogout = async () => {
    await logout();
  };

  // Driver details
  const isApprovedCaptain = Boolean(user?.isDemo || isCaptainApproved(user));
  const captainStatusText =
    user?.captainVerificationStatus === CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE
      ? 'Registration Incomplete'
      : user?.captainVerificationStatus === CAPTAIN_VERIFICATION_STATES.REJECTED
        ? 'Action Required'
        : isApprovedCaptain
          ? 'Verified Captain Account'
          : 'Verification Pending';
  const driverName = user?.name || 'Captain';
  const driverAvatar = user?.avatar || 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150';
  const driverEmail = user?.email || '';
  const driverPhone = user?.phone || '';
  const driverRating = user?.rating ?? 'New';
  const driverRides = user?.totalRides || 0;
  const vehicleName = formatVehicleLabel(user?.vehicle, 'No vehicle registered yet');

  // Passenger details
  const passengerName = user?.name || 'RideMesh Commuter';
  const passengerAvatar = user?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150';
  const passengerEmail = user?.email || '';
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
      detail: `${driverEmail} • ${driverPhone}`,
      action: () => setIsEditingPersonalInfo(true)
    },
    {
      id: 'vehicle',
      label: 'Vehicle Details & RC',
      icon: <Car size={18} color="#2563EB" />,
      detail: vehicleName,
      action: () => (isApprovedCaptain ? alert(`Registered Vehicle:\n${vehicleName}`) : goToScreen(35))
    },
    {
      id: 'verification',
      label: 'Driver Verification & Documents',
      icon: <ShieldCheck size={18} color={isApprovedCaptain ? '#16A34A' : '#D97706'} />,
      detail: captainStatusText,
      action: () => goToScreen(37)
    },
    {
      id: 'earnings',
      label: 'Earnings & Settlement',
      icon: <TrendingUp size={18} color="#D97706" />,
      detail: isApprovedCaptain ? 'View earnings, transactions & digital receipts' : 'Unlocks after Captain verification',
      action: () => goToScreen(25)
    },
    {
      id: 'captain_upi',
      label: 'Direct UPI Payout ID',
      icon: <Wallet size={18} color="#235347" />,
      detail: user?.upiId ? `${user.upiId} (Active for Direct UPI)` : 'Not configured — add UPI ID for Direct UPI rides',
      action: () => {
        setUpiInput(user?.upiId || '');
        setUpiPayeeInput(user?.upiPayeeName || user?.name || '');
        setUpiError('');
        setIsUpiSheetOpen(true);
      }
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
      detail: `${passengerEmail} • ${passengerPhone}`,
      action: () => setIsEditingPersonalInfo(true)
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
      label: 'Ride Settlements & Receipts',
      icon: <CreditCard size={18} color="#235347" />,
      detail: 'Cash & Direct UPI settlements',
      action: () => openPaymentForBooking(rideHistory?.completed?.[0]?.id || null)
    },
    {
      id: 'transactions',
      label: 'Transaction History & PDF Receipts',
      icon: <FileText size={18} color="#235347" />,
      detail: 'Search payments, filter status & download receipts',
      action: () => openTransactionHistory()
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
      id: 'language',
      label: t('home.language'),
      icon: <Globe size={18} color="var(--rm-primary)" />,
      detail: `${currentLang.nativeName} (${currentLang.englishName})`,
      action: () => setIsLanguagePickerOpen(true)
    },
    {
      id: 'settings',
      label: t('nav.account'),
      icon: <Settings size={18} color="#64748B" />,
      detail: `${t('home.easyMode')} • ${t('home.voiceGuide')}`,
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
      className="rm-page-enter"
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
          {/* Circular Avatar with Camera Edit Icon */}
          <div style={{ position: 'relative', width: 88, height: 88, marginBottom: 12 }}>
            <button
              type="button"
              onClick={handleOpenPhotoSheet}
              style={{
                width: '100%',
                height: '100%',
                borderRadius: '50%',
                padding: 0,
                border: '3px solid var(--rm-primary, #235347)',
                overflow: 'hidden',
                cursor: 'pointer',
                background: 'var(--rm-primary-light, #DAF1DE)',
                boxShadow: '0 6px 18px rgba(35, 83, 71, 0.22)'
              }}
              aria-label="Edit profile photo"
            >
              <img
                src={isDriver ? driverAvatar : passengerAvatar}
                alt={isDriver ? driverName : passengerName}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  display: 'block'
                }}
              />
            </button>
            <button
              type="button"
              onClick={handleOpenPhotoSheet}
              style={{
                position: 'absolute',
                bottom: 0,
                right: 0,
                width: 30,
                height: 30,
                background: 'var(--rm-primary, #235347)',
                color: '#DAF1DE',
                borderRadius: '50%',
                border: '2px solid var(--rm-surface, #FFFFFF)',
                padding: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(0,0,0,0.22)'
              }}
              aria-label="Change profile photo"
            >
              <Camera size={14} />
            </button>
          </div>

          {photoSuccess && !isPhotoSheetOpen && (
            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#15803D', marginBottom: 6 }}>
              {photoSuccess}
            </div>
          )}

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
                background: isDriver ? (isApprovedCaptain ? '#DCFCE7' : '#FEF4DE') : '#F0FDF4',
                color: isDriver ? (isApprovedCaptain ? '#15803D' : '#92400E') : '#15803D',
                border: `1px solid ${isDriver ? (isApprovedCaptain ? '#BBF7D0' : '#F6D58E') : '#BBF7D0'}`
              }}
            >
              {isDriver ? (isApprovedCaptain ? '🚗 Verified Captain Account' : `⏳ ${captainStatusText}`) : '👤 Verified Passenger Account'}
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

          {/* Edit Personal Information Trigger */}
          <button
            type="button"
            onClick={() => setIsEditingPersonalInfo(true)}
            className="btn btn-sm d-inline-flex align-items-center gap-2 rounded-pill px-3 py-1 mt-3 rm-interactive-card"
            style={{
              background: 'var(--rm-surface-tint, #EDF8EF)',
              color: 'var(--rm-primary, #235347)',
              border: '1px solid var(--rm-border, #C8E2CF)',
              fontSize: '0.78rem',
              fontWeight: 700
            }}
          >
            <Edit3 size={14} />
            <span>Edit Personal Information</span>
          </button>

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
              <span
                style={{
                  fontSize: '0.70rem',
                  fontWeight: '800',
                  color: isApprovedCaptain ? '#16A34A' : '#92400E',
                  background: isApprovedCaptain ? '#DCFCE7' : '#FEF4DE',
                  padding: '2px 8px',
                  borderRadius: 8
                }}
              >
                {isApprovedCaptain ? 'RC Verified' : 'Pending Review'}
              </span>
            </div>
          )}
        </div>

        {/* Menu Sections List */}
        <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              background: 'var(--rm-surface-card, #FFFFFF)',
              borderRadius: 18,
              border: '1.5px solid var(--rm-border, #E2E8F0)',
              overflow: 'hidden',
              boxShadow: 'var(--rm-shadow-sm)'
            }}
          >
            {sectionsToRender.map((item, index) => (
              <div
                key={item.id}
                onClick={item.action}
                className="rm-menu-row"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '13px 14px',
                  cursor: 'pointer',
                  borderBottom: index < sectionsToRender.length - 1 ? '1px solid var(--rm-border-subtle, #F1F5F9)' : 'none'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: 'var(--rm-surface-tint, #F8FAFC)',
                      border: '1px solid var(--rm-border, #E2E8F0)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {item.icon}
                  </div>
                  <div>
                    <div style={{ fontSize: '0.88rem', fontWeight: '800', color: 'var(--rm-text-primary, #0F172A)' }}>
                      {item.label}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-muted, #64748B)', marginTop: 1 }}>
                      {item.detail}
                    </div>
                  </div>
                </div>

                <ChevronRight size={16} color="var(--rm-text-muted, #94A3B8)" />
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

          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 6, opacity: 0.9 }}>
            <RideMeshLogo variant="horizontal" size="sm" />
          </div>
        </div>
      </div>

      {/* Edit Personal Information View */}
      {isEditingPersonalInfo && (
        <EditPersonalInfoView
          user={user}
          isDriver={isDriver}
          defaultAvatar={isDriver ? driverAvatar : passengerAvatar}
          onSaveSuccess={(patch) => {
            updateUserPersonalInfo(patch);
            setPhotoSuccess('Personal information saved.');
          }}
          onUpdateAvatar={updateUserAvatar}
          onCancel={() => setIsEditingPersonalInfo(false)}
        />
      )}

      {/* Captain Direct UPI Settings Modal (Owner-Private) */}
      {isUpiSheetOpen && isDriver && (
        <div
          onClick={() => !upiBusy && setIsUpiSheetOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 31, 32, 0.68)',
            zIndex: 9998,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 460,
              background: 'var(--rm-surface, #FFFFFF)',
              color: 'var(--rm-text-primary, #051F20)',
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderTop: '1px solid var(--rm-border, #C8E2CF)',
              padding: '18px 18px calc(22px + env(safe-area-inset-bottom, 0px)) 18px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800 }}>
                Captain Direct UPI ID
              </h3>
              <button
                type="button"
                disabled={upiBusy}
                onClick={() => setIsUpiSheetOpen(false)}
                style={{ background: 'none', border: 'none', color: 'var(--rm-text-muted)', cursor: 'pointer', padding: 4 }}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ fontSize: '0.76rem', color: 'var(--rm-text-secondary, #527366)', marginBottom: 12, lineHeight: 1.4 }}>
              Your UPI ID is stored privately on your account and shared only with passengers who have an accepted/completed booking with you. Never enter a UPI PIN or password.
            </p>

            {upiError && (
              <div
                role="alert"
                style={{
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#B91C1C',
                  borderRadius: 12,
                  padding: '8px 12px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  marginBottom: 10
                }}
              >
                {upiError}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, marginBottom: 4 }}>
                  UPI ID (VPA)
                </label>
                <input
                  type="text"
                  value={upiInput}
                  onChange={(e) => {
                    setUpiInput(e.target.value);
                    setUpiError('');
                  }}
                  placeholder="e.g. captainname@okaxis"
                  className="form-control"
                  style={{ borderRadius: 12, fontSize: '0.88rem' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, marginBottom: 4 }}>
                  Payee Display Name
                </label>
                <input
                  type="text"
                  value={upiPayeeInput}
                  onChange={(e) => setUpiPayeeInput(e.target.value)}
                  placeholder="Name shown in UPI app"
                  className="form-control"
                  style={{ borderRadius: 12, fontSize: '0.88rem' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {user?.upiId && (
                <button
                  type="button"
                  disabled={upiBusy}
                  onClick={async () => {
                    setUpiBusy(true);
                    setUpiError('');
                    try {
                      await paymentService.updateCaptainUpiSettings({ upiId: '' });
                      updateUserPersonalInfo({ upiId: null, upiPayeeName: null });
                      setIsUpiSheetOpen(false);
                      setPhotoSuccess('Direct UPI ID removed.');
                    } catch (err) {
                      setUpiError(err?.message || 'Unable to remove UPI ID.');
                    } finally {
                      setUpiBusy(false);
                    }
                  }}
                  className="btn btn-outline-danger fw-bold"
                  style={{ borderRadius: 12, minHeight: 44 }}
                >
                  Remove
                </button>
              )}
              <button
                type="button"
                disabled={upiBusy}
                onClick={async () => {
                  const trimmed = upiInput.trim();
                  if (!isValidUpiId(trimmed)) {
                    setUpiError('Enter a valid UPI ID such as name@okaxis or 9876543210@ybl.');
                    return;
                  }
                  setUpiBusy(true);
                  setUpiError('');
                  try {
                    const saved = await paymentService.updateCaptainUpiSettings({
                      upiId: trimmed,
                      upiPayeeName: upiPayeeInput.trim()
                    });
                    updateUserPersonalInfo(saved);
                    setIsUpiSheetOpen(false);
                    setPhotoSuccess('Direct UPI payout ID saved securely.');
                  } catch (err) {
                    setUpiError(err?.message || 'Unable to save UPI ID.');
                  } finally {
                    setUpiBusy(false);
                  }
                }}
                className="btn flex-fill fw-bold"
                style={{ background: '#235347', color: '#DAF1DE', borderRadius: 12, minHeight: 44 }}
              >
                {upiBusy ? 'Saving...' : 'Save UPI ID'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden Web Gallery File Picker Fallback */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleWebFileSelected}
        style={{ display: 'none' }}
      />

      {/* Profile Photo Selection / Preview Modal */}
      {isPhotoSheetOpen && (
        <div
          onClick={handleClosePhotoSheet}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 31, 32, 0.68)',
            zIndex: 9998,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 460,
              background: 'var(--rm-surface, #FFFFFF)',
              color: 'var(--rm-text-primary, #051F20)',
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderTop: '1px solid var(--rm-border, #C8E2CF)',
              padding: '18px 18px calc(22px + env(safe-area-inset-bottom, 0px)) 18px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: '1.04rem', fontWeight: 800 }}>
                Profile Photo
              </h3>
              <button
                type="button"
                onClick={handleClosePhotoSheet}
                disabled={photoLoading}
                style={{ background: 'none', border: 'none', color: 'var(--rm-text-muted)', cursor: 'pointer', padding: 4 }}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            {photoError && (
              <div
                style={{
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#B91C1C',
                  borderRadius: 12,
                  padding: '10px 12px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  marginBottom: 12
                }}
              >
                {photoError}
              </div>
            )}

            {photoSuccess && (
              <div
                style={{
                  background: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                  color: '#047857',
                  borderRadius: 12,
                  padding: '10px 12px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  marginBottom: 12
                }}
              >
                {photoSuccess}
              </div>
            )}

            {photoPreview ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 120,
                    height: 120,
                    borderRadius: '50%',
                    overflow: 'hidden',
                    border: '3px solid var(--rm-primary, #235347)',
                    background: 'var(--rm-surface-subtle, #E6F4E9)'
                  }}
                >
                  <img
                    src={photoPreview.dataUrl}
                    alt="Selected profile preview"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted)', fontWeight: 600 }}>
                  Compressed preview: {photoPreview.width}×{photoPreview.height}px • ~{photoPreview.sizeKb} KB
                </div>

                {!storageStatus.configured && (
                  <div
                    style={{
                      width: '100%',
                      background: '#FEF4DE',
                      border: '1px solid #F6D58E',
                      color: '#92400E',
                      borderRadius: 12,
                      padding: '8px 12px',
                      fontSize: '0.74rem',
                      fontWeight: 600
                    }}
                  >
                    {storageStatus.message}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, width: '100%' }}>
                  <button
                    type="button"
                    disabled={photoLoading}
                    onClick={handleChooseFromGallery}
                    className="btn btn-outline-secondary flex-fill fw-bold"
                    style={{ borderRadius: 12, minHeight: 44 }}
                  >
                    Choose Another
                  </button>
                  <button
                    type="button"
                    disabled={photoLoading}
                    onClick={handleSavePreviewPhoto}
                    className="btn flex-fill fw-bold d-flex align-items-center justify-content-center gap-2"
                    style={{ background: '#235347', color: '#DAF1DE', borderRadius: 12, minHeight: 44 }}
                  >
                    {photoLoading && <Loader2 size={16} className="spin" />}
                    <span>{photoLoading ? 'Uploading...' : 'Save Photo'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={photoLoading}
                  onClick={handleClosePhotoSheet}
                  className="btn btn-link text-decoration-none fw-bold"
                  style={{ color: 'var(--rm-text-muted)', fontSize: '0.84rem' }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button
                  type="button"
                  disabled={photoLoading}
                  onClick={handleChooseFromGallery}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: 'var(--rm-primary, #235347)',
                    color: '#DAF1DE',
                    border: 'none',
                    fontSize: '0.92rem',
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    cursor: 'pointer'
                  }}
                >
                  {photoLoading ? <Loader2 size={18} /> : <ImageIcon size={18} />}
                  <span>Choose from Gallery</span>
                </button>

                <button
                  type="button"
                  disabled={photoLoading}
                  onClick={handleRemovePhoto}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: '#FEF2F2',
                    color: '#DC2626',
                    border: '1px solid #FECACA',
                    fontSize: '0.90rem',
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    cursor: 'pointer'
                  }}
                >
                  <Trash2 size={17} />
                  <span>Remove Photo</span>
                </button>

                <button
                  type="button"
                  disabled={photoLoading}
                  onClick={handleClosePhotoSheet}
                  style={{
                    width: '100%',
                    padding: '11px 14px',
                    borderRadius: 14,
                    background: 'var(--rm-surface-subtle, #E6F4E9)',
                    color: 'var(--rm-text-primary, #051F20)',
                    border: '1px solid var(--rm-border, #C8E2CF)',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Role-Specific Android Bottom Navigation */}
      <AndroidBottomNav />
    </div>
  );
};
