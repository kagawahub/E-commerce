import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { LanguageSwitcher } from '@/components/shop/LanguageSwitcher';
import { BrandLogo } from '@/components/ui/Primitives';
import { SHOP_CONFIG } from '@/config/shop';
import { useSiteSettings } from '@/hooks/useCatalog';
import { useI18n } from '@/i18n/useI18n';

export function Footer() {
  const { t } = useI18n();
  const { data: siteSettings } = useSiteSettings();

  return (
    <footer className="mt-24 border-t border-[var(--color-border)] bg-gradient-to-b from-white to-[#F0FDF4]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand column */}
          <div className="space-y-4">
            <BrandLogo />
            <p className="max-w-xs text-sm leading-relaxed text-[var(--color-muted)]">
              {t.footer.blurb}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold">
              <span className="rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1 text-[#14532D]">
                MTN MoMo
              </span>
              <span className="rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1 text-[#14532D]">
                Telecel Cash
              </span>
              <span className="rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-1 text-[#14532D]">
                AT Money
              </span>
              <span className="rounded-full bg-[#22C55E] px-3 py-1 font-bold text-[#14532D]">
                Paystack
              </span>
            </div>
            {siteSettings.language_switcher_enabled && (
              <div className="pt-2">
                <LanguageSwitcher />
              </div>
            )}
          </div>

          {/* Departments */}
          <div>
            <h3 className="font-serif-editorial text-base font-semibold text-[var(--color-ink)]">
              {t.footer.departments}
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-[var(--color-muted)]">
              <li>
                <Link to="/category/food" className="hover:text-[var(--color-primary)]">
                  {t.categories.food.name}
                </Link>
              </li>
              <li>
                <Link to="/category/wine" className="hover:text-[var(--color-primary)]">
                  {t.categories.wine.name}
                </Link>
              </li>
              <li>
                <Link to="/category/laundry" className="hover:text-[var(--color-primary)]">
                  {t.categories.laundry.name}
                </Link>
              </li>
              <li>
                <Link to="/category/body-essentials" className="hover:text-[var(--color-primary)]">
                  {t.categories['body-essentials'].name}
                </Link>
              </li>
              <li>
                <Link to="/category/gadgets" className="hover:text-[var(--color-primary)]">
                  {t.categories.gadgets.name}
                </Link>
              </li>
              <li>
                <Link to="/shop" className="hover:text-[var(--color-primary)]">
                  {t.footer.browseAll}
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Care */}
          <div>
            <h3 className="font-serif-editorial text-base font-semibold text-[var(--color-ink)]">
              {t.footer.customerCare}
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-[var(--color-muted)]">
              <li>
                <Link to="/login" className="hover:text-[var(--color-primary)]">
                  Sign In / Create Account
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-[var(--color-primary)]">
                  {t.footer.myAccountOrders}
                </Link>
              </li>
              <li>
                <Link to="/pickup" className="hover:text-[var(--color-primary)]">
                  Confirm Pickup Handover
                </Link>
              </li>
              <li>
                <Link to="/legal/shipping-returns" className="hover:text-[var(--color-primary)]">
                  {t.footer.ghanaDelivery}
                </Link>
              </li>
              <li className="pt-1 text-xs leading-relaxed">
                {siteSettings.pickup_address || SHOP_CONFIG.contact.location}
                <br />
                {siteSettings.opening_hours || SHOP_CONFIG.contact.hours}
                <br />
                {siteSettings.contact_phone || SHOP_CONFIG.contact.phone}
              </li>
            </ul>
          </div>

          {/* Legal & Compliance */}
          <div>
            <h3 className="font-serif-editorial text-base font-semibold text-[var(--color-ink)]">
              {t.footer.legalTrust}
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-[var(--color-muted)]">
              <li>
                <Link to="/legal/imprint" className="hover:text-[var(--color-primary)]">
                  {t.footer.imprint}
                </Link>
              </li>
              <li>
                <Link to="/legal/privacy" className="hover:text-[var(--color-primary)]">
                  {t.footer.privacy}
                </Link>
              </li>
              <li>
                <Link to="/legal/terms" className="hover:text-[var(--color-primary)]">
                  {t.footer.terms}
                </Link>
              </li>
              <li>
                <Link to="/legal/shipping-returns" className="hover:text-[var(--color-primary)]">
                  {t.footer.shippingAlcohol}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-[var(--color-border)] pt-6 text-xs text-[var(--color-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {SHOP_CONFIG.brandName}. {t.footer.copyright}
          </p>
          <div className="group inline-flex w-fit items-center gap-2 rounded-full border border-[#86EFAC] bg-gradient-to-r from-[#ECFDF5] via-white to-[#DCFCE7] py-1.5 pl-2 pr-4 shadow-[0_4px_14px_-6px_rgba(20,83,45,0.28)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#22C55E] hover:shadow-[0_10px_24px_-8px_rgba(22,163,74,0.5)]">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#14532D] to-[#22C55E] text-white shadow-sm transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span className="flex items-center gap-1.5 text-xs">
              <span className="font-medium tracking-wide text-[#475569]">Built by</span>
              <span className="bg-gradient-to-r from-[#14532D] via-[#16A34A] to-[#0D9488] bg-clip-text text-sm font-extrabold tracking-tight text-transparent">
                Kagawa Bossman
              </span>
            </span>
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#22C55E] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#16A34A]" />
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
