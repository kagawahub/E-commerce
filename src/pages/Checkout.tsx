import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Banknote,
  Bike,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Store,
} from 'lucide-react';
import { DeliveryPlatformModal } from '@/components/shop/DeliveryPlatformModal';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import {
  calculateShippingPesewas,
  getPaymentMethod,
  getShippingZone,
  SHOP_CONFIG,
  type DeliveryPlatformId,
} from '@/config/shop';
import { useProducts, useSiteSettings } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { useI18n } from '@/i18n/useI18n';
import { confirmOrderPickup, submitOrder, verifyPaystackPayment } from '@/lib/dataService';
import { buildWhatsAppUrl, cn, formatMoney } from '@/lib/utils';
import { checkoutFormSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import {
  selectCartHasWine,
  selectCartSubtotal,
  useCartStore,
} from '@/store/cartStore';
import type { Order, PaymentMethodId } from '@/types/database';

export function CheckoutPage() {
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  useDocumentMeta({ title: 'Checkout — Pay & Choose Delivery or Pickup' });

  const items = useCartStore((s) => s.items);
  const clearCart = useCartStore((s) => s.clearCart);
  const user = useAuthStore((s) => s.user);
  const { data: catalogProducts = [] } = useProducts();
  const { data: siteSettings } = useSiteSettings();

  const availablePaymentMethods = useMemo(
    () =>
      SHOP_CONFIG.paymentMethods.filter((m) => {
        if (m.id === 'cash_on_delivery') return siteSettings.pickup_enabled;
        if (m.id === 'momo_mtn') return siteSettings.momo_mtn_enabled;
        if (m.id === 'momo_telecel') return siteSettings.momo_telecel_enabled;
        if (m.id === 'momo_airteltigo') return siteSettings.momo_airteltigo_enabled;
        return true;
      }),
    [siteSettings],
  );

  const subtotal = selectCartSubtotal(items);
  const hasWine = selectCartHasWine(items);

  const [guestName, setGuestName] = useState(user?.fullName ?? '');
  const [guestEmail, setGuestEmail] = useState(user?.email ?? '');
  const [guestPhone, setGuestPhone] = useState(user?.phone ?? '');
  const [shippingZoneId, setShippingZoneId] = useState<'greater-accra-delivery' | 'accra-pickup'>(
    'greater-accra-delivery',
  );

  // Post-payment Uber / Bolt / Yango modal
  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<DeliveryPlatformId | null>(null);

  // Spintex Pickup (buyer confirms handover right before item is released to them or their rider)
  const [pickupBy, setPickupBy] = useState<'self' | 'rider'>('self');
  const [riderDetails, setRiderDetails] = useState('');
  const [confirmingPickup, setConfirmingPickup] = useState(false);
  const [pickupConfirmError, setPickupConfirmError] = useState<string | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('momo_mtn');
  const [momoNumber, setMomoNumber] = useState(user?.phone ?? '');
  const [notes, setNotes] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingPaystack, setVerifyingPaystack] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const mountedRef = useRef(true);
  const verifiedRefRef = useRef<string | null>(null);
  const paystackRef = searchParams.get('reference') || searchParams.get('trxref');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Handle Paystack redirect callback (?reference=PAY-DS-...)
  useEffect(() => {
    if (!paystackRef || verifiedRefRef.current === paystackRef) return;
    verifiedRefRef.current = paystackRef;

    setVerifyingPaystack(true);
    setSubmitError(null);

    void verifyPaystackPayment(paystackRef)
      .then((verifiedOrder) => {
        if (!mountedRef.current) return;
        setConfirmedOrder(verifiedOrder);
        setVerifyingPaystack(false);
        clearCart();
        setSearchParams({}, { replace: true });
        if (verifiedOrder.shipping_zone_id === 'greater-accra-delivery') {
          setDeliveryModalOpen(true);
        }
      })
      .catch((err: unknown) => {
        if (!mountedRef.current) return;
        verifiedRefRef.current = null;
        setVerifyingPaystack(false);
        setSubmitError(
          err instanceof Error
            ? err.message
            : 'Payment verification did not complete. Your basket is still saved—please try again.',
        );
        setSearchParams({}, { replace: true });
      });
  }, [paystackRef, clearCart, setSearchParams]);

  const isCash = paymentMethod === 'cash_on_delivery';

  // Cash is for pickup only, so choosing one side of that rule moves the other with it
  function choosePaymentMethod(id: PaymentMethodId) {
    setPaymentMethod(id);
    if (id === 'cash_on_delivery') setShippingZoneId('accra-pickup');
  }

  function chooseDelivery() {
    setShippingZoneId('greater-accra-delivery');
    if (isCash) {
      setPaymentMethod(
        availablePaymentMethods.find((m) => m.category === 'momo')?.id ?? 'momo_mtn',
      );
    }
  }

  const selectedZone = getShippingZone(shippingZoneId);
  const shippingPesewas = calculateShippingPesewas(shippingZoneId, subtotal);
  const totalPesewas = subtotal + shippingPesewas;

  const productLookup = useMemo(
    () => new Map(catalogProducts.map((p) => [p.id, p])),
    [catalogProducts],
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setSubmitError(null);

    if (siteSettings.maintenance_mode) {
      setSubmitError(
        siteSettings.maintenance_message ||
          'Checkout is temporarily paused while we restock. Please check back shortly.',
      );
      return;
    }

    const effectiveStreet =
      shippingZoneId === 'accra-pickup'
        ? "Showroom Pickup — De Sista's, Agblezaa, Spintex"
        : 'Greater Accra Delivery (Destination entered on Uber / Bolt / Yango)';

    const noteParts: string[] = [];
    if (shippingZoneId === 'greater-accra-delivery') {
      noteParts.push('Greater Accra rider delivery (Uber / Bolt / Yango)');
    } else {
      noteParts.push(
        pickupBy === 'rider'
          ? `Pickup by customer's rider${riderDetails.trim() ? `: ${riderDetails.trim()}` : ''}`
          : 'Self pickup at Agblezaa, Spintex',
      );
    }
    if (notes.trim()) noteParts.push(notes.trim());

    const parsed = checkoutFormSchema.safeParse({
      guestName,
      guestEmail,
      guestPhone,
      shippingZoneId,
      streetLine: effectiveStreet,
      landmark: '',
      city: 'Accra',
      region: 'Greater Accra',
      ghanaPostGps: '',
      deliveryPlatform: null,
      pickupConfirmed: false,
      paymentMethod,
      momoNumber,
      ageVerified18Plus: true,
      notes: noteParts.join(' · '),
      containsAlcohol: hasWine,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const orderItems = items.map((item) => {
        const live = productLookup.get(item.productId);
        return {
          quantity: item.quantity,
          product: live ?? {
            id: item.productId,
            slug: item.slug,
            name: item.name,
            short_description: '',
            description: '',
            category_id: item.categorySlug,
            category_slug: item.categorySlug,
            brand: item.brand,
            price_pesewas: item.pricePesewas,
            currency: 'GHS' as const,
            unit_label: item.unitLabel,
            unit_price_pesewas: null,
            unit_price_basis: null,
            stock: item.stock,
            images: [item.image],
            tags: [],
            attributes: {
              kind: 'food' as const,
              origin: 'Germany',
              ingredients: '',
              allergens: [],
              dietary: [],
              nutritionPer100g: {
                energy: '',
                fat: '',
                carbs: '',
                fibre: '',
                protein: '',
                salt: '',
              },
            },
            is_active: true,
            is_featured: false,
            created_at: new Date().toISOString(),
          },
        };
      });

      const { order: created, paystackUrl } = await submitOrder({
        checkout: parsed.data,
        items: orderItems,
        customerId: user?.id ?? null,
      });

      // Live Paystack: redirect buyer to Paystack's hosted GHS Mobile Money / Card page
      if (paystackUrl) {
        window.location.assign(paystackUrl);
        return;
      }

      // Cash orders, and every order in demo mode, are placed without leaving the site
      setConfirmedOrder(created);
      clearCart();
      if (shippingZoneId === 'greater-accra-delivery') {
        setDeliveryModalOpen(true);
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to place your order');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmHandover() {
    if (!confirmedOrder) return;
    setPickupConfirmError(null);
    setConfirmingPickup(true);
    try {
      const res = await confirmOrderPickup(
        confirmedOrder.order_number,
        confirmedOrder.guest_phone,
      );
      setConfirmedOrder({
        ...confirmedOrder,
        pickup_confirmed: res.pickup_confirmed,
        pickup_confirmed_at: res.pickup_confirmed_at,
      });
    } catch (err) {
      setPickupConfirmError(err instanceof Error ? err.message : 'Unable to confirm pickup');
    } finally {
      setConfirmingPickup(false);
    }
  }

  // Paystack return verification loading state (only while order is not yet confirmed)
  if (verifyingPaystack && !confirmedOrder) {
    return (
      <div className="mx-auto flex min-h-[55vh] max-w-md flex-col items-center justify-center px-4 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
          <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
        </div>
        <h1 className="mt-5 font-serif-editorial text-2xl font-semibold text-[var(--color-ink)]">
          Verifying your Paystack payment…
        </h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Hold on for a second while we confirm your GHS payment and unlock your delivery or pickup
          details.
        </p>
      </div>
    );
  }

  // Post-payment Confirmation + Delivery App / Pickup Handover view
  if (confirmedOrder) {
    const methodInfo = getPaymentMethod(confirmedOrder.payment_method);
    const isPickupOrder = confirmedOrder.shipping_zone_id === 'accra-pickup';

    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <DeliveryPlatformModal
          open={deliveryModalOpen}
          onOpenChange={setDeliveryModalOpen}
          orderNumber={confirmedOrder.order_number}
          selectedPlatform={selectedPlatform}
          onSelectPlatform={(platform) => setSelectedPlatform(platform)}
        />

        <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-7 shadow-[var(--shadow-card)] sm:p-10">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-success-bg)] text-[var(--color-success)]">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </div>

          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
            {t.checkout.orderReceived}
          </p>
          <h1 className="mt-1 font-serif-editorial text-3xl font-semibold text-[var(--color-ink)]">
            {t.checkout.thankYou}, {confirmedOrder.guest_name}!
          </h1>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            {t.checkout.orderRefPrefix}{' '}
            <strong className="font-semibold text-[var(--color-ink)]">
              {confirmedOrder.order_number}
            </strong>
            . {t.checkout.receiptPrepared} <strong>{confirmedOrder.guest_email}</strong>.
          </p>

          {/* Payment status */}
          <div className="mt-5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
                {methodInfo.label}
                {methodInfo.category === 'momo' && ' · Paystack'}
              </span>
              <Badge tone={confirmedOrder.payment_status === 'paid' ? 'success' : 'accent'}>
                {confirmedOrder.payment_status === 'paid'
                  ? 'Payment Verified ✓'
                  : methodInfo.category === 'cash'
                    ? 'Pay at Pickup'
                    : 'MoMo Prompt Queued'}
              </Badge>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted)]">
              {confirmedOrder.payment_status === 'paid' ? (
                <>
                  Your payment of{' '}
                  <strong className="text-[var(--color-ink)]">
                    {formatMoney(confirmedOrder.total_pesewas)}
                  </strong>{' '}
                  has been verified via Paystack.{' '}
                  {isPickupOrder
                    ? 'Confirm pickup below when collecting at Agblezaa, Spintex.'
                    : 'Proceed to Uber, Bolt, or Yango below to dispatch your rider.'}
                </>
              ) : methodInfo.category === 'cash' ? (
                <>
                  Bring{' '}
                  <strong className="text-[var(--color-ink)]">
                    {formatMoney(confirmedOrder.total_pesewas)}
                  </strong>{' '}
                  in cash to Agblezaa, Spintex within {SHOP_CONFIG.cashHoldHours} hours. After that
                  your items go back on sale. Confirm pickup below once you have paid.
                </>
              ) : (
                <>
                  Approve the Mobile Money prompt for{' '}
                  <strong className="text-[var(--color-ink)]">
                    {formatMoney(confirmedOrder.total_pesewas)}
                  </strong>{' '}
                  on <strong>{confirmedOrder.momo_phone_masked ?? 'your handset'}</strong>, then
                  {isPickupOrder
                    ? ' confirm pickup below when collecting at Agblezaa, Spintex.'
                    : ' proceed to Uber, Bolt, or Yango below to book your rider.'}
                </>
              )}
            </p>
          </div>

          {/* Next Step: Delivery App OR Pickup Handover */}
          <div className="mt-5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-primary-soft)]/45 p-5 text-sm">
            {isPickupOrder ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--color-primary)]">
                    Handover Confirmation · Agblezaa, Spintex
                  </span>
                  {confirmedOrder.pickup_confirmed ? (
                    <Badge tone="success">Pickup Confirmed ✓</Badge>
                  ) : (
                    <Badge tone="warning">Awaiting Pickup Confirmation</Badge>
                  )}
                </div>

                {confirmedOrder.pickup_code && (
                  <div className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs">
                    <span className="text-[var(--color-muted)]">Handover Code:</span>
                    <strong className="font-mono text-base tracking-widest text-[var(--color-ink)]">
                      {confirmedOrder.pickup_code}
                    </strong>
                  </div>
                )}

                <p className="text-xs leading-relaxed text-[var(--color-muted)]">
                  {confirmedOrder.pickup_confirmed ? (
                    <>
                      Thank you! Our staff at <strong>Agblezaa, Spintex</strong> now see your
                      confirmation and are cleared to hand the parcel over to you or your rider.
                    </>
                  ) : (
                    <>
                      Collect at <strong>{SHOP_CONFIG.contact.location}</strong> (
                      {SHOP_CONFIG.contact.hours}).{' '}
                      <strong className="text-[var(--color-ink)]">
                        Click &ldquo;Confirm Pickup&rdquo; right when you or your rider arrive at
                        the shop
                      </strong>{' '}
                      before we hand the item over.
                    </>
                  )}
                </p>

                {!confirmedOrder.pickup_confirmed && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      disabled={confirmingPickup}
                      onClick={() => void handleConfirmHandover()}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {confirmingPickup
                        ? 'Confirming…'
                        : 'Confirm Pickup (Release to Me / My Rider)'}
                    </Button>
                    <Link
                      to={`/pickup/${confirmedOrder.order_number}`}
                      className="text-xs font-medium text-[var(--color-primary)] underline"
                    >
                      Save pickup confirmation link for later
                    </Link>
                  </div>
                )}

                {pickupConfirmError && (
                  <p className="text-xs text-[var(--color-danger)]">{pickupConfirmError}</p>
                )}

                <a
                  href={buildWhatsAppUrl(
                    `Hello De Sista's! Order ${confirmedOrder.order_number} (${confirmedOrder.guest_name}) is ready for pickup at Agblezaa, Spintex.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary)] underline"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Message us on WhatsApp when your rider is on the way
                </a>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--color-primary)]">
                    Proceed to Delivery (Greater Accra)
                  </span>
                  {selectedPlatform && (
                    <Badge tone="primary">{selectedPlatform.toUpperCase()}</Badge>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[var(--color-muted)]">
                  Choose Uber, Bolt, or Yango to open the platform with{' '}
                  <strong className="text-[var(--color-ink)]">
                    De Sista&apos;s (Agblezaa, Spintex)
                  </strong>{' '}
                  as the pickup location, then enter your destination directly on the app.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {SHOP_CONFIG.deliveryPlatforms.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlatform(p.id);
                        setDeliveryModalOpen(true);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-xs font-semibold text-[var(--color-ink)] transition-colors hover:border-[var(--color-primary)]"
                    >
                      {p.subtitle}
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Receipt items */}
          <div className="mt-6 border-t border-[var(--color-border)] pt-5">
            <h2 className="font-serif-editorial text-lg font-semibold">Order Breakdown</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {confirmedOrder.items.map((item) => (
                <li key={item.id} className="flex justify-between gap-4">
                  <span className="text-[var(--color-muted)]">
                    {item.quantity} × {item.product_name}{' '}
                    {item.unit_label && <span className="text-xs">({item.unit_label})</span>}
                  </span>
                  <span className="font-medium text-[var(--color-ink)]">
                    {formatMoney(item.line_total_pesewas)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-1.5 border-t border-[var(--color-border)] pt-3 text-sm">
              <div className="flex justify-between text-[var(--color-muted)]">
                <dt>Subtotal</dt>
                <dd>{formatMoney(confirmedOrder.subtotal_pesewas)}</dd>
              </div>
              <div className="flex justify-between text-[var(--color-muted)]">
                <dt>{getShippingZone(confirmedOrder.shipping_zone_id).name}</dt>
                <dd>{getShippingZone(confirmedOrder.shipping_zone_id).feeDisplayLabel}</dd>
              </div>
              <div className="flex justify-between pt-2 text-base font-semibold text-[var(--color-ink)]">
                <dt>Total (GHS)</dt>
                <dd>{formatMoney(confirmedOrder.total_pesewas)}</dd>
              </div>
            </dl>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/shop">
              <Button>Continue Shopping</Button>
            </Link>
            <Link to="/account">
              <Button variant="outline">View My Orders</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto flex min-h-[55vh] max-w-xl flex-col items-center justify-center px-4 text-center">
        <h1 className="font-serif-editorial text-3xl font-semibold">No items to check out</h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Add German goods to your basket before heading to checkout.
        </p>
        <Link to="/shop" className="mt-6">
          <Button>Browse the Shop</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
          {t.checkout.eyebrow} · Greater Accra
        </p>
        <h1 className="mt-1 font-serif-editorial text-3xl font-semibold sm:text-4xl">
          Pay &amp; Choose Delivery or Pick up
        </h1>
        {!user && (
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            {t.checkout.guestHintPrefix}{' '}
            <Link
              to="/login?redirect=/checkout"
              className="font-medium text-[var(--color-primary)] underline"
            >
              {t.checkout.guestHintLink}
            </Link>{' '}
            or{' '}
            <Link
              to="/signup?redirect=/checkout"
              className="font-medium text-[var(--color-primary)] underline"
            >
              create an account
            </Link>{' '}
            {t.checkout.guestHintSuffix}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-7">
          {/* 1. Contact */}
          <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <h2 className="font-serif-editorial text-xl font-semibold">1. Contact Details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="guestName" className="text-xs font-medium text-[var(--color-ink)]">
                  Full Name *
                </label>
                <Input
                  id="guestName"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="e.g. Kwame Mensah"
                  className="mt-1.5"
                />
                {errors.guestName && (
                  <p className="mt-1 text-xs text-[var(--color-danger)]">{errors.guestName}</p>
                )}
              </div>

              <div>
                <label htmlFor="guestEmail" className="text-xs font-medium text-[var(--color-ink)]">
                  Email Address *
                </label>
                <Input
                  id="guestEmail"
                  type="email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5"
                />
                {errors.guestEmail && (
                  <p className="mt-1 text-xs text-[var(--color-danger)]">{errors.guestEmail}</p>
                )}
              </div>

              <div>
                <label htmlFor="guestPhone" className="text-xs font-medium text-[var(--color-ink)]">
                  Ghana Phone Number *
                </label>
                <Input
                  id="guestPhone"
                  type="tel"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="024 123 4567"
                  className="mt-1.5"
                />
                {errors.guestPhone && (
                  <p className="mt-1 text-xs text-[var(--color-danger)]">{errors.guestPhone}</p>
                )}
              </div>
            </div>
          </section>

          {/* 2. Pay First via Mobile Money */}
          <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <h2 className="font-serif-editorial text-xl font-semibold">
              2. Payment (GHS ₵)
            </h2>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Pay by Mobile Money first, then book your rider or pick up at Agblezaa, Spintex. You
              can also pay in cash when you pick up.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {availablePaymentMethods.map((method) => {
                const active = paymentMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => choosePaymentMethod(method.id)}
                    className={cn(
                      'flex cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border px-4 py-3.5 text-sm font-semibold transition-all',
                      active
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/55 text-[var(--color-ink)] ring-1 ring-[var(--color-primary)]'
                        : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink)] hover:border-[var(--color-border-strong)]',
                    )}
                  >
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                      style={{ backgroundColor: method.accentBg, color: method.accentText }}
                    >
                      {method.category === 'cash' ? (
                        <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </span>
                    <span>{method.shortLabel}</span>
                  </button>
                );
              })}
            </div>
            {errors.paymentMethod && (
              <p className="mt-2 text-xs text-[var(--color-danger)]">{errors.paymentMethod}</p>
            )}

            {isCash ? (
              <p className="mt-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-xs leading-relaxed text-[var(--color-muted)]">
                Pay {formatMoney(totalPesewas)} in cash when you collect. We keep your items for{' '}
                <strong className="text-[var(--color-ink)]">
                  {SHOP_CONFIG.cashHoldHours} hours
                </strong>
                , then they go back on sale.
              </p>
            ) : (
              <div className="mt-4">
                <label
                  htmlFor="momoNumber"
                  className="text-xs font-semibold text-[var(--color-ink)]"
                >
                  {getPaymentMethod(paymentMethod).shortLabel} Number *
                </label>
                <Input
                  id="momoNumber"
                  type="tel"
                  value={momoNumber}
                  onChange={(e) => setMomoNumber(e.target.value)}
                  placeholder="024 123 4567"
                  className="mt-1.5"
                />
                {errors.momoNumber && (
                  <p className="mt-1 text-xs text-[var(--color-danger)]">{errors.momoNumber}</p>
                )}
              </div>
            )}

            <div className="mt-4">
              <label htmlFor="notes" className="text-xs font-medium text-[var(--color-ink)]">
                Order Notes (optional)
              </label>
              <Input
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred pickup time or gift note…"
                className="mt-1.5"
              />
            </div>
          </section>

          {/* 3. Greater Accra Fulfillment: Delivery OR Pick up (No address form needed!) */}
          <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-serif-editorial text-xl font-semibold">
                <MapPin className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                3. Delivery or Pick up
              </h2>
              <Badge tone="primary">{SHOP_CONFIG.serviceAreaLabel}</Badge>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {siteSettings.delivery_enabled && (
                <button
                  type="button"
                  onClick={chooseDelivery}
                  className={cn(
                    'flex cursor-pointer flex-col items-start rounded-[var(--radius-lg)] border p-4 text-left transition-all',
                    shippingZoneId === 'greater-accra-delivery'
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/55 ring-1 ring-[var(--color-primary)]'
                      : 'border-[var(--color-border)] bg-[var(--color-bg)] hover:border-[var(--color-border-strong)]',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-primary)] text-white">
                      <Bike className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-semibold text-[var(--color-primary)]">
                      Uber · Bolt · Yango
                    </span>
                  </div>
                  <p className="mt-3 text-base font-semibold text-[var(--color-ink)]">Delivery</p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">
                    After payment, choose Uber, Bolt, or Yango — our Agblezaa, Spintex pickup is
                    pre-set and you enter your destination on the app.
                  </p>
                </button>
              )}

              {siteSettings.pickup_enabled && (
                <button
                  type="button"
                  onClick={() => setShippingZoneId('accra-pickup')}
                  className={cn(
                    'flex cursor-pointer flex-col items-start rounded-[var(--radius-lg)] border p-4 text-left transition-all',
                    shippingZoneId === 'accra-pickup'
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/55 ring-1 ring-[var(--color-primary)]'
                      : 'border-[var(--color-border)] bg-[var(--color-bg)] hover:border-[var(--color-border-strong)]',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-primary)]">
                      <Store className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <Badge tone="success">Free</Badge>
                  </div>
                  <p className="mt-3 text-base font-semibold text-[var(--color-ink)]">Pick up</p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">
                    Collect in person or send your own rider to{' '}
                    {siteSettings.pickup_address || 'Agblezaa, Spintex'}. You confirm pickup before
                    handover.
                  </p>
                </button>
              )}
            </div>

            {shippingZoneId === 'greater-accra-delivery' ? (
              <div className="mt-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-xs leading-relaxed text-[var(--color-muted)]">
                <strong className="text-[var(--color-ink)]">How Delivery works:</strong> Pay for
                your order below first. Right after payment, the{' '}
                <strong className="text-[var(--color-ink)]">Uber / Bolt / Yango</strong> selector
                opens with <strong className="text-[var(--color-ink)]">Agblezaa, Spintex</strong> as
                the pickup location so you can enter your destination directly in the app.
              </div>
            ) : (
              <div className="mt-4 space-y-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
                    Pickup Location
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[var(--color-ink)]">
                    {SHOP_CONFIG.contact.pickupCoords.nickname}
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {SHOP_CONFIG.contact.location} · {SHOP_CONFIG.contact.hours} ·{' '}
                    {SHOP_CONFIG.contact.phone}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPickupBy('self')}
                    className={cn(
                      'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
                      pickupBy === 'self'
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-ink)]',
                    )}
                  >
                    I&apos;ll pick up myself
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickupBy('rider')}
                    className={cn(
                      'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
                      pickupBy === 'rider'
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-ink)]',
                    )}
                  >
                    I&apos;m sending my own rider
                  </button>
                </div>

                {pickupBy === 'rider' && (
                  <div>
                    <label
                      htmlFor="riderDetails"
                      className="text-xs font-medium text-[var(--color-ink)]"
                    >
                      Rider Name / Phone (optional)
                    </label>
                    <Input
                      id="riderDetails"
                      value={riderDetails}
                      onChange={(e) => setRiderDetails(e.target.value)}
                      placeholder="e.g. Kofi · 024 000 0000"
                      className="mt-1.5"
                    />
                  </div>
                )}

                <p className="text-xs text-[var(--color-muted)]">
                  {isCash ? 'After you order' : 'After payment'}, you&apos;ll get a <strong>Confirm Pickup</strong> button &amp;
                  handover code to confirm right before we release the parcel.
                </p>
              </div>
            )}
          </section>
        </div>

        {/* Right: Sticky Summary */}
        <aside className="lg:col-span-5">
          <div className="sticky top-28 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-card)]">
            <h2 className="font-serif-editorial text-xl font-semibold">Order Summary</h2>

            <ul className="mt-4 divide-y divide-[var(--color-border)]">
              {items.map((item) => (
                <li key={item.productId} className="flex items-center gap-3 py-3">
                  <img
                    src={item.image}
                    alt={item.name}
                    className="h-14 w-12 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[var(--color-ink)]">
                      {item.name}
                    </p>
                    <p className="text-xs text-[var(--color-muted)]">
                      Qty {item.quantity}
                      {item.unitLabel ? ` · ${item.unitLabel}` : ''}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-[var(--color-ink)]">
                    {formatMoney(item.pricePesewas * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>

            <dl className="mt-4 space-y-2 border-t border-[var(--color-border)] pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-[var(--color-muted)]">Subtotal</dt>
                <dd className="font-medium text-[var(--color-ink)]">{formatMoney(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-muted)]">{selectedZone.name}</dt>
                <dd className="font-medium text-[var(--color-ink)]">
                  {selectedZone.feeDisplayLabel}
                </dd>
              </div>
              <div className="flex justify-between border-t border-[var(--color-border)] pt-3 text-base font-semibold">
                <dt>Total (GHS)</dt>
                <dd className="font-serif-editorial text-2xl text-[var(--color-primary)]">
                  {formatMoney(totalPesewas)}
                </dd>
              </div>
            </dl>
            <p className="mt-1.5 text-xs text-[var(--color-muted)]">
              {SHOP_CONFIG.currency.vatLabel}.
            </p>

            {submitError && (
              <div className="mt-4 rounded-[var(--radius-sm)] bg-[var(--color-danger-bg)] p-3 text-xs text-[var(--color-danger)]">
                {submitError}
              </div>
            )}

            <Button type="submit" size="lg" disabled={submitting} className="mt-6 w-full">
              {submitting
                ? 'Processing Order…'
                : shippingZoneId === 'greater-accra-delivery'
                  ? `Pay ${formatMoney(totalPesewas)} & Proceed to Delivery`
                  : isCash
                    ? 'Reserve & Pay Cash at Pickup'
                    : `Pay ${formatMoney(totalPesewas)} & Reserve Pickup`}
            </Button>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-[var(--color-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-primary)]" />
              {isCash
                ? 'No payment is taken online'
                : 'Secured by Paystack · MTN MoMo, Telecel Cash & AT Money'}
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
