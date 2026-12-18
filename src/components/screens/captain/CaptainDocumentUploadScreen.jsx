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
  getCaptainDocumentSpecs,
  uploadCaptainScopedFile,
  submitCaptainVerification
} from '../../../services/captainService';
import {
  pickImageFromGallery,
  validateAndPrepareDocumentImage,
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
  AlertTriangle,
  HardDrive
} from 'lucide-react';
import '../../../styles/captain.css';

export const CaptainDocumentUploadScreen = () => {
  const { goToScreen, user, setIsLanguagePickerOpen } = useRideMesh();
  const draft = loadCaptainDraft(user?.uid);
  const categoryId = draft.vehicleCategory || draft.vehicleForm?.category || 'cab';
  const catMeta = CAPTAIN_VEHICLE_CATEGORIES.find((c) => c.id === categoryId) || CAPTAIN_VEHICLE_CATEGORIES[2];
  const docSpecs = getCaptainDocumentSpecs(catMeta);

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

  const processValidatedDocument = async (docKey, { file = null, dataUrl = '' }) => {
    setErrorMsg('');
    try {
      const prepared = await validateAndPrepareDocumentImage({ file, dataUrl });
      const nowIso = new Date().toISOString();

      updateDocEntry(docKey, {
        previewUrl: prepared.dataUrl,
        blob: prepared.blob,
        sizeKb: prepared.sizeKb,
        fileName: prepared.fileName,
        mimeType: prepared.mimeType,
        dimensions: `${prepared.originalWidth}x${prepared.originalHeight}`,
        localSelectedAt: nowIso,
        cloudUploaded: false,
        uploadStatus: storageStatus.configured ? 'selected' : 'local_only',
        error: ''
      });

      // Attempt authenticated upload ONLY when Firebase Storage is enabled
      if (storageStatus.configured && user?.uid) {
        await performUpload(docKey, prepared.blob, {
          fileName: prepared.fileName,
          mimeType: prepared.mimeType,
          sizeKb: prepared.sizeKb
        });
      }
    } catch (err) {
      const message = err?.message || 'Selected document failed readability or format checks.';
      updateDocEntry(docKey, { uploadStatus: 'error', cloudUploaded: false, error: message });
      setErrorMsg(message);
    }
  };

  const performUpload = async (docKey, blobOverride = null, metaOverride = {}) => {
    const blob = blobOverride || docsState[docKey]?.blob;
    if (!blob) {
      setErrorMsg('Please select a valid document image first.');
      return;
    }

    setUploadingKey(docKey);
    setUploadProgress((p) => ({ ...p, [docKey]: 5 }));
    updateDocEntry(docKey, { uploadStatus: 'uploading', cloudUploaded: false, error: '' });

    const res = await uploadCaptainScopedFile({
      uid: user?.uid,
      scope: 'verification',
      fileKey: docKey,
      blob,
      onProgress: (pct) => setUploadProgress((p) => ({ ...p, [docKey]: pct }))
    });

    setUploadingKey('');
    if (!res?.success) {
      updateDocEntry(docKey, {
        uploadStatus: res?.code === 'STORAGE_NOT_CONFIGURED' ? 'local_only' : 'error',
        cloudUploaded: false,
        error: res?.error || 'Upload failed.'
      });
      setErrorMsg(res?.error || 'Document upload failed.');
      return;
    }

    updateDocEntry(docKey, {
      uploadStatus: 'uploaded',
      cloudUploaded: true,
      storagePath: res.storagePath,
      uploadedAt: new Date().toISOString(),
      fileName: metaOverride.fileName || docsState[docKey]?.fileName || '',
      mimeType: metaOverride.mimeType || docsState[docKey]?.mimeType || 'image/jpeg',
      sizeKb: metaOverride.sizeKb || docsState[docKey]?.sizeKb || 0,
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
      await processValidatedDocument(docKey, { dataUrl: res.dataUrl });
    }
  };

  const handleWebFileChange = async (e) => {
    const file = e.target?.files?.[0];
    const docKey = activeDocKeyRef.current;
    if (!file || !docKey) return;
    await processValidatedDocument(docKey, { file });
  };

  const handleSubmitVerification = async () => {
    setErrorMsg('');
    const missing = docSpecs.filter((d) => {
      if (!d.required) return false;
      const entry = docsState[d.key];
      const hasFile = Boolean(entry?.previewUrl || entry?.storagePath);
      return !hasFile || entry?.uploadStatus === 'error';
    });

    if (missing.length > 0) {
      setErrorMsg(`Please attach valid readable images for: ${missing.map((m) => m.title).join(', ')}.`);
      return;
    }

    // When Firebase Storage is configured, require actual cloud uploads to complete
    if (storageStatus.configured) {
      const notUploaded = docSpecs.filter(
        (d) => d.required && !(docsState[d.key]?.uploadStatus === 'uploaded' && docsState[d.key]?.cloudUploaded)
      );
      if (notUploaded.length > 0) {
        setErrorMsg('Please wait for or retry failed Firebase Storage uploads before submitting.');
        return;
      }
    }

    if (!user?.uid) {
      setErrorMsg('Please sign in again before continuing Captain verification.');
      return;
    }

    setSubmitting(true);
    try {
      const cleanMeta = {};
      docSpecs.forEach((d) => {
        const entry = docsState[d.key];
        if (entry?.previewUrl || entry?.storagePath) {
          const isCloudUploaded = Boolean(
            storageStatus.configured && entry.cloudUploaded && entry.uploadStatus === 'uploaded' && entry.storagePath
          );
          cleanMeta[d.key] = {
            title: d.title,
            storagePath: isCloudUploaded ? entry.storagePath : '',
            cloudUploaded: isCloudUploaded,
            localSelectedOnly: !isCloudUploaded,
            fileName: entry.fileName || '',
            mimeType: entry.mimeType || '',
            sizeKb: entry.sizeKb || 0,
            localSelectedAt: entry.localSelectedAt || new Date().toISOString(),
            ...(isCloudUploaded && entry.uploadedAt ? { uploadedAt: entry.uploadedAt } : {})
          };
        }
      });

      await submitCaptainVerification(user.uid, {
        documentsMeta: cleanMeta,
        verificationNotes: storageStatus.configured
          ? 'Encrypted documents submitted under private /verification path; awaiting reviewer approval.'
          : 'Firebase Storage is disabled on Spark Free Plan; selected previews remain local only (not submitted or reviewed).'
      });

      goToScreen(37); // Screen 07: Verification Status
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to update verification status right now.');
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
            Supported files: <strong>JPG, PNG, or WebP images (5 KB – 10 MB, readable resolution)</strong>. Selecting an image validates file format only — it does not verify authenticity with RTO/Parivahan or grant verification approval.
          </span>
        </div>

        {!storageStatus.configured && (
          <CaptainAlertBanner
            type="warning"
            message={`${storageStatus.message} Selected images stay local only and will NOT be marked as uploaded, submitted, or reviewed.`}
          />
        )}

        {errorMsg && <CaptainAlertBanner type="error" message={errorMsg} onDismiss={() => setErrorMsg('')} />}

        {docSpecs.map((spec) => {
          const entry = docsState[spec.key] || {};
          const isUploading = uploadingKey === spec.key || entry.uploadStatus === 'uploading';
          const isCloudUploaded = Boolean(
            storageStatus.configured && entry.cloudUploaded && entry.uploadStatus === 'uploaded' && entry.storagePath
          );
          const hasPreview = Boolean(entry.previewUrl);
          const isLocalOnly = hasPreview && !isCloudUploaded;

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
                    {spec.instructions && (
                      <div style={{ fontSize: '0.71rem', color: 'var(--rm-text-secondary)', marginTop: 4, lineHeight: 1.35 }}>
                        {spec.instructions}
                      </div>
                    )}
                  </div>
                </div>

                {isCloudUploaded && (
                  <span className="rm-cap-badge flex-shrink-0" style={{ backgroundColor: 'var(--rm-success-bg)', color: 'var(--rm-success)' }}>
                    <CheckCircle2 size={12} /> Uploaded
                  </span>
                )}
                {isLocalOnly && (
                  <span className="rm-cap-badge flex-shrink-0" style={{ backgroundColor: '#FEF4DE', color: '#92400E', border: '1px solid #F6D58E' }}>
                    <HardDrive size={12} /> Local Only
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
                  {entry.dimensions && (
                    <span
                      style={{
                        position: 'absolute',
                        bottom: 6,
                        right: 6,
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        padding: '2px 7px',
                        borderRadius: 6,
                        backgroundColor: 'rgba(5, 31, 32, 0.78)',
                        color: '#DAF1DE'
                      }}
                    >
                      {entry.dimensions} • {entry.sizeKb || 1} KB • {isCloudUploaded ? 'Cloud Uploaded' : 'Local Preview Only'}
                    </span>
                  )}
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
                <span>{hasPreview ? 'Replace Document Image' : 'Select Document Image (JPG / PNG / WebP)'}</span>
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
            <span>
              {submitting
                ? 'Saving Status...'
                : storageStatus.configured
                  ? 'Submit Documents for Verification'
                  : 'Save Local Previews & Continue'}
            </span>
            {!submitting && <ArrowRight size={17} />}
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleWebFileChange}
        style={{ display: 'none' }}
      />
    </div>
  );
};
