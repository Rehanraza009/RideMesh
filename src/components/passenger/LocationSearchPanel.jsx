// ==============================================================================
// DEDICATED LOCATION SEARCH EXPERIENCE (SECTION 4 - UBER-INSPIRED)
// - Separate, editable Pickup & Destination inputs
// - Swap pickup and destination
// - Clear buttons, Back navigation, Use Current GPS, Choose on Map
// - Saved Places (Home, Work, College, Saved), Recent Destinations & Suggestions
// ==============================================================================
import React, { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { VERIFIED_PLACES } from '../../config/maps';
import { matchVerifiedCorridorCoords } from '../../services/geoUtils';
import {
  ArrowLeft,
  ArrowUpDown,
  MapPin,
  Clock,
  Home,
  Briefcase,
  Navigation,
  X,
  Search,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mic
} from 'lucide-react';

export const LocationSearchPanel = ({
  fromLocation,
  toLocation,
  setFromLocation,
  setToLocation,
  recentPlaces = [],
  savedPlaces = { home: null, work: null },
  onSavePlace,
  onSwap,
  onUseCurrentGps,
  onOpenMapPicker,
  onStartVoiceSearch,
  onBack,
  onConfirmRoute,
  initialFocus = 'to'
}) => {
  const { t } = useTranslation();
  const [activeField, setActiveField] = useState(initialFocus); // 'from' | 'to'
  const [validationMsg, setValidationMsg] = useState('');
  const [osmResults, setOsmResults] = useState([]);
  const [isSearchingOsm, setIsSearchingOsm] = useState(false);
  const [hasSearchedRemote, setHasSearchedRemote] = useState(false);

  const activeQuery = activeField === 'from' ? fromLocation : toLocation;

  // Debounced OpenStreetMap Nominatim lookup for real address autocomplete
  useEffect(() => {
    const trimmed = (activeQuery || '').trim();
    const isExactKnown = VERIFIED_PLACES.some((p) => p.name.toLowerCase() === trimmed.toLowerCase());
    if (trimmed.length < 3 || isExactKnown) {
      setOsmResults([]);
      setIsSearchingOsm(false);
      setHasSearchedRemote(false);
      return;
    }

    const controller = new AbortController();
    setIsSearchingOsm(true);
    const timer = setTimeout(async () => {
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=in&q=${encodeURIComponent(trimmed)}`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' }
        });
        if (!res.ok) throw new Error('Geocoding unavailable');
        const data = await res.json();
        const mapped = Array.isArray(data)
          ? data.map((item) => {
              const shortTitle = item.display_name ? item.display_name.split(',')[0].trim() : trimmed;
              const canonical = matchVerifiedCorridorCoords(shortTitle) || matchVerifiedCorridorCoords(trimmed);
              return {
                id: `osm_${item.place_id}`,
                name: shortTitle,
                address: item.display_name || '',
                lat: canonical ? canonical.lat : parseFloat(item.lat),
                lng: canonical ? canonical.lng : parseFloat(item.lon),
                source: canonical ? 'corridor' : 'osm'
              };
            })
          : [];
        setOsmResults(mapped);
        setHasSearchedRemote(true);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setOsmResults([]);
          setHasSearchedRemote(false);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearchingOsm(false);
        }
      }
    }, 380);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeQuery]);

  const localSuggestions = useMemo(() => {
    const q = (activeQuery || '').trim().toLowerCase();
    const isExactPlace = VERIFIED_PLACES.some(p => p.name.toLowerCase() === q);
    if (!q) return VERIFIED_PLACES;
    if (isExactPlace) return VERIFIED_PLACES;
    return VERIFIED_PLACES.filter(
      p =>
        p.name.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [activeQuery]);

  const suggestions = useMemo(() => {
    if (osmResults.length > 0) {
      const osmNames = new Set(osmResults.map((r) => r.name.toLowerCase()));
      return [...osmResults, ...localSuggestions.filter((l) => !osmNames.has(l.name.toLowerCase()))];
    }
    return localSuggestions;
  }, [osmResults, localSuggestions]);

  const savedSlotConfig = [
    { key: 'home', label: 'Home', icon: Home, data: savedPlaces?.home || null },
    { key: 'work', label: 'Work', icon: Briefcase, data: savedPlaces?.work || null }
  ];

  const handleSelectPlace = (placeName, coords = null) => {
    setValidationMsg('');
    const cleanSelected = (placeName || '').trim();
    if (!cleanSelected) return;

    // Synchronously compute both endpoints from the just-selected value (never rely on stale closure)
    const nextFrom = activeField === 'from' ? cleanSelected : (fromLocation || '').trim();
    const nextTo = activeField === 'to' ? cleanSelected : (toLocation || '').trim();

    if (activeField === 'from') {
      setFromLocation(cleanSelected, coords);
    } else {
      setToLocation(cleanSelected, coords);
    }

    if (nextFrom && nextTo) {
      if (nextFrom.toLowerCase() === nextTo.toLowerCase()) {
        setValidationMsg('Pickup and destination cannot be the same.');
        return;
      }
      onConfirmRoute(
        nextFrom,
        nextTo,
        activeField === 'to' ? coords : undefined,
        activeField === 'from' ? coords : undefined
      );
      return;
    }

    // Move focus automatically to whichever field is still empty
    setActiveField(activeField === 'from' ? 'to' : 'from');
  };

  const handleContinueClick = () => {
    const cleanFrom = (fromLocation || '').trim();
    const cleanTo = (toLocation || '').trim();
    if (!cleanFrom) {
      setValidationMsg('Please enter or select a pickup location.');
      setActiveField('from');
      return;
    }
    if (!cleanTo) {
      setValidationMsg('Please enter or select a destination.');
      setActiveField('to');
      return;
    }
    if (cleanFrom.toLowerCase() === cleanTo.toLowerCase()) {
      setValidationMsg('Pickup and destination cannot be the same.');
      return;
    }
    setValidationMsg('');
    const findKnownCoords = (label) => {
      const q = label.toLowerCase();
      const matched = [...osmResults, ...VERIFIED_PLACES].find(
        (p) => p?.name?.toLowerCase() === q
      );
      if (matched && typeof matched.lat === 'number' && typeof matched.lng === 'number') {
        return { lat: matched.lat, lng: matched.lng };
      }
      return matchVerifiedCorridorCoords(label);
    };
    onConfirmRoute(cleanFrom, cleanTo, findKnownCoords(cleanTo) || undefined, findKnownCoords(cleanFrom) || undefined);
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: 'var(--rm-bg, #F8FAFC)',
        zIndex: 60,
        display: 'flex',
        flexDirection: 'column',
        animation: 'rmFadeIn 0.18s ease-out'
      }}
    >
      {/* Top Header + Separate Pickup & Destination Inputs */}
      <div
        style={{
          background: 'var(--rm-surface, #FFFFFF)',
          borderBottom: '1px solid var(--rm-border, #E2E8F0)',
          padding: '12px 16px 14px 16px',
          boxShadow: 'var(--rm-shadow-sm)'
        }}
      >
        {/* Title Row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
            <button
              onClick={onBack}
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                background: 'var(--rm-surface-subtle, #F1F5F9)',
                border: '1px solid var(--rm-border, #E2E8F0)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--rm-text-primary, #0F172A)',
                cursor: 'pointer',
                flexShrink: 0
              }}
              aria-label="Back to Home"
            >
              <ArrowLeft size={18} />
            </button>
            <h2
              style={{
                fontFamily: 'var(--rm-font-display, inherit)',
                fontSize: '1.0rem',
                fontWeight: '800',
                color: 'var(--rm-text-primary, #0F172A)',
                margin: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {t('booking.planRide')}
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {onStartVoiceSearch && (
              <button
                type="button"
                onClick={() => onStartVoiceSearch(activeField)}
                style={{
                  background: 'var(--rm-primary-light, #DAF1DE)',
                  border: '1px solid var(--rm-primary-border, #8EB69B)',
                  color: 'var(--rm-primary, #235347)',
                  borderRadius: 10,
                  padding: '6px 9px',
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  whiteSpace: 'nowrap'
                }}
                aria-label={t('home.voiceInput')}
              >
                <Mic size={12} />
                <span>{t('home.speak')}</span>
              </button>
            )}
            <button
              onClick={onOpenMapPicker}
              style={{
                background: 'var(--rm-primary-light, #DAF1DE)',
                border: '1px solid var(--rm-primary-border, #8EB69B)',
                color: 'var(--rm-primary, #235347)',
                borderRadius: 10,
                padding: '6px 9px',
                fontSize: '0.72rem',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                whiteSpace: 'nowrap'
              }}
            >
              <MapPin size={12} />
              <span>{t('booking.setOnMap')}</span>
            </button>
          </div>
        </div>

        {/* Inputs Card with Connector & Swap */}
        <div
          style={{
            background: 'var(--rm-surface-subtle, #F8FAFC)',
            borderRadius: 16,
            border: '1.5px solid var(--rm-border, #E2E8F0)',
            padding: '8px 12px',
            position: 'relative'
          }}
        >
          {/* Pickup Field */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              paddingBottom: 8,
              borderBottom: '1px solid var(--rm-border, #E2E8F0)'
            }}
          >
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: '#10B981',
                boxShadow: '0 0 0 3px rgba(16, 185, 129, 0.2)',
                flexShrink: 0
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: '0.62rem', fontWeight: '800', color: 'var(--rm-green-text, #235347)', textTransform: 'uppercase' }}>
                {t('booking.pickup')}
              </span>
              <input
                type="text"
                autoFocus={initialFocus === 'from'}
                value={fromLocation}
                onFocus={() => setActiveField('from')}
                onChange={(e) => {
                  setValidationMsg('');
                  setFromLocation(e.target.value);
                }}
                placeholder={t('booking.enterPickup')}
                aria-label={t('booking.pickup')}
                style={{
                  width: '100%',
                  border: 'none',
                  background: 'transparent',
                  fontSize: '0.88rem',
                  fontWeight: '700',
                  color: 'var(--rm-text-primary, #0F172A)',
                  outline: 'none',
                  paddingRight: 36
                }}
              />
            </div>
            {fromLocation && (
              <button
                onClick={() => {
                  setFromLocation('');
                  setActiveField('from');
                }}
                style={{ background: 'none', border: 'none', color: 'var(--rm-text-muted, #94A3B8)', cursor: 'pointer', padding: 4, marginRight: 28 }}
                aria-label="Clear pickup"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Destination Field */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 8 }}>
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: 3,
                background: '#EF4444',
                boxShadow: '0 0 0 3px rgba(239, 68, 68, 0.18)',
                flexShrink: 0
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: '0.62rem', fontWeight: '800', color: '#EF4444', textTransform: 'uppercase' }}>
                {t('booking.destination')}
              </span>
              <input
                type="text"
                autoFocus={initialFocus === 'to'}
                value={toLocation}
                onFocus={() => setActiveField('to')}
                onChange={(e) => {
                  setValidationMsg('');
                  setToLocation(e.target.value);
                }}
                placeholder={t('home.whereTo')}
                aria-label={t('booking.destination')}
                style={{
                  width: '100%',
                  border: 'none',
                  background: 'transparent',
                  fontSize: '0.88rem',
                  fontWeight: '700',
                  color: 'var(--rm-text-primary, #0F172A)',
                  outline: 'none',
                  paddingRight: 36
                }}
              />
            </div>
            {toLocation && (
              <button
                onClick={() => {
                  setToLocation('');
                  setActiveField('to');
                }}
                style={{ background: 'none', border: 'none', color: 'var(--rm-text-muted, #94A3B8)', cursor: 'pointer', padding: 4, marginRight: 28 }}
                aria-label="Clear destination"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Swap Button */}
          <button
            onClick={onSwap}
            style={{
              position: 'absolute',
              right: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              width: 32,
              height: 32,
              borderRadius: '50%',
              background: 'var(--rm-surface, #FFFFFF)',
              border: '1.5px solid var(--rm-border, #CBD5E1)',
              color: 'var(--rm-primary, #2563EB)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(0,0,0,0.08)'
            }}
            aria-label="Swap pickup and destination"
            title="Swap pickup and destination"
          >
            <ArrowUpDown size={15} />
          </button>
        </div>

        {/* Validation Warning */}
        {validationMsg && (
          <div
            style={{
              marginTop: 8,
              background: 'var(--rm-danger-bg, #FEF2F2)',
              border: '1px solid var(--rm-danger-border, #FECACA)',
              color: '#EF4444',
              borderRadius: 10,
              padding: '7px 10px',
              fontSize: '0.75rem',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            <AlertCircle size={14} style={{ flexShrink: 0 }} />
            <span>{validationMsg}</span>
          </div>
        )}
      </div>

      {/* Scrollable Results, Saved Places & Recent Destinations */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Use Current GPS Action */}
        <button
          onClick={async () => {
            const gpsLoc = await onUseCurrentGps();
            const label = gpsLoc?.label || 'Current Location';
            const coords = gpsLoc?.coords || null;
            if (toLocation?.trim()) {
              const cleanTo = toLocation.trim();
              if (label.toLowerCase() !== cleanTo.toLowerCase()) {
                setFromLocation(label, coords);
                onConfirmRoute(label, cleanTo, null, coords);
                return;
              }
            }
            setFromLocation(label, coords);
            setActiveField('to');
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 12px',
            borderRadius: 14,
            background: 'var(--rm-green-light, #ECFDF5)',
            border: '1px solid var(--rm-green-border, #A7F3D0)',
            color: 'var(--rm-green-text, #059669)',
            cursor: 'pointer',
            textAlign: 'left'
          }}
        >
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              background: '#10B981',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <Navigation size={16} />
          </div>
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: '800' }}>{t('booking.useCurrentGps')}</div>
            <div style={{ fontSize: '0.70rem', opacity: 0.9 }}>{t('booking.useGpsDesc')}</div>
          </div>
        </button>

        {/* Real Saved Places (only filled when user saves them) */}
        <div>
          <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--rm-text-muted, #64748B)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Saved Places
          </span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 8 }}>
            {savedSlotConfig.map((slot) => {
              const IconComp = slot.icon;
              const isConfigured = Boolean(slot.data?.name);
              return (
                <button
                  key={slot.key}
                  onClick={() => {
                    if (isConfigured) {
                      handleSelectPlace(
                        slot.data.name,
                        slot.data.lat && slot.data.lng ? { lat: slot.data.lat, lng: slot.data.lng } : null
                      );
                    } else if (activeQuery?.trim() && onSavePlace) {
                      onSavePlace(slot.key, { name: activeQuery.trim(), subtitle: 'Saved address' });
                    } else {
                      setValidationMsg(`Search or pick a location below, then tap Save next to it to set ${slot.label}.`);
                    }
                  }}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 14,
                    background: 'var(--rm-surface, #FFFFFF)',
                    border: `1px ${isConfigured ? 'solid' : 'dashed'} var(--rm-border, #E2E8F0)`,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 10,
                      background: isConfigured ? 'var(--rm-primary-light, #EFF6FF)' : 'var(--rm-surface-subtle, #F1F5F9)',
                      color: isConfigured ? 'var(--rm-primary, #2864F0)' : 'var(--rm-text-muted, #64748B)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <IconComp size={15} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--rm-text-primary, #101B35)' }}>
                      {slot.label}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--rm-text-secondary, #64748B)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {isConfigured ? slot.data.name : `Set ${slot.label.toLowerCase()} address`}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Recent Destinations (only rendered when user has real searches) */}
        {recentPlaces && recentPlaces.length > 0 && (
          <div>
            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--rm-text-muted, #64748B)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Recent Destinations
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
              {recentPlaces.slice(0, 4).map((rec, idx) => (
                <button
                  key={`${rec.name}_${idx}`}
                  onClick={() => handleSelectPlace(rec.name, rec.lat && rec.lng ? { lat: rec.lat, lng: rec.lng } : null)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 14,
                    background: 'var(--rm-surface, #FFFFFF)',
                    border: '1px solid var(--rm-border, #E2E8F0)',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 10,
                      background: 'var(--rm-surface-subtle, #F1F5F9)',
                      color: 'var(--rm-text-secondary, #475569)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <Clock size={16} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--rm-text-primary, #101B35)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {rec.name}
                    </div>
                    {(rec.category || rec.subtitle) && (
                      <div style={{ fontSize: '0.70rem', color: 'var(--rm-text-secondary, #64748B)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {[rec.category, rec.subtitle].filter(Boolean).join(' • ')}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Search Suggestions */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--rm-text-muted, #64748B)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {activeQuery?.trim() ? `Results for ${activeField === 'from' ? 'Pickup' : 'Destination'}` : 'Popular Corridor Locations'}
            </span>
            {isSearchingOsm && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.70rem', fontWeight: '700', color: 'var(--rm-primary, #2864F0)' }}>
                <Loader2 size={12} style={{ animation: 'rmSpin 0.9s linear infinite' }} />
                Searching map...
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            {suggestions.length > 0 ? (
              suggestions.map((place) => (
                <div
                  key={place.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 14,
                    background: 'var(--rm-surface, #FFFFFF)',
                    border: '1px solid var(--rm-border, #E2E8F0)'
                  }}
                >
                  <button
                    onClick={() => handleSelectPlace(place.name, { lat: place.lat, lng: place.lng })}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      flex: 1,
                      minWidth: 0,
                      background: 'none',
                      border: 'none',
                      padding: 2,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 10,
                        background: 'var(--rm-primary-light, #EFF6FF)',
                        color: 'var(--rm-primary, #2864F0)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      <MapPin size={16} />
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '0.86rem', fontWeight: '700', color: 'var(--rm-text-primary, #101B35)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {place.name}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-secondary, #64748B)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {place.address}
                      </div>
                    </div>
                  </button>
                  {onSavePlace && (
                    <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => onSavePlace('home', { name: place.name, lat: place.lat, lng: place.lng, subtitle: place.address })}
                        title="Save as Home"
                        aria-label={`Save ${place.name} as Home`}
                        style={{
                          padding: 6,
                          borderRadius: 8,
                          border: '1px solid var(--rm-border, #E2E8F0)',
                          background: savedPlaces?.home?.name === place.name ? 'var(--rm-primary-light, #EFF6FF)' : 'transparent',
                          color: savedPlaces?.home?.name === place.name ? 'var(--rm-primary, #2864F0)' : 'var(--rm-text-muted, #64748B)',
                          cursor: 'pointer'
                        }}
                      >
                        <Home size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSavePlace('work', { name: place.name, lat: place.lat, lng: place.lng, subtitle: place.address })}
                        title="Save as Work"
                        aria-label={`Save ${place.name} as Work`}
                        style={{
                          padding: 6,
                          borderRadius: 8,
                          border: '1px solid var(--rm-border, #E2E8F0)',
                          background: savedPlaces?.work?.name === place.name ? 'var(--rm-primary-light, #EFF6FF)' : 'transparent',
                          color: savedPlaces?.work?.name === place.name ? 'var(--rm-primary, #2864F0)' : 'var(--rm-text-muted, #64748B)',
                          cursor: 'pointer'
                        }}
                      >
                        <Briefcase size={13} />
                      </button>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div
                style={{
                  padding: '14px',
                  borderRadius: 14,
                  background: 'var(--rm-surface, #FFFFFF)',
                  border: '1px solid var(--rm-border, #E2E8F0)',
                  textAlign: 'center'
                }}
              >
                <div style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--rm-text-primary, #101B35)', marginBottom: 4 }}>
                  {hasSearchedRemote ? `No locations found for "${activeQuery.trim()}"` : 'Searching locations...'}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-secondary, #64748B)', marginBottom: 10 }}>
                  Try a broader landmark or select directly on the map.
                </div>
                <button
                  onClick={() => handleSelectPlace(activeQuery.trim())}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '8px 12px',
                    borderRadius: 10,
                    background: 'var(--rm-primary-light, #EFF6FF)',
                    border: '1px solid var(--rm-primary-border, #BFDBFE)',
                    color: 'var(--rm-primary, #2864F0)',
                    fontSize: '0.76rem',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  <Search size={14} />
                  <span>Use "{activeQuery.trim()}" anyway</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Sticky Continue Button */}
      <div
        style={{
          padding: '12px 16px calc(14px + env(safe-area-inset-bottom, 0px)) 16px',
          background: 'var(--rm-surface, #FFFFFF)',
          borderTop: '1px solid var(--rm-border, #E2E8F0)'
        }}
      >
        <button
          onClick={handleContinueClick}
          className="rm-btn rm-btn-primary"
          style={{ borderRadius: 14, fontWeight: '800' }}
        >
          <CheckCircle2 size={18} />
          <span>{t('booking.chooseRide')}</span>
        </button>
      </div>
    </div>
  );
};
