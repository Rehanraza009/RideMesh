// ==============================================================================
// SCREEN 5: VERIFICATION & ROLE SELECTION (/verify & /role-selection)
// Confirms account email verification status and lets user choose Passenger
// or Captain cleanly, persisting the role across Firebase & localStorage.
// ==============================================================================
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { AndroidStatusBar } from '../common/AndroidStatusBar';
import { RideMeshLogo } from '../common/RideMeshLogo';
import { PageHeader, PrimaryButton, ToastBanner } from '../common/RideMeshUI';
import { CheckCircle2, ArrowRight, User, Car, MailCheck, ShieldCheck } from 'lucide-react';
import { auth, isFirebaseConfigured } from '../../firebase/config';
import { sendEmailVerification } from 'firebase/auth';
import { authService } from '../../services/authService';
import { userService } from '../../services/userService';
import { getCaptainAccountState } from '../../services/captainService';

export const Screen7_ChooseRole = () => {
  const { t } = useTranslation();
  const { goToScreen, role, setRole, setActiveMode, user, updateUserPersonalInfo } = useRideMesh();
  const [selected, setSelected] = useState(role === 'driver' ? 'driver' : 'passenger');
  const [verifyFeedback, setVerifyFeedback] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [isSendingVerify, setIsSendingVerify] = useState(false);
  const [isCheckingVerify, setIsCheckingVerify] = useState(false);
  const [isSavingRole, setIsSavingRole] = useState(false);

  const isEmailVerified = Boolean(user?.emailVerified || !isFirebaseConfigured);

  const roleOptions = [
    {
      id: 'passenger',
      title: t('auth.passengerRole'),
      icon: <User size={24} />,
      desc: 'Book corridor rides, compare smart matches, or join SmartShare trips.',
      badge: t('home.rideNow')
    },
    {
      id: 'driver',
      title: t('auth.captainRole'),
      icon: <Car size={24} />,
      desc: 'Publish daily route listings, share empty seats, and earn per trip.',
      badge: t('captain.createRide')
    }
  ];

  const handleSendVerificationEmail = async () => {
    if (!isFirebaseConfigured || !auth?.currentUser) {
      setVerifyFeedback('Offline verification active for local session.');
      return;
    }
    setIsSendingVerify(true);
    setVerifyError('');
    setVerifyFeedback('');
    try {
      await sendEmailVerification(auth.currentUser);
      setVerifyFeedback(`Verification email sent to ${auth.currentUser.email}.`);
    } catch (err) {
      setVerifyError(err?.message || 'Unable to send verification email right now.');
    } finally {
      setIsSendingVerify(false);
    }
  };

  const handleRefreshVerification = async () => {
    setIsCheckingVerify(true);
    setVerifyError('');
    setVerifyFeedback('');
    try {
      const res = await authService.refreshVerificationStatus();
      if (res?.emailVerified) {
        updateUserPersonalInfo({ emailVerified: true });
        setVerifyFeedback('Email verified! You can continue cleanly.');
      } else {
        setVerifyError('Email is still unverified. Please click the link sent to your inbox first.');
      }
    } finally {
      setIsCheckingVerify(false);
    }
  };

  const handleContinue = async () => {
    if (isSavingRole) return;
    setIsSavingRole(true);
    setVerifyError('');
    try {
      const normalized = selected === 'driver' ? 'driver' : 'passenger';
      if (user?.uid) {
        await userService.updateRole(user.uid, normalized);
      }
      setRole(normalized);
      setActiveMode(normalized);
      localStorage.setItem('ridemesh_role', normalized);
      localStorage.setItem('ridemesh_active_mode', normalized);
      localStorage.setItem('ridemesh_onboarded', 'true');

      if (normalized === 'driver') {
        const capState = await getCaptainAccountState(user?.uid);
        goToScreen(capState?.nextStepScreen || 34);
      } else {
        goToScreen(8);
      }
    } catch (err) {
      setVerifyError(err?.message || 'Unable to save selected role right now. Please check your connection.');
    } finally {
      setIsSavingRole(false);
    }
  };

  return (
    <div
      className="d-flex flex-column justify-content-between w-100 h-100 overflow-y-auto rm-page-enter"
      style={{ backgroundColor: 'var(--rm-bg)', color: 'var(--rm-text-primary)' }}
    >
      <div>
        <AndroidStatusBar />
        <PageHeader
          title="Account Setup"
          onBack={() => goToScreen(5)}
          rightSlot={<RideMeshLogo variant="emblem" size="sm" />}
        />

        <div className="container-fluid px-4 pt-3 pb-2">
          {/* Supported Email Verification Status Card */}
          <div
            className="rm-card p-3 mb-4"
            style={{
              backgroundColor: 'var(--rm-surface-tint)',
              borderColor: 'var(--rm-primary-border)'
            }}
          >
            <div className="d-flex align-items-start gap-3">
              <div
                className="d-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
                style={{
                  width: 40,
                  height: 40,
                  backgroundColor: 'var(--rm-primary)',
                  color: '#FFFFFF'
                }}
              >
                {isEmailVerified ? <ShieldCheck size={20} /> : <MailCheck size={20} />}
              </div>
              <div className="flex-grow-1">
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                  {isEmailVerified ? 'Account Ready' : 'Verify Your Email'}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--rm-text-muted)' }}>
                  {user?.email
                    ? `Signed in as ${user.email}${isFirebaseConfigured && !user?.emailVerified ? ' — please confirm the verification email link.' : ''}`
                    : 'Your RideMesh profile session is active.'}
                </div>
                {isFirebaseConfigured && !user?.emailVerified && (
                  <div className="d-flex flex-wrap gap-2 mt-2">
                    <button
                      type="button"
                      onClick={handleSendVerificationEmail}
                      disabled={isSendingVerify || isCheckingVerify}
                      className="btn btn-sm px-3 rounded-pill fw-bold"
                      style={{
                        backgroundColor: 'var(--rm-primary)',
                        color: '#FFFFFF',
                        fontSize: '0.74rem'
                      }}
                    >
                      {isSendingVerify ? 'Sending...' : 'Send Verification Email'}
                    </button>
                    <button
                      type="button"
                      onClick={handleRefreshVerification}
                      disabled={isSendingVerify || isCheckingVerify}
                      className="btn btn-sm px-3 rounded-pill fw-bold border"
                      style={{
                        backgroundColor: 'var(--rm-surface)',
                        borderColor: 'var(--rm-primary)',
                        color: 'var(--rm-primary)',
                        fontSize: '0.74rem'
                      }}
                    >
                      {isCheckingVerify ? 'Checking...' : "I've Verified"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {verifyFeedback && <div className="mb-3"><ToastBanner message={verifyFeedback} type="success" /></div>}
          {verifyError && <div className="mb-3"><ToastBanner message={verifyError} type="error" /></div>}

          {/* Role Selection Heading */}
          <h2
            className="mb-1"
            style={{ fontFamily: 'var(--rm-font-display)', fontWeight: 800, fontSize: '1.45rem' }}
          >
            How will you use RideMesh?
          </h2>
          <p className="mb-3" style={{ fontSize: '0.86rem', color: 'var(--rm-text-muted)' }}>
            Select your primary role. Your dashboard and permissions will adapt accordingly.
          </p>

          {/* 2 Role Selection Cards */}
          <div className="d-flex flex-column gap-3">
            {roleOptions.map((r) => {
              const isSelected = selected === r.id;
              return (
                <button
                  type="button"
                  key={r.id}
                  onClick={() => setSelected(r.id)}
                  className="rm-card rm-interactive-card text-start w-100"
                  style={{
                    border: `2px solid ${isSelected ? 'var(--rm-primary)' : 'var(--rm-border)'}`,
                    backgroundColor: isSelected ? 'var(--rm-primary-light)' : 'var(--rm-surface-card)',
                    cursor: 'pointer'
                  }}
                >
                  <div className="d-flex align-items-center justify-content-between gap-3">
                    <div className="d-flex align-items-center gap-3">
                      <div
                        className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
                        style={{
                          width: 48,
                          height: 48,
                          backgroundColor: isSelected ? 'var(--rm-primary)' : 'var(--rm-surface-subtle)',
                          color: isSelected ? '#FFFFFF' : 'var(--rm-text-primary)'
                        }}
                      >
                        {r.icon}
                      </div>
                      <div>
                        <div className="d-flex align-items-center gap-2 mb-1">
                          <span style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--rm-text-primary)' }}>
                            {r.title}
                          </span>
                          <span className="rm-match-badge" style={{ fontSize: '0.68rem' }}>
                            {r.badge}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--rm-text-muted)', lineHeight: 1.38 }}>
                          {r.desc}
                        </div>
                      </div>
                    </div>

                    <div
                      className="d-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
                      style={{
                        width: 24,
                        height: 24,
                        border: `2px solid ${isSelected ? 'var(--rm-primary)' : 'var(--rm-border)'}`,
                        backgroundColor: isSelected ? 'var(--rm-primary)' : 'var(--rm-surface)'
                      }}
                    >
                      {isSelected && <CheckCircle2 size={15} color="#FFFFFF" strokeWidth={3} />}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Continue Button */}
      <div className="px-4 pb-4 pt-3">
        <PrimaryButton onClick={handleContinue} icon={<ArrowRight size={18} />}>
          {t('auth.continueRole')} ({selected === 'driver' ? t('auth.captainRole') : t('auth.passengerRole')})
        </PrimaryButton>
      </div>
    </div>
  );
};
