// ==============================================================================
// STAGE 2: ENHANCED PASSENGER HOME DASHBOARD
// - Clean header (Official Logo, Current Location, Language, Notifications, Profile)
// - Prominent "Where to?" search card with Voice Mic & Reserve shortcut (no full-screen map)
// - 4-banner swipeable Hero Carousel (with pause-on-interact & reduced-motion support)
// - "Services for you" (8 services with custom vehicle SVG illustrations)
// - "Ride your way" horizontal slider + "Commute smarter" slider
// - "Why RideMesh?" (8 authentic features) + "How RideMesh works" (4 steps + TTS)
// - Real Recent & Saved Places + "Your Language. Your Ride." accessibility banner
// - Forest-and-mint mobile Footer with working modal links & v1.0.0 metadata
// ==============================================================================
import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { RideMeshLogo } from '../common/RideMeshLogo';
import { ToastBanner } from '../common/RideMeshUI';
import {
  Bell,
  MapPin,
  Search,
  Mic,
  Calendar,
  Globe,
  ChevronRight,
  Clock,
  Home,
  Briefcase,
  Volume2,
  Eye,
  Sparkles,
  ShieldCheck,
  Route,
  Users,
  Wallet,
  Compass,
  CheckCircle2,
  UserPlus,
  History,
  X
} from 'lucide-react';

// Custom Clean Vehicle & Service SVG Illustrations (No random emojis)
const ServiceIllustration = ({ type, size = 34 }) => {
  if (type === 'bike') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <circle cx="10" cy="27" r="5.5" stroke="#0B2B26" strokeWidth="2.4" fill="#DAF1DE" />
        <circle cx="30" cy="27" r="5.5" stroke="#0B2B26" strokeWidth="2.4" fill="#DAF1DE" />
        <path d="M10 27L16 17H24L30 27M16 17L19 11H24M24 17L27 12H31" stroke="#235347" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'auto') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <path d="M7 25V15C7 11.5 9.8 9 13.5 9H25L32 18V25H7Z" fill="#DAF1DE" stroke="#0B2B26" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M12 13H21V18H12V13Z" fill="#8EB69B" />
        <circle cx="12" cy="27.5" r="4" fill="#235347" />
        <circle cx="28" cy="27.5" r="4" fill="#235347" />
      </svg>
    );
  }
  if (type === 'cab') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <path d="M6 25V19L10.5 12.5H27L33 19V25H6Z" fill="#DAF1DE" stroke="#0B2B26" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M12 14.5H25.2L29 19H9.5L12 14.5Z" fill="#8EB69B" />
        <circle cx="12" cy="26.5" r="3.8" fill="#235347" />
        <circle cx="28" cy="26.5" r="3.8" fill="#235347" />
      </svg>
    );
  }
  if (type === 'cab_xl') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <path d="M5 25V17L8.5 11.5H29L34.5 18V25H5Z" fill="#8EB69B" fillOpacity="0.45" stroke="#0B2B26" strokeWidth="2.2" strokeLinejoin="round" />
        <rect x="9.5" y="13.8" width="8" height="4.5" rx="1.2" fill="#235347" />
        <rect x="19.5" y="13.8" width="8.5" height="4.5" rx="1.2" fill="#235347" />
        <circle cx="11.5" cy="26.5" r="3.8" fill="#0B2B26" />
        <circle cx="28.5" cy="26.5" r="3.8" fill="#0B2B26" />
      </svg>
    );
  }
  if (type === 'smartshare') {
    return <Users size={24} color="#235347" />;
  }
  if (type === 'reserve') {
    return <Calendar size={24} color="#235347" />;
  }
  if (type === 'others') {
    return <UserPlus size={24} color="#235347" />;
  }
  return <History size={24} color="#235347" />;
};

