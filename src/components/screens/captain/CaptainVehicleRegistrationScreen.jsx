// ==============================================================================
// CAPTAIN SCREEN 05: VEHICLE REGISTRATION (/captain/vehicle-registration)
// Conditional form per Bike / Auto / Cab Go / Cab XL, Indian plate validator,
// permitted passenger seats (Captain excluded), gallery vehicle photo + preview,
// RC & Insurance fields, persisting to Firestore 'vehicles' collection.
// ==============================================================================
import React, { useState, useEffect, useRef } from 'react';
import { useRideMesh } from '../../../context/RideMeshContext';
import { AndroidStatusBar } from '../../common/AndroidStatusBar';
import {
  CaptainHeader,
  CaptainStepBar,
  CaptainAlertBanner,
  CaptainVehicleIllustration
} from '../../captain/CaptainUI';
import {
  CAPTAIN_VEHICLE_CATEGORIES,
  loadCaptainDraft,
  saveCaptainDraft,
  validateVehicleRegistrationInput,
  saveCaptainVehicle,
  uploadCaptainScopedFile
} from '../../../services/captainService';
import {
  pickImageFromGallery,
  readImageFileAsDataUrl,
  compressImageDataUrl,
  getFirebaseStorageStatus
} from '../../../services/profilePhotoService';
import { auth, isFirebaseConfigured } from '../../../firebase/config';
import { Camera, ArrowRight, Loader2, Shield, Car, Users } from 'lucide-react';
import '../../../styles/captain.css';

