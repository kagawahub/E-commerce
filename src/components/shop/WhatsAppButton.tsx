import { MessageCircle } from 'lucide-react';
import { useSiteSettings } from '@/hooks/useCatalog';
import { useI18n } from '@/i18n/useI18n';
import { buildWhatsAppUrl } from '@/lib/utils';

export function WhatsAppButton() {
  const { locale } = useI18n();
  const { data: siteSettings } = useSiteSettings();

  if (!siteSettings.whatsapp_button_enabled) {
    return null;
  }

  const label = locale === 'de' ? 'WhatsApp-Hilfe' : 'WhatsApp Order Help';
  const greeting =
    locale === 'de'
      ? "Hallo De Sista's! Ich habe eine Frage zu einer Bestellung."
      : "Hello De Sista's! I'd like help with an order or product inquiry.";

  return (
    <a
      href={buildWhatsAppUrl(greeting, siteSettings.whatsapp_digits)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-[var(--color-accent)]/60 bg-[var(--color-primary)] px-4 py-3 text-xs font-semibold text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--color-primary-hover)] hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
    >
      <MessageCircle className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </a>
  );
}
