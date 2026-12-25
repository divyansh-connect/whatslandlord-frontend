import React, { useState, useRef, useEffect } from 'react';
import { Languages, ChevronDown, Check } from 'lucide-react';
import { Button } from './ui/Button';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/useStore';
import { LANGUAGES, toAppLanguage, type AppLanguage } from '../i18n/languages';

export const LanguageSelector: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { t, i18n } = useTranslation();
  const setLanguage = useAuthStore((state) => state.setLanguage);

  const currentLang = toAppLanguage(i18n.language);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const changeLanguage = (lang: AppLanguage) => {
    if (lang === currentLang) {
      setIsOpen(false);
      return;
    }
    
    void setLanguage(lang);
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center space-x-1.5 px-3 py-1.5 h-9 hover:bg-accent rounded-lg text-muted-foreground hover:text-foreground transition-all duration-200"
        title="Change Language / Cambiar idioma / Sprache ändern"
      >
        <Languages className="w-4.5 h-4.5 text-primary" />
        <span translate="no" className="text-xs font-bold uppercase tracking-wider hidden sm:inline">
          {currentLang}
        </span>
        <ChevronDown className="w-3.5 h-3.5 opacity-60" />
      </Button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-40 rounded-xl border border-border bg-card p-1.5 shadow-2xl animate-in fade-in slide-in-from-top-2 duration-150 z-50 text-foreground">
          <div className="px-2.5 py-1.5 border-b border-border/60 mb-1 text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
            {t('header.selectLanguage')}
          </div>
          {LANGUAGES.map(({ code, label, flag }) => (
            <button
              key={code}
              onClick={() => changeLanguage(code)}
              className={`w-full flex items-center justify-between px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors text-left ${
                currentLang === code
                  ? 'bg-primary/10 text-primary'
                  : 'hover:bg-muted text-muted-foreground hover:text-foreground'
              }`}
            >
              <div className="flex items-center space-x-2">
                <span className="text-sm">{flag}</span>
                <span translate="no">{label}</span>
              </div>
              {currentLang === code && <Check className="w-3.5 h-3.5" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default LanguageSelector;
