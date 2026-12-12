// ==============================================================================
// CAPTAIN SCREEN 03: CAPTAIN REGISTRATION (/captain/register)
// Full name, Phone number, Email, Date of Birth (18+), Password & Confirm,
// Profile photo picker, Terms agreement, draft auto-save & navigation to
// Vehicle Category Selection (/captain/vehicle-category).
// ==============================================================================
import React, { useState, useEffect, useRef } from 'react';
import { useRideMesh } from '../../../context/RideMeshContext';
import { AndroidStatusBar } from '../../common/AndroidStatusBar';
import { CaptainHeader, CaptainStepBar, CaptainAlertBanner } from '../../captain/CaptainUI';
import { authService } from '../../../services/authService';
import { userService } from '../../../services/userService';
import {
  loadCaptainDraft,
  saveCaptainDraft,
  CAPTAIN_VERIFICATION_STATES
} from '../../../services/captainService';
import {
  pickImageFromGallery,
  readImageFileAsDataUrl,
  compressImageDataUrl,
  uploadProfilePhoto
} from '../../../services/profilePhotoService';
import {
  User,
  Phone,
  Mail,
  Lock,
  Calendar,
  Eye,
  EyeOff,
  Camera,
  CheckSquare,
  Square,
  ArrowRight,
  Loader2
} from 'lucide-react';
import '../../../styles/captain.css';

function calculateAge(dobStr) {
  if (!dobStr) return 0;
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age -= 1;
  return age;
}

