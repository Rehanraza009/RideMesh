// ==============================================================================
// CAPTAIN SCREEN 06: DOCUMENT UPLOAD (/captain/documents)
// Uploads Driving Licence, Vehicle RC, Vehicle Insurance & Permit securely
// under owner-only /verification/{uid}/... path (never public URLs, never fake
// automatic KYC approval).
// ==============================================================================
import React, { useState, useRef } from 'react';
import { useRideMesh } from '../../../context/RideMeshContext';
import { AndroidStatusBar } from '../../common/AndroidStatusBar';
import {
  CaptainHeader,
  CaptainStepBar,
  CaptainAlertBanner
} from '../../captain/CaptainUI';
import {
  loadCaptainDraft,
  saveCaptainDraft,
  CAPTAIN_VEHICLE_CATEGORIES,
  uploadCaptainScopedFile,
  submitCaptainVerification
} from '../../../services/captainService';
import {
  pickImageFromGallery,
  readImageFileAsDataUrl,
  compressImageDataUrl,
  getFirebaseStorageStatus
} from '../../../services/profilePhotoService';
import {
  FileText,
  Upload,
  CheckCircle2,
  RefreshCw,
  Lock,
  ArrowRight,
  Loader2,
  AlertTriangle
} from 'lucide-react';
import '../../../styles/captain.css';

