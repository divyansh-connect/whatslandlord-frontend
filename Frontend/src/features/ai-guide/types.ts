export type GuideLanguage = 'en' | 'es' | 'de';

export interface GuideStep {
  stepNumber: number;
  title: string;
  description: string;
}

export interface PageGuide {
  pageKey: string;
  title: {
    en: string;
    es: string;
    de: string;
  };
  subtitle: {
    en: string;
    es: string;
    de: string;
  };
  steps: {
    en: GuideStep[];
    es: GuideStep[];
    de: GuideStep[];
  };
}