export const CaptainRegisterScreen = () => {
  const { goToScreen, setAuthSession, setIsLanguagePickerOpen, updateUserAvatar, user } = useRideMesh();
  const fileInputRef = useRef(null);
  const draft = loadCaptainDraft(user?.uid);

  const [fullName, setFullName] = useState(draft.fullName || '');
  const [phoneNumber, setPhoneNumber] = useState(draft.phoneNumber || '');
  const [email, setEmail] = useState(draft.email || '');
  const [dob, setDob] = useState(draft.dob || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(Boolean(draft.agreeTerms));
  const [photoPreview, setPhotoPreview] = useState(draft.profilePhoto || null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Auto-save form draft so user can resume incomplete registration anytime
  useEffect(() => {
    saveCaptainDraft(user?.uid, {
      fullName,
      phoneNumber,
      email,
      dob,
      agreeTerms,
      profilePhoto: photoPreview ? { dataUrl: photoPreview.dataUrl } : null
    });
  }, [fullName, phoneNumber, email, dob, agreeTerms, photoPreview, user?.uid]);

  const handleSelectPhoto = async () => {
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
      } catch (err) {
        setErrorMsg(err?.message || 'Unable to process selected profile photo.');
      }
    }
  };

  const handleWebFileChange = async (e) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const raw = await readImageFileAsDataUrl(file);
      const compressed = await compressImageDataUrl(raw, { maxDimension: 512, quality: 0.8 });
      setPhotoPreview(compressed);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not load image file.');
    }
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    const cleanName = fullName.trim();
    const cleanPhone = phoneNumber.replace(/\s+/g, '');
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      setErrorMsg('Please enter your full name as per your Driving Licence.');
      return;
    }
    if (!/^[+\d][\d-]{8,14}$/.test(cleanPhone)) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (dob && calculateAge(dob) < 18) {
      setErrorMsg('You must be at least 18 years old to register as a RideMesh Captain.');
      return;
    }
    if (!user?.uid) {
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
    }
    if (!agreeTerms) {
      setErrorMsg('Please accept the Captain Terms & Conditions and Privacy Policy.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      let registeredUser = user;
      if (!registeredUser?.uid) {
        const res = await authService.register(cleanEmail, password, cleanName, cleanPhone, 'driver');
        if (!res?.success || !res?.user) {
          setErrorMsg(res?.error || 'Could not register Captain account. Please try again.');
          return;
        }
        registeredUser = res.user;
      }

      let uploadedPhotoUrl = '';
      if (photoPreview?.blob) {
        const photoRes = await uploadProfilePhoto(registeredUser.uid, photoPreview.blob);
        if (photoRes?.success && photoRes?.photoURL) {
          uploadedPhotoUrl = photoRes.photoURL;
        }
      }

      const profilePayload = {
        uid: registeredUser.uid,
        email: cleanEmail,
        fullName: cleanName,
        phoneNumber: cleanPhone,
        dateOfBirth: dob || '',
        role: 'driver',
        activeMode: 'driver',
        photoURL: uploadedPhotoUrl,
        verified: false,
        captainVerificationStatus: CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE
      };

      await userService.createOrUpdateProfile(registeredUser.uid, profilePayload);
      setAuthSession(registeredUser, profilePayload, 'driver');
      if (uploadedPhotoUrl) updateUserAvatar(uploadedPhotoUrl);

      saveCaptainDraft(registeredUser.uid, {
        fullName: cleanName,
        phoneNumber: cleanPhone,
        email: cleanEmail,
        dob,
        verificationStatus: CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE
      });

      goToScreen(34); // Next: Vehicle Category Selection
    } catch (err) {
      setErrorMsg(err?.message || 'Registration error. Please verify your details.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rm-cap-page">
      <AndroidStatusBar />
      <CaptainHeader
        title="Captain Registration"
        subtitle="Create your driver partner profile"
        onBack={() => goToScreen(31)}
        onOpenLanguage={() => setIsLanguagePickerOpen(true)}
      />
      <CaptainStepBar currentStep={1} totalSteps={5} label="Personal Profile" />

      <div className="rm-cap-scroll px-3 pt-2">
        {errorMsg && <div className="mb-3"><CaptainAlertBanner type="error" message={errorMsg} onDismiss={() => setErrorMsg('')} /></div>}

        <div className="rm-cap-card p-3 mb-3">
          {/* Profile Photo Picker */}
          <div className="d-flex align-items-center gap-3 mb-3 pb-3 border-bottom" style={{ borderColor: 'var(--rm-border-subtle)' }}>
            <button
              type="button"
              onClick={handleSelectPhoto}
              className="position-relative border-0 p-0 rounded-circle flex-shrink-0"
              style={{
                width: 66,
                height: 66,
                backgroundColor: 'var(--rm-primary-light)',
                border: '2px solid var(--rm-primary)',
                overflow: 'hidden'
              }}
              aria-label="Choose Captain profile photo"
            >
              {photoPreview?.dataUrl ? (
                <img src={photoPreview.dataUrl} alt="Captain preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <div className="w-100 h-100 d-flex align-items-center justify-content-center" style={{ color: 'var(--rm-primary)' }}>
                  <Camera size={24} />
                </div>
              )}
            </button>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.88rem', fontWeight: 800 }}>Captain Profile Photo</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--rm-text-muted)' }}>
                Clear face photo helps passengers verify you at pickup.
              </div>
              <button
                type="button"
                onClick={handleSelectPhoto}
                className="btn btn-sm p-0 border-0 bg-transparent fw-bold mt-1"
                style={{ color: 'var(--rm-primary)', fontSize: '0.76rem' }}
              >
                {photoPreview?.dataUrl ? 'Change Photo from Gallery' : '+ Choose from Gallery'}
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="d-flex flex-column gap-3">
            <div>
              <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>Full Name *</label>
              <div className="position-relative d-flex align-items-center">
                <User size={16} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                <input
                  type="text"
                  className="form-control rm-cap-input ps-5"
                  placeholder="Full legal name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                />
              </div>
            </div>

            <div>
              <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>Mobile Number *</label>
              <div className="position-relative d-flex align-items-center">
                <Phone size={16} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                <input
                  type="tel"
                  className="form-control rm-cap-input ps-5"
                  placeholder="+91 98765 43210"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  autoComplete="tel"
                />
              </div>
            </div>

            <div>
              <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>Email Address *</label>
              <div className="position-relative d-flex align-items-center">
                <Mail size={16} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                <input
                  type="email"
                  className="form-control rm-cap-input ps-5"
                  placeholder="captain@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
              </div>
            </div>

            <div>
              <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>Date of Birth (18+ required)</label>
              <div className="position-relative d-flex align-items-center">
                <Calendar size={16} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                <input
                  type="date"
                  className="form-control rm-cap-input ps-5"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                />
              </div>
            </div>

            {!user?.uid && (
              <>
                <div>
                  <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>Password *</label>
                  <div className="position-relative d-flex align-items-center">
                    <Lock size={16} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      className="form-control rm-cap-input ps-5 pe-5"
                      placeholder="Minimum 6 characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="btn btn-sm position-absolute end-0 me-2 border-0 bg-transparent"
                      style={{ color: 'var(--rm-text-muted)' }}
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem' }}>Confirm Password *</label>
                  <div className="position-relative d-flex align-items-center">
                    <Lock size={16} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      className="form-control rm-cap-input ps-5"
                      placeholder="Re-enter password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                    />
                  </div>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => setAgreeTerms(!agreeTerms)}
              className="btn btn-sm p-0 border-0 bg-transparent d-flex align-items-start gap-2 text-start"
              style={{ color: 'var(--rm-text-secondary)', fontSize: '0.78rem' }}
            >
              <span className="mt-1 flex-shrink-0">
                {agreeTerms ? <CheckSquare size={18} style={{ color: 'var(--rm-primary)' }} /> : <Square size={18} />}
              </span>
              <span>
                I agree to RideMesh Captain Terms &amp; Privacy Policy and confirm my licence and vehicle details are accurate.
              </span>
            </button>

            <button type="submit" disabled={loading} className="rm-cap-btn-primary mt-1">
              {loading && <Loader2 size={17} />}
              <span>{loading ? 'Creating Captain Profile...' : 'Continue to Vehicle Selection'}</span>
              {!loading && <ArrowRight size={17} />}
            </button>
          </form>
        </div>

        <div className="text-center pb-3">
          <span style={{ fontSize: '0.82rem', color: 'var(--rm-text-muted)' }}>Already registered as a Captain? </span>
          <button
            type="button"
            onClick={() => goToScreen(32)}
            className="btn btn-link p-0 fw-bold text-decoration-none"
            style={{ color: 'var(--rm-primary)', fontSize: '0.82rem' }}
          >
            Login
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleWebFileChange}
        style={{ display: 'none' }}
      />
    </div>
  );
};