export const CaptainDocumentUploadScreen = () => {
  const { goToScreen, user, setIsLanguagePickerOpen } = useRideMesh();
  const draft = loadCaptainDraft(user?.uid);
  const categoryId = draft.vehicleCategory || draft.vehicleForm?.category || 'cab';
  const catMeta = CAPTAIN_VEHICLE_CATEGORIES.find((c) => c.id === categoryId) || CAPTAIN_VEHICLE_CATEGORIES[2];

  const docSpecs = [
    { key: 'drivingLicence', title: 'Driving Licence (DL)', subtitle: 'Clear front photo showing licence number & validity', required: true },
    { key: 'rc', title: 'Vehicle Registration Certificate (RC)', subtitle: 'Official RC card or DigiLocker RC copy', required: true },
    { key: 'insurance', title: 'Vehicle Insurance Certificate', subtitle: 'Active third-party or comprehensive motor policy', required: true },
    {
      key: 'permit',
      title: 'Commercial / State Permit',
      subtitle: catMeta.permitRequired ? `Required for ${catMeta.name} commercial operations` : 'Optional for private two-wheeler sharing',
      required: catMeta.permitRequired
    }
  ];

  const storageStatus = getFirebaseStorageStatus();
  const fileInputRef = useRef(null);
  const activeDocKeyRef = useRef(null);

  const [docsState, setDocsState] = useState(() => draft.documents || {});
  const [uploadingKey, setUploadingKey] = useState('');
  const [uploadProgress, setUploadProgress] = useState({});
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const updateDocEntry = (docKey, patch) => {
    setDocsState((prev) => {
      const next = {
        ...prev,
        [docKey]: { ...(prev[docKey] || {}), ...patch }
      };
      // Strip raw Blob when storing draft preview summary cleanly
      const serializable = {};
      Object.keys(next).forEach((k) => {
        const { blob, ...rest } = next[k] || {};
        serializable[k] = rest;
      });
      saveCaptainDraft(user?.uid, { documents: serializable });
      return next;
    });
  };

  const processSelectedImage = async (docKey, dataUrl) => {
    setErrorMsg('');
    try {
      const compressed = await compressImageDataUrl(dataUrl, { maxDimension: 1200, quality: 0.82 });
      updateDocEntry(docKey, {
        previewUrl: compressed.dataUrl,
        blob: compressed.blob,
        sizeKb: compressed.sizeKb,
        uploadStatus: 'selected',
        error: ''
      });

      // Attempt authenticated upload immediately when Firebase Storage is configured
      if (storageStatus.configured && user?.uid) {
        await performUpload(docKey, compressed.blob);
      }
    } catch (err) {
      updateDocEntry(docKey, { uploadStatus: 'error', error: err?.message || 'Failed to prepare document image.' });
    }
  };

  const performUpload = async (docKey, blobOverride = null) => {
    const blob = blobOverride || docsState[docKey]?.blob;
    if (!blob) {
      setErrorMsg('Please select an image first.');
      return;
    }

    setUploadingKey(docKey);
    setUploadProgress((p) => ({ ...p, [docKey]: 5 }));
    updateDocEntry(docKey, { uploadStatus: 'uploading', error: '' });

    const res = await uploadCaptainScopedFile({
      uid: user?.uid,
      scope: 'verification',
      fileKey: docKey,
      blob,
      onProgress: (pct) => setUploadProgress((p) => ({ ...p, [docKey]: pct }))
    });

    setUploadingKey('');
    if (!res?.success) {
      updateDocEntry(docKey, { uploadStatus: 'error', error: res?.error || 'Upload failed.' });
      setErrorMsg(res?.error || 'Document upload failed.');
      return;
    }

    updateDocEntry(docKey, {
      uploadStatus: 'uploaded',
      storagePath: res.storagePath,
      uploadedAt: new Date().toISOString(),
      error: ''
    });
  };

  const handlePickDocument = async (docKey) => {
    activeDocKeyRef.current = docKey;
    setErrorMsg('');
    const res = await pickImageFromGallery(fileInputRef);
    if (res?.deferredToFileInput || res?.cancelled) return;
    if (res?.error) {
      setErrorMsg(res.error);
      return;
    }
    if (res?.dataUrl) {
      await processSelectedImage(docKey, res.dataUrl);
    }
  };

  const handleWebFileChange = async (e) => {
    const file = e.target?.files?.[0];
    const docKey = activeDocKeyRef.current;
    if (!file || !docKey) return;
    try {
      const raw = await readImageFileAsDataUrl(file);
      await processSelectedImage(docKey, raw);
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to read selected document.');
    }
  };

  const handleSubmitVerification = async () => {
    setErrorMsg('');
    const missing = docSpecs.filter((d) => {
      if (!d.required) return false;
      const entry = docsState[d.key];
      return !entry?.previewUrl && !entry?.storagePath;
    });

    if (missing.length > 0) {
      setErrorMsg(`Please attach required documents: ${missing.map((m) => m.title).join(', ')}.`);
      return;
    }

    // If Firebase Storage is configured, require actual cloud uploads to finish before submitting
    if (storageStatus.configured) {
      const notUploaded = docSpecs.filter((d) => d.required && docsState[d.key]?.uploadStatus !== 'uploaded');
      if (notUploaded.length > 0) {
        setErrorMsg('Please wait for or retry failed Firebase Storage uploads before submitting.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const cleanMeta = {};
      docSpecs.forEach((d) => {
        const entry = docsState[d.key];
        if (entry?.previewUrl || entry?.storagePath) {
          cleanMeta[d.key] = {
            title: d.title,
            storagePath: entry.storagePath || '',
            localDraftOnly: !storageStatus.configured,
            uploadedAt: entry.uploadedAt || new Date().toISOString()
          };
        }
      });

      await submitCaptainVerification(user?.uid || 'pending', {
        documentsMeta: cleanMeta,
        verificationNotes: storageStatus.configured
          ? 'Encrypted documents submitted under private /verification path; awaiting reviewer approval.'
          : 'Firebase Storage not configured in .env; documents staged locally only until live storage is connected.'
      });

      goToScreen(37); // Screen 07: Verification Status
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to submit verification documents right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rm-cap-page">
      <AndroidStatusBar />
      <CaptainHeader
        title="Document Verification"
        subtitle="Private encrypted verification files"
        onBack={() => goToScreen(35)}
        onOpenLanguage={() => setIsLanguagePickerOpen(true)}
      />
      <CaptainStepBar currentStep={4} totalSteps={5} label="Upload Documents" />

      <div className="rm-cap-scroll px-3 pt-2 d-flex flex-column gap-3">
        <div
          className="d-flex align-items-start gap-2 rounded-3 p-2 px-3"
          style={{
            backgroundColor: 'var(--rm-surface-tint)',
            border: '1px solid var(--rm-border)',
            fontSize: '0.76rem',
            color: 'var(--rm-text-secondary)'
          }}
        >
          <Lock size={15} className="flex-shrink-0 mt-1" style={{ color: 'var(--rm-primary)' }} />
          <span>
            Documents are stored privately under your authenticated account and are not shared publicly. Submitting files records your application for review — it does not auto-verify authenticity.
          </span>
        </div>

        {!storageStatus.configured && (
          <CaptainAlertBanner
            type="warning"
            message={`${storageStatus.message} Previews can be staged locally, but cloud upload requires live Firebase Storage credentials.`}
          />
        )}

        {errorMsg && <CaptainAlertBanner type="error" message={errorMsg} onDismiss={() => setErrorMsg('')} />}

        {docSpecs.map((spec) => {
          const entry = docsState[spec.key] || {};
          const isUploading = uploadingKey === spec.key || entry.uploadStatus === 'uploading';
          const isUploaded = entry.uploadStatus === 'uploaded';
          const hasPreview = Boolean(entry.previewUrl);

          return (
            <div key={spec.key} className="rm-cap-card p-3">
              <div className="d-flex align-items-start justify-content-between gap-2 mb-2">
                <div className="d-flex align-items-start gap-2">
                  <FileText size={18} className="mt-1 flex-shrink-0" style={{ color: 'var(--rm-primary)' }} />
                  <div>
                    <div style={{ fontSize: '0.90rem', fontWeight: 800 }}>
                      {spec.title}{' '}
                      <span style={{ fontSize: '0.70rem', color: spec.required ? '#C83E3B' : 'var(--rm-text-muted)' }}>
                        {spec.required ? '* Required' : '(Optional)'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--rm-text-muted)' }}>{spec.subtitle}</div>
                  </div>
                </div>

                {isUploaded && (
                  <span className="rm-cap-badge" style={{ backgroundColor: 'var(--rm-success-bg)', color: 'var(--rm-success)' }}>
                    <CheckCircle2 size={12} /> Uploaded
                  </span>
                )}
              </div>

              {hasPreview && (
                <div className="mb-2 rounded-3 overflow-hidden border position-relative" style={{ maxHeight: 140, borderColor: 'var(--rm-border)' }}>
                  <img
                    src={entry.previewUrl}
                    alt={`${spec.title} preview`}
                    style={{ width: '100%', height: 120, objectFit: 'cover', display: 'block' }}
                  />
                </div>
              )}

              {isUploading && (
                <div className="mb-2">
                  <div className="d-flex justify-content-between" style={{ fontSize: '0.70rem', fontWeight: 700 }}>
                    <span>Uploading securely...</span>
                    <span>{uploadProgress[spec.key] || 0}%</span>
                  </div>
                  <div className="progress" style={{ height: 6 }}>
                    <div
                      className="progress-bar"
                      role="progressbar"
                      style={{ width: `${uploadProgress[spec.key] || 10}%`, backgroundColor: '#235347' }}
                    />
                  </div>
                </div>
              )}

              {entry.error && (
                <div className="d-flex align-items-center justify-content-between gap-2 rounded-2 p-2 mb-2" style={{ backgroundColor: 'var(--rm-danger-bg)', color: 'var(--rm-danger)', fontSize: '0.74rem', fontWeight: 700 }}>
                  <span className="d-flex align-items-center gap-1"><AlertTriangle size={13} /> {entry.error}</span>
                  {entry.blob && storageStatus.configured && (
                    <button
                      type="button"
                      onClick={() => performUpload(spec.key)}
                      className="btn btn-sm py-0 px-2 fw-bold"
                      style={{ backgroundColor: 'var(--rm-danger)', color: '#FFFFFF', fontSize: '0.70rem' }}
                    >
                      <RefreshCw size={11} /> Retry
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={isUploading}
                onClick={() => handlePickDocument(spec.key)}
                className="rm-cap-btn-secondary"
                style={{ minHeight: 42, fontSize: '0.82rem' }}
              >
                <Upload size={15} />
                <span>{hasPreview ? 'Replace Document Image' : 'Upload from Gallery / Camera'}</span>
              </button>
            </div>
          );
        })}

        <div className="pt-1 pb-3">
          <button
            type="button"
            disabled={submitting || Boolean(uploadingKey)}
            onClick={handleSubmitVerification}
            className="rm-cap-btn-primary"
          >
            {submitting && <Loader2 size={17} />}
            <span>{submitting ? 'Submitting Application...' : 'Submit for Verification'}</span>
            {!submitting && <ArrowRight size={17} />}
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
