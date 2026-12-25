// To add a language: one entry here, its phrases.<code>.json in autoTranslate.ts, and SUPPORTED_LANGUAGES in the backend
export const LANGUAGES = [
  { code: 'en', label: 'English', flag: '🇺🇸' },
  { code: 'es', label: 'Español', flag: '🇪🇸' },
  { code: 'de', label: 'Deutsch', flag: '🇩🇪' },
] as const;

export type AppLanguage = (typeof LANGUAGES)[number]['code'];

/** Unknown values fall back to English. */
export const toAppLanguage = (language?: string | null): AppLanguage =>
  LANGUAGES.find((l) => l.code === language)?.code ?? 'en';
