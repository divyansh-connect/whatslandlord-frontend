import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './en';
import { es } from './es';
import { setAutoTranslateLanguage, translateText } from './autoTranslate';
import { toAppLanguage } from './languages';

// Registered before react-i18next so text is already switched when components re-render
i18n.on('initialized', () => setAutoTranslateLanguage(i18n.language));
i18n.on('languageChanged', setAutoTranslateLanguage);

if (typeof window !== 'undefined') {
  const nativeConfirm = window.confirm.bind(window);
  window.confirm = (message) => nativeConfirm(translateText(String(message ?? '')));
}

export type { AppLanguage } from './languages';

const defaultLanguage = toAppLanguage(localStorage.getItem('app_language'));

// German has no resource file: t() falls back to English and autoTranslate shows it in German
i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      es: { translation: es }
    },
    lng: defaultLanguage,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false // react already safes from xss
    }
  });

/** Switches the UI language and remembers it in this browser. Unknown values fall back to English. */
export const applyLanguage = (language?: string | null) => {
  const next = toAppLanguage(language);
  localStorage.setItem('app_language', next);
  if (i18n.language !== next) i18n.changeLanguage(next);
};

export default i18n;
