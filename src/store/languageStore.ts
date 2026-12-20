import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Locale = 'en' | 'de';

interface LanguageState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
}

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set) => ({
      locale: 'en',
      setLocale: (locale) => {
        if (typeof document !== 'undefined') {
          document.documentElement.lang = locale;
        }
        set({ locale });
      },
      toggleLocale: () =>
        set((state) => {
          const next: Locale = state.locale === 'en' ? 'de' : 'en';
          if (typeof document !== 'undefined') {
            document.documentElement.lang = next;
          }
          return { locale: next };
        }),
    }),
    {
      name: 'de-sistas-lang-v1',
      onRehydrateStorage: () => (state) => {
        if (state && typeof document !== 'undefined') {
          document.documentElement.lang = state.locale;
        }
      },
    },
  ),
);
