import { Link } from 'react-router-dom';
import { BrandLogo } from '@/components/ui/Primitives';
import { SHOP_CONFIG } from '@/config/shop';

export function Footer() {
  return (
    <footer className="mt-24 border-t border-[var(--color-border)] bg-[var(--color-surface)]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand column */}
          <div className="space-y-4">
            <BrandLogo />
            <p className="max-w-xs text-sm leading-relaxed text-[var(--color-muted)]">
              Thoughtfully sourced German pantry staples, estate wines, laundry care, and body
              essentials—delivered across Ghana with care.
            </p>
            <div className="flex flex-wrap gap-2 pt-1 text-xs font-medium text-[var(--color-primary)]">
              <span className="rounded-full bg-[var(--color-primary-soft)] px-2.5 py-1">
                MTN MoMo
              </span>
              <span className="rounded-full bg-[var(--color-primary-soft)] px-2.5 py-1">
                Telecel Cash
              </span>
              <span className="rounded-full bg-[var(--color-primary-soft)] px-2.5 py-1">
                AT Money
              </span>
              <span className="rounded-full bg-[var(--color-primary-soft)] px-2.5 py-1">
                Cash on Delivery
              </span>
            </div>
          </div>

          {/* Departments */}
          <div>
            <h3 className="font-serif-editorial text-base font-semibold text-[var(--color-ink)]">
              Departments
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-[var(--color-muted)]">
              <li>
                <Link to="/category/food" className="hover:text-[var(--color-primary)]">
                  Food &amp; Pantry
                </Link>
              </li>
              <li>
                <Link to="/category/wine" className="hover:text-[var(--color-primary)]">
                  German Wine (18+)
                </Link>
              </li>
              <li>
                <Link to="/category/laundry" className="hover:text-[var(--color-primary)]">
                  Laundry &amp; Home Care
                </Link>
              </li>
              <li>
                <Link to="/category/body-essentials" className="hover:text-[var(--color-primary)]">
                  Body Essentials
                </Link>
              </li>
              <li>
                <Link to="/shop" className="hover:text-[var(--color-primary)]">
                  Browse All Goods
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Care */}
          <div>
            <h3 className="font-serif-editorial text-base font-semibold text-[var(--color-ink)]">
              Customer Care
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-[var(--color-muted)]">
              <li>
                <Link to="/account" className="hover:text-[var(--color-primary)]">
                  My Account &amp; Orders
                </Link>
              </li>
              <li>
                <Link to="/legal/shipping-returns" className="hover:text-[var(--color-primary)]">
                  Ghana Delivery &amp; Returns
                </Link>
              </li>
              <li>
                <Link to="/admin" className="hover:text-[var(--color-primary)]">
                  Owner Admin Portal
                </Link>
              </li>
              <li className="pt-1 text-xs leading-relaxed">
                {SHOP_CONFIG.contact.location}
                <br />
                {SHOP_CONFIG.contact.hours}
                <br />
                {SHOP_CONFIG.contact.phone}
              </li>
            </ul>
          </div>

          {/* Legal & Compliance */}
          <div>
            <h3 className="font-serif-editorial text-base font-semibold text-[var(--color-ink)]">
              Legal &amp; Trust
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-[var(--color-muted)]">
              <li>
                <Link to="/legal/imprint" className="hover:text-[var(--color-primary)]">
                  Imprint / Business Details
                </Link>
              </li>
              <li>
                <Link to="/legal/privacy" className="hover:text-[var(--color-primary)]">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/legal/terms" className="hover:text-[var(--color-primary)]">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link to="/legal/shipping-returns" className="hover:text-[var(--color-primary)]">
                  Shipping &amp; Alcohol Policy (18+)
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-[var(--color-border)] pt-6 text-xs text-[var(--color-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {SHOP_CONFIG.brandName}. All prices in Ghana Cedis (GHS ₵),
            incl. VAT.
          </p>
          <p>{SHOP_CONFIG.compliance.alcoholNotice}</p>
        </div>
      </div>
    </footer>
  );
}
