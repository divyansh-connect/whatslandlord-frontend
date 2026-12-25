import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './en';
import { es } from './es';

export type AppLanguage = 'en' | 'es';

const savedLanguage = localStorage.getItem('app_language') || 'en';
const defaultLanguage = ['en', 'es'].includes(savedLanguage) ? savedLanguage : 'en';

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
  const next: AppLanguage = language === 'es' ? 'es' : 'en';
  localStorage.setItem('app_language', next);
  if (i18n.language !== next) i18n.changeLanguage(next);
};

export default i18n;
