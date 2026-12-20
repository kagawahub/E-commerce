import { TRANSLATIONS } from '@/i18n/translations';
import { useLanguageStore } from '@/store/languageStore';

export function useI18n() {
  const locale = useLanguageStore((s) => s.locale);
  const setLocale = useLanguageStore((s) => s.setLocale);
  const toggleLocale = useLanguageStore((s) => s.toggleLocale);
  const t = TRANSLATIONS[locale];
  return { locale, setLocale, toggleLocale, t };
}
