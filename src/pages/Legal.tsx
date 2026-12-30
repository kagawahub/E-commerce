import { Link, useParams } from 'react-router-dom';
import { SHOP_CONFIG } from '@/config/shop';
import { useSiteSettings } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { cn } from '@/lib/utils';

type LegalSlug = 'imprint' | 'privacy' | 'terms' | 'shipping-returns';

const LEGAL_TABS: { slug: LegalSlug; label: string; title: string }[] = [
  { slug: 'privacy', label: 'Privacy Policy', title: 'Privacy Policy' },
  { slug: 'terms', label: 'Terms & Conditions', title: 'Terms & Conditions' },
  { slug: 'shipping-returns', label: 'Delivery & Returns', title: 'Ghana Delivery & Returns' },
  { slug: 'imprint', label: 'Imprint', title: 'Imprint & Business Information' },
];

const EFFECTIVE_DATE = 'December 2026';

export function LegalPage() {
  const { page } = useParams<{ page: LegalSlug }>();
  const { data: settings } = useSiteSettings();

  const currentTab = LEGAL_TABS.find((t) => t.slug === page) ?? LEGAL_TABS[0]!;
  const slug = currentTab.slug;
  const title = currentTab.title;

  const brandName = settings?.store_name || SHOP_CONFIG.brandName;
  const contactEmail = settings?.contact_email || SHOP_CONFIG.contact.email;
  const contactPhone = settings?.contact_phone || SHOP_CONFIG.contact.phone;
  const storeLocation = settings?.pickup_address || SHOP_CONFIG.contact.location;
  const storeHours = settings?.opening_hours || SHOP_CONFIG.contact.hours;

  useDocumentMeta({ title });

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-primary)]">
        Legal &amp; Store Policies
      </p>
      <h1 className="mt-2 font-serif-editorial text-3xl font-semibold text-[var(--color-heading)] sm:text-4xl">
        {title}
      </h1>
      <p className="mt-1.5 text-xs text-[var(--color-muted)]">
        Last updated: {EFFECTIVE_DATE} · Applies to {brandName} ({storeLocation})
      </p>

      {/* Quick policy switcher */}
      <nav aria-label="Store policy pages" className="mt-6 flex flex-wrap gap-2">
        {LEGAL_TABS.map((tab) => (
          <Link
            key={tab.slug}
            to={`/legal/${tab.slug}`}
            className={cn(
              'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
              tab.slug === slug
                ? 'bg-[var(--color-primary)] text-white'
                : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-primary)]',
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      <div className="mt-8 space-y-7 text-sm leading-relaxed text-[var(--color-muted)]">
        {slug === 'privacy' && (
          <>
            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                1. Overview &amp; Commitment
              </h2>
              <p className="mt-2">
                {brandName} respects your privacy and handles your personal data responsibly in
                accordance with Ghana&apos;s <strong>Data Protection Act, 2012 (Act 843)</strong>.
                This policy explains what information we collect when you browse, create an account,
                or place an order with us, how we use it, and how you can control or delete it.
              </p>
            </section>

            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                2. Information We Collect
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  <strong className="text-[var(--color-ink)]">Account &amp; Profile Details:</strong>{' '}
                  Full name, email address, phone number, place of residence, and optional profile
                  photo when you create an account or update <strong>My Profile</strong>.
                </li>
                <li>
                  <strong className="text-[var(--color-ink)]">Order &amp; Delivery Details:</strong>{' '}
                  Purchased items, delivery street address, landmark, GhanaPostGPS code, order
                  notes, and 4-digit pickup handover confirmation status.
                </li>
                <li>
                  <strong className="text-[var(--color-ink)]">Shipment Alerts (Optional):</strong>{' '}
                  Your email address if you choose to join our Fresh Arrivals Dispatch list.
                </li>
                <li>
                  <strong className="text-[var(--color-ink)]">Session &amp; Security Data:</strong>{' '}
                  Browser session storage used to keep your shopping basket and signed-in session
                  working smoothly, including automatic inactivity sign-out for account protection.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                3. How We Use Your Information
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>Process, pack, and release your orders for pickup or Greater Accra delivery.</li>
                <li>
                  Send order receipts, handover codes, and real-time order status updates via email
                  and in-app notifications.
                </li>
                <li>Verify pickup handovers so parcels are only released to you or your rider.</li>
                <li>
                  Send occasional German shipment restock alerts if you subscribed to our newsletter.
                </li>
                <li>Prevent fraudulent orders, duplicate charges, and stock abuse.</li>
              </ul>
            </section>

            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                4. Payments &amp; Trusted Service Providers
              </h2>
              <p className="mt-2">
                We never sell your personal information. We only share data with trusted partners
                needed to run the shop securely:
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  <strong className="text-[var(--color-ink)]">Paystack:</strong> Processes all
                  online Mobile Money and card payments. {brandName} never sees or stores your
                  Mobile Money PIN, card number, or security code.
                </li>
                <li>
                  <strong className="text-[var(--color-ink)]">Supabase:</strong> Hosts our
                  encrypted database, user authentication, and product/profile image storage with
                  strict access controls.
                </li>
                <li>
                  <strong className="text-[var(--color-ink)]">Resend:</strong> Delivers
                  transactional order confirmations, status emails, and optional shipment updates.
                </li>
                <li>
                  <strong className="text-[var(--color-ink)]">
                    Courier Apps (Uber, Bolt, Yango):
                  </strong>{' '}
                  When you request delivery, you open your preferred courier app directly with our
                  Agblezaa, Spintex pickup location. Any ride or delivery booked there is governed
                  by that courier&apos;s own privacy policy.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                5. Your Rights &amp; Account Deletion
              </h2>
              <p className="mt-2">
                Under Ghana&apos;s Data Protection Act (Act 843), you have the right to access,
                correct, or delete your personal data:
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  <strong className="text-[var(--color-ink)]">Update anytime:</strong> Edit your
                  name, phone number, place of residence, profile photo, or password from{' '}
                  <strong>My Profile</strong>, or manage saved delivery addresses on{' '}
                  <Link to="/account" className="font-medium text-[var(--color-primary)] underline">
                    My Account
                  </Link>
                  .
                </li>
                <li>
                  <strong className="text-[var(--color-ink)]">Delete your account:</strong> You can
                  permanently delete your account at any time inside{' '}
                  <strong>My Profile → Delete Account</strong>. This immediately removes your login,
                  saved addresses, and notifications. Completed order receipts are detached from
                  your account and retained anonymously for Ghanaian tax and accounting compliance.
                </li>
                <li>
                  <strong className="text-[var(--color-ink)]">Contact us:</strong> For any privacy
                  request or to unsubscribe from shipment alerts, email{' '}
                  <a
                    href={`mailto:${contactEmail}`}
                    className="font-medium text-[var(--color-primary)] underline"
                  >
                    {contactEmail}
                  </a>{' '}
                  or call {contactPhone}.
                </li>
              </ul>
            </section>
          </>
        )}

        {slug === 'terms' && (
          <>
            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                1. Pricing &amp; Promotions
              </h2>
              <p className="mt-2">
                All prices on {brandName} are listed in Ghana Cedis (GHS ₵) and include applicable
                VAT and import duties. Flash Sale and discounted prices apply strictly during the
                active sale window and while stock lasts. Final order totals are verified on our
                server at checkout.
              </p>
            </section>

            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                2. Orders, Stock Holds &amp; Payment
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  <strong className="text-[var(--color-ink)]">
                    Online Payment (Paystack — MoMo &amp; Card):
                  </strong>{' '}
                  Items are reserved for 30 minutes while you complete payment. Orders not paid
                  within that window are automatically released back to stock.
                </li>
                <li>
                  <strong className="text-[var(--color-ink)]">Cash at Pickup:</strong> Available
                  exclusively for Showroom Pickup at {storeLocation}. Items are held for up to 48
                  hours; payment must be settled in cash or Mobile Money before parcel release.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                3. Wine &amp; Spirits — 18+ Age Verification
              </h2>
              <p className="mt-2">
                Alcoholic beverages (wines, whisky, champagne, and spirits) are sold strictly to
                customers aged <strong>18 years and older</strong>. By ordering alcohol, you confirm
                that you meet the legal drinking age in Ghana. Our staff may request valid photo ID
                before releasing alcohol orders.
              </p>
            </section>

            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                4. Pickup Handover Confirmation
              </h2>
              <p className="mt-2">
                To protect your purchase, Showroom Pickup orders include a 4-digit handover code.
                Before our staff releases a parcel to you or your courier rider, please confirm
                handover on{' '}
                <Link to="/pickup" className="font-medium text-[var(--color-primary)] underline">
                  Confirm Pickup
                </Link>{' '}
                or from your order history.
              </p>
            </section>

            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                5. Governing Law
              </h2>
              <p className="mt-2">
                These terms are governed by and construed in accordance with the laws of the
                Republic of Ghana.
              </p>
            </section>
          </>
        )}

        {slug === 'shipping-returns' && (
          <>
            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                Greater Accra Delivery &amp; Pickup Options
              </h2>
              <div className="mt-3 space-y-2.5">
                {SHOP_CONFIG.shippingZones.map((zone) => (
                  <div
                    key={zone.id}
                    className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
                  >
                    <div className="flex justify-between gap-3 font-medium text-[var(--color-ink)]">
                      <span>{zone.name}</span>
                      <span className="shrink-0 text-[var(--color-primary)]">
                        {zone.feeDisplayLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">
                      {zone.regionLabel} · {zone.eta}
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-3">
                For Greater Accra delivery, customers pay for their goods online via Paystack and
                book a rider via Uber, Bolt, or Yango with our {storeLocation} pickup point
                pre-filled. Rider fares are paid directly in your chosen courier app.
              </p>
            </section>

            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                Returns, Replacements &amp; Damaged Goods
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  <strong className="text-[var(--color-ink)]">Unopened Non-Perishable Items:</strong>{' '}
                  Laundry care, body essentials, and unused gadgets in original sealed packaging may
                  be returned within <strong>7 days</strong> of pickup or delivery with your order
                  number.
                </li>
                <li>
                  <strong className="text-[var(--color-ink)]">Food &amp; Drinks:</strong> Opened
                  food items or bottles cannot be returned for hygiene and safety reasons unless
                  faulty or damaged on arrival.
                </li>
                <li>
                  <strong className="text-[var(--color-ink)]">Damaged or Wrong Item:</strong> If
                  any bottle, jar, or gadget arrives damaged or incorrect, contact us within{' '}
                  <strong>24 hours</strong> on {contactPhone} or{' '}
                  <a
                    href={`mailto:${contactEmail}`}
                    className="font-medium text-[var(--color-primary)] underline"
                  >
                    {contactEmail}
                  </a>{' '}
                  with a clear photo and your order number for a prompt replacement or refund.
                </li>
              </ul>
            </section>
          </>
        )}

        {slug === 'imprint' && (
          <>
            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                Store Operator
              </h2>
              <p className="mt-2">
                <strong className="text-[var(--color-ink)]">{brandName}</strong> — Curated German
                Goods in Ghana
                <br />
                Location: {storeLocation}
                <br />
                Opening Hours: {storeHours}
                <br />
                Phone / WhatsApp: {contactPhone}
                <br />
                Email:{' '}
                <a
                  href={`mailto:${contactEmail}`}
                  className="font-medium text-[var(--color-primary)] underline"
                >
                  {contactEmail}
                </a>
              </p>
            </section>

            <section>
              <h2 className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                Customer Support &amp; Pickup Inquiries
              </h2>
              <p className="mt-2">
                For order updates, rider coordination at Agblezaa, Spintex, or product questions,
                reach us during store hours via phone, WhatsApp, or email above.
              </p>
            </section>
          </>
        )}
      </div>

      <div className="mt-10 border-t border-[var(--color-border)] pt-6 text-xs">
        <Link to="/shop" className="font-medium text-[var(--color-primary)] hover:underline">
          ← Back to {brandName} Shop
        </Link>
      </div>
    </div>
  );
}
