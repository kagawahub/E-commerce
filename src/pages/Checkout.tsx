import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Smartphone,
  Wine,
} from 'lucide-react';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import {
  calculateShippingPesewas,
  getPaymentMethod,
  getShippingZone,
  SHOP_CONFIG,
} from '@/config/shop';
import { useProducts } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { submitOrder } from '@/lib/dataService';
import { cn, formatMoney } from '@/lib/utils';
import { checkoutFormSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';
import {
  selectCartHasWine,
  selectCartSubtotal,
  useCartStore,
} from '@/store/cartStore';
import type { Order, PaymentMethodId } from '@/types/database';

export function CheckoutPage() {
  useDocumentMeta({ title: 'Checkout — Ghana Delivery & MoMo' });

  const items = useCartStore((s) => s.items);
  const clearCart = useCartStore((s) => s.clearCart);
  const user = useAuthStore((s) => s.user);
  const { data: catalogProducts = [] } = useProducts();

  const subtotal = selectCartSubtotal(items);
  const hasWine = selectCartHasWine(items);

  const [guestName, setGuestName] = useState(user?.fullName ?? '');
  const [guestEmail, setGuestEmail] = useState(user?.email ?? '');
  const [guestPhone, setGuestPhone] = useState(user?.phone ?? '');
  const [shippingZoneId, setShippingZoneId] = useState<string>('greater-accra');
  const [streetLine, setStreetLine] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('Accra');
  const [region, setRegion] = useState('Greater Accra');
  const [ghanaPostGps, setGhanaPostGps] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('momo_mtn');
  const [momoNumber, setMomoNumber] = useState(user?.phone ?? '');
  const [ageVerified18Plus, setAgeVerified18Plus] = useState(false);
  const [notes, setNotes] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const selectedZone = getShippingZone(shippingZoneId);
  const shippingPesewas = calculateShippingPesewas(shippingZoneId, subtotal);
  const totalPesewas = subtotal + shippingPesewas;

  const productLookup = useMemo(
    () => new Map(catalogProducts.map((p) => [p.id, p])),
    [catalogProducts],
  );

  function handleZoneChange(zoneId: string) {
    setShippingZoneId(zoneId);
    const zone = getShippingZone(zoneId);
    if (!zone.allowsCod && paymentMethod === 'cash_on_delivery') {
      setPaymentMethod('momo_mtn');
    }
    if (zoneId === 'accra-pickup') {
      setCity('Accra');
      setRegion('Greater Accra');
      if (!streetLine) setStreetLine('Accra Showroom Pickup — East Legon');
    } else if (zoneId === 'ashanti-kumasi') {
      setCity('Kumasi');
      setRegion('Ashanti Region');
    } else if (zoneId === 'central-western') {
      setCity('Takoradi');
      setRegion('Western Region');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setSubmitError(null);

    const parsed = checkoutFormSchema.safeParse({
      guestName,
      guestEmail,
      guestPhone,
      shippingZoneId,
      streetLine,
      landmark,
      city,
      region,
      ghanaPostGps,
      paymentMethod,
      momoNumber,
      ageVerified18Plus,
      notes,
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

      const created = await submitOrder({
        checkout: parsed.data,
        items: orderItems,
        customerId: user?.id ?? null,
      });

      setConfirmedOrder(created);
      clearCart();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to place your order');
    } finally {
      setSubmitting(false);
    }
  }

  // Confirmation view
  if (confirmedOrder) {
    const methodInfo = getPaymentMethod(confirmedOrder.payment_method);
    const isMomo = methodInfo.category === 'momo';

    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-7 shadow-[var(--shadow-card)] sm:p-10">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-success-bg)] text-[var(--color-success)]">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </div>

          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
            Order Received
          </p>
          <h1 className="mt-1 font-serif-editorial text-3xl font-semibold text-[var(--color-ink)]">
            Medaase, {confirmedOrder.guest_name}!
          </h1>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            Your order reference is{' '}
            <strong className="font-semibold text-[var(--color-ink)]">
              {confirmedOrder.order_number}
            </strong>
            . A receipt copy has been prepared for <strong>{confirmedOrder.guest_email}</strong>.
          </p>

          {/* Payment instructions */}
          <div className="mt-6 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
                {methodInfo.label}
              </span>
              <Badge tone={isMomo ? 'accent' : 'success'}>
                {isMomo ? 'MoMo Prompt Pending' : 'Cash on Delivery'}
              </Badge>
            </div>
            {isMomo ? (
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-muted)]">
                A Mobile Money approval prompt for{' '}
                <strong className="text-[var(--color-ink)]">
                  {formatMoney(confirmedOrder.total_pesewas)}
                </strong>{' '}
                is queued for <strong>{confirmedOrder.momo_phone_masked ?? 'your handset'}</strong>.
                Approve the prompt on your phone to confirm dispatch. (In demo mode, no real debit
                occurs.)
              </p>
            ) : (
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-muted)]">
                Please prepare{' '}
                <strong className="text-[var(--color-ink)]">
                  {formatMoney(confirmedOrder.total_pesewas)}
                </strong>{' '}
                in Ghana Cedis cash for our rider or pickup counter. Our team will call{' '}
                <strong>{confirmedOrder.guest_phone}</strong> before dispatch.
              </p>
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
                    <span className="text-xs">({item.unit_label})</span>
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
                <dt>Delivery ({getShippingZone(confirmedOrder.shipping_zone_id).name})</dt>
                <dd>
                  {confirmedOrder.shipping_pesewas === 0
                    ? 'Free'
                    : formatMoney(confirmedOrder.shipping_pesewas)}
                </dd>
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
          Secure Ghana Checkout
        </p>
        <h1 className="mt-1 font-serif-editorial text-3xl font-semibold sm:text-4xl">
          Delivery &amp; Payment
        </h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Check out as a guest or{' '}
          <Link to="/account" className="font-medium text-[var(--color-primary)] underline">
            sign in
          </Link>{' '}
          to save your delivery details.
        </p>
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

          {/* 2. Ghana Delivery Zone & Address */}
          <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <h2 className="flex items-center gap-2 font-serif-editorial text-xl font-semibold">
              <MapPin className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
              2. Delivery Zone &amp; Address
            </h2>

            <div className="mt-4 space-y-2.5">
              {SHOP_CONFIG.shippingZones.map((zone) => {
                const blockedForWine = hasWine && !zone.allowsAlcohol;
                const fee = calculateShippingPesewas(zone.id, subtotal);
                return (
                  <label
                    key={zone.id}
                    className={cn(
                      'flex cursor-pointer items-start justify-between gap-4 rounded-[var(--radius-md)] border p-4 transition-colors',
                      shippingZoneId === zone.id
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/50'
                        : 'border-[var(--color-border)] hover:border-[var(--color-border-strong)]',
                      blockedForWine && 'opacity-60',
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="shippingZone"
                        checked={shippingZoneId === zone.id}
                        onChange={() => handleZoneChange(zone.id)}
                        className="mt-1 accent-[var(--color-primary)]"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[var(--color-ink)]">{zone.name}</p>
                        <p className="text-xs text-[var(--color-muted)]">{zone.regionLabel}</p>
                        <p className="mt-0.5 text-xs text-[var(--color-primary)]">
                          {zone.eta}
                          {zone.allowsCod ? ' · Cash on Delivery available' : ' · MoMo prepaid only'}
                        </p>
                        {blockedForWine && (
                          <p className="mt-1 text-xs font-medium text-[var(--color-wine)]">
                            Wine delivery unavailable in this zone
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-[var(--color-ink)]">
                      {fee === 0 ? 'Free' : formatMoney(fee)}
                    </span>
                  </label>
                );
              })}
            </div>
            {errors.shippingZoneId && (
              <p className="mt-2 text-xs text-[var(--color-danger)]">{errors.shippingZoneId}</p>
            )}

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="streetLine" className="text-xs font-medium text-[var(--color-ink)]">
                  Street Address / House Number *
                </label>
                <Input
                  id="streetLine"
                  value={streetLine}
                  onChange={(e) => setStreetLine(e.target.value)}
                  placeholder="e.g. 14 Boundary Road, East Legon"
                  className="mt-1.5"
                />
                {errors.streetLine && (
                  <p className="mt-1 text-xs text-[var(--color-danger)]">{errors.streetLine}</p>
                )}
              </div>

              <div>
                <label htmlFor="landmark" className="text-xs font-medium text-[var(--color-ink)]">
                  Nearest Landmark (helpful for riders)
                </label>
                <Input
                  id="landmark"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g. Opposite A&C Mall"
                  className="mt-1.5"
                />
              </div>

              <div>
                <label htmlFor="ghanaPostGps" className="text-xs font-medium text-[var(--color-ink)]">
                  GhanaPostGPS Digital Address
                </label>
                <Input
                  id="ghanaPostGps"
                  value={ghanaPostGps}
                  onChange={(e) => setGhanaPostGps(e.target.value)}
                  placeholder="e.g. GD-042-8190"
                  className="mt-1.5"
                />
              </div>

              <div>
                <label htmlFor="city" className="text-xs font-medium text-[var(--color-ink)]">
                  City / Neighbourhood *
                </label>
                <Input
                  id="city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1.5"
                />
                {errors.city && (
                  <p className="mt-1 text-xs text-[var(--color-danger)]">{errors.city}</p>
                )}
              </div>

              <div>
                <label htmlFor="region" className="text-xs font-medium text-[var(--color-ink)]">
                  Region *
                </label>
                <Input
                  id="region"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="mt-1.5"
                />
              </div>
            </div>
          </section>

          {/* 3. Payment Method (Ghana Mobile Money & Cash) */}
          <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <h2 className="font-serif-editorial text-xl font-semibold">
              3. Payment Method (GHS ₵)
            </h2>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Pay instantly via Ghana Mobile Money or in cash on delivery (Greater Accra &amp;
              Pickup).
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {SHOP_CONFIG.paymentMethods.map((method) => {
                const codUnavailable =
                  method.id === 'cash_on_delivery' && !selectedZone.allowsCod;
                const active = paymentMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    disabled={codUnavailable}
                    onClick={() => setPaymentMethod(method.id)}
                    className={cn(
                      'flex cursor-pointer flex-col items-start rounded-[var(--radius-md)] border p-4 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50',
                      active
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/50 ring-1 ring-[var(--color-primary)]'
                        : 'border-[var(--color-border)] bg-[var(--color-bg)] hover:border-[var(--color-border-strong)]',
                    )}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        style={{ backgroundColor: method.accentBg, color: method.accentText }}
                      >
                        {method.category === 'momo' ? (
                          <Smartphone className="h-3 w-3" />
                        ) : (
                          <Banknote className="h-3 w-3" />
                        )}
                        {method.shortLabel}
                      </span>
                    </div>
                    <p className="mt-2.5 text-sm font-semibold text-[var(--color-ink)]">
                      {method.label}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">
                      {codUnavailable
                        ? 'Available for Greater Accra & Accra Pickup only.'
                        : method.description}
                    </p>
                  </button>
                );
              })}
            </div>
            {errors.paymentMethod && (
              <p className="mt-2 text-xs text-[var(--color-danger)]">{errors.paymentMethod}</p>
            )}

            {paymentMethod !== 'cash_on_delivery' && (
              <div className="mt-5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                <label htmlFor="momoNumber" className="text-xs font-semibold text-[var(--color-ink)]">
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
                <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                  Keep your handset nearby—you&apos;ll receive a MoMo PIN authorization prompt once
                  you confirm.
                </p>
                {errors.momoNumber && (
                  <p className="mt-1 text-xs text-[var(--color-danger)]">{errors.momoNumber}</p>
                )}
              </div>
            )}

            {/* Delivery Notes */}
            <div className="mt-5">
              <label htmlFor="notes" className="text-xs font-medium text-[var(--color-ink)]">
                Delivery Notes (optional)
              </label>
              <Input
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Gate code, preferred delivery window, or gift note…"
                className="mt-1.5"
              />
            </div>
          </section>

          {/* Mandatory 18+ Alcohol Confirmation */}
          {hasWine && (
            <section className="rounded-[var(--radius-xl)] border border-[#E7C6CE] bg-[var(--color-wine-soft)] p-5">
              <div className="flex items-start gap-3">
                <Wine className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-wine)]" />
                <div>
                  <h2 className="font-serif-editorial text-lg font-semibold text-[var(--color-wine)]">
                    Age Verification Required (18+)
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--color-wine)]/90">
                    {SHOP_CONFIG.compliance.alcoholNotice}
                  </p>
                  <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm font-medium text-[var(--color-ink)]">
                    <input
                      type="checkbox"
                      checked={ageVerified18Plus}
                      onChange={(e) => setAgeVerified18Plus(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-[var(--color-wine)]"
                    />
                    <span>
                      I confirm that I am at least 18 years old and eligible to purchase German wine
                      in Ghana.
                    </span>
                  </label>
                  {errors.ageVerified18Plus && (
                    <p className="mt-1.5 text-xs font-medium text-[var(--color-danger)]">
                      {errors.ageVerified18Plus}
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}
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
                      Qty {item.quantity} · {item.unitLabel}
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
                  {shippingPesewas === 0 ? 'Free' : formatMoney(shippingPesewas)}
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
                ? 'Placing Order…'
                : paymentMethod === 'cash_on_delivery'
                  ? `Place Cash Order · ${formatMoney(totalPesewas)}`
                  : `Pay with ${getPaymentMethod(paymentMethod).shortLabel} · ${formatMoney(totalPesewas)}`}
            </Button>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-[var(--color-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-primary)]" />
              Server-validated pricing &amp; order security
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
