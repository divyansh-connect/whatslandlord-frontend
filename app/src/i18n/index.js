import { useThemeStore } from '../store/useStore';
import { en } from './en';
import { es } from './es';

// German has no file here: t() falls back to English and autoTranslate shows it in German
const translations = { en, es };

const lookup = (language, key) =>
  key.split('.').reduce((node, part) => node?.[part], translations[language]);

// Display text only: never pass a translated value back to the API or compare against it.
export const translate = (language, key, params = {}) => {
  const text = lookup(language, key) ?? lookup('en', key) ?? key;
  return String(text).replace(/{{(\w+)}}/g, (match, name) => params[name] ?? match);
};

export const useTranslation = () => {
  const language = useThemeStore((state) => state.language);
  return {
    language,
    t: (key, params) => translate(language, key, params),
    // Custom roles have no translation, so they show as stored
    roleLabel: (role) => translations[language]?.roles[role] ?? role,
  };
};
