// ==============================================================================
// RIDEMESH INTERNATIONALIZATION (i18next + react-i18next)
// Supports 10 languages, RTL switching for Urdu, and local persistence.
// ==============================================================================
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { resources, SUPPORTED_LANGUAGES } from './translations';

const LANG_STORAGE_KEY = 'ridemesh_lang';

const getInitialLanguage = () => {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && resources[saved]) return saved;
  } catch {
    // ignore storage restrictions
  }
  return 'en';
};

export const applyLanguageDocumentAttrs = (langCode) => {
  const meta = SUPPORTED_LANGUAGES.find((l) => l.code === langCode) || SUPPORTED_LANGUAGES[0];
  try {
    document.documentElement.setAttribute('lang', meta.code);
    document.documentElement.setAttribute('dir', meta.dir);
    localStorage.setItem(LANG_STORAGE_KEY, meta.code);
  } catch {
    // ignore
  }
  return meta;
};

const initialLang = getInitialLanguage();
applyLanguageDocumentAttrs(initialLang);

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: initialLang,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false
    }
  });

export { SUPPORTED_LANGUAGES };
export default i18n;
