// ==============================================================================
// EDIT PERSONAL INFORMATION VIEW (PASSENGER & CAPTAIN)
// - Preserves verified role, vehicle RC, driving licence & KYC documents untouched
// - Reuses profilePhotoService for gallery selection, compression, preview & upload
// - Persists updates via userService & Firebase Auth verification without losing existing data on failure
// ==============================================================================
import React, { useState, useRef } from 'react';
import {
  ArrowLeft,
  Camera,
  Image as ImageIcon,
  Trash2,
  User,
  Phone,
  Mail,
  Calendar,
  MapPin,
  ShieldCheck,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Users
} from 'lucide-react';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import {
  getFirebaseStorageStatus,
  pickImageFromGallery,
  readImageFileAsDataUrl,
  compressImageDataUrl,
  uploadProfilePhoto,
  removeProfilePhoto
} from '../../services/profilePhotoService';
import { userService } from '../../services/userService';

export const EditPersonalInfoView = ({
  user,
  isDriver = false,
  defaultAvatar = '',
  onSaveSuccess,
  onUpdateAvatar,
  onCancel
}) => {
  const fileInputRef = useRef(null);
  const storageStatus = getFirebaseStorageStatus();

  const [fullName, setFullName] = useState(user?.fullName || user?.name || '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber || user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [dateOfBirth, setDateOfBirth] = useState(user?.dateOfBirth || '');
  const [gender, setGender] = useState(user?.gender || '');
  const [address, setAddress] = useState(user?.address || '');

  const [photoPreview, setPhotoPreview] = useState(null); // { dataUrl, blob, sizeKb }
  const [pendingPhotoRemoval, setPendingPhotoRemoval] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const displayedAvatar = pendingPhotoRemoval
    ? defaultAvatar
    : (photoPreview?.dataUrl || user?.avatar || defaultAvatar);

  const handleChooseFromGallery = async () => {
    setErrorMsg('');
    const result = await pickImageFromGallery(fileInputRef);
    if (result?.deferredToFileInput || result?.cancelled) return;
    if (result?.error) {
      setErrorMsg(result.error);
      return;
    }
    if (result?.dataUrl) {
      try {
        const compressed = await compressImageDataUrl(result.dataUrl, { maxDimension: 512, quality: 0.8 });
        setPhotoPreview(compressed);
        setPendingPhotoRemoval(false);
      } catch (err) {
        setErrorMsg(err?.message || 'Could not process selected photo.');
      }
    }
  };

  const handleWebFileSelected = async (e) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const raw = await readImageFileAsDataUrl(file);
      const compressed = await compressImageDataUrl(raw, { maxDimension: 512, quality: 0.8 });
      setPhotoPreview(compressed);
      setPendingPhotoRemoval(false);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not read selected photo.');
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  const handleMarkPhotoRemoved = () => {
    setErrorMsg('');
    setPhotoPreview(null);
    setPendingPhotoRemoval(true);
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (saving) return;

    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const targetRole = isDriver ? 'driver' : 'passenger';

      // 1. Update personal fields first (validates & requests email verification if email changed)
      const infoResult = await userService.updatePersonalInfo(
        user?.uid,
        targetRole,
        {
          fullName,
          phoneNumber,
          email,
          dateOfBirth,
          gender,
          address
        },
        user
      );

      // 2. Handle photo upload or removal if requested
      let photoNote = '';
      if (photoPreview?.blob) {
        const photoRes = await uploadProfilePhoto(user?.uid, photoPreview.blob);
        if (!photoRes?.success) {
          throw new Error(photoRes?.error || 'Personal details saved, but profile photo upload failed.');
        }
        onUpdateAvatar?.(photoRes.photoURL);
        photoNote = ' Photo updated.';
      } else if (pendingPhotoRemoval) {
        const remRes = await removeProfilePhoto(user?.uid);
        if (!remRes?.success) {
          throw new Error(remRes?.error || 'Failed to remove existing profile photo.');
        }
        onUpdateAvatar?.('');
        photoNote = ' Photo removed.';
      }

      onSaveSuccess?.(infoResult.profilePatch);

      const finalMsg = infoResult.emailNotice
        ? `${infoResult.emailNotice}`
        : `Personal information saved.${photoNote}`;
      setSuccessMsg(finalMsg);
      setTimeout(() => {
        onCancel?.();
      }, 950);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not update personal information. Existing details were preserved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="rm-page-enter"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9995,
        background: 'var(--rm-bg, #F3FAF4)',
        color: 'var(--rm-text-primary, #051F20)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      <AndroidStatusBar />

      {/* Top Header */}
      <header
        style={{
          background: 'var(--rm-surface, #FFFFFF)',
          borderBottom: '1px solid var(--rm-border, #C8E2CF)',
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexShrink: 0
        }}
      >
        <div className="d-flex align-items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="btn btn-sm d-flex align-items-center justify-content-center rounded-3 border"
            style={{
              width: 38,
              height: 38,
              backgroundColor: 'var(--rm-surface-tint, #EDF8EF)',
              borderColor: 'var(--rm-border, #C8E2CF)',
              color: 'var(--rm-text-primary, #051F20)',
              flexShrink: 0
            }}
            aria-label="Cancel and go back"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <h1
              className="text-truncate mb-0"
              style={{ fontFamily: 'var(--rm-font-display)', fontSize: '1.05rem', fontWeight: 800 }}
            >
              Edit Personal Information
            </h1>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--rm-text-muted)' }}>
              {isDriver ? 'Captain Partner Profile' : 'Passenger Account'}
            </div>
          </div>
        </div>

        <span
          className="rounded-pill px-2 py-1"
          style={{
            fontSize: '0.68rem',
            fontWeight: 800,
            background: 'var(--rm-primary-light, #DAF1DE)',
            color: 'var(--rm-primary, #235347)',
            border: '1px solid var(--rm-border, #C8E2CF)',
            flexShrink: 0
          }}
        >
          {isDriver ? 'Captain' : 'Passenger'}
        </span>
      </header>

      {/* Form Body */}
      <form
        onSubmit={handleSave}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px 16px calc(28px + env(safe-area-inset-bottom, 0px)) 16px',
          maxWidth: 520,
          width: '100%',
          margin: '0 auto'
        }}
      >
        {errorMsg && (
          <div
            className="d-flex align-items-start gap-2 rounded-3 p-3 mb-3"
            style={{
              background: 'var(--rm-danger-bg, #FDECEC)',
              border: '1px solid var(--rm-danger-border, #F5B7B5)',
              color: 'var(--rm-danger, #C83E3B)',
              fontSize: '0.80rem',
              fontWeight: 700
            }}
          >
            <AlertCircle size={17} className="flex-shrink-0 mt-1" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div
            className="d-flex align-items-start gap-2 rounded-3 p-3 mb-3"
            style={{
              background: 'var(--rm-success-bg, #DAF1DE)',
              border: '1px solid var(--rm-primary-border, #8EB69B)',
              color: 'var(--rm-success, #1B7A4E)',
              fontSize: '0.80rem',
              fontWeight: 700
            }}
          >
            <CheckCircle2 size={17} className="flex-shrink-0 mt-1" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Photo Editor Card */}
        <div
          className="rm-card mb-3 d-flex align-items-center gap-3"
          style={{
            background: 'var(--rm-surface-card, #FFFFFF)',
            borderColor: 'var(--rm-border, #C8E2CF)'
          }}
        >
          <div style={{ position: 'relative', width: 76, height: 76, flexShrink: 0 }}>
            <img
              src={displayedAvatar}
              alt="Profile Preview"
              style={{
                width: '100%',
                height: '100%',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2.5px solid var(--rm-primary, #235347)',
                display: 'block'
              }}
            />
            <button
              type="button"
              onClick={handleChooseFromGallery}
              disabled={saving}
              style={{
                position: 'absolute',
                bottom: 0,
                right: 0,
                width: 28,
                height: 28,
                borderRadius: '50%',
                border: '2px solid var(--rm-surface-card, #FFFFFF)',
                background: 'var(--rm-primary, #235347)',
                color: '#DAF1DE',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
              aria-label="Change Photo"
            >
              <Camera size={13} />
            </button>
          </div>

          <div className="d-flex flex-column gap-2 flex-grow-1 min-w-0">
            <div style={{ fontSize: '0.86rem', fontWeight: 800 }}>Profile Photo</div>
            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleChooseFromGallery}
                disabled={saving}
                className="btn btn-sm d-inline-flex align-items-center gap-1 rounded-3"
                style={{
                  background: 'var(--rm-primary, #235347)',
                  color: '#DAF1DE',
                  fontWeight: 700,
                  fontSize: '0.74rem'
                }}
              >
                <ImageIcon size={14} />
                <span>Choose from Gallery</span>
              </button>

              {(user?.avatar || photoPreview) && !pendingPhotoRemoval && (
                <button
                  type="button"
                  onClick={handleMarkPhotoRemoved}
                  disabled={saving}
                  className="btn btn-sm d-inline-flex align-items-center gap-1 rounded-3"
                  style={{
                    background: 'var(--rm-danger-bg, #FDECEC)',
                    color: 'var(--rm-danger, #C83E3B)',
                    border: '1px solid var(--rm-danger-border, #F5B7B5)',
                    fontWeight: 700,
                    fontSize: '0.74rem'
                  }}
                >
                  <Trash2 size={14} />
                  <span>Remove Photo</span>
                </button>
              )}
            </div>
            {!storageStatus.configured && (
              <div style={{ fontSize: '0.68rem', color: 'var(--rm-text-muted)' }}>
                {storageStatus.message}
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleWebFileSelected}
            style={{ display: 'none' }}
          />
        </div>

        {/* Editable Personal Fields Card */}
        <div
          className="rm-card mb-3"
          style={{
            background: 'var(--rm-surface-card, #FFFFFF)',
            borderColor: 'var(--rm-border, #C8E2CF)'
          }}
        >
          <div className="rm-input-group">
            <label className="rm-label" htmlFor="rm-edit-fullname">Full Name</label>
            <div className="rm-input-wrapper">
              <User size={17} className="rm-input-icon" />
              <input
                id="rm-edit-fullname"
                type="text"
                className="rm-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                required
              />
            </div>
          </div>

          <div className="rm-input-group">
            <label className="rm-label" htmlFor="rm-edit-phone">Phone Number</label>
            <div className="rm-input-wrapper">
              <Phone size={17} className="rm-input-icon" />
              <input
                id="rm-edit-phone"
                type="tel"
                className="rm-input"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+91 98765 43210"
                required
              />
            </div>
            <span style={{ fontSize: '0.68rem', color: 'var(--rm-text-muted)' }}>
              Changing your phone number sets verification status to pending until SMS OTP verification.
            </span>
          </div>

          <div className="rm-input-group">
            <label className="rm-label" htmlFor="rm-edit-email">Email Address</label>
            <div className="rm-input-wrapper">
              <Mail size={17} className="rm-input-icon" />
              <input
                id="rm-edit-email"
                type="email"
                className="rm-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </div>
            {user?.pendingEmailVerification ? (
              <span style={{ fontSize: '0.68rem', color: 'var(--rm-primary)', fontWeight: 700 }}>
                Pending email verification: {user.pendingEmailVerification}
              </span>
            ) : (
              <span style={{ fontSize: '0.68rem', color: 'var(--rm-text-muted)' }}>
                Email changes require Firebase inbox verification before updating sign-in credentials.
              </span>
            )}
          </div>

          <div className="rm-input-group">
            <label className="rm-label" htmlFor="rm-edit-dob">Date of Birth</label>
            <div className="rm-input-wrapper">
              <Calendar size={17} className="rm-input-icon" />
              <input
                id="rm-edit-dob"
                type="date"
                className="rm-input"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
              />
            </div>
          </div>

          {!isDriver && (
            <div className="rm-input-group">
              <label className="rm-label" htmlFor="rm-edit-gender">Gender</label>
              <div className="rm-input-wrapper">
                <Users size={17} className="rm-input-icon" />
                <select
                  id="rm-edit-gender"
                  className="rm-input"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                >
                  <option value="">Prefer not to say</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Non-binary">Non-binary</option>
                </select>
              </div>
            </div>
          )}

          <div className="rm-input-group mb-0">
            <label className="rm-label" htmlFor="rm-edit-address">Address</label>
            <div className="rm-input-wrapper">
              <MapPin size={17} className="rm-input-icon" />
              <input
                id="rm-edit-address"
                type="text"
                className="rm-input"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="City, Sector or Home Area"
              />
            </div>
          </div>
        </div>

        {/* Captain Document Separation Notice */}
        {isDriver && (
          <div
            className="d-flex align-items-start gap-2 rounded-3 p-3 mb-3"
            style={{
              background: 'var(--rm-surface-tint, #EDF8EF)',
              border: '1px solid var(--rm-border, #C8E2CF)',
              color: 'var(--rm-text-secondary, #235347)',
              fontSize: '0.75rem',
              fontWeight: 600
            }}
          >
            <ShieldCheck size={17} className="flex-shrink-0 mt-1" />
            <span>
              Vehicle registration, Driving Licence, and KYC verification documents remain locked and separate from personal details. Use Verification Settings to update verified documents.
            </span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="d-flex gap-2 mt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="rm-btn rm-btn-outline-primary flex-fill"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={saving}
            className="rm-btn rm-btn-primary flex-fill"
          >
            {saving ? (
              <>
                <Loader2 size={16} className="spinner-border spinner-border-sm border-0" />
                <span>Saving...</span>
              </>
            ) : (
              <span>Save Changes</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
