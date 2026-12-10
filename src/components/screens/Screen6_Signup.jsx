// ==============================================================================
// SCREEN 4: SIGN UP SCREEN (/signup)
// Full name, Email, Phone number, Password, Confirm Password, Terms agreement,
// Bootstrap 5 validation + Firebase registration.
// ==============================================================================
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { RideMeshLogo } from '../common/RideMeshLogo';
import { BackButton, PrimaryButton, ToastBanner } from '../common/RideMeshUI';
import { User, Mail, Phone, Lock, Eye, EyeOff, CheckSquare, Square } from 'lucide-react';
import { authService } from '../../services/authService';

export const Screen6_Signup = () => {
  const { t } = useTranslation();
  const { goToScreen, setAuthSession } = useRideMesh();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleCreateAccount = async (e) => {
    if (e) e.preventDefault();

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phoneNumber.replace(/\s+/g, '');

    if (cleanName.length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!/^[+\d][\d\s-]{8,14}$/.test(cleanPhone)) {
      setErrorMsg('Please enter a valid mobile number.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    if (!agreeTerms) {
      setErrorMsg('Please agree to the Terms & Conditions and Privacy Policy.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      const res = await authService.register(
        cleanEmail,
        password,
        cleanName,
        cleanPhone,
        'passenger'
      );

      if (res.success && res.user) {
        setAuthSession(
          res.user,
          {
            fullName: cleanName,
            email: cleanEmail,
            phoneNumber: cleanPhone,
            role: 'passenger'
          },
          'passenger'
        );
        goToScreen(7); // Verification & Role Selection
      } else {
        setErrorMsg(res.error || 'Failed to create account. Please try again.');
      }
    } catch {
      setErrorMsg('Unable to register right now. Please check your internet connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="d-flex flex-column w-100 h-100 overflow-y-auto rm-page-enter"
      style={{ backgroundColor: 'var(--rm-bg)', color: 'var(--rm-text-primary)' }}
    >
      <AndroidStatusBar />

      <div className="container-fluid px-4 pt-2 pb-4 flex-grow-1 d-flex flex-column justify-content-between">
        <div>
          {/* Top Navigation Bar */}
          <div className="d-flex align-items-center justify-content-between mb-3">
            <BackButton onClick={() => goToScreen(5)} label="Back to Login" />
            <RideMeshLogo variant="emblem" size="sm" />
          </div>

          <h1
            className="mb-1"
            style={{
              fontFamily: 'var(--rm-font-display)',
              fontSize: '1.65rem',
              fontWeight: 800,
              letterSpacing: '-0.02em'
            }}
          >
            {t('auth.createAccount')}
          </h1>
          <p className="mb-3" style={{ fontSize: '0.86rem', color: 'var(--rm-text-muted)' }}>
            {t('auth.signupSubtitle')}
          </p>

          {errorMsg && <div className="mb-3"><ToastBanner message={errorMsg} type="error" onClose={() => setErrorMsg('')} /></div>}

          <div className="rm-card p-3">
            <form onSubmit={handleCreateAccount} className="d-flex flex-column gap-3">
              {/* Full Name */}
              <div>
                <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem', color: 'var(--rm-text-secondary)' }}>
                  {t('auth.fullName')}
                </label>
                <div className="position-relative d-flex align-items-center">
                  <User size={17} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                  <input
                    type="text"
                    className="form-control rm-input-control ps-5"
                    placeholder="Your full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    autoComplete="name"
                  />
                </div>
              </div>

              {/* Email */}
              <div>
                <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem', color: 'var(--rm-text-secondary)' }}>
                  {t('auth.email')}
                </label>
                <div className="position-relative d-flex align-items-center">
                  <Mail size={17} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                  <input
                    type="email"
                    className="form-control rm-input-control ps-5"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                  />
                </div>
              </div>

              {/* Phone */}
              <div>
                <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem', color: 'var(--rm-text-secondary)' }}>
                  {t('auth.phone')}
                </label>
                <div className="position-relative d-flex align-items-center">
                  <Phone size={17} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                  <input
                    type="tel"
                    className="form-control rm-input-control ps-5"
                    placeholder="+91 98765 43210"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    autoComplete="tel"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem', color: 'var(--rm-text-secondary)' }}>
                  {t('auth.password')}
                </label>
                <div className="position-relative d-flex align-items-center">
                  <Lock size={17} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="form-control rm-input-control ps-5 pe-5"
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
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem', color: 'var(--rm-text-secondary)' }}>
                  {t('auth.confirmPassword')}
                </label>
                <div className="position-relative d-flex align-items-center">
                  <Lock size={17} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    className="form-control rm-input-control ps-5 pe-5"
                    placeholder="Re-enter password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="btn btn-sm position-absolute end-0 me-2 border-0 bg-transparent"
                    style={{ color: 'var(--rm-text-muted)' }}
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* Terms Agreement */}
              <button
                type="button"
                onClick={() => setAgreeTerms(!agreeTerms)}
                className="btn btn-sm p-0 border-0 bg-transparent d-flex align-items-start gap-2 text-start"
                style={{ color: 'var(--rm-text-secondary)', fontSize: '0.80rem' }}
              >
                <span className="mt-1 flex-shrink-0">
                  {agreeTerms ? <CheckSquare size={18} style={{ color: 'var(--rm-primary)' }} /> : <Square size={18} />}
                </span>
                <span>
                  I agree to RideMesh&apos;s <strong style={{ color: 'var(--rm-text-primary)' }}>Terms of Service</strong> and{' '}
                  <strong style={{ color: 'var(--rm-text-primary)' }}>Privacy Policy</strong>.
                </span>
              </button>

              <PrimaryButton type="submit" loading={loading}>
                {loading ? t('booking.loading') : t('auth.createAccount')}
              </PrimaryButton>
            </form>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center pt-3">
          <span style={{ fontSize: '0.86rem', color: 'var(--rm-text-muted)' }}>
            Already have an account?{' '}
          </span>
          <button
            type="button"
            onClick={() => goToScreen(5)}
            className="btn btn-link p-0 fw-bold text-decoration-none"
            style={{ color: 'var(--rm-primary)', fontSize: '0.86rem' }}
          >
            {t('auth.loginBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};
