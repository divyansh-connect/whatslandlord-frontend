// To add a language: one entry here, its phrases.<code>.json in autoTranslate.js, and SUPPORTED_LANGUAGES in the backend
export const LANGUAGES = [
  { code: 'en', label: 'English', flag: '🇺🇸', name: 'English (US)' },
  { code: 'es', label: 'Español', flag: '🇪🇸', name: 'Spanish (Español)' },
  { code: 'de', label: 'Deutsch', flag: '🇩🇪', name: 'German (Deutsch)' },
];

/** Unknown values fall back to English. */
export const getLanguage = (code) => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
