// ==============================================================================
// CAPTAIN SCREEN 07: VERIFICATION STATUS (/captain/verification)
// Displays real Captain onboarding & verification states:
// REGISTRATION_INCOMPLETE | DOCUMENTS_SUBMITTED | VERIFICATION_PENDING |
// APPROVED | REJECTED | INFO_REQUIRED
// Blocks public ride publishing for unapproved accounts and clearly notes when
// server/admin verification workflow is pending.
// ==============================================================================
import React, { useState, useEffect, useCallback } from 'react';
import { useRideMesh } from '../../../context/RideMeshContext';
import { AndroidStatusBar } from '../../common/AndroidStatusBar';
import {
  CaptainHeader,
  CaptainStepBar,
  CaptainAlertBanner
} from '../../captain/CaptainUI';
import {
  CAPTAIN_VERIFICATION_STATES,
  getCaptainAccountState,
  isCaptainApproved
} from '../../../services/captainService';
import { getFirebaseStorageStatus } from '../../../services/profilePhotoService';
import {
  ShieldCheck,
  Clock,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  RefreshCw,
  ArrowRight,
  Car,
  FileText,
  UserCheck,
  LayoutDashboard
} from 'lucide-react';
import '../../../styles/captain.css';

const STATUS_CONFIG = {
  [CAPTAIN_VERIFICATION_STATES.REGISTRATION_INCOMPLETE]: {
    badge: 'Registration Incomplete',
    heading: 'Complete Your Captain Setup',
    desc: 'Finish registering your vehicle details and required documents before publishing public rides.',
    bg: '#FEF4DE',
    border: '#F6D58E',
    color: '#92400E',
    Icon: AlertTriangle,
    nextLabel: 'Complete Registration',
    nextScreen: 34
  },
  [CAPTAIN_VERIFICATION_STATES.DOCUMENTS_SUBMITTED]: {
    badge: 'Documents Submitted',
    heading: 'Documents Received',
    desc: 'Your Driving Licence, RC, and Insurance have been submitted for authenticity review.',
    bg: '#E3F3EA',
    border: '#8EB69B',
    color: '#0B2B26',
    Icon: Clock,
    nextLabel: 'Edit Uploaded Documents',
    nextScreen: 36
  },
  [CAPTAIN_VERIFICATION_STATES.VERIFICATION_PENDING]: {
    badge: 'Verification Pending',
    heading: 'Awaiting Manual / Backend Verification',
    desc: 'Your profile is under verification review. Public ride publishing remains locked until an administrator or Firebase verification service approves your account.',
    bg: '#E3F3EA',
    border: '#8EB69B',
    color: '#0B2B26',
    Icon: Clock,
    nextLabel: 'Review Uploaded Documents',
    nextScreen: 36
  },
  [CAPTAIN_VERIFICATION_STATES.APPROVED]: {
    badge: 'Approved Captain',
    heading: 'Account Verified & Active',
    desc: 'Your identity, vehicle registration, and documents are approved. You can now publish rides and accept passenger requests.',
    bg: '#DAF1DE',
    border: '#235347',
    color: '#1B7A4E',
    Icon: ShieldCheck,
    nextLabel: 'Open Captain Dashboard',
    nextScreen: 22
  },
  [CAPTAIN_VERIFICATION_STATES.REJECTED]: {
    badge: 'Verification Rejected',
    heading: 'Application Requires Correction',
    desc: 'One or more uploaded documents did not meet verification requirements. Please re-upload clear documents.',
    bg: '#FDECEC',
    border: '#F5B7B5',
    color: '#C83E3B',
    Icon: XCircle,
    nextLabel: 'Re-upload Documents',
    nextScreen: 36
  },
  [CAPTAIN_VERIFICATION_STATES.INFO_REQUIRED]: {
    badge: 'Additional Info Required',
    heading: 'Action Needed on Your Documents',
    desc: 'Additional clarity or an updated permit/insurance document is needed before approval.',
    bg: '#FEF4DE',
    border: '#F6D58E',
    color: '#92400E',
    Icon: AlertTriangle,
    nextLabel: 'Update Vehicle & Documents',
    nextScreen: 36
  }
};

