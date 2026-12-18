// ==============================================================================
// CAPTAIN SCREEN 02: CAPTAIN LOGIN (/captain/login)
// Connected to Firebase authService + Forgot Password + Captain account routing:
// - Incomplete registration -> continues at Vehicle/Document setup
// - Awaiting verification -> opens Verification Status (/captain/verification)
// - Approved Captain -> opens Captain Dashboard (/captain/home)
// ==============================================================================
import React, { useState } from 'react';
import { useRideMesh } from '../../../context/RideMeshContext';
import { AndroidStatusBar } from '../../common/AndroidStatusBar';
import { RideMeshLogo } from '../../common/RideMeshLogo';
import { CaptainHeader, CaptainAlertBanner } from '../../captain/CaptainUI';
import { authService, isDemoModeAvailable } from '../../../services/authService';
import { getCaptainAccountState } from '../../../services/captainService';
import { Mail, Lock, Eye, EyeOff, ArrowRight, Globe, Loader2 } from 'lucide-react';
import '../../../styles/captain.css';

export const CaptainLoginScreen = () => {
  const {
    goToScreen,
    setAuthSession,
    setIsLanguagePickerOpen,
    loginWithDemo
  } = useRideMesh();

  const [viewMode, setViewMode] = useState('login'); // 'login' | 'forgot'
  const [identifier, setIdentifier] = useState(() => localStorage.getItem('ridemesh_captain_email') || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const routeAfterCaptainLogin = async (uid) => {
    const accountState = await getCaptainAccountState(uid);
    goToScreen(accountState.nextStepScreen || 34);
  };

  const handleCaptainLogin = async (e) => {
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
      localStorage.setItem('ridemesh_captain_email', cleanId);
      const res = await authService.login(cleanId, password);
      if (!res?.success || !res?.user) {
        setErrorMsg(res?.error || 'Invalid Captain credentials. Please try again.');
        return;
      }

      const profile = { ...(res.profile || {}), role: 'driver' };
      setAuthSession(res.user, profile, 'driver');
      await routeAfterCaptainLogin(res.user.uid);
    } catch {
      setErrorMsg('Unable to sign in right now. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleCaptainForgotSubmit = async (e) => {
    if (e) e.preventDefault();
    const cleanEmail = identifier.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address for the reset link.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await authService.forgotPassword(cleanEmail);
      if (res?.success) {
        setSuccessMsg(res.message || 'Password reset link sent to your email.');
      } else {
        setErrorMsg(res?.error || 'Could not send reset email.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCaptainDemo = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      await loginWithDemo('driver');
    } catch {
      setErrorMsg('Failed to open Captain demo account.');
    } finally {
      setLoading(false);
    }
  };

  const handleNewCaptainOnboardingDemo = async () => {
    if (!import.meta.env.DEV || !isDemoModeAvailable) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const uid = 'cap_onboarding_test';
      const testUser = {
        uid,
        email: 'newcaptain@ridemesh.demo',
        displayName: 'New Captain',
        photoURL: ''
      };
      const testProfile = {
        uid,
        email: testUser.email,
        fullName: 'New Captain',
        phoneNumber: '+91 98111 00001',
        role: 'driver',
        activeMode: 'driver',
        verified: false
      };
      setAuthSession(testUser, testProfile, 'driver');
      await routeAfterCaptainLogin(uid);
    } catch {
      setErrorMsg('Unable to start Captain onboarding test.');
    } finally {
      setLoading(false);
    }
  };

  if (viewMode === 'forgot') {
    return (
      <div className="rm-cap-page justify-content-between">
        <div>
          <AndroidStatusBar />
          <CaptainHeader
            title="Reset Captain Password"
            onBack={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setViewMode('login');
            }}
            onOpenLanguage={() => setIsLanguagePickerOpen(true)}
          />

          <div className="p-4">
            <p style={{ fontSize: '0.88rem', color: 'var(--rm-text-muted)' }}>
              Enter your Captain account email and we will send password reset instructions.
            </p>

            {errorMsg && <div className="mb-3"><CaptainAlertBanner type="error" message={errorMsg} onDismiss={() => setErrorMsg('')} /></div>}
            {successMsg && <div className="mb-3"><CaptainAlertBanner type="success" message={successMsg} /></div>}

            <form onSubmit={handleCaptainForgotSubmit} className="d-flex flex-column gap-3">
              <div>
                <label className="form-label fw-semibold" style={{ fontSize: '0.80rem' }}>Registered Email</label>
                <div className="position-relative d-flex align-items-center">
                  <Mail size={17} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                  <input
                    type="email"
                    className="form-control rm-cap-input ps-5"
                    placeholder="captain@example.com"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    autoComplete="email"
                  />
                </div>
              </div>

              <button type="submit" disabled={loading} className="rm-cap-btn-primary">
                {loading ? <Loader2 size={18} /> : <ArrowRight size={18} />}
                <span>{loading ? 'Sending Reset Link...' : 'Send Reset Link'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rm-cap-page">
      <AndroidStatusBar />

      <div className="rm-cap-scroll px-4 pt-2 pb-4 d-flex flex-column justify-content-between">
        <div>
          <div className="d-flex align-items-center justify-content-between mb-2">
            <button
              type="button"
              onClick={() => goToScreen(31)}
              className="btn btn-sm fw-bold rounded-pill"
              style={{
                backgroundColor: 'var(--rm-surface)',
                border: '1px solid var(--rm-border)',
                color: 'var(--rm-text-primary)',
                fontSize: '0.75rem'
              }}
            >
              ← Captain Welcome
            </button>

            <button
              type="button"
              onClick={() => setIsLanguagePickerOpen(true)}
              className="btn btn-sm d-inline-flex align-items-center gap-1 fw-bold rounded-pill"
              style={{
                backgroundColor: 'var(--rm-surface)',
                border: '1px solid var(--rm-border)',
                color: 'var(--rm-text-primary)',
                fontSize: '0.75rem'
              }}
            >
              <Globe size={13} />
              <span>Language</span>
            </button>
          </div>

          <div className="d-flex justify-content-center my-3">
            <RideMeshLogo variant="full" size="md" showTagline={false} />
          </div>

          <div className="text-center mb-3">
            <h1
              className="mb-1"
              style={{
                fontFamily: 'var(--rm-font-display)',
                fontSize: '1.6rem',
                fontWeight: 800,
                letterSpacing: '-0.02em'
              }}
            >
              Welcome Back, Captain
            </h1>
            <p className="m-0" style={{ fontSize: '0.86rem', color: 'var(--rm-text-muted)' }}>
              Sign in to manage listings, passenger requests, and active trips
            </p>
          </div>

          {errorMsg && <div className="mb-3"><CaptainAlertBanner type="error" message={errorMsg} onDismiss={() => setErrorMsg('')} /></div>}

          <div className="rm-cap-card p-3 mb-3">
            <form onSubmit={handleCaptainLogin} className="d-flex flex-column gap-3">
              <div>
                <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem', color: 'var(--rm-text-secondary)' }}>
                  Email or Phone
                </label>
                <div className="position-relative d-flex align-items-center">
                  <Mail size={17} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                  <input
                    type="text"
                    className="form-control rm-cap-input ps-5"
                    placeholder="captain@example.com"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    autoComplete="username"
                  />
                </div>
              </div>

              <div>
                <label className="form-label fw-semibold mb-1" style={{ fontSize: '0.78rem', color: 'var(--rm-text-secondary)' }}>
                  Password
                </label>
                <div className="position-relative d-flex align-items-center">
                  <Lock size={17} className="position-absolute ms-3" style={{ color: 'var(--rm-text-muted)', pointerEvents: 'none' }} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="form-control rm-cap-input ps-5 pe-5"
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

              <div className="d-flex justify-content-end">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setViewMode('forgot');
                  }}
                  className="btn btn-link btn-sm p-0 fw-bold text-decoration-none"
                  style={{ color: 'var(--rm-primary)', fontSize: '0.80rem' }}
                >
                  Forgot Password?
                </button>
              </div>

              <button type="submit" disabled={loading} className="rm-cap-btn-primary">
                {loading && <Loader2 size={17} />}
                <span>{loading ? 'Signing In...' : 'Login as Captain'}</span>
              </button>
            </form>
          </div>

          {/* Dev-only Demo Access when Firebase is deliberately unconfigured */}
          {import.meta.env.DEV && isDemoModeAvailable && (
            <div
              className="p-3 rounded-4 border mb-2"
              style={{ backgroundColor: 'var(--rm-surface-tint)', borderColor: 'var(--rm-border)' }}
            >
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--rm-text-secondary)' }}>
                  APPROVED CAPTAIN DEMO ACCOUNT
                </span>
                <span style={{ fontSize: '0.68rem', color: 'var(--rm-text-muted)' }}>Testing only</span>
              </div>
              <div className="d-flex flex-column gap-2">
                <button
                  type="button"
                  onClick={handleNewCaptainOnboardingDemo}
                  disabled={loading}
                  className="rm-cap-btn-primary"
                  style={{ minHeight: 42, fontSize: '0.84rem' }}
                >
                  <span>Test Captain Onboarding (Vehicle &amp; Docs)</span>
                </button>
                <button
                  type="button"
                  onClick={handleCaptainDemo}
                  disabled={loading}
                  className="rm-cap-btn-secondary"
                  style={{ minHeight: 42, fontSize: '0.84rem' }}
                >
                  <span>Continue as Approved Captain (Demo)</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="text-center pt-3">
          <span style={{ fontSize: '0.84rem', color: 'var(--rm-text-muted)' }}>
            New Captain on RideMesh?{' '}
          </span>
          <button
            type="button"
            onClick={() => goToScreen(33)}
            className="btn btn-link p-0 fw-bold text-decoration-none"
            style={{ color: 'var(--rm-primary)', fontSize: '0.84rem' }}
          >
            Create Captain Account
          </button>
        </div>
      </div>
    </div>
  );
};
