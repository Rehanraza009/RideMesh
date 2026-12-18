// ==============================================================================
// SCREEN 3: LOGIN & FORGOT PASSWORD (/login & /forgot-password)
// Connected to Firebase authService, Bootstrap 5 responsive form controls,
// password visibility toggle, forgot password flow & strict role routing.
// ==============================================================================
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { RideMeshLogo } from '../common/RideMeshLogo';
import { PrimaryButton, SecondaryButton, ToastBanner, BackButton } from '../common/RideMeshUI';
import { Mail, Lock, Eye, EyeOff, CheckSquare, Square, ArrowRight, Globe } from 'lucide-react';
import { authService, isDemoModeAvailable } from '../../services/authService';
import { getCaptainAccountState } from '../../services/captainService';

export const Screen5_Login = ({ initialView = 'login' }) => {
  const { t } = useTranslation();
  const { goToScreen, role, setAuthSession, setIsGooglePickerOpen, loginWithDemo, setIsLanguagePickerOpen } = useRideMesh();

  const [viewMode, setViewMode] = useState(initialView); // 'login' | 'forgot'
  const [identifier, setIdentifier] = useState(() => {
    return localStorage.getItem('ridemesh_remembered_email') || '';
  });
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    setViewMode(initialView);
    setErrorMsg('');
    setSuccessMsg('');
  }, [initialView]);

  const handleDemoQuickLogin = async (type) => {
    setLoading(true);
    setErrorMsg('');
    try {
      await loginWithDemo(type);
    } catch {
      setErrorMsg('Failed to sign in with test demo account.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e) => {
    if (e) e.preventDefault();

    const cleanId = identifier.trim();
    if (!cleanId) {
      setErrorMsg('Please enter your registered email address.');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      if (rememberMe) {
        localStorage.setItem('ridemesh_remembered_email', cleanId);
      } else {
        localStorage.removeItem('ridemesh_remembered_email');
      }

      const res = await authService.login(cleanId, password);
      if (res.success) {
        const userRole = res.profile?.role || localStorage.getItem('ridemesh_role') || role;
        const normalizedRole = userRole === 'driver' ? 'driver' : userRole === 'passenger' ? 'passenger' : null;
        if (res.user) {
          setAuthSession(res.user, res.profile, normalizedRole || 'passenger');
        }
        if (normalizedRole === 'driver') {
          const capState = await getCaptainAccountState(res.user?.uid);
          goToScreen(capState?.nextStepScreen || 34);
        } else if (normalizedRole === 'passenger') {
          goToScreen(8);
        } else {
          goToScreen(7);
        }
      } else {
        setErrorMsg(res.error || 'Invalid credentials. Please verify and try again.');
      }
    } catch {
      setErrorMsg('Unable to sign in right now. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPasswordSubmit = async (e) => {
    if (e) e.preventDefault();
    const cleanEmail = identifier.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address to receive the reset link.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await authService.forgotPassword(cleanEmail);
      if (res.success) {
        setSuccessMsg(res.message || 'Password reset link sent to your email.');
      } else {
        setErrorMsg(res.error || 'Could not send reset link.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (viewMode === 'forgot') {
    return (
      <div
        className="d-flex flex-column justify-content-between w-100 h-100 overflow-y-auto rm-page-enter"
        style={{ backgroundColor: 'var(--rm-bg)', color: 'var(--rm-text-primary)' }}
      >
        <div>
          <AndroidStatusBar />
          <div className="px-4 pt-2 pb-3 d-flex align-items-center justify-content-between">
            <BackButton
              onClick={() => {
                setViewMode('login');
                goToScreen(5);
              }}
              label="Back to Login"
            />
            <RideMeshLogo variant="emblem" size="sm" />
          </div>

          <div className="px-4 pt-2">
            <h2
              className="mb-1"
              style={{ fontFamily: 'var(--rm-font-display)', fontWeight: 800, fontSize: '1.65rem' }}
            >
              Forgot Password
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--rm-text-muted)' }} className="mb-4">
              Enter your registered email address and we will send you instructions to reset your password.
            </p>

            {errorMsg && <div className="mb-3"><ToastBanner message={errorMsg} type="error" onClose={() => setErrorMsg('')} /></div>}
            {successMsg && <div className="mb-3"><ToastBanner message={successMsg} type="success" /></div>}

            <form onSubmit={handleForgotPasswordSubmit} className="d-flex flex-column gap-3">
              <div>
                <label className="form-label fw-semibold" style={{ fontSize: '0.82rem', color: 'var(--rm-text-secondary)' }}>
                  Registered Email
                </label>
                <div className="input-group">
                  <span
                    className="input-group-text"
                    style={{
                      backgroundColor: 'var(--rm-surface)',
                      borderColor: 'var(--rm-border)',
                      color: 'var(--rm-text-muted)',
                      borderTopLeftRadius: 'var(--rm-radius-md)',
                      borderBottomLeftRadius: 'var(--rm-radius-md)'
                    }}
                  >
                    <Mail size={17} />
                  </span>
                  <input
                    type="email"
                    className="form-control rm-input-control"
                    placeholder="name@example.com"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    autoComplete="email"
                  />
                </div>
              </div>

              <PrimaryButton type="submit" loading={loading} icon={<ArrowRight size={17} />}>
                {loading ? 'Sending Link...' : 'Send Reset Link'}
              </PrimaryButton>
            </form>
          </div>
        </div>

        <div className="p-4 text-center">
          <button
            type="button"
            className="btn btn-link fw-bold text-decoration-none"
            style={{ color: 'var(--rm-primary)' }}
            onClick={() => {
              setViewMode('login');
              goToScreen(5);
            }}
          >
            Back to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="d-flex flex-column w-100 h-100 overflow-y-auto rm-page-enter"
      style={{ backgroundColor: 'var(--rm-bg)', color: 'var(--rm-text-primary)' }}
    >
      <AndroidStatusBar />

      <div className="container-fluid px-4 pt-2 pb-4 flex-grow-1 d-flex flex-column justify-content-between">
        <div>
          <div className="d-flex justify-content-end mb-1">
            <button
              type="button"
              onClick={() => setIsLanguagePickerOpen(true)}
              className="btn btn-sm d-inline-flex align-items-center gap-1 fw-bold rounded-pill"
              style={{
                backgroundColor: 'var(--rm-surface-tint)',
                borderColor: 'var(--rm-border)',
                color: 'var(--rm-text-primary)',
                fontSize: '0.74rem'
              }}
            >
              <Globe size={13} />
              <span>{t('home.language')}</span>
            </button>
          </div>
          {/* Official Brand Logo */}
          <div className="d-flex justify-content-center mt-1 mb-3">
            <RideMeshLogo variant="full" size="md" showTagline={false} />
          </div>

          {/* Heading */}
          <div className="text-center mb-3">
            <h1
              className="mb-1"
              style={{
                fontFamily: 'var(--rm-font-display)',
                fontSize: '1.7rem',
                fontWeight: 800,
                letterSpacing: '-0.02em'
              }}
            >
              {t('auth.welcomeBack')}
            </h1>
            <p className="m-0" style={{ fontSize: '0.88rem', color: 'var(--rm-text-muted)' }}>
              {t('auth.loginSubtitle')}
            </p>
          </div>

          {errorMsg && <div className="mb-3"><ToastBanner message={errorMsg} type="error" onClose={() => setErrorMsg('')} /></div>}
          {successMsg && <div className="mb-3"><ToastBanner message={successMsg} type="success" /></div>}

          {/* Login Form Card */}
          <div className="rm-card p-3 mb-3">
            <form onSubmit={handleLogin} className="d-flex flex-column gap-3">
              <div>
                <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.8rem', color: 'var(--rm-text-secondary)' }}>
                  {t('auth.emailOrPhone')}
                </label>
                <div className="position-relative d-flex align-items-center">
                  <Mail
                    size={17}
                    className="position-absolute ms-3"
                    style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }}
                  />
                  <input
                    type="text"
                    className="form-control rm-input-control ps-5"
                    placeholder="you@example.com"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    autoComplete="username"
                  />
                </div>
              </div>

              <div>
                <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.8rem', color: 'var(--rm-text-secondary)' }}>
                  {t('auth.password')}
                </label>
                <div className="position-relative d-flex align-items-center">
                  <Lock
                    size={17}
                    className="position-absolute ms-3"
                    style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }}
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="form-control rm-input-control ps-5 pe-5"
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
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

              <div className="d-flex align-items-center justify-content-between">
                <button
                  type="button"
                  onClick={() => setRememberMe(!rememberMe)}
                  className="btn btn-sm p-0 border-0 bg-transparent d-inline-flex align-items-center gap-2"
                  style={{ color: 'var(--rm-text-secondary)', fontSize: '0.82rem', fontWeight: 600 }}
                >
                  {rememberMe ? <CheckSquare size={17} style={{ color: 'var(--rm-primary)' }} /> : <Square size={17} />}
                  <span>Remember me</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setViewMode('forgot');
                    goToScreen(28);
                  }}
                  className="btn btn-sm p-0 border-0 bg-transparent fw-bold"
                  style={{ color: 'var(--rm-primary)', fontSize: '0.82rem' }}
                >
                  {t('auth.forgotPassword')}
                </button>
              </div>

              <PrimaryButton type="submit" loading={loading}>
                {loading ? t('booking.loading') : t('auth.loginBtn')}
              </PrimaryButton>
            </form>
          </div>

          {/* Supported Google Auth */}
          <div className="d-flex align-items-center gap-2 my-3">
            <div className="flex-grow-1" style={{ height: 1, backgroundColor: 'var(--rm-border)' }} />
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--rm-text-muted)' }}>OR</span>
            <div className="flex-grow-1" style={{ height: 1, backgroundColor: 'var(--rm-border)' }} />
          </div>

          <SecondaryButton onClick={() => setIsGooglePickerOpen(true)} disabled={loading}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
            <span>Continue with Google</span>
          </SecondaryButton>

          {/* Compact Demo Quick-Access strictly in Dev Offline Mode */}
          {import.meta.env.DEV && isDemoModeAvailable && (
            <div
              className="mt-3 p-2 rounded-3 border"
              style={{ backgroundColor: 'var(--rm-surface-tint)', borderColor: 'var(--rm-border)' }}
            >
              <div className="d-flex justify-content-between align-items-center mb-2 px-1">
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--rm-text-secondary)', letterSpacing: '0.04em' }}>
                  QUICK DEMO ACCOUNTS
                </span>
                <span style={{ fontSize: '0.68rem', color: 'var(--rm-text-muted)' }}>Testing only</span>
              </div>
              <div className="row g-2">
                <div className="col-6">
                  <button
                    type="button"
                    onClick={() => handleDemoQuickLogin('passenger')}
                    className="btn btn-sm w-100 text-start py-2 px-2 rounded-3 border"
                    style={{ backgroundColor: 'var(--rm-surface)', borderColor: 'var(--rm-border)', color: 'var(--rm-text-primary)' }}
                  >
                    <div style={{ fontSize: '0.76rem', fontWeight: 700 }}>Passenger Demo</div>
                    <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)' }} className="text-truncate">passenger@ridemesh.demo</div>
                  </button>
                </div>
                <div className="col-6">
                  <button
                    type="button"
                    onClick={() => handleDemoQuickLogin('driver')}
                    className="btn btn-sm w-100 text-start py-2 px-2 rounded-3 border"
                    style={{ backgroundColor: 'var(--rm-surface)', borderColor: 'var(--rm-border)', color: 'var(--rm-text-primary)' }}
                  >
                    <div style={{ fontSize: '0.76rem', fontWeight: 700 }}>Captain Demo</div>
                    <div style={{ fontSize: '0.66rem', color: 'var(--rm-text-muted)' }} className="text-truncate">driver@ridemesh.demo</div>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Create Account Footer */}
        <div className="text-center pt-3">
          <span style={{ fontSize: '0.86rem', color: 'var(--rm-text-muted)' }}>
            New to RideMesh?{' '}
          </span>
          <button
            type="button"
            onClick={() => goToScreen(6)}
            className="btn btn-link p-0 fw-bold text-decoration-none"
            style={{ color: 'var(--rm-primary)', fontSize: '0.86rem' }}
          >
            {t('auth.createAccount')}
          </button>
          <div className="mt-2">
            <button
              type="button"
              onClick={() => goToScreen(31)}
              className="btn btn-link p-0 fw-bold text-decoration-none"
              style={{ color: 'var(--rm-text-secondary)', fontSize: '0.78rem' }}
            >
              Drive with RideMesh? Captain Portal &amp; Registration →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
