import { Link, useParams } from 'react-router-dom';
import { SHOP_CONFIG } from '@/config/shop';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { formatMoney } from '@/lib/utils';

type LegalSlug = 'imprint' | 'privacy' | 'terms' | 'shipping-returns';

const LEGAL_TITLES: Record<LegalSlug, string> = {
  imprint: 'Imprint & Business Information',
  privacy: 'Privacy Policy',
  terms: 'Terms & Conditions',
  'shipping-returns': 'Ghana Delivery, Alcohol Policy & Returns',
};

export function LegalPage() {
  const { page } = useParams<{ page: LegalSlug }>();
  const slug: LegalSlug = page && page in LEGAL_TITLES ? page : 'imprint';
  const title = LEGAL_TITLES[slug];

  useDocumentMeta({ title });

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
        Legal &amp; Store Policies
      </p>
      <h1 className="mt-2 font-serif-editorial text-3xl font-semibold sm:text-4xl">{title}</h1>

      <div className="mt-5 rounded-[var(--radius-md)] border border-[var(--color-accent)]/50 bg-[var(--color-accent-soft)] p-4 text-xs text-[#7C5F17]">
        <strong>Placeholder Legal Template:</strong> Replace these placeholder details with your
        registered Ghanaian business details, Data Protection Commission notices, and legal counsel
        copy prior to public launch.
      </div>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-[var(--color-muted)]">
        {slug === 'imprint' && (
          <>
            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
                Store Operator
              </h2>
              <p className="mt-2">
                {SHOP_CONFIG.brandName} — German Goods Shop
                <br />
                {SHOP_CONFIG.contact.location}
                <br />
                Phone: {SHOP_CONFIG.contact.phone}
                <br />
                Email: {SHOP_CONFIG.contact.email}
              </p>
            </section>
            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
                Registration &amp; Tax (Placeholder)
              </h2>
              <p className="mt-2">
                Insert your Registrar General&apos;s Department (RGD) business registration number,
                GRA TIN, and VAT registration details here.
              </p>
            </section>
          </>
        )}

        {slug === 'privacy' && (
          <>
            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
                Data Collection &amp; Purpose
              </h2>
              <p className="mt-2">
                We collect only the contact, delivery address, and masked Mobile Money reference
                information necessary to fulfil your orders across Ghana and communicate delivery
                updates. We never store raw payment PINs or card credentials.
              </p>
            </section>
            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
                Your Privacy Rights
              </h2>
              <p className="mt-2">
                Customers may request access to, correction of, or deletion of their account data by
                emailing {SHOP_CONFIG.contact.email}.
              </p>
            </section>
          </>
        )}

        {slug === 'terms' && (
          <>
            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
                Pricing &amp; Payment
              </h2>
              <p className="mt-2">
                All prices are listed in Ghana Cedis (GHS ₵) and include applicable VAT. Accepted
                payment methods are MTN Mobile Money, Telecel Cash, AirtelTigo Money, and Cash on
                Delivery (in eligible Greater Accra zones and Accra Showroom Pickup).
              </p>
            </section>
            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
                Alcohol Age Requirement (18+)
              </h2>
              <p className="mt-2">{SHOP_CONFIG.compliance.alcoholNotice}</p>
            </section>
          </>
        )}

        {slug === 'shipping-returns' && (
          <>
            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
                Ghana Delivery Zones &amp; Rates
              </h2>
              <div className="mt-3 space-y-2.5">
                {SHOP_CONFIG.shippingZones.map((zone) => (
                  <div
                    key={zone.id}
                    className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
                  >
                    <div className="flex justify-between font-medium text-[var(--color-ink)]">
                      <span>{zone.name}</span>
                      <span>
                        {zone.feePesewas === 0 ? 'Free' : formatMoney(zone.feePesewas)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">
                      {zone.regionLabel} · {zone.eta}
                      {zone.freeOverPesewas
                        ? ` · Free over ${formatMoney(zone.freeOverPesewas)}`
                        : ''}
                    </p>
                  </div>
                ))}
              </div>
            </section>
            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
                Alcohol Delivery Rules (18+)
              </h2>
              <p className="mt-2">{SHOP_CONFIG.compliance.alcoholNotice}</p>
            </section>
            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
                Returns &amp; Damaged Goods
              </h2>
              <p className="mt-2">
                Unopened non-perishable items (laundry &amp; body essentials) may be returned within
                7 days of delivery. If any wine bottle or food jar arrives damaged, contact us
                within 24 hours with a photo for a prompt replacement or refund.
              </p>
            </section>
          </>
        )}
      </div>

      <div className="mt-10 border-t border-[var(--color-border)] pt-6 text-xs">
        <Link to="/shop" className="font-medium text-[var(--color-primary)] hover:underline">
          ← Back to De Sista&apos;s Shop
        </Link>
      </div>
    </div>
  );
}
