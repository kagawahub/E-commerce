import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Globe,
  Loader2,
  MapPin,
  Save,
  Sliders,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { useSiteSettings } from '@/hooks/useCatalog';
import { updateSiteSettingsAdmin } from '@/lib/dataService';
import type { SiteSettings } from '@/types/database';

interface AdminSettingsPanelProps {
  onToast: (message: string) => void;
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  tone = 'normal',
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  tone?: 'normal' | 'warning';
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-3.5 transition-colors hover:border-[var(--color-accent)]">
      <div>
        <p className="text-sm font-semibold text-[var(--color-heading)]">{label}</p>
        <p className="mt-0.5 text-xs text-[var(--color-muted)]">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
          checked
            ? tone === 'warning'
              ? 'bg-[#D97706]'
              : 'bg-[#22C55E]'
            : 'bg-[#CBD5E1]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </label>
  );
}

export function AdminSettingsPanel({ onToast }: AdminSettingsPanelProps) {
  const queryClient = useQueryClient();
  const { data: settings } = useSiteSettings();
  const [form, setForm] = useState<SiteSettings>(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  function updateField<K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.delivery_enabled && !form.pickup_enabled) {
      onToast('Keep at least one fulfillment option (Delivery or Pickup) enabled.');
      return;
    }
    if (!form.momo_mtn_enabled && !form.momo_telecel_enabled && !form.momo_airteltigo_enabled) {
      onToast('Keep at least one Mobile Money provider enabled.');
      return;
    }

    setSaving(true);
    try {
      const saved = await updateSiteSettingsAdmin({
        store_name: form.store_name.trim() || "De Sista's",
        announcement_text: form.announcement_text.trim(),
        hero_title: form.hero_title.trim(),
        hero_subtitle: form.hero_subtitle.trim(),
        contact_phone: form.contact_phone.trim(),
        whatsapp_digits: form.whatsapp_digits.replace(/\D/g, ''),
        contact_email: form.contact_email.trim(),
        pickup_address: form.pickup_address.trim(),
        opening_hours: form.opening_hours.trim(),
        maintenance_mode: form.maintenance_mode,
        maintenance_message: form.maintenance_message.trim(),
        delivery_enabled: form.delivery_enabled,
        pickup_enabled: form.pickup_enabled,
        momo_mtn_enabled: form.momo_mtn_enabled,
        momo_telecel_enabled: form.momo_telecel_enabled,
        momo_airteltigo_enabled: form.momo_airteltigo_enabled,
        whatsapp_button_enabled: form.whatsapp_button_enabled,
        language_switcher_enabled: form.language_switcher_enabled,
      });
      queryClient.setQueryData(['site-settings'], saved);
      onToast('Site settings saved and applied live!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save site settings');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="mt-6 space-y-6">
      {/* Top Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <Sliders className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-serif-editorial text-lg font-bold text-[var(--color-heading)]">
              Live Storefront Controls
            </h2>
            <p className="text-xs text-[var(--color-muted)]">
              Changes saved here update the live storefront immediately across all visitors.
            </p>
          </div>
        </div>

        <Button type="submit" size="sm" disabled={saving} className="rounded-full px-5">
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Save Site Settings
            </>
          )}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. Storefront Copy & Banner */}
        <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--color-heading)]">
            <Sparkles className="h-4 w-4 text-[var(--color-accent)]" />
            Storefront Identity &amp; Banner
          </div>
          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Store Brand Name
              </label>
              <Input
                value={form.store_name}
                onChange={(e) => updateField('store_name', e.target.value)}
                placeholder="De Sista's"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Custom Top Announcement Bar (leave blank for default)
              </label>
              <Input
                value={form.announcement_text}
                onChange={(e) => updateField('announcement_text', e.target.value)}
                placeholder="e.g. Fresh German shipment just landed in Spintex! Order today."
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Custom Homepage Hero Headline (leave blank for default)
              </label>
              <Input
                value={form.hero_title}
                onChange={(e) => updateField('hero_title', e.target.value)}
                placeholder="Everyday German craftsmanship, thoughtfully curated for home."
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Custom Homepage Hero Subtitle (leave blank for default)
              </label>
              <textarea
                rows={3}
                value={form.hero_subtitle}
                onChange={(e) => updateField('hero_subtitle', e.target.value)}
                placeholder="Optional custom intro paragraph shown under the main headline…"
                className="w-full rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* 2. Contact, WhatsApp & Showroom Pickup */}
        <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--color-heading)]">
            <MapPin className="h-4 w-4 text-[var(--color-primary)]" />
            Contact, WhatsApp &amp; Showroom Pickup
          </div>
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                  Display Phone Number
                </label>
                <Input
                  value={form.contact_phone}
                  onChange={(e) => updateField('contact_phone', e.target.value)}
                  placeholder="+233 (0) 55 737 2750"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                  WhatsApp Digits (no + or spaces)
                </label>
                <Input
                  value={form.whatsapp_digits}
                  onChange={(e) => updateField('whatsapp_digits', e.target.value)}
                  placeholder="233557372750"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Support / Alert Email
              </label>
              <Input
                type="email"
                value={form.contact_email}
                onChange={(e) => updateField('contact_email', e.target.value)}
                placeholder="ghowusuboss@gmail.com"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Showroom Pickup Address
              </label>
              <Input
                value={form.pickup_address}
                onChange={(e) => updateField('pickup_address', e.target.value)}
                placeholder="Agblezaa, Spintex, Accra, Ghana"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Opening Hours
              </label>
              <Input
                value={form.opening_hours}
                onChange={(e) => updateField('opening_hours', e.target.value)}
                placeholder="Mon – Sat · 8:00 AM – 9:00 PM GMT"
              />
            </div>
          </div>
        </section>

        {/* 3. Fulfillment & Payment Controls */}
        <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--color-heading)]">
            <Smartphone className="h-4 w-4 text-[var(--color-primary)]" />
            Fulfillment &amp; Payment Methods
          </div>
          <div className="mt-4 space-y-2.5">
            <ToggleRow
              label="Greater Accra Delivery (Uber / Bolt / Yango)"
              description="Allow buyers to select Delivery at checkout and launch rider apps."
              checked={form.delivery_enabled}
              onChange={(v) => updateField('delivery_enabled', v)}
            />
            <ToggleRow
              label="Spintex Showroom Pickup"
              description="Allow self-pickup or customer's own rider with handover confirmation."
              checked={form.pickup_enabled}
              onChange={(v) => updateField('pickup_enabled', v)}
            />
            <ToggleRow
              label="MTN MoMo"
              description="Show MTN Mobile Money in checkout."
              checked={form.momo_mtn_enabled}
              onChange={(v) => updateField('momo_mtn_enabled', v)}
            />
            <ToggleRow
              label="Telecel Cash"
              description="Show Telecel Cash in checkout."
              checked={form.momo_telecel_enabled}
              onChange={(v) => updateField('momo_telecel_enabled', v)}
            />
            <ToggleRow
              label="AT Money"
              description="Show AirtelTigo Money in checkout."
              checked={form.momo_airteltigo_enabled}
              onChange={(v) => updateField('momo_airteltigo_enabled', v)}
            />
          </div>
        </section>

        {/* 4. Store Visibility & Maintenance Mode */}
        <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--color-heading)]">
              <Globe className="h-4 w-4 text-[var(--color-primary)]" />
              Site Features &amp; Maintenance
            </div>
            {form.maintenance_mode && <Badge tone="warning">Maintenance Active</Badge>}
          </div>

          <div className="mt-4 space-y-2.5">
            <ToggleRow
              label="Floating WhatsApp Help Button"
              description="Display the WhatsApp Order Help button at the bottom-right corner."
              checked={form.whatsapp_button_enabled}
              onChange={(v) => updateField('whatsapp_button_enabled', v)}
            />
            <ToggleRow
              label="Bilingual Switcher (EN | DE)"
              description="Show the English / German language switcher in the header and footer."
              checked={form.language_switcher_enabled}
              onChange={(v) => updateField('language_switcher_enabled', v)}
            />
            <ToggleRow
              label="Storefront Maintenance Mode"
              description="Show a store-paused notice banner across the storefront and pause new checkouts while keeping /admin open."
              checked={form.maintenance_mode}
              onChange={(v) => updateField('maintenance_mode', v)}
              tone="warning"
            />
          </div>

          {form.maintenance_mode && (
            <div className="mt-4 rounded-[var(--radius-md)] border border-[#FCD34D] bg-[#FEF3C7]/60 p-4">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#B45309]">
                <AlertTriangle className="h-3.5 w-3.5" />
                Maintenance Notice Shown to Visitors
              </label>
              <textarea
                rows={2}
                value={form.maintenance_message}
                onChange={(e) => updateField('maintenance_message', e.target.value)}
                className="w-full rounded-[var(--radius-sm)] border border-[#FCD34D] bg-white px-3 py-2 text-xs text-[var(--color-ink)] focus:outline-none"
              />
            </div>
          )}
        </section>
      </div>
    </form>
  );
}
