// ==============================================================================
// CAPTAIN SCREEN 04: VEHICLE CATEGORY SELECTION (/captain/vehicle-category)
// Four RideMesh categories: Bike, Auto, Cab Go, Cab XL with SVG illustrations,
// passenger capacity specifications (excluding Captain seat) & draft saving.
// ==============================================================================
import React, { useState } from 'react';
import { useRideMesh } from '../../../context/RideMeshContext';
import { AndroidStatusBar } from '../../common/AndroidStatusBar';
import {
  CaptainHeader,
  CaptainStepBar,
  CaptainVehicleIllustration
} from '../../captain/CaptainUI';
import {
  CAPTAIN_VEHICLE_CATEGORIES,
  loadCaptainDraft,
  saveCaptainDraft
} from '../../../services/captainService';
import { CheckCircle2, ArrowRight, Users } from 'lucide-react';
import '../../../styles/captain.css';

export const CaptainVehicleCategoryScreen = () => {
  const { goToScreen, user, setIsLanguagePickerOpen } = useRideMesh();
  const draft = loadCaptainDraft(user?.uid);

  const [selectedCategory, setSelectedCategory] = useState(draft.vehicleCategory || 'cab');

  const handleContinue = () => {
    const catObj =
      CAPTAIN_VEHICLE_CATEGORIES.find((c) => c.id === selectedCategory) || CAPTAIN_VEHICLE_CATEGORIES[2];

    const existingVeh = draft.vehicleForm || {};
    const clampedCap = Math.min(
      catObj.maxSeats,
      Math.max(catObj.minSeats, existingVeh.passengerCapacity || catObj.defaultSeats)
    );

    saveCaptainDraft(user?.uid, {
      vehicleCategory: catObj.id,
      vehicleForm: {
        ...existingVeh,
        category: catObj.id,
        passengerCapacity: catObj.isFixedCapacity ? 1 : clampedCap
      }
    });

    goToScreen(35); // Screen 05: Vehicle Registration
  };

  return (
    <div className="rm-cap-page">
      <AndroidStatusBar />
      <CaptainHeader
        title="Select Vehicle Category"
        subtitle="Choose the vehicle you will drive"
        onBack={() => goToScreen(33)}
        onOpenLanguage={() => setIsLanguagePickerOpen(true)}
      />
      <CaptainStepBar currentStep={2} totalSteps={5} label="Vehicle Category" />

      <div className="rm-cap-scroll px-3 pt-2 d-flex flex-column justify-content-between">
        <div>
          <p className="mb-3" style={{ fontSize: '0.84rem', color: 'var(--rm-text-muted)' }}>
            Select your primary vehicle class. Next, you will enter your exact RC details and permitted passenger capacity.
          </p>

          <div className="d-flex flex-column gap-2">
            {CAPTAIN_VEHICLE_CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`rm-cap-card rm-cap-card-interactive text-start w-100 p-3 ${
                    isSelected ? 'rm-cap-card-selected' : ''
                  }`}
                >
                  <div className="d-flex align-items-center justify-content-between gap-3">
                    <div className="d-flex align-items-center gap-3" style={{ minWidth: 0 }}>
                      <div className="flex-shrink-0">
                        <CaptainVehicleIllustration category={cat.id} size={58} />
                      </div>

                      <div style={{ minWidth: 0 }}>
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                          <span
                            style={{
                              fontFamily: 'var(--rm-font-display)',
                              fontSize: '1.04rem',
                              fontWeight: 800,
                              color: 'var(--rm-text-primary)'
                            }}
                          >
                            {cat.name}
                          </span>
                          <span
                            className="rm-cap-badge"
                            style={{
                              backgroundColor: isSelected ? '#235347' : 'var(--rm-surface-subtle)',
                              color: isSelected ? '#DAF1DE' : 'var(--rm-text-secondary)'
                            }}
                          >
                            <Users size={11} />
                            {cat.id === 'bike'
                              ? 'Max 1 passenger'
                              : `Up to ${cat.maxSeats} passengers`}
                          </span>
                        </div>

                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--rm-text-secondary)', marginTop: 2 }}>
                          {cat.subtitle}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted)', marginTop: 2, lineHeight: 1.35 }}>
                          {cat.description}
                        </div>
                        <div style={{ fontSize: '0.70rem', fontWeight: 700, color: 'var(--rm-primary)', marginTop: 4 }}>
                          {cat.capacityNote}
                        </div>
                      </div>
                    </div>

                    <div
                      className="d-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
                      style={{
                        width: 24,
                        height: 24,
                        border: `2px solid ${isSelected ? '#235347' : 'var(--rm-border)'}`,
                        backgroundColor: isSelected ? '#235347' : 'var(--rm-surface)'
                      }}
                    >
                      {isSelected && <CheckCircle2 size={15} color="#DAF1DE" />}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-3 pb-2">
          <button type="button" className="rm-cap-btn-primary" onClick={handleContinue}>
            <span>Continue with {CAPTAIN_VEHICLE_CATEGORIES.find((c) => c.id === selectedCategory)?.name}</span>
            <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );
};
