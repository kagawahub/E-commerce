import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  Bike,
  CheckCircle2,
  ExternalLink,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Store,
} from 'lucide-react';
import { DeliveryPlatformModal } from '@/components/shop/DeliveryPlatformModal';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import {
  buildDeliveryPlatformUrl,
  calculateShippingPesewas,
  getPaymentMethod,
  getShippingZone,
  SHOP_CONFIG,
  type DeliveryPlatformId,
} from '@/config/shop';
import { useProducts } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { useI18n } from '@/i18n/useI18n';
import { confirmOrderPickup, submitOrder } from '@/lib/dataService';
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
  useDocumentMeta({ title: 'Checkout — Greater Accra Delivery & Pickup' });

  const items = useCartStore((s) => s.items);
  const clearCart = useCartStore((s) => s.clearCart);
  const user = useAuthStore((s) => s.user);
  const { data: catalogProducts = [] } = useProducts();

  const subtotal = selectCartSubtotal(items);
  const hasWine = selectCartHasWine(items);

  const [guestName, setGuestName] = useState(user?.fullName ?? '');
  const [guestEmail, setGuestEmail] = useState(user?.email ?? '');
  const [guestPhone, setGuestPhone] = useState(user?.phone ?? '');
  const [shippingZoneId, setShippingZoneId] = useState<'greater-accra-delivery' | 'accra-pickup'>(
    'greater-accra-delivery',
  );
  const [streetLine, setStreetLine] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('Accra');
  const [ghanaPostGps, setGhanaPostGps] = useState('');

  // Greater Accra Delivery (Uber / Bolt / Yango) modal & selection
  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false);
  const [deliveryPlatform, setDeliveryPlatform] = useState<DeliveryPlatformId | null>(null);
  const [destinationCoords, setDestinationCoords] = useState<{ lat: number; lng: number } | undefined>(
    undefined,
  );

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
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [confirmedPlatform, setConfirmedPlatform] = useState<DeliveryPlatformId | null>(null);

  const selectedZone = getShippingZone(shippingZoneId);
  const shippingPesewas = calculateShippingPesewas(shippingZoneId, subtotal);
  const totalPesewas = subtotal + shippingPesewas;

  const productLookup = useMemo(
    () => new Map(catalogProducts.map((p) => [p.id, p])),
    [catalogProducts],
  );

  function selectDeliveryMode() {
    setShippingZoneId('greater-accra-delivery');
    if (streetLine.startsWith('Showroom Pickup')) {
      setStreetLine('');
    }
    setDeliveryModalOpen(true);
  }

  function selectPickupMode() {
    setShippingZoneId('accra-pickup');
    setCity('Accra');
    if (!streetLine.trim()) {
      setStreetLine("Showroom Pickup — De Sista's, Agblezaa, Spintex");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setSubmitError(null);

    const effectiveStreet =
      shippingZoneId === 'accra-pickup'
        ? "Showroom Pickup — De Sista's, Agblezaa, Spintex"
        : streetLine;

    const noteParts: string[] = [];
    if (shippingZoneId === 'greater-accra-delivery' && deliveryPlatform) {
      noteParts.push(`Delivery platform: ${deliveryPlatform.toUpperCase()}`);
    }
    if (shippingZoneId === 'accra-pickup') {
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
      landmark,
      city: city || 'Accra',
      region: 'Greater Accra',
      ghanaPostGps,
      deliveryPlatform,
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

      const created = await submitOrder({
        checkout: parsed.data,
        items: orderItems,
        customerId: user?.id ?? null,
      });

      setConfirmedPlatform(deliveryPlatform);
      setConfirmedOrder(created);
      clearCart();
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

  // Confirmation view
  if (confirmedOrder) {
    const methodInfo = getPaymentMethod(confirmedOrder.payment_method);
    const isMomo = methodInfo.category === 'momo';
    const isPickupOrder = confirmedOrder.shipping_zone_id === 'accra-pickup';
    const destDisplay = [
      confirmedOrder.shipping_address.streetLine,
      confirmedOrder.shipping_address.city,
    ]
      .filter(Boolean)
      .join(', ');

    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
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

          {/* Fulfillment summary & quick dispatch / pickup CTA */}
          <div className="mt-5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-primary-soft)]/45 p-4 text-sm">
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
                        Click &ldquo;Confirm Pickup&rdquo; right when you or your rider arrive at the
                        shop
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
              <div className="space-y-2.5">
                <p className="font-semibold text-[var(--color-primary)]">
                  Greater Accra Rider Dispatch
                  {confirmedPlatform ? ` · ${confirmedPlatform.toUpperCase()}` : ''}
                </p>
                <p className="text-xs text-[var(--color-muted)]">
                  Pickup: <strong>Agblezaa, Spintex</strong> → Destination:{' '}
                  <strong>{destDisplay}</strong>
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {SHOP_CONFIG.deliveryPlatforms.map((p) => (
                    <a
                      key={p.id}
                      href={buildDeliveryPlatformUrl(p.id, {
                        address: destDisplay,
                        lat: destinationCoords?.lat,
                        lng: destinationCoords?.lng,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-primary)]"
                    >
                      Open {p.name}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Payment instructions */}
          <div className="mt-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
                {methodInfo.label}
              </span>
              <Badge tone={isMomo ? 'accent' : 'success'}>
                {isMomo ? 'MoMo Prompt Pending' : 'Cash on Delivery / Pickup'}
              </Badge>
            </div>
            {isMomo ? (
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-muted)]">
                A Mobile Money approval prompt for{' '}
                <strong className="text-[var(--color-ink)]">
                  {formatMoney(confirmedOrder.total_pesewas)}
                </strong>{' '}
                is queued for <strong>{confirmedOrder.momo_phone_masked ?? 'your handset'}</strong>.
                Approve the prompt on your phone to confirm dispatch.
              </p>
            ) : (
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-muted)]">
                Please prepare{' '}
                <strong className="text-[var(--color-ink)]">
                  {formatMoney(confirmedOrder.total_pesewas)}
                </strong>{' '}
                in Ghana Cedis cash. Our team can reach you at{' '}
                <strong>{confirmedOrder.guest_phone}</strong>.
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
          {t.checkout.title}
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

      {/* Uber / Bolt / Yango Modal */}
      <DeliveryPlatformModal
        open={deliveryModalOpen}
        onOpenChange={setDeliveryModalOpen}
        destinationAddress={streetLine}
        onDestinationChange={(next) => setStreetLine(next)}
        selectedPlatform={deliveryPlatform}
        onSelectPlatform={(platform, coords) => {
          setDeliveryPlatform(platform);
          if (coords) setDestinationCoords(coords);
        }}
      />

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

          {/* 2. Greater Accra Fulfillment: Delivery (Uber/Bolt/Yango) OR Pick up */}
          <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-serif-editorial text-xl font-semibold">
                <MapPin className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                2. Delivery or Pick up
              </h2>
              <Badge tone="primary">{SHOP_CONFIG.serviceAreaLabel}</Badge>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {/* Option A: Delivery (opens Uber/Bolt/Yango modal) */}
              <button
                type="button"
                onClick={selectDeliveryMode}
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
                  Greater Accra rider dispatch from Agblezaa, Spintex via Uber, Bolt, or Yango.
                </p>
              </button>

              {/* Option B: Pick up */}
              <button
                type="button"
                onClick={selectPickupMode}
                className={cn(
                  'flex cursor-pointer flex-col items-start rounded-[var(--radius-lg)] border p-4 text-left transition-all',
                  shippingZoneId === 'accra-pickup'
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/55 ring-1 ring-[var(--color-primary)]'
                    : 'border-[var(--color-border)] bg-[var(--color-bg)] hover:border-[var(--color-border-strong)]',
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[#7C5F17]">
                    <Store className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <Badge tone="success">Free</Badge>
                </div>
                <p className="mt-3 text-base font-semibold text-[var(--color-ink)]">Pick up</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">
                  Collect in person or send your own rider to Agblezaa, Spintex.
                </p>
              </button>
            </div>

            {/* Dynamic Delivery Details vs Pickup Confirmation Panel */}
            {shippingZoneId === 'greater-accra-delivery' ? (
              <div className="mt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
                      {deliveryPlatform
                        ? `Selected Rider Platform: ${deliveryPlatform.toUpperCase()}`
                        : 'Select Rider App (Uber, Bolt, or Yango)'}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                      Pickup: <strong>Agblezaa, Spintex</strong> → Your Greater Accra destination
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={deliveryPlatform ? 'outline' : 'primary'}
                    onClick={() => setDeliveryModalOpen(true)}
                  >
                    {deliveryPlatform ? 'Open / Change App' : 'Choose Uber / Bolt / Yango'}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="streetLine"
                      className="text-xs font-medium text-[var(--color-ink)]"
                    >
                      Your Greater Accra Destination Address *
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
                      Nearest Landmark (optional)
                    </label>
                    <Input
                      id="landmark"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="e.g. Near A&C Mall"
                      className="mt-1.5"
                    />
                  </div>

                  <div>
                    <label htmlFor="city" className="text-xs font-medium text-[var(--color-ink)]">
                      Neighbourhood / Area *
                    </label>
                    <Input
                      id="city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. East Legon, Osu, Tema, Spintex"
                      className="mt-1.5"
                    />
                    {errors.city && (
                      <p className="mt-1 text-xs text-[var(--color-danger)]">{errors.city}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="ghanaPostGps"
                      className="text-xs font-medium text-[var(--color-ink)]"
                    >
                      GhanaPostGPS (optional)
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
                    <label htmlFor="region" className="text-xs font-medium text-[var(--color-ink)]">
                      Region
                    </label>
                    <Input id="region" value="Greater Accra" disabled className="mt-1.5" />
                  </div>
                </div>
              </div>
            ) : (
              /* Pick up panel with Confirm Pickup button */
              <div className="mt-5 space-y-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-5">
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

                {/* Self pickup vs sending own rider */}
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
                    <label htmlFor="riderDetails" className="text-xs font-medium text-[var(--color-ink)]">
                      Rider Name / Phone (optional — helps us hand over safely)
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

                {/* Handover explanation (confirmation happens at handover) */}
                <div className="rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 text-xs leading-relaxed text-[var(--color-muted)]">
                  <strong className="text-[var(--color-ink)]">How handover works:</strong> After
                  placing your order, you&apos;ll receive a <strong>Confirm Pickup</strong> button
                  and handover code. Only tap it right when you or your rider are at our Agblezaa,
                  Spintex counter to release the parcel safely.
                </div>
              </div>
            )}
          </section>

          {/* 3. Payment Method (Ghana Mobile Money & Cash) */}
          <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <h2 className="font-serif-editorial text-xl font-semibold">
              3. Payment Method (GHS ₵)
            </h2>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Pay instantly via Ghana Mobile Money or in cash on delivery / pickup.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {SHOP_CONFIG.paymentMethods.map((method) => {
                const active = paymentMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setPaymentMethod(method.id)}
                    className={cn(
                      'flex cursor-pointer flex-col items-start rounded-[var(--radius-md)] border p-4 text-left transition-all',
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
                      {method.description}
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
                Order Notes (optional)
              </label>
              <Input
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred pickup time, gate code, or gift note…"
                className="mt-1.5"
              />
            </div>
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
                <dt className="text-[var(--color-muted)]">
                  {selectedZone.name}
                  {shippingZoneId === 'greater-accra-delivery' && deliveryPlatform
                    ? ` (${deliveryPlatform.toUpperCase()})`
                    : ''}
                </dt>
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
                ? 'Placing Order…'
                : paymentMethod === 'cash_on_delivery'
                  ? `Place Order · ${formatMoney(totalPesewas)}`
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
