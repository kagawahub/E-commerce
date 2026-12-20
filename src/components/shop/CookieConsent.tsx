import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Primitives';
import { useI18n } from '@/i18n/useI18n';

const CONSENT_KEY = 'de_sistas_cookie_consent_v1';

export function CookieConsent() {
  const { t } = useI18n();
  const [visible, setVisible] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(CONSENT_KEY);
    } catch {
      return false;
    }
  });

  if (!visible) return null;

  function saveChoice(choice: 'essential' | 'all') {
    try {
      localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice, date: new Date().toISOString() }));
    } catch {
      // Ignore storage failures
    }
    setVisible(false);
  }

  return (
    <aside
      aria-label="Cookie preferences"
      className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-md rounded-[var(--radius-lg)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-4 shadow-xl sm:left-6 sm:right-auto sm:mx-0"
    >
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
        {t.cookie.title}
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
        {t.cookie.body}{' '}
        <Link to="/legal/privacy" className="underline hover:text-[var(--color-primary)]">
          {t.footer.privacy}
        </Link>
        .
      </p>
      <div className="mt-3 flex items-center gap-2">
        <Button size="sm" variant="primary" onClick={() => saveChoice('all')}>
          {t.cookie.acceptAll}
        </Button>
        <Button size="sm" variant="outline" onClick={() => saveChoice('essential')}>
          {t.cookie.essentialOnly}
        </Button>
      </div>
    </aside>
  );
}