const BannerArtwork = ({ index }) => {
  if (index === 0) {
    return (
      <svg width="78" height="68" viewBox="0 0 90 80" fill="none" aria-hidden="true">
        <circle cx="45" cy="40" r="34" fill="#163832" />
        <path d="M18 54C28 48 36 28 48 34C58 39 64 24 74 22" stroke="#8EB69B" strokeWidth="5" strokeLinecap="round" />
        <circle cx="22" cy="52" r="5.5" fill="#DAF1DE" />
        <circle cx="48" cy="34" r="6.5" fill="#DAF1DE" stroke="#235347" strokeWidth="2.5" />
        <circle cx="72" cy="23" r="5.5" fill="#8EB69B" />
      </svg>
    );
  }
  if (index === 1) {
    return (
      <svg width="78" height="68" viewBox="0 0 90 80" fill="none" aria-hidden="true">
        <rect x="10" y="16" width="70" height="48" rx="16" fill="#163832" />
        <circle cx="33" cy="36" r="8" fill="#DAF1DE" />
        <circle cx="57" cy="36" r="8" fill="#8EB69B" />
        <path d="M22 54C22 47 44 47 44 54M46 54C46 47 68 47 68 54" stroke="#DAF1DE" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (index === 2) {
    return (
      <svg width="78" height="68" viewBox="0 0 90 80" fill="none" aria-hidden="true">
        <circle cx="45" cy="40" r="32" fill="#163832" stroke="#8EB69B" strokeWidth="2.5" />
        <path d="M45 23V41L57 47" stroke="#DAF1DE" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="78" height="68" viewBox="0 0 90 80" fill="none" aria-hidden="true">
      <rect x="14" y="14" width="62" height="52" rx="16" fill="#163832" />
      <circle cx="45" cy="36" r="14" stroke="#DAF1DE" strokeWidth="2.5" />
      <path d="M31 36H59M45 22C49 27 49 45 45 50M45 22C41 27 41 45 45 50" stroke="#8EB69B" strokeWidth="2" />
      <rect x="28" y="55" width="34" height="5" rx="2.5" fill="#DAF1DE" />
    </svg>
  );
};

export const PassengerHomeDashboard = ({
  user,
  pickupShortLabel,
  recentPlaces = [],
  savedPlaces = { home: null, work: null },
  rideHistory = { upcoming: [], completed: [], cancelled: [] },
  easyMode = false,
  ttsEnabled = true,
  onToggleEasyMode,
  onToggleTts,
  onOpenSearch,
  onStartVehicleFlow,
  onOpenReserveFlow,
  onOpenRideForOthers,
  onOpenSmartShareFlow,
  onOpenQuickDestination,
  onStartVoiceSearch,
  onSpeakInstructions,
  onOpenLanguagePicker,
  onOpenNotifications,
  onOpenProfile,
  onOpenMyTrips,
  voiceBannerFeedback = '',
  onDismissVoiceBanner
}) => {
  const { t } = useTranslation();
  const [bannerIndex, setBannerIndex] = useState(0);
  const [isBannerPaused, setIsBannerPaused] = useState(false);
  const [infoModalKey, setInfoModalKey] = useState(null);
  const bannerScrollRef = useRef(null);

  const hour = new Date().getHours();
  const greetingText =
    hour < 12 ? t('home.greetingMorning') : hour < 17 ? t('home.greetingAfternoon') : t('home.greetingEvening');
  const displayName = (user?.name || user?.fullName || 'Traveller').split(' ')[0];

  const heroBanners = [
    {
      id: 'b1',
      title: t('home.banners.b1Title'),
      desc: t('home.banners.b1Desc'),
      cta: t('home.banners.b1Cta'),
      action: () => onOpenSearch('to')
    },
    {
      id: 'b2',
      title: t('home.banners.b2Title'),
      desc: t('home.banners.b2Desc'),
      cta: t('home.banners.b2Cta'),
      action: onOpenSmartShareFlow
    },
    {
      id: 'b3',
      title: t('home.banners.b3Title'),
      desc: t('home.banners.b3Desc'),
      cta: t('home.banners.b3Cta'),
      action: onOpenReserveFlow
    },
    {
      id: 'b4',
      title: t('home.banners.b4Title'),
      desc: t('home.banners.b4Desc'),
      cta: t('home.banners.b4Cta'),
      action: onOpenLanguagePicker
    }
  ];

  // Respect prefers-reduced-motion & pause auto-advance while interacting
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || isBannerPaused) return;

    const timer = setInterval(() => {
      setBannerIndex((prev) => {
        const next = (prev + 1) % heroBanners.length;
        if (bannerScrollRef.current) {
          const cardWidth = bannerScrollRef.current.clientWidth * 0.88;
          bannerScrollRef.current.scrollTo({ left: next * cardWidth, behavior: 'smooth' });
        }
        return next;
      });
    }, 5000);

    return () => clearInterval(timer);
  }, [isBannerPaused, heroBanners.length]);

  const scrollToBanner = (idx) => {
    setBannerIndex(idx);
    if (bannerScrollRef.current) {
      const cardWidth = bannerScrollRef.current.clientWidth * 0.88;
      bannerScrollRef.current.scrollTo({ left: idx * cardWidth, behavior: 'smooth' });
    }
  };

  const services = [
    { id: 'bike', label: t('home.services.bike'), onClick: () => onStartVehicleFlow('bike') },
    { id: 'auto', label: t('home.services.auto'), onClick: () => onStartVehicleFlow('auto') },
    { id: 'cab', label: t('home.services.cab'), onClick: () => onStartVehicleFlow('cab') },
    { id: 'cab_xl', label: t('home.services.cabXl'), onClick: () => onStartVehicleFlow('cab_xl') },
    { id: 'smartshare', label: t('home.services.smartshare'), onClick: onOpenSmartShareFlow },
    { id: 'reserve', label: t('home.services.reserve'), onClick: onOpenReserveFlow },
    { id: 'others', label: t('home.services.rideForOthers'), onClick: onOpenRideForOthers },
    { id: 'trips', label: t('home.services.myTrips'), onClick: onOpenMyTrips }
  ];

  const rideYourWayCards = [
    { id: 'bike', type: 'bike', title: t('home.rideYourWay.bikeTitle'), desc: t('home.rideYourWay.bikeDesc'), onClick: () => onStartVehicleFlow('bike') },
    { id: 'auto', type: 'auto', title: t('home.rideYourWay.autoTitle'), desc: t('home.rideYourWay.autoDesc'), onClick: () => onStartVehicleFlow('auto') },
    { id: 'cab', type: 'cab', title: t('home.rideYourWay.cabTitle'), desc: t('home.rideYourWay.cabDesc'), onClick: () => onStartVehicleFlow('cab') },
    { id: 'cab_xl', type: 'cab_xl', title: t('home.rideYourWay.xlTitle'), desc: t('home.rideYourWay.xlDesc'), onClick: () => onStartVehicleFlow('cab_xl') }
  ];

  const commuteCards = [
    { id: 'office', icon: <Briefcase size={19} />, title: t('home.commute.officeTitle'), desc: t('home.commute.officeDesc'), onClick: () => onStartVehicleFlow('cab') },
    { id: 'college', icon: <Compass size={19} />, title: t('home.commute.collegeTitle'), desc: t('home.commute.collegeDesc'), onClick: () => onOpenSmartShareFlow() },
    { id: 'shared', icon: <Users size={19} />, title: t('home.commute.sharedTitle'), desc: t('home.commute.sharedDesc'), onClick: () => onOpenSmartShareFlow() },
    { id: 'scheduled', icon: <Calendar size={19} />, title: t('home.commute.scheduledTitle'), desc: t('home.commute.scheduledDesc'), onClick: () => onOpenReserveFlow() },
    { id: 'family', icon: <UserPlus size={19} />, title: t('home.commute.familyTitle'), desc: t('home.commute.familyDesc'), onClick: () => onOpenRideForOthers() }
  ];

  const whyFeatures = [
    { icon: <Sparkles size={18} />, title: t('home.why.f1Title'), desc: t('home.why.f1Desc') },
    { icon: <Users size={18} />, title: t('home.why.f2Title'), desc: t('home.why.f2Desc') },
    { icon: <Wallet size={18} />, title: t('home.why.f3Title'), desc: t('home.why.f3Desc') },
    { icon: <MapPin size={18} />, title: t('home.why.f4Title'), desc: t('home.why.f4Desc') },
    { icon: <Calendar size={18} />, title: t('home.why.f5Title'), desc: t('home.why.f5Desc') },
    { icon: <Route size={18} />, title: t('home.why.f6Title'), desc: t('home.why.f6Desc') },
    { icon: <Globe size={18} />, title: t('home.why.f7Title'), desc: t('home.why.f7Desc') },
    { icon: <CheckCircle2 size={18} />, title: t('home.why.f8Title'), desc: t('home.why.f8Desc') }
  ];

  const latestTrips = [
    ...(rideHistory?.upcoming || []),
    ...(rideHistory?.completed || [])
  ].slice(0, 2);

  const hasSavedOrRecent = Boolean(
    savedPlaces?.home?.name ||
    savedPlaces?.work?.name ||
    (recentPlaces && recentPlaces.length > 0) ||
    latestTrips.length > 0
  );

  const infoContentMap = {
    about: {
      title: t('home.footer.about'),
      body: 'RideMesh connects daily commuters and Captains travelling along compatible corridors using multi-factor route matching, transparent fare splitting, and optimised pickup hubs.'
    },
    how: {
      title: t('home.footer.howItWorks'),
      body: `${t('home.steps.s1')} ${t('home.steps.s2')} ${t('home.steps.s3')} ${t('home.steps.s4')}`
    },
    help: {
      title: t('home.footer.help'),
      body: 'Need assistance with a booking or route search? Use Emergency SOS during an active trip, review your upcoming rides in Activity, or email support@ridemesh.demo.'
    },
    safety: {
      title: t('home.footer.safety'),
      body: 'RideMesh provides active ride status tracking, share-trip support, verified Captain badges when verified, and quick Emergency SOS access during rides.'
    },
    privacy: {
      title: t('home.footer.privacy'),
      body: 'Location permissions and trip coordinates are used only for route estimation, pickup selection, and active ride tracking.'
    },
    terms: {
      title: t('home.footer.terms'),
      body: 'Displayed vehicle fares remain estimated until explicit passenger booking confirmation. Shared rides depend on compatible active Captain seat availability.'
    }
  };

  return (
    <div
      className="flex-grow-1 overflow-y-auto rm-page-enter"
      style={{ backgroundColor: 'var(--rm-bg)', color: 'var(--rm-text-primary)' }}
    >
      {/* 1. COMPACT DASHBOARD HEADER */}
      <header
        className="px-3 py-2 border-bottom d-flex align-items-center justify-content-between gap-2"
        style={{
          backgroundColor: 'var(--rm-surface)',
          borderColor: 'var(--rm-border-subtle)',
          position: 'sticky',
          top: 0,
          zIndex: 30
        }}
      >
        <div className="d-flex align-items-center gap-2 min-w-0 flex-grow-1">
          <RideMeshLogo variant="emblem" size="sm" />
          <div className="min-w-0">
            <div style={{ fontFamily: 'var(--rm-font-display)', fontWeight: 800, fontSize: '0.96rem', lineHeight: 1.1 }}>
              {t('brand.name')}
            </div>
            <button
              type="button"
              onClick={() => onOpenSearch('from')}
              className="btn btn-sm p-0 border-0 bg-transparent d-inline-flex align-items-center gap-1 text-truncate"
              style={{ color: 'var(--rm-primary)', fontSize: '0.73rem', fontWeight: 700, maxWidth: '100%' }}
              aria-label={t('home.currentLocation')}
            >
              <MapPin size={12} className="flex-shrink-0" />
              <span className="text-truncate">{pickupShortLabel || t('home.currentLocation')}</span>
            </button>
          </div>
        </div>

        <div className="d-flex align-items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onOpenLanguagePicker}
            className="btn btn-sm d-flex align-items-center justify-content-center rounded-3 border"
            style={{ width: 38, height: 38, backgroundColor: 'var(--rm-surface-tint)', borderColor: 'var(--rm-border)', color: 'var(--rm-text-primary)' }}
            aria-label={t('auth.chooseLanguage')}
            title={t('auth.chooseLanguage')}
          >
            <Globe size={18} />
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            className="btn btn-sm d-flex align-items-center justify-content-center rounded-3 border position-relative"
            style={{ width: 38, height: 38, backgroundColor: 'var(--rm-surface-tint)', borderColor: 'var(--rm-border)', color: 'var(--rm-text-primary)' }}
            aria-label="Notifications"
          >
            <Bell size={18} />
            <span
              className="position-absolute rounded-circle"
              style={{ width: 7, height: 7, backgroundColor: 'var(--rm-primary)', top: 7, right: 7 }}
            />
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            className="p-0 rounded-3 overflow-hidden border"
            style={{ width: 38, height: 38, borderColor: 'var(--rm-primary)', borderWidth: 1.5 }}
            aria-label={t('nav.account')}
          >
            <img
              src={user?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120'}
              alt="Profile"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </button>
        </div>
      </header>

      <div className="container-fluid px-3 pt-3 pb-4 d-flex flex-column gap-4">
        {/* 2. GREETING + DESTINATION SEARCH ("Where to?" + Voice Mic + Reserve) */}
        <section>
          <h1
            className="mb-1"
            style={{
              fontFamily: 'var(--rm-font-display)',
              fontSize: easyMode ? '1.55rem' : '1.38rem',
              fontWeight: 800,
              letterSpacing: '-0.02em'
            }}
          >
            {greetingText}, {displayName}
          </h1>
          <p className="mb-3" style={{ fontSize: '0.86rem', color: 'var(--rm-text-muted)' }}>
            {t('home.subGreeting')}
          </p>

          {voiceBannerFeedback && (
            <div className="mb-2">
              <ToastBanner message={voiceBannerFeedback} type="success" onClose={onDismissVoiceBanner} />
            </div>
          )}

          {/* Search Card */}
          <div
            className="rm-card p-2 d-flex align-items-center gap-2 shadow-sm"
            style={{ borderRadius: 18, borderColor: 'var(--rm-primary-border)', backgroundColor: 'var(--rm-surface)' }}
          >
            <button
              type="button"
              onClick={() => onOpenSearch('to')}
              className="btn border-0 bg-transparent d-flex align-items-center gap-2 flex-grow-1 text-start p-2 min-w-0"
              style={{ color: 'var(--rm-text-primary)', minHeight: 48 }}
            >
              <span
                className="d-inline-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
                style={{ width: 36, height: 36, backgroundColor: 'var(--rm-primary)', color: '#FFFFFF' }}
              >
                <Search size={18} />
              </span>
              <span className="text-truncate fw-bold" style={{ fontSize: easyMode ? '1.08rem' : '0.98rem' }}>
                {t('home.whereTo')}
              </span>
            </button>

            <button
              type="button"
              onClick={onStartVoiceSearch}
              className="btn rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
              style={{
                width: 44,
                height: 44,
                backgroundColor: 'var(--rm-mint-soft)',
                color: 'var(--rm-forest)',
                border: '1px solid var(--rm-sage)'
              }}
              aria-label={t('home.accessibilityBanner.speakDest')}
              title={t('home.accessibilityBanner.speakDest')}
            >
              <Mic size={19} />
            </button>

            <button
              type="button"
              onClick={onOpenReserveFlow}
              className="btn rounded-pill d-inline-flex align-items-center gap-1 px-3 py-2 flex-shrink-0 fw-bold"
              style={{
                minHeight: 44,
                backgroundColor: 'var(--rm-surface-subtle)',
                color: 'var(--rm-text-primary)',
                border: '1px solid var(--rm-border)',
                fontSize: '0.78rem'
              }}
            >
              <Calendar size={14} />
              <span>{t('home.schedule')}</span>
            </button>
          </div>
        </section>

        {/* 3. INTERACTIVE HERO BANNER SLIDER (4+ RideMesh Banners) */}
        <section>
          <div
            ref={bannerScrollRef}
            className="rm-horizontal-slider"
            onMouseEnter={() => setIsBannerPaused(true)}
            onMouseLeave={() => setIsBannerPaused(false)}
            onTouchStart={() => setIsBannerPaused(true)}
            onTouchEnd={() => setTimeout(() => setIsBannerPaused(false), 3000)}
          >
            {heroBanners.map((b, idx) => (
              <div
                key={b.id}
                className="rm-horizontal-slide rounded-4 p-3 d-flex align-items-center justify-content-between gap-2"
                style={{
                  width: '88%',
                  minHeight: 132,
                  background: 'linear-gradient(135deg, #051F20 0%, #0B2B26 55%, #235347 100%)',
                  color: '#DAF1DE',
                  border: '1px solid #235347'
                }}
              >
                <div className="d-flex flex-column justify-content-between h-100 flex-grow-1" style={{ minWidth: 0 }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '1.02rem', color: '#DAF1DE', lineHeight: 1.2 }}>
                      {b.title}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#8EB69B', marginTop: 4, lineHeight: 1.35 }}>
                      {b.desc}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={b.action}
                    className="btn btn-sm rounded-pill px-3 py-1 fw-bold align-self-start mt-2"
                    style={{
                      backgroundColor: '#DAF1DE',
                      color: '#051F20',
                      fontSize: '0.74rem',
                      minHeight: 34
                    }}
                  >
                    {b.cta}
                  </button>
                </div>
                <div className="flex-shrink-0">
                  <BannerArtwork index={idx} />
                </div>
              </div>
            ))}
          </div>

          {/* Pagination Dots */}
          <div className="d-flex justify-content-center gap-2 mt-2">
            {heroBanners.map((b, idx) => (
              <button
                key={b.id}
                type="button"
                onClick={() => scrollToBanner(idx)}
                className="border-0 rounded-pill p-0"
                style={{
                  width: bannerIndex === idx ? 20 : 7,
                  height: 7,
                  backgroundColor: bannerIndex === idx ? 'var(--rm-primary)' : 'var(--rm-sage)',
                  opacity: bannerIndex === idx ? 1 : 0.45,
                  transition: 'width 0.2s ease'
                }}
                aria-label={`Banner ${idx + 1}`}
              />
            ))}
          </div>
        </section>

        {/* 4. SERVICES FOR YOU (8 Service Cards Grid) */}
        <section>
          <div className="d-flex align-items-center justify-content-between mb-2">
            <h2 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>{t('home.servicesTitle')}</h2>
          </div>

          <div className="row g-2">
            {services.map((svc) => (
              <div className="col-3" key={svc.id}>
                <button
                  type="button"
                  onClick={svc.onClick}
                  className="rm-card rm-interactive-card w-100 p-2 d-flex flex-column align-items-center justify-content-center gap-1 h-100 text-center"
                  style={{ minHeight: easyMode ? 94 : 84, cursor: 'pointer' }}
                >
                  <div
                    className="d-flex align-items-center justify-content-center rounded-3"
                    style={{ width: 42, height: 42, backgroundColor: 'var(--rm-surface-tint)' }}
                  >
                    <ServiceIllustration type={svc.id} />
                  </div>
                  <span
                    style={{
                      fontSize: easyMode ? '0.76rem' : '0.70rem',
                      fontWeight: 700,
                      color: 'var(--rm-text-primary)',
                      lineHeight: 1.2
                    }}
                  >
                    {svc.label}
                  </span>
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 5. RIDE YOUR WAY (Horizontal Scroll Cards — Peek Next Card) */}
        <section>
          <h2 className="mb-2" style={{ fontSize: '1.05rem', fontWeight: 800 }}>
            {t('home.rideYourWayTitle')}
          </h2>

          <div className="rm-horizontal-slider">
            {rideYourWayCards.map((card) => (
              <button
                type="button"
                key={card.id}
                onClick={card.onClick}
                className="rm-horizontal-slide rm-card rm-interactive-card text-start p-3 d-flex flex-column justify-content-between"
                style={{ width: '74%', minHeight: 132, cursor: 'pointer' }}
              >
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <div
                    className="rounded-3 d-flex align-items-center justify-content-center"
                    style={{ width: 48, height: 48, backgroundColor: 'var(--rm-mint-soft)' }}
                  >
                    <ServiceIllustration type={card.type} size={38} />
                  </div>
                  <ChevronRight size={18} style={{ color: 'var(--rm-primary)' }} />
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--rm-text-primary)' }}>
                    {card.title}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--rm-text-muted)', marginTop: 2 }}>
                    {card.desc}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* 6. COMMUTE SMARTER (Horizontal Content Slider) */}
        <section>
          <h2 className="mb-2" style={{ fontSize: '1.05rem', fontWeight: 800 }}>
            {t('home.commuteSmarterTitle')}
          </h2>

          <div className="rm-horizontal-slider">
            {commuteCards.map((card) => (
              <button
                type="button"
                key={card.id}
                onClick={card.onClick}
                className="rm-horizontal-slide rm-card rm-interactive-card text-start p-3 d-flex flex-column justify-content-between"
                style={{
                  width: '68%',
                  minHeight: 122,
                  backgroundColor: 'var(--rm-surface-tint)',
                  cursor: 'pointer'
                }}
              >
                <div
                  className="rounded-circle d-inline-flex align-items-center justify-content-center mb-2"
                  style={{ width: 38, height: 38, backgroundColor: 'var(--rm-primary)', color: '#FFFFFF' }}
                >
                  {card.icon}
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--rm-text-primary)' }}>
                    {card.title}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted)', marginTop: 2 }}>
                    {card.desc}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* 7. WHY RIDEMESH? (8 Authentic Feature Cards) */}
        <section>
          <h2 className="mb-2" style={{ fontSize: '1.05rem', fontWeight: 800 }}>
            {t('home.whyTitle')}
          </h2>

          <div className="row g-2">
            {whyFeatures.map((feat, idx) => (
              <div className="col-6" key={idx}>
                <div className="rm-card p-3 h-100 d-flex flex-column gap-2">
                  <span
                    className="d-inline-flex align-items-center justify-content-center rounded-3"
                    style={{ width: 34, height: 34, backgroundColor: 'var(--rm-mint-soft)', color: 'var(--rm-forest)' }}
                  >
                    {feat.icon}
                  </span>
                  <div style={{ fontWeight: 800, fontSize: '0.84rem', color: 'var(--rm-text-primary)' }}>
                    {feat.title}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-muted)', lineHeight: 1.38 }}>
                    {feat.desc}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 8. HOW RIDEMESH WORKS (4 Steps + TTS "Listen to Instructions") */}
        <section>
          <div className="d-flex align-items-center justify-content-between mb-2 gap-2">
            <h2 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>{t('home.howItWorksTitle')}</h2>
            <button
              type="button"
              onClick={onSpeakInstructions}
              className="btn btn-sm rounded-pill px-3 py-1 d-inline-flex align-items-center gap-1 fw-bold"
              style={{
                backgroundColor: 'var(--rm-mint-soft)',
                color: 'var(--rm-forest)',
                border: '1px solid var(--rm-sage)',
                fontSize: '0.74rem'
              }}
            >
              <Volume2 size={14} />
              <span>{t('home.accessibilityBanner.listenHelp')}</span>
            </button>
          </div>

          <div className="rm-card p-3 d-flex flex-column gap-2">
            {[t('home.steps.s1'), t('home.steps.s2'), t('home.steps.s3'), t('home.steps.s4')].map((stepText, idx) => (
              <div
                key={idx}
                className="d-flex align-items-center gap-3 p-2 rounded-3"
                style={{ backgroundColor: 'var(--rm-surface-tint)' }}
              >
                <span
                  className="rounded-circle d-inline-flex align-items-center justify-content-center fw-bold flex-shrink-0"
                  style={{ width: 28, height: 28, backgroundColor: 'var(--rm-primary)', color: '#FFFFFF', fontSize: '0.8rem' }}
                >
                  {idx + 1}
                </span>
                <span style={{ fontSize: easyMode ? '0.92rem' : '0.82rem', fontWeight: 600, color: 'var(--rm-text-primary)' }}>
                  {stepText}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* 9. RECENT RIDES & SAVED PLACES (Real User Data Only) */}
        <section>
          <h2 className="mb-2" style={{ fontSize: '1.05rem', fontWeight: 800 }}>
            {t('home.recentSavedTitle')}
          </h2>

          {!hasSavedOrRecent ? (
            <div className="rm-card p-3 text-center">
              <div style={{ fontSize: '0.82rem', color: 'var(--rm-text-muted)' }}>
                {t('home.noRecentYet')}
              </div>
            </div>
          ) : (
            <div className="d-flex flex-column gap-2">
              {(savedPlaces?.home?.name || savedPlaces?.work?.name) && (
                <div className="d-flex gap-2">
                  {savedPlaces?.home?.name && (
                    <button
                      type="button"
                      onClick={() => onOpenQuickDestination(savedPlaces.home)}
                      className="rm-card rm-interactive-card flex-grow-1 text-start p-2 d-flex align-items-center gap-2"
                    >
                      <Home size={16} style={{ color: 'var(--rm-primary)' }} />
                      <div className="min-w-0">
                        <div style={{ fontSize: '0.74rem', fontWeight: 800 }}>{t('home.savedHome')}</div>
                        <div className="text-truncate" style={{ fontSize: '0.7rem', color: 'var(--rm-text-muted)' }}>
                          {savedPlaces.home.name}
                        </div>
                      </div>
                    </button>
                  )}
                  {savedPlaces?.work?.name && (
                    <button
                      type="button"
                      onClick={() => onOpenQuickDestination(savedPlaces.work)}
                      className="rm-card rm-interactive-card flex-grow-1 text-start p-2 d-flex align-items-center gap-2"
                    >
                      <Briefcase size={16} style={{ color: 'var(--rm-primary)' }} />
                      <div className="min-w-0">
                        <div style={{ fontSize: '0.74rem', fontWeight: 800 }}>{t('home.savedWork')}</div>
                        <div className="text-truncate" style={{ fontSize: '0.7rem', color: 'var(--rm-text-muted)' }}>
                          {savedPlaces.work.name}
                        </div>
                      </div>
                    </button>
                  )}
                </div>
              )}

              {recentPlaces?.slice(0, 2).map((rec, idx) => (
                <button
                  type="button"
                  key={`${rec.name}_${idx}`}
                  onClick={() => onOpenQuickDestination(rec)}
                  className="rm-card rm-interactive-card text-start p-2 d-flex align-items-center justify-content-between gap-2"
                >
                  <div className="d-flex align-items-center gap-2 min-w-0">
                    <Clock size={16} style={{ color: 'var(--rm-text-muted)' }} className="flex-shrink-0" />
                    <span className="text-truncate fw-semibold" style={{ fontSize: '0.84rem' }}>{rec.name}</span>
                  </div>
                  <ChevronRight size={16} style={{ color: 'var(--rm-text-muted)' }} />
                </button>
              ))}

              {latestTrips.map((trip) => (
                <button
                  type="button"
                  key={trip.id}
                  onClick={onOpenMyTrips}
                  className="rm-card rm-interactive-card text-start p-2 d-flex align-items-center justify-content-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-truncate fw-bold" style={{ fontSize: '0.82rem' }}>{trip.route}</div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--rm-text-muted)' }}>{trip.date} • {trip.time}</div>
                  </div>
                  <span className="fw-bold" style={{ color: 'var(--rm-primary)', fontSize: '0.86rem' }}>₹{trip.cost}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 10. ACCESSIBILITY & LANGUAGE BANNER ("Your Language. Your Ride.") */}
        <section>
          <div
            className="rounded-4 p-3 border"
            style={{
              backgroundColor: 'var(--rm-surface-tint)',
              borderColor: 'var(--rm-primary-border)'
            }}
          >
            <div className="d-flex align-items-start gap-2 mb-2">
              <ShieldCheck size={20} style={{ color: 'var(--rm-primary)' }} className="flex-shrink-0 mt-1" />
              <div>
                <h3 className="m-0" style={{ fontWeight: 800, fontSize: '1rem' }}>
                  {t('home.accessibilityBanner.title')}
                </h3>
                <p className="m-0 mt-1" style={{ fontSize: '0.8rem', color: 'var(--rm-text-muted)' }}>
                  {t('home.accessibilityBanner.desc')}
                </p>
              </div>
            </div>

            <div className="row g-2 mt-1">
              <div className="col-6">
                <button
                  type="button"
                  onClick={onOpenLanguagePicker}
                  className="btn btn-rm-primary btn-sm w-100 d-inline-flex align-items-center justify-content-center gap-1"
                  style={{ minHeight: 42, fontSize: '0.76rem' }}
                >
                  <Globe size={15} />
                  <span>{t('home.accessibilityBanner.changeLang')}</span>
                </button>
              </div>
              <div className="col-6">
                <button
                  type="button"
                  onClick={onStartVoiceSearch}
                  className="btn btn-rm-outline btn-sm w-100 d-inline-flex align-items-center justify-content-center gap-1"
                  style={{ minHeight: 42, fontSize: '0.76rem' }}
                >
                  <Mic size={15} />
                  <span>{t('home.accessibilityBanner.speakDest')}</span>
                </button>
              </div>
              <div className="col-6">
                <button
                  type="button"
                  onClick={onSpeakInstructions}
                  className="btn btn-rm-outline btn-sm w-100 d-inline-flex align-items-center justify-content-center gap-1"
                  style={{ minHeight: 42, fontSize: '0.74rem' }}
                >
                  <Volume2 size={15} />
                  <span>{t('home.accessibilityBanner.listenHelp')}</span>
                </button>
              </div>
              <div className="col-6">
                <button
                  type="button"
                  onClick={onToggleEasyMode}
                  className="btn btn-sm w-100 d-inline-flex align-items-center justify-content-center gap-1 fw-bold rounded-3"
                  style={{
                    minHeight: 42,
                    fontSize: '0.74rem',
                    backgroundColor: easyMode ? 'var(--rm-primary)' : 'var(--rm-surface)',
                    color: easyMode ? '#FFFFFF' : 'var(--rm-text-primary)',
                    border: '1.5px solid var(--rm-primary-border)'
                  }}
                >
                  <Eye size={15} />
                  <span>{easyMode ? t('home.accessibilityBanner.easyModeOn') : t('home.accessibilityBanner.easyModeOff')}</span>
                </button>
              </div>
            </div>

            <div className="mt-2 d-flex justify-content-end">
              <button
                type="button"
                onClick={onToggleTts}
                className="btn btn-sm p-0 border-0 bg-transparent fw-semibold"
                style={{ fontSize: '0.72rem', color: 'var(--rm-text-muted)' }}
              >
                {ttsEnabled ? t('home.accessibilityBanner.ttsOn') : t('home.accessibilityBanner.ttsOff')}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* 11. PROFESSIONAL MOBILE HOME FOOTER */}
      <footer
        className="px-4 py-4 mt-2"
        style={{
          backgroundColor: '#0B2B26',
          color: '#DAF1DE',
          borderTop: '1px solid #235347'
        }}
      >
        <RideMeshLogo variant="horizontal" size="sm" inverted={true} showTagline={true} />
        <p className="mt-2 mb-3" style={{ fontSize: '0.78rem', color: '#8EB69B', lineHeight: 1.45 }}>
          {t('brand.footerIntro')}
        </p>

        <div className="d-flex flex-wrap gap-2 mb-3">
          {[
            { key: 'about', label: t('home.footer.about'), onClick: () => setInfoModalKey('about') },
            { key: 'how', label: t('home.footer.howItWorks'), onClick: () => setInfoModalKey('how') },
            { key: 'help', label: t('home.footer.help'), onClick: () => setInfoModalKey('help') },
            { key: 'safety', label: t('home.footer.safety'), onClick: () => setInfoModalKey('safety') },
            { key: 'privacy', label: t('home.footer.privacy'), onClick: () => setInfoModalKey('privacy') },
            { key: 'terms', label: t('home.footer.terms'), onClick: () => setInfoModalKey('terms') },
            { key: 'lang', label: t('home.footer.language'), onClick: onOpenLanguagePicker }
          ].map((link) => (
            <button
              key={link.key}
              type="button"
              onClick={link.onClick}
              className="btn btn-sm rounded-pill px-2 py-1"
              style={{
                backgroundColor: '#163832',
                color: '#DAF1DE',
                border: '1px solid #235347',
                fontSize: '0.72rem',
                fontWeight: 600
              }}
            >
              {link.label}
            </button>
          ))}
        </div>

        <div className="pt-2 border-top d-flex align-items-center justify-content-between" style={{ borderColor: '#163832' }}>
          <div>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#DAF1DE' }}>{t('brand.footerClosing1')}</div>
            <div style={{ fontSize: '0.70rem', color: '#8EB69B' }}>{t('brand.footerClosing2')}</div>
          </div>
          <span style={{ fontSize: '0.70rem', color: '#8EB69B', fontWeight: 700 }}>
            {t('home.footer.version')} 1.0.0
          </span>
        </div>
      </footer>

      {/* Footer Info Sheet Modal */}
      {infoModalKey && infoContentMap[infoModalKey] && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{ backgroundColor: 'rgba(5, 31, 32, 0.65)', zIndex: 1090 }}
          onClick={() => setInfoModalKey(null)}
        >
          <div className="rm-card w-100 p-4" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <div className="d-flex align-items-center justify-content-between mb-2">
              <h5 className="m-0 fw-bold">{infoContentMap[infoModalKey].title}</h5>
              <button
                type="button"
                onClick={() => setInfoModalKey(null)}
                className="btn btn-sm border-0 bg-transparent"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <p className="m-0" style={{ fontSize: '0.86rem', color: 'var(--rm-text-muted)', lineHeight: 1.5 }}>
              {infoContentMap[infoModalKey].body}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