export const CaptainVehicleRegistrationScreen = () => {
  const { goToScreen, user, setIsLanguagePickerOpen } = useRideMesh();
  const draft = loadCaptainDraft(user?.uid);
  const categoryId = draft.vehicleCategory || draft.vehicleForm?.category || 'cab';
  const categoryMeta = CAPTAIN_VEHICLE_CATEGORIES.find((c) => c.id === categoryId) || CAPTAIN_VEHICLE_CATEGORIES[2];

  const vDraft = draft.vehicleForm || {};
  const fileInputRef = useRef(null);

  const [brand, setBrand] = useState(vDraft.brand || '');
  const [model, setModel] = useState(vDraft.model || '');
  const [plate, setPlate] = useState(vDraft.plate || '');
  const [color, setColor] = useState(vDraft.color || '');
  const [year, setYear] = useState(vDraft.year || '2023');
  const [passengerCapacity, setPassengerCapacity] = useState(() =>
    categoryMeta.isFixedCapacity ? 1 : (vDraft.passengerCapacity || categoryMeta.defaultSeats)
  );
  const [rcNumber, setRcNumber] = useState(vDraft.rcNumber || '');
  const [insuranceNumber, setInsuranceNumber] = useState(vDraft.insuranceNumber || '');
  const [vehiclePhoto, setVehiclePhoto] = useState(vDraft.vehiclePhoto || null); // { dataUrl, blob, sizeKb }
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [storageWarning, setStorageWarning] = useState('');
  const storageStatus = getFirebaseStorageStatus();

  useEffect(() => {
    saveCaptainDraft(user?.uid, {
      vehicleCategory: categoryId,
      vehicleForm: {
        id: vDraft.id,
        category: categoryId,
        brand,
        model,
        plate,
        color,
        year,
        passengerCapacity: categoryMeta.isFixedCapacity ? 1 : passengerCapacity,
        rcNumber,
        insuranceNumber,
        vehiclePhoto: vehiclePhoto ? { dataUrl: vehiclePhoto.dataUrl } : null
      }
    });
  }, [categoryId, brand, model, plate, color, year, passengerCapacity, rcNumber, insuranceNumber, vehiclePhoto, user?.uid]);

  const handleSelectVehiclePhoto = async () => {
    setErrorMsg('');
    const result = await pickImageFromGallery(fileInputRef);
    if (result?.deferredToFileInput || result?.cancelled) return;
    if (result?.error) {
      setErrorMsg(result.error);
      return;
    }
    if (result?.dataUrl) {
      try {
        const compressed = await compressImageDataUrl(result.dataUrl, { maxDimension: 800, quality: 0.8 });
        setVehiclePhoto(compressed);
      } catch (err) {
        setErrorMsg(err?.message || 'Unable to process selected vehicle image.');
      }
    }
  };

  const handleWebFileSelected = async (e) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const raw = await readImageFileAsDataUrl(file);
      const compressed = await compressImageDataUrl(raw, { maxDimension: 800, quality: 0.8 });
      setVehiclePhoto(compressed);
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to read selected image file.');
    }
  };

  const handleSubmitVehicle = async (e) => {
    if (e) e.preventDefault();
    if (loading) return;
    setErrorMsg('');
    setFieldErrors({});
    setStorageWarning('');

    const capToSave = categoryMeta.isFixedCapacity ? 1 : Number(passengerCapacity);
    const validation = validateVehicleRegistrationInput({
      category: categoryId,
      brand,
      model,
      plate,
      color,
      year,
      passengerCapacity: capToSave,
      rcNumber,
      insuranceNumber
    });

    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setErrorMsg(validation.error);
      return;
    }

    const activeUid = isFirebaseConfigured ? auth?.currentUser?.uid : user?.uid;
    if (!activeUid) {
      setErrorMsg('Your Captain authentication session is missing or expired. Please log in again.');
      return;
    }

    setLoading(true);
    try {
      let uploadedVehiclePhotoUrl = '';

      // Spark Free Plan: only upload if Storage is explicitly enabled & configured
      if (vehiclePhoto?.blob) {
        if (storageStatus.configured) {
          const uploadRes = await uploadCaptainScopedFile({
            uid: activeUid,
            scope: 'vehicle',
            targetId: vDraft.id || `${activeUid}_${validation.normalized.plate}`,
            fileKey: 'vehicle_photo',
            blob: vehiclePhoto.blob
          });
          if (uploadRes?.success && uploadRes.url) {
            uploadedVehiclePhotoUrl = uploadRes.url;
          } else if (uploadRes?.code === 'STORAGE_NOT_CONFIGURED') {
            setStorageWarning(uploadRes.error);
          } else if (!uploadRes?.success) {
            setErrorMsg(uploadRes?.error || 'Vehicle photo upload failed. Please retry.');
            return;
          }
        } else {
          setStorageWarning(storageStatus.message);
        }
      }

      const savedVehicle = await saveCaptainVehicle(activeUid, {
        id: vDraft.id,
        category: categoryId,
        brand: validation.normalized.brand,
        model: validation.normalized.model,
        plate: validation.normalized.plate,
        color: validation.normalized.color,
        year: validation.normalized.year,
        passengerCapacity: validation.normalized.passengerCapacity,
        rcNumber: validation.normalized.rcNumber,
        insuranceNumber: validation.normalized.insuranceNumber,
        photoURL: uploadedVehiclePhotoUrl
      });

      saveCaptainDraft(activeUid, {
        vehicleForm: {
          ...vDraft,
          id: savedVehicle.id,
          category: categoryId,
          brand: validation.normalized.brand,
          model: validation.normalized.model,
          plate: validation.normalized.plate,
          color: validation.normalized.color,
          year: validation.normalized.year,
          passengerCapacity: validation.normalized.passengerCapacity,
          rcNumber: validation.normalized.rcNumber,
          insuranceNumber: validation.normalized.insuranceNumber
        }
      });

      goToScreen(36); // Next: Document Upload
    } catch (err) {
      const msg = String(err?.message || '');
      const code = String(err?.code || '');
      if (code.includes('permission-denied') || msg.toLowerCase().includes('insufficient permissions')) {
        setErrorMsg(
          'Unable to save vehicle due to Firebase permission rules. Please confirm you are signed in with your own Captain account and try again.'
        );
      } else {
        setErrorMsg(msg || 'Unable to save vehicle details. Please check your entries and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const seatChoices = Array.from(
    { length: categoryMeta.maxSeats - categoryMeta.minSeats + 1 },
    (_, idx) => categoryMeta.minSeats + idx
  );

  return (
    <div className="rm-cap-page">
      <AndroidStatusBar />
      <CaptainHeader
        title="Vehicle Registration"
        subtitle={`${categoryMeta.name} details`}
        onBack={() => goToScreen(34)}
        onOpenLanguage={() => setIsLanguagePickerOpen(true)}
      />
      <CaptainStepBar currentStep={3} totalSteps={5} label="Vehicle Details" />

      <div className="rm-cap-scroll px-3 pt-2">
        {errorMsg && <div className="mb-3"><CaptainAlertBanner type="error" message={errorMsg} onDismiss={() => setErrorMsg('')} /></div>}
        {storageWarning && <div className="mb-3"><CaptainAlertBanner type="warning" message={storageWarning} /></div>}

        {/* Selected Category Summary Strip */}
        <div
          className="rm-cap-card p-3 mb-3 d-flex align-items-center justify-content-between"
          style={{ backgroundColor: 'var(--rm-surface-tint)' }}
        >
          <div className="d-flex align-items-center gap-3">
            <CaptainVehicleIllustration category={categoryId} size={48} />
            <div>
              <div style={{ fontSize: '0.94rem', fontWeight: 800 }}>{categoryMeta.name}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-muted)' }}>
                {categoryMeta.capacityNote}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => goToScreen(34)}
            className="btn btn-sm fw-bold rounded-pill px-3"
            style={{
              backgroundColor: 'var(--rm-surface)',
              border: '1px solid var(--rm-border)',
              color: 'var(--rm-primary)',
              fontSize: '0.74rem'
            }}
          >
            Change
          </button>
        </div>

        <form onSubmit={handleSubmitVehicle} className="rm-cap-card p-3 d-flex flex-column gap-3 mb-3">
          {/* Vehicle Gallery Photo */}
          <div>
            <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>
              Vehicle Photo (from Gallery)
            </label>
            <div className="d-flex align-items-center gap-3">
              <button
                type="button"
                onClick={handleSelectVehiclePhoto}
                className="rounded-3 border d-flex align-items-center justify-content-center overflow-hidden p-0 flex-shrink-0"
                style={{
                  width: 96,
                  height: 66,
                  backgroundColor: 'var(--rm-surface-subtle)',
                  borderColor: 'var(--rm-border)'
                }}
              >
                {vehiclePhoto?.dataUrl ? (
                  <img src={vehiclePhoto.dataUrl} alt="Vehicle preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <Camera size={22} style={{ color: 'var(--rm-primary)' }} />
                )}
              </button>
              <div>
                <button
                  type="button"
                  onClick={handleSelectVehiclePhoto}
                  className="btn btn-sm fw-bold px-3 rounded-3"
                  style={{
                    backgroundColor: 'var(--rm-primary-light)',
                    border: '1px solid var(--rm-primary-border)',
                    color: 'var(--rm-text-primary)',
                    fontSize: '0.78rem'
                  }}
                >
                  {vehiclePhoto?.dataUrl ? 'Replace Photo' : 'Select Vehicle Photo'}
                </button>
                <div style={{ fontSize: '0.70rem', color: 'var(--rm-text-muted)', marginTop: 4 }}>
                  Clear exterior view showing vehicle colour &amp; number plate.
                  {!storageStatus.configured && ' (Cloud photo upload disabled on Spark Free Plan — preview stays local.)'}
                </div>
              </div>
            </div>
          </div>

          <div className="row g-2">
            <div className="col-6">
              <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>Manufacturer *</label>
              <input
                type="text"
                className="form-control rm-cap-input"
                placeholder={categoryId === 'bike' ? 'Honda / Bajaj' : categoryId === 'auto' ? 'Bajaj / TVS' : 'Maruti / Hyundai'}
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
              {fieldErrors.brand && <div className="text-danger mt-1" style={{ fontSize: '0.68rem', fontWeight: 700 }}>{fieldErrors.brand}</div>}
            </div>
            <div className="col-6">
              <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>Model *</label>
              <input
                type="text"
                className="form-control rm-cap-input"
                placeholder={categoryId === 'bike' ? 'Splendor / Pulsar' : categoryId === 'auto' ? 'RE Compact' : categoryId === 'cab_xl' ? 'Ertiga / Innova' : 'Dzire / i20'}
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
              {fieldErrors.model && <div className="text-danger mt-1" style={{ fontSize: '0.68rem', fontWeight: 700 }}>{fieldErrors.model}</div>}
            </div>
          </div>

          <div>
            <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>
              Vehicle Registration Number *
            </label>
            <div className="position-relative d-flex align-items-center">
              <Car size={16} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
              <input
                type="text"
                className="form-control rm-cap-input ps-5 text-uppercase"
                placeholder="UP16AB1234 or 22BH1234AA"
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
              />
            </div>
            {fieldErrors.plate && <div className="text-danger mt-1" style={{ fontSize: '0.68rem', fontWeight: 700 }}>{fieldErrors.plate}</div>}
          </div>

          <div className="row g-2">
            <div className="col-6">
              <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>Colour *</label>
              <input
                type="text"
                className="form-control rm-cap-input"
                placeholder="White / Black"
                value={color}
                onChange={(e) => setColor(e.target.value)}
              />
              {fieldErrors.color && <div className="text-danger mt-1" style={{ fontSize: '0.68rem', fontWeight: 700 }}>{fieldErrors.color}</div>}
            </div>
            <div className="col-6">
              <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>Year *</label>
              <input
                type="number"
                className="form-control rm-cap-input"
                min="2005"
                max={new Date().getFullYear() + 1}
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
              {fieldErrors.year && <div className="text-danger mt-1" style={{ fontSize: '0.68rem', fontWeight: 700 }}>{fieldErrors.year}</div>}
            </div>
          </div>

          {/* Conditional Permitted Passenger Capacity (Captain seat strictly excluded) */}
          <div>
            <label className="form-label fw-semibold mb-1 d-flex align-items-center gap-1" style={{ fontSize: '0.78rem' }}>
              <Users size={14} style={{ color: 'var(--rm-primary)' }} />
              <span>Permitted Passenger Seats (excluding Captain) *</span>
            </label>
            {categoryMeta.isFixedCapacity ? (
              <div
                className="p-2 px-3 rounded-3 border fw-bold"
                style={{
                  backgroundColor: 'var(--rm-primary-light)',
                  borderColor: 'var(--rm-primary-border)',
                  fontSize: '0.84rem'
                }}
              >
                1 Passenger Seat Maximum (Two-wheeler rule)
              </div>
            ) : (
              <div className="d-flex flex-wrap gap-2">
                {seatChoices.map((count) => {
                  const active = Number(passengerCapacity) === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setPassengerCapacity(count)}
                      className="btn btn-sm fw-bold px-3 py-2 rounded-3"
                      style={{
                        backgroundColor: active ? '#235347' : 'var(--rm-surface-subtle)',
                        color: active ? '#DAF1DE' : 'var(--rm-text-primary)',
                        border: `1.5px solid ${active ? '#235347' : 'var(--rm-border)'}`
                      }}
                    >
                      {count} {count === 1 ? 'Seat' : 'Seats'}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="row g-2">
            <div className="col-6">
              <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>RC Number *</label>
              <input
                type="text"
                className="form-control rm-cap-input text-uppercase"
                placeholder="RC16XXXXXX"
                value={rcNumber}
                onChange={(e) => setRcNumber(e.target.value.toUpperCase())}
              />
              {fieldErrors.rcNumber && <div className="text-danger mt-1" style={{ fontSize: '0.68rem', fontWeight: 700 }}>{fieldErrors.rcNumber}</div>}
            </div>
            <div className="col-6">
              <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>Insurance Policy *</label>
              <input
                type="text"
                className="form-control rm-cap-input text-uppercase"
                placeholder="POL2026XXXX"
                value={insuranceNumber}
                onChange={(e) => setInsuranceNumber(e.target.value.toUpperCase())}
              />
              {fieldErrors.insuranceNumber && <div className="text-danger mt-1" style={{ fontSize: '0.68rem', fontWeight: 700 }}>{fieldErrors.insuranceNumber}</div>}
            </div>
          </div>

          <div
            className="d-flex align-items-center gap-2 rounded-3 p-2"
            style={{ backgroundColor: 'var(--rm-surface-subtle)', fontSize: '0.72rem', color: 'var(--rm-text-muted)' }}
          >
            <Shield size={15} style={{ color: 'var(--rm-primary)', flexShrink: 0 }} />
            <span>Registration format is validated locally; vehicle details remain unverified until documents are submitted and reviewed.</span>
          </div>

          <button type="submit" disabled={loading} className="rm-cap-btn-primary">
            {loading && <Loader2 size={17} />}
            <span>{loading ? 'Saving Vehicle...' : 'Continue to Document Upload'}</span>
            {!loading && <ArrowRight size={17} />}
          </button>
        </form>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleWebFileSelected}
        style={{ display: 'none' }}
      />
    </div>
  );
};
