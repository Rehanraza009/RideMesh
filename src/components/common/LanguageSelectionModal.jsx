// ==============================================================================
// DEDICATED LANGUAGE SELECTION SCREEN (/languages or global overlay)
// Displays 10 Indian & English languages in native script, updates immediately,
// supports RTL Urdu, and notes community-reviewed translations transparently.
// ==============================================================================
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useRideMesh } from '../../context/RideMeshContext';
import { SUPPORTED_LANGUAGES } from '../../i18n';
import { Check, Globe, Info, X } from 'lucide-react';
import { PageHeader, ToastBanner } from './RideMeshUI';

export const LanguageSelectionModal = ({ asScreen = false, onClose }) => {
  const { t } = useTranslation();
  const {
    language,
    changeLanguage,
    isLanguagePickerOpen,
    setIsLanguagePickerOpen,
    goBack
  } = useRideMesh();

  const [justUpdated, setJustUpdated] = React.useState('');

  if (!asScreen && !isLanguagePickerOpen) return null;

  const handleClose = () => {
    setJustUpdated('');
    if (onClose) onClose();
    else if (asScreen) goBack();
    else setIsLanguagePickerOpen(false);
  };

  const handlePickLanguage = async (langObj) => {
    await changeLanguage(langObj.code);
    setJustUpdated(langObj.nativeName);
    setTimeout(() => {
      if (!asScreen) {
        setIsLanguagePickerOpen(false);
        setJustUpdated('');
      }
    }, 350);
  };

  const content = (
    <div
      className="d-flex flex-column w-100 h-100"
      style={{ backgroundColor: 'var(--rm-bg)', color: 'var(--rm-text-primary)' }}
    >
      <PageHeader
        title={t('languageScreen.title')}
        subtitle={t('languageScreen.subtitle')}
        onBack={handleClose}
        rightSlot={
          !asScreen ? (
            <button
              type="button"
              onClick={handleClose}
              className="btn btn-sm border-0 bg-transparent"
              style={{ color: 'var(--rm-text-primary)' }}
              aria-label="Close language selector"
            >
              <X size={20} />
            </button>
          ) : null
        }
      />

      <div className="flex-grow-1 overflow-y-auto px-3 py-3">
        {justUpdated && (
          <div className="mb-3">
            <ToastBanner message={`${t('languageScreen.appliedToast')}: ${justUpdated}`} />
          </div>
        )}

        <div className="row g-2">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const isSelected = language === lang.code;
            return (
              <div className="col-6" key={lang.code}>
                <button
                  type="button"
                  onClick={() => handlePickLanguage(lang)}
                  className="rm-card rm-interactive-card w-100 text-start p-3 h-100 d-flex flex-column justify-content-between"
                  style={{
                    border: isSelected ? '2px solid var(--rm-primary)' : '1px solid var(--rm-border)',
                    backgroundColor: isSelected ? 'var(--rm-primary-light)' : 'var(--rm-surface-card)',
                    cursor: 'pointer',
                    minHeight: 88
                  }}
                >
                  <div className="d-flex align-items-start justify-content-between gap-2 w-100">
                    <div>
                      <div
                        style={{
                          fontSize: '1.08rem',
                          fontWeight: 800,
                          color: 'var(--rm-text-primary)',
                          lineHeight: 1.25
                        }}
                      >
                        {lang.nativeName}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--rm-text-muted)', marginTop: 2 }}>
                        {lang.englishName} {lang.dir === 'rtl' ? '• RTL' : ''}
                      </div>
                    </div>

                    {isSelected ? (
                      <span
                        className="rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0"
                        style={{ width: 22, height: 22, backgroundColor: 'var(--rm-primary)', color: '#FFFFFF' }}
                      >
                        <Check size={14} strokeWidth={3} />
                      </span>
                    ) : (
                      <Globe size={16} style={{ color: 'var(--rm-text-muted)' }} />
                    )}
                  </div>

                  {lang.needsHumanReview && (
                    <div
                      className="mt-2"
                      style={{ fontSize: '0.62rem', color: 'var(--rm-text-muted)', fontWeight: 600 }}
                    >
                      * {t('languageScreen.reviewNote')}
                    </div>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <div
          className="mt-3 p-3 rounded-3 d-flex align-items-start gap-2"
          style={{
            backgroundColor: 'var(--rm-surface-tint)',
            border: '1px solid var(--rm-border)',
            fontSize: '0.76rem',
            color: 'var(--rm-text-secondary)'
          }}
        >
          <Info size={16} className="flex-shrink-0 mt-1" />
          <span>
            Addresses, driver names, and vehicle registration numbers stay in their original form while interface menus, guidance, and spoken assistance adapt immediately.
          </span>
        </div>
      </div>
    </div>
  );

  if (asScreen) return content;

  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex justify-content-center"
      style={{ zIndex: 1080, backgroundColor: 'rgba(5, 31, 32, 0.55)' }}
    >
      <div className="rm-app-container" style={{ maxWidth: 480 }}>
        {content}
      </div>
    </div>
  );
};

export const Screen29_LanguageSelection = () => <LanguageSelectionModal asScreen={true} />;
