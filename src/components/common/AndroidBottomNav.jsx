// ==============================================================================
// ANDROID BOTTOM NAVIGATION (ROLE-BASED 4-TAB NAVIGATION)
// Matches reference poster & Section 21 requirements:
// Passenger: Home (8) | My Rides (21) | Bookings (21/30) | Profile (26)
// Driver   : Home (22) | My Rides (21) | Earnings (25) | Profile (26)
// ==============================================================================
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Home, Calendar, User, TrendingUp, Car, Activity } from 'lucide-react';
import { useRideMesh } from '../../context/RideMeshContext';

export const AndroidBottomNav = () => {
  const { t } = useTranslation();
  const { activeMode, goToScreen, currentScreen } = useRideMesh();

  // DRIVER MODE (4 Tabs: Home | My Rides | Earnings | Profile)
  if (activeMode === 'driver') {
    const isHome = currentScreen === 22;
    const isRides = currentScreen === 21 || currentScreen === 23 || currentScreen === 14;
    const isEarnings = currentScreen === 25;
    const isProfile = currentScreen === 26 || currentScreen === 27;

    return (
      <nav className="rm-bottom-nav" aria-label="Driver Navigation">
        {/* 1. Home */}
        <button
          className={`rm-nav-item ${isHome ? 'active' : ''}`}
          onClick={() => goToScreen(22)}
          aria-label="Home"
        >
          <div className="rm-nav-icon-wrap">
            <Home size={22} strokeWidth={isHome ? 2.5 : 1.8} />
          </div>
          <span>{t('nav.home')}</span>
          {isHome && <div className="rm-nav-dot" />}
        </button>

        {/* 2. My Rides */}
        <button
          className={`rm-nav-item ${isRides ? 'active' : ''}`}
          onClick={() => goToScreen(21)}
          aria-label={t('nav.rides')}
        >
          <div className="rm-nav-icon-wrap">
            <Car size={22} strokeWidth={isRides ? 2.5 : 1.8} />
          </div>
          <span>{t('nav.rides')}</span>
          {isRides && <div className="rm-nav-dot" />}
        </button>

        {/* 3. Earnings */}
        <button
          className={`rm-nav-item ${isEarnings ? 'active' : ''}`}
          onClick={() => goToScreen(25)}
          aria-label={t('nav.earnings')}
        >
          <div className="rm-nav-icon-wrap">
            <TrendingUp size={22} strokeWidth={isEarnings ? 2.5 : 1.8} />
          </div>
          <span>{t('nav.earnings')}</span>
          {isEarnings && <div className="rm-nav-dot" />}
        </button>

        {/* 4. Profile */}
        <button
          className={`rm-nav-item ${isProfile ? 'active' : ''}`}
          onClick={() => goToScreen(26)}
          aria-label={t('nav.account')}
        >
          <div className="rm-nav-icon-wrap">
            <User size={22} strokeWidth={isProfile ? 2.5 : 1.8} />
          </div>
          <span>{t('nav.account')}</span>
          {isProfile && <div className="rm-nav-dot" />}
        </button>
      </nav>
    );
  }

  // PASSENGER MODE (4 Tabs: Home | Rides | Activity | Profile)
  const isHome = currentScreen === 8;
  const isRides = currentScreen === 21 || currentScreen === 10 || currentScreen === 11 || currentScreen === 12 || currentScreen === 13 || currentScreen === 15;
  const isActivity = currentScreen === 24 || currentScreen === 25;
  const isProfile = currentScreen === 26 || currentScreen === 27;

  return (
    <nav className="rm-bottom-nav" aria-label="Passenger Navigation">
      {/* 1. Home */}
      <button
        className={`rm-nav-item ${isHome ? 'active' : ''}`}
        onClick={() => goToScreen(8)}
        aria-label="Home"
      >
        <div className="rm-nav-icon-wrap">
          <Home size={22} strokeWidth={isHome ? 2.5 : 1.8} />
        </div>
        <span>{t('nav.home')}</span>
        {isHome && <div className="rm-nav-dot" />}
      </button>

      {/* 2. Services */}
      <button
        className={`rm-nav-item ${isRides ? 'active' : ''}`}
        onClick={() => goToScreen(21)}
        aria-label={t('nav.services')}
      >
        <div className="rm-nav-icon-wrap">
          <Calendar size={22} strokeWidth={isRides ? 2.5 : 1.8} />
        </div>
        <span>{t('nav.services')}</span>
        {isRides && <div className="rm-nav-dot" />}
      </button>

      {/* 3. Activity */}
      <button
        className={`rm-nav-item ${isActivity ? 'active' : ''}`}
        onClick={() => goToScreen(25)}
        aria-label={t('nav.activity')}
      >
        <div className="rm-nav-icon-wrap">
          <Activity size={22} strokeWidth={isActivity ? 2.5 : 1.8} />
        </div>
        <span>{t('nav.activity')}</span>
        {isActivity && <div className="rm-nav-dot" />}
      </button>

      {/* 4. Account */}
      <button
        className={`rm-nav-item ${isProfile ? 'active' : ''}`}
        onClick={() => goToScreen(26)}
        aria-label={t('nav.account')}
      >
        <div className="rm-nav-icon-wrap">
          <User size={22} strokeWidth={isProfile ? 2.5 : 1.8} />
        </div>
        <span>{t('nav.account')}</span>
        {isProfile && <div className="rm-nav-dot" />}
      </button>
    </nav>
  );
};