export const CaptainVerificationStatusScreen = () => {
  const { user, goToScreen, logout, setIsLanguagePickerOpen } = useRideMesh();
  const [accountState, setAccountState] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadStatus = useCallback(async () => {
    setRefreshing(true);
    try {
      const state = await getCaptainAccountState(user?.uid || 'pending');
      setAccountState(state);
    } finally {
      setRefreshing(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const statusKey = accountState?.verificationStatus || CAPTAIN_VERIFICATION_STATES.VERIFICATION_PENDING;
  const meta = STATUS_CONFIG[statusKey] || STATUS_CONFIG[CAPTAIN_VERIFICATION_STATES.VERIFICATION_PENDING];
  const StatusIcon = meta.Icon;
  const storageStatus = getFirebaseStorageStatus();
  const isApproved = isCaptainApproved(accountState?.profile);

  const hasVehicle = Boolean(accountState?.vehicles?.length || accountState?.draft?.vehicleForm?.plate);
  const docsRecord = accountState?.profile?.captainDocuments || accountState?.draft?.documentsMeta || accountState?.draft?.documents || {};
  const hasCloudUploadedDocs = Boolean(
    storageStatus.configured &&
      accountState?.profile?.captainDocumentsSubmitted &&
      docsRecord?.drivingLicence?.cloudUploaded &&
      docsRecord?.rc?.cloudUploaded &&
      docsRecord?.insurance?.cloudUploaded
  );
  const hasLocalStagedDocs = Boolean(
    !hasCloudUploadedDocs &&
      (docsRecord?.drivingLicence?.localSelectedOnly ||
        docsRecord?.drivingLicence?.previewUrl ||
        docsRecord?.drivingLicence?.localSelectedAt)
  );

  return (
    <div className="rm-cap-page">
      <AndroidStatusBar />
      <CaptainHeader
        title="Verification Status"
        subtitle="Captain compliance & onboarding"
        onBack={() => goToScreen(36)}
        onOpenLanguage={() => setIsLanguagePickerOpen(true)}
      />
      <CaptainStepBar currentStep={5} totalSteps={5} label="Verification Review" />

      <div className="rm-cap-scroll px-3 pt-2 d-flex flex-column gap-3">
        {/* Status Summary Card */}
        <div
          className="rounded-4 p-4 text-center border"
          style={{ backgroundColor: meta.bg, borderColor: meta.border, color: meta.color }}
        >
          <div
            className="rounded-circle d-inline-flex align-items-center justify-content-center mb-2"
            style={{ width: 64, height: 64, backgroundColor: '#FFFFFF', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}
          >
            <StatusIcon size={32} color={meta.color} />
          </div>
          <div className="mb-1">
            <span className="rm-cap-badge" style={{ backgroundColor: '#FFFFFF', color: meta.color }}>
              {meta.badge}
            </span>
          </div>
          <h2 className="mt-2 mb-1 fw-bold" style={{ fontFamily: 'var(--rm-font-display)', fontSize: '1.28rem' }}>
            {meta.heading}
          </h2>
          <p className="m-0" style={{ fontSize: '0.84rem', lineHeight: 1.45, opacity: 0.92 }}>
            {meta.desc}
          </p>
        </div>

        {/* Checklist */}
        <div className="rm-cap-card p-3">
          <div className="fw-bold mb-2" style={{ fontSize: '0.88rem' }}>Onboarding Checklist</div>

          <div className="d-flex flex-column gap-2">
            <div className="d-flex align-items-center justify-content-between py-2 border-bottom" style={{ borderColor: 'var(--rm-border-subtle)' }}>
              <div className="d-flex align-items-center gap-2">
                <UserCheck size={17} style={{ color: 'var(--rm-primary)' }} />
                <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Captain Account &amp; Profile</span>
              </div>
              <CheckCircle2 size={17} color="#1B7A4E" />
            </div>

            <div className="d-flex align-items-center justify-content-between py-2 border-bottom" style={{ borderColor: 'var(--rm-border-subtle)' }}>
              <div className="d-flex align-items-center gap-2">
                <Car size={17} style={{ color: 'var(--rm-primary)' }} />
                <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Vehicle Registered</span>
              </div>
              {hasVehicle ? (
                <CheckCircle2 size={17} color="#1B7A4E" />
              ) : (
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#B87616' }}>Pending</span>
              )}
            </div>

            <div className="d-flex align-items-center justify-content-between py-2">
              <div className="d-flex align-items-center gap-2">
                <FileText size={17} style={{ color: 'var(--rm-primary)' }} />
                <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>Driving Licence, RC &amp; Insurance</span>
              </div>
              {hasCloudUploadedDocs ? (
                <CheckCircle2 size={17} color="#1B7A4E" />
              ) : hasLocalStagedDocs ? (
                <span style={{ fontSize: '0.70rem', fontWeight: 700, color: '#92400E', backgroundColor: '#FEF4DE', padding: '2px 8px', borderRadius: 8 }}>
                  Local Only (Not Uploaded)
                </span>
              ) : (
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#B87616' }}>Pending</span>
              )}
            </div>
          </div>
        </div>

        {!isApproved && (
          <CaptainAlertBanner
            type="info"
            message={
              storageStatus.configured
                ? 'Limited Captain Dashboard access is enabled. Go Online, ride publishing, booking acceptance, and settlements stay locked until authorized administrator approval. Automated RTO/Parivahan verification is not active.'
                : 'Firebase Storage is unavailable on the Spark Free Plan, so local document previews are NOT submitted or reviewed. You can continue to the Captain Dashboard with limited access while Go Online, ride publishing, bookings, and settlements remain locked.'
            }
          />
        )}

        <div className="d-flex flex-column gap-2 pt-1 pb-3">
          {!isApproved && (
            <button
              type="button"
              onClick={() => goToScreen(22)}
              className="rm-cap-btn-primary"
            >
              <LayoutDashboard size={17} />
              <span>Continue to Dashboard</span>
              <ArrowRight size={17} />
            </button>
          )}

          <button
            type="button"
            onClick={() => goToScreen(meta.nextScreen)}
            className={isApproved ? 'rm-cap-btn-primary' : 'rm-cap-btn-secondary'}
          >
            <span>{meta.nextLabel}</span>
            <ArrowRight size={17} />
          </button>

          <button
            type="button"
            disabled={refreshing}
            onClick={loadStatus}
            className="rm-cap-btn-secondary"
          >
            <RefreshCw size={16} />
            <span>{refreshing ? 'Checking Verification Status...' : 'Refresh Status'}</span>
          </button>

          <button
            type="button"
            onClick={logout}
            className="btn btn-link btn-sm text-decoration-none fw-bold mt-1"
            style={{ color: 'var(--rm-text-muted)' }}
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
};
