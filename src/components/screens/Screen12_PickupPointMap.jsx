// ==============================================================================
// SCREEN 12: DYNAMIC PICKUP POINT SELECTION (MAP + BOTTOM SHEET)
// Meets Section 11 requirements:
// Full-screen map + Bottom sheet + Title: "Choose Pickup Point"
// + Recommended: 📍 Pari Chowk Metro (AI optimized, Passenger walking: 600 m, Driver detour: 0.3 km, Time saved: 6 min)
// + Alternative pickup points: Metro Station, Main Road, Mall Entrance
// + Primary CTA: Confirm Pickup (highlighted recommended point)
// ==============================================================================
import React from 'react';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { ScreenHeader } from '../common/ScreenHeader';
import { GoogleMapView } from '../common/GoogleMapView';
import { MapPin, Sparkles, Navigation, CheckCircle2, Footprints, Clock, ArrowRight } from 'lucide-react';

export const Screen12_PickupPointMap = () => {
  const { selectedPickup, setSelectedPickup, pickupOptions, goToScreen } = useRideMesh();

  const handleSelectPickup = (option) => {
    setSelectedPickup({
      name: option.name,
      passengerWalk: option.walk,
      driverDetour: option.detour,
      timeSaved: option.timeSaved || '6 min',
      matchScore: option.recommended ? 96 : 88,
      rationale: option.rationale || 'High accessibility corridor stop.',
      coords: option.coords
    });
  };

  const mapPoints = pickupOptions && pickupOptions.length > 0
    ? pickupOptions.map((opt, idx) => ({
        name: opt.name,
        walk: opt.walk,
        detour: opt.detour,
        isBest: opt.recommended,
        coords: opt.coords,
        x: 160 + (idx * 50) % 150,
        y: 220 + (idx * 40) % 120
      }))
    : [
        { name: 'Pari Chowk Metro', walk: '450 m', detour: '0.2 km', isBest: true, x: 200, y: 250 },
        { name: 'Alpha 1 Commercial Belt', walk: '750 m', detour: '0.4 km', x: 250, y: 210 },
        { name: 'Knowledge Park II Hub', walk: '900 m', detour: '0.5 km', x: 150, y: 290 }
      ];

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--rm-bg)', position: 'relative' }}>
      <AndroidStatusBar />
      <ScreenHeader
        title="Choose Pickup Point"
        showBack={true}
        onBack={() => goToScreen(10)}
      />

      {/* Map takes dominant upper space */}
      <div style={{ flex: '1 1 48%', width: '100%', minHeight: '260px', position: 'relative' }}>
        <GoogleMapView
          mode="pickup"
          selectedPickup={selectedPickup.name}
          onSelectPickup={handleSelectPickup}
          pickupPoints={mapPoints}
          height="100%"
        />
      </div>

      {/* Bottom Sheet for AI Pickup Recommendation & Alternatives */}
      <div
        style={{
          background: 'var(--rm-surface)',
          borderTopLeftRadius: 26,
          borderTopRightRadius: 26,
          boxShadow: '0 -8px 24px rgba(0,0,0,0.12)',
          padding: '16px 20px 22px 20px',
          zIndex: 20,
          borderTop: '1px solid var(--rm-border)',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '54%',
          overflowY: 'auto'
        }}
      >
        {/* Drag handle */}
        <div style={{ width: 36, height: 4, borderRadius: 2, background: 'var(--rm-border)', margin: '0 auto 10px auto' }} />

        {/* AI Recommended Meeting Point Card */}
        <div
          className="rm-card rm-card-highlight"
          style={{ padding: '14px 16px', marginBottom: 12, border: '1.5px solid #059669' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 22, height: 22, borderRadius: 6, background: '#059669', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Sparkles size={13} />
              </div>
              <span style={{ fontSize: '0.76rem', fontWeight: '800', color: '#059669', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Dynamic Pickup Optimizer
              </span>
            </div>
            <div className="rm-match-badge" style={{ fontSize: '0.7rem', padding: '2px 8px' }}>
              {selectedPickup.matchScore || 95}% Fit
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '2px 0 6px 0' }}>
            <MapPin size={18} color="#059669" />
            <h3 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--rm-text-primary)', margin: 0 }}>
              {selectedPickup.name || 'Pari Chowk Metro'}
            </h3>
          </div>

          {selectedPickup.rationale && (
            <p style={{ fontSize: '0.74rem', color: '#047857', margin: '0 0 8px 0', lineHeight: 1.35 }}>
              💡 {selectedPickup.rationale}
            </p>
          )}

          {/* Metrics comparison: Walking distance, Driver detour, Time saved */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center', background: '#FFFFFF', padding: '8px 6px', borderRadius: 10, border: '1px solid #A7F3D0' }}>
            <div>
              <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)', fontWeight: '600' }}>Passenger Walk</div>
              <div style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--rm-text-primary)' }}>{selectedPickup.passengerWalk || '450 m'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)', fontWeight: '600' }}>Driver Detour</div>
              <div style={{ fontSize: '0.9rem', fontWeight: '800', color: '#059669' }}>{selectedPickup.driverDetour || '0.2 km'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)', fontWeight: '600' }}>Time Saved</div>
              <div style={{ fontSize: '0.9rem', fontWeight: '800', color: '#047857' }}>{selectedPickup.timeSaved || '6 min'}</div>
            </div>
          </div>
        </div>

        {/* Alternative Pickup Options */}
        <div style={{ fontSize: '0.76rem', fontWeight: '800', color: 'var(--rm-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
          Evaluated Meeting Point Alternatives ({pickupOptions?.length || 3})
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
          {pickupOptions && pickupOptions.length > 0 ? (
            pickupOptions.map(opt => {
              const isSelected = selectedPickup.name === opt.name;
              return (
                <div
                  key={opt.name}
                  onClick={() => handleSelectPickup(opt)}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 12,
                    background: isSelected ? '#ECFDF5' : 'var(--rm-surface)',
                    border: `1.5px solid ${isSelected ? '#059669' : 'var(--rm-border)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <MapPin size={15} color={isSelected ? '#059669' : '#64748B'} />
                    <div>
                      <div style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--rm-text-primary)' }}>
                        {opt.name}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--rm-text-muted)', marginTop: 1 }}>
                        {opt.walk} walk • {opt.detour} driver detour
                        {opt.recommended && <span style={{ color: '#059669', fontWeight: '700', marginLeft: 6 }}>• Top Pick</span>}
                      </div>
                    </div>
                  </div>
                  {isSelected && <CheckCircle2 size={16} color="#059669" />}
                </div>
              );
            })
          ) : (
            <div style={{ fontSize: '0.78rem', color: 'var(--rm-text-muted)', textAlign: 'center', padding: '8px' }}>
              No alternatives found for this coordinate corridor.
            </div>
          )}
        </div>

        {/* Primary Action Button: Explicit User Confirmation */}
        <button
          className="rm-btn rm-btn-primary"
          onClick={() => goToScreen(13)}
          style={{ height: 46, fontSize: '0.94rem', fontWeight: '800' }}
        >
          <span>Confirm This Pickup Point</span>
          <ArrowRight size={17} />
        </button>
      </div>
    </div>
  );
};

