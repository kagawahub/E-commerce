import { Globe } from 'lucide-react';
import { useI18n } from '@/i18n/useI18n';
import { cn } from '@/lib/utils';

export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t.nav.languageLabel}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-0.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] p-0.5 text-xs font-medium',
        className,
      )}
    >
      <Globe className="ml-2 mr-0.5 h-3.5 w-3.5 text-[var(--color-muted)]" aria-hidden="true" />
      <button
        type="button"
        onClick={() => setLocale('en')}
        aria-pressed={locale === 'en'}
        className={cn(
          'cursor-pointer rounded-full px-2 py-1 transition-colors',
          locale === 'en'
            ? 'bg-[var(--color-primary)] text-white'
            : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]',
        )}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLocale('de')}
        aria-pressed={locale === 'de'}
        className={cn(
          'cursor-pointer rounded-full px-2 py-1 transition-colors',
          locale === 'de'
            ? 'bg-[var(--color-primary)] text-white'
            : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]',
        )}
      >
        DE
      </button>
    </div>
  );
}
