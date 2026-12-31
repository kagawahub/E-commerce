import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Zap,
} from 'lucide-react';
import { ProductCard } from '@/components/shop/ProductCard';
import { Badge, Button, Skeleton } from '@/components/ui/Primitives';
import { useFlashSales, useProduct, useProducts } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { translateBadge, translateCategory } from '@/i18n/translations';
import { useI18n } from '@/i18n/useI18n';
import { getEffectiveProductDeal } from '@/lib/flashSales';
import { buildWhatsAppUrl, cn, formatMoney, formatUnitPrice } from '@/lib/utils';
import { useCartStore } from '@/store/cartStore';

export function ProductPage() {
  const { locale, t } = useI18n();
  const { slug } = useParams<{ slug: string }>();
  const { data: product, isLoading } = useProduct(slug);
  const { data: flashSales } = useFlashSales();
  const { data: relatedAll = [] } = useProducts({
    categorySlug: product?.category_slug,
  });

  const addItem = useCartStore((s) => s.addItem);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [justAdded, setJustAdded] = useState(false);
  const addTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (addTimerRef.current !== null) window.clearTimeout(addTimerRef.current);
    };
  }, []);

  const activeDeal = product ? getEffectiveProductDeal(product, flashSales, nowMs) : null;
  const effectivePricePesewas = activeDeal
    ? activeDeal.salePricePesewas
    : (product?.price_pesewas ?? 0);

  const flashEndsMs = activeDeal?.kind === 'flash' && activeDeal.endsAt
    ? new Date(activeDeal.endsAt).getTime()
    : 0;

  useEffect(() => {
    if (!flashEndsMs || Date.now() >= flashEndsMs) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [flashEndsMs]);

  const flashCountdownText = useMemo(() => {
    if (!flashEndsMs || flashEndsMs <= nowMs) return null;
    const totalSec = Math.max(0, Math.floor((flashEndsMs - nowMs) / 1000));
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return days > 0
      ? `${days}d : ${pad(hours)}h : ${pad(mins)}m : ${pad(secs)}s`
      : `${pad(hours)}h : ${pad(mins)}m : ${pad(secs)}s`;
  }, [flashEndsMs, nowMs]);

  const jsonLd = useMemo(() => {
    if (!product) return null;
    return {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      brand: { '@type': 'Brand', name: product.brand },
      description: product.description,
      image: product.images,
      offers: {
        '@type': 'Offer',
        priceCurrency: 'GHS',
        price: (effectivePricePesewas / 100).toFixed(2),
        availability:
          product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      },
    };
  }, [product, effectivePricePesewas]);

  useDocumentMeta({
    title: product ? `${product.brand} ${product.name}` : 'Product Details',
    description: product?.short_description,
    jsonLd,
  });

  const related = useMemo(
    () => relatedAll.filter((p) => p.slug !== slug).slice(0, 4),
    [relatedAll, slug],
  );

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          <Skeleton className="aspect-[4/5] lg:col-span-6" />
          <div className="space-y-4 lg:col-span-6">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-10 w-3/4" />
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-12 w-56" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-accent)]">
          Product Not Found
        </p>
        <h1 className="mt-2 font-serif-editorial text-3xl font-semibold">
          This item is no longer on the shelf
        </h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          It may have sold out or moved to a new listing. Browse our full German collection below.
        </p>
        <Link to="/shop" className="mt-6">
          <Button>Return to Shop</Button>
        </Link>
      </div>
    );
  }

  const activeImage = product.images[selectedImageIdx] ?? product.images[0] ?? '/images/cat-food.jpg';
  const unitPriceText = formatUnitPrice(product.unit_price_pesewas, product.unit_price_basis);
  const isWine = product.attributes.kind === 'wine';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-xs text-[var(--color-muted)]">
        <Link to="/" className="hover:text-[var(--color-primary)]">
          Home
        </Link>
        <span>/</span>
        <Link
          to={`/category/${product.category_slug}`}
          className="capitalize hover:text-[var(--color-primary)]"
        >
          {product.category_slug.replace('-', ' ')}
        </Link>
        <span>/</span>
        <span className="truncate font-medium text-[var(--color-ink)]">{product.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
        {/* Left: Product Imagery */}
        <div className="lg:col-span-6">
          <div className="overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)]">
            <img
              src={activeImage}
              alt={`${product.brand} ${product.name}`}
              className="aspect-[4/5] w-full object-cover"
            />
          </div>

          {product.images.length > 1 && (
            <div className="mt-3.5 flex gap-3">
              {product.images.map((img, i) => (
                <button
                  key={`${img}-${i}`}
                  type="button"
                  onClick={() => setSelectedImageIdx(i)}
                  aria-label={`View image ${i + 1}`}
                  className={cn(
                    'h-20 w-16 cursor-pointer overflow-hidden rounded-[var(--radius-sm)] border-2 transition-all',
                    selectedImageIdx === i
                      ? 'border-[var(--color-primary)]'
                      : 'border-transparent opacity-70 hover:opacity-100',
                  )}
                >
                  <img src={img} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Product Purchase & Compliance Details */}
        <div className="flex flex-col lg:col-span-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-primary)]">
              {product.brand}
            </span>
            {activeDeal && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#14532D] px-2.5 py-0.5 text-[11px] font-bold text-white">
                {activeDeal.kind === 'flash' && (
                  <Zap className="h-3 w-3 fill-[#4ADE80] text-[#4ADE80]" aria-hidden="true" />
                )}
                {activeDeal.kind === 'flash'
                  ? `Flash Sale -${activeDeal.discountPct}%`
                  : `-${activeDeal.discountPct}% OFF`}
              </span>
            )}
            {flashCountdownText && (
              <span
                role="timer"
                aria-live="off"
                className="inline-flex items-center gap-1 rounded-full border border-[#86EFAC] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#14532D]"
              >
                <Clock className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                Ends in {flashCountdownText}
              </span>
            )}
            {product.tags
              .filter((tag) => tag !== '18+')
              .map((tag) => (
                <Badge
                  key={tag}
                  tone={
                    tag === 'Neu' || tag === 'New'
                      ? 'primary'
                      : tag === 'Bestseller'
                        ? 'accent'
                        : 'neutral'
                  }
                >
                  {translateBadge(tag, locale)}
                </Badge>
              ))}
          </div>

          <h1 className="mt-3 font-serif-editorial text-3xl font-semibold leading-tight text-[var(--color-ink)] sm:text-4xl">
            {product.name}
          </h1>

          <p className="mt-2 text-sm text-[var(--color-muted)]">{product.unit_label}</p>

          {/* Price Block */}
          <div className="mt-5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="font-serif-editorial text-3xl font-semibold text-[var(--color-ink)]">
                  {formatMoney(effectivePricePesewas)}
                </span>
                {activeDeal && (
                  <>
                    <span className="text-base font-medium text-[var(--color-muted)] line-through">
                      {formatMoney(product.price_pesewas)}
                    </span>
                    <span className="rounded-md bg-[#16A34A] px-2 py-0.5 text-xs font-bold text-white">
                      -{activeDeal.discountPct}% OFF
                    </span>
                  </>
                )}
                {!activeDeal && unitPriceText && (
                  <span className="text-xs text-[var(--color-muted)]">
                    ({unitPriceText})
                  </span>
                )}
              </div>
              <Badge tone={product.stock > 0 ? 'success' : 'warning'}>
                {product.stock > 5
                  ? t.product.inStockAccra
                  : product.stock > 0
                    ? t.product.onlyLeft.replace('{n}', String(product.stock))
                    : t.product.outOfStock}
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-[var(--color-muted)]">{t.product.vatIncluded}</p>

            {/* Quantity + Add to Basket */}
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <div className="inline-flex h-12 items-center justify-between rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-2 sm:w-36">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--color-surface-subtle)]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="text-sm font-semibold">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(product.stock || 99, q + 1))}
                  aria-label="Increase quantity"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--color-surface-subtle)]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <motion.div
                className="flex-1"
                animate={justAdded ? { scale: [1, 1.04, 1] } : { scale: 1 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              >
                <Button
                  type="button"
                  size="lg"
                  variant={isWine ? 'wine' : 'primary'}
                  disabled={product.stock <= 0}
                  onClick={() => {
                    if (justAdded) return;
                    addItem({ ...product, price_pesewas: effectivePricePesewas }, quantity);
                    setJustAdded(true);
                    if (addTimerRef.current !== null) window.clearTimeout(addTimerRef.current);
                    addTimerRef.current = window.setTimeout(() => {
                      setJustAdded(false);
                    }, 1300);
                  }}
                  className={cn(
                    'w-full overflow-hidden',
                    justAdded &&
                      'pointer-events-none !bg-gradient-to-r !from-[#15803D] !to-[#16A34A] !text-white shadow-[0_8px_24px_-6px_rgba(22,163,74,0.65)]',
                  )}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {justAdded ? (
                      <motion.span
                        key="added"
                        initial={{ opacity: 0, y: 10, scale: 0.85 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -10, scale: 0.9 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                        className="inline-flex items-center gap-2 font-bold"
                      >
                        <motion.span
                          initial={{ scale: 0, rotate: -25 }}
                          animate={{ scale: [0, 1.3, 1], rotate: 0 }}
                          transition={{ duration: 0.4 }}
                          aria-hidden="true"
                        >
                          ✅
                        </motion.span>
                        Added to Basket!
                      </motion.span>
                    ) : (
                      <motion.span
                        key="idle"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.18 }}
                        className="inline-flex items-center gap-2"
                      >
                        <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                        {t.product.addToBasket} — {formatMoney(effectivePricePesewas * quantity)}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </Button>
              </motion.div>
            </div>

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-[var(--color-border)] pt-3.5 text-xs text-[var(--color-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                {t.product.deliveryBullet}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                {t.product.paymentBullet}
              </span>
              <a
                href={buildWhatsAppUrl(
                  locale === 'de'
                    ? `Hallo De Sista's! Ist "${product.name}" (${formatMoney(product.price_pesewas)}) aktuell verfügbar?`
                    : `Hello De Sista's! I have a quick question about "${product.name}" (${formatMoney(product.price_pesewas)}).`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[var(--color-primary)] underline-offset-4 hover:underline"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                {locale === 'de' ? 'Per WhatsApp fragen' : 'Ask on WhatsApp'}
              </a>
            </div>
          </div>

          {/* Description */}
          <div className="mt-6">
            <h2 className="font-serif-editorial text-lg font-semibold text-[var(--color-ink)]">
              {t.product.aboutItem}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
              {product.description}
            </p>
          </div>

          {/* CATEGORY-SPECIFIC STRUCTURED COMPLIANCE & SPECS */}
          <div className="mt-6 space-y-4">
            {product.attributes.kind === 'food' && (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif-editorial text-base font-semibold">
                    Ingredients &amp; Allergen Information
                  </h3>
                  <span className="text-xs text-[var(--color-muted)]">
                    Origin: {product.attributes.origin}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[var(--color-ink)]">
                  <strong className="font-semibold">Ingredients: </strong>
                  {product.attributes.ingredients}
                </p>

                <div className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-[#ECD6BA] bg-[var(--color-cat-food-bg)] p-3 text-xs text-[var(--color-cat-food)]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div>
                    <span className="font-semibold">Allergens: </span>
                    {product.attributes.allergens.join(' · ')}
                  </div>
                </div>

                {product.attributes.dietary.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {product.attributes.dietary.map((flag) => (
                      <Badge key={flag} tone="success" className="capitalize">
                        <Check className="h-3 w-3" />
                        {flag}
                      </Badge>
                    ))}
                  </div>
                )}

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                    Nutrition per 100 g
                  </p>
                  <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                    {Object.entries(product.attributes.nutritionPer100g).map(([k, v]) => (
                      <div
                        key={k}
                        className="rounded-lg bg-[var(--color-bg)] px-3 py-2 border border-[var(--color-border)]"
                      >
                        <dt className="capitalize text-[var(--color-muted)]">{k}</dt>
                        <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            )}

            {product.attributes.kind === 'wine' && (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
                <h3 className="font-serif-editorial text-base font-semibold">
                  Cellar Profile &amp; Tasting Notes
                </h3>
                <dl className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
                  <div className="rounded-lg bg-[var(--color-bg)] p-3 border border-[var(--color-border)]">
                    <dt className="text-[var(--color-muted)]">Region</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">
                      {product.attributes.region}, Germany
                    </dd>
                  </div>
                  <div className="rounded-lg bg-[var(--color-bg)] p-3 border border-[var(--color-border)]">
                    <dt className="text-[var(--color-muted)]">Grape</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">
                      {product.attributes.grape}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-[var(--color-bg)] p-3 border border-[var(--color-border)]">
                    <dt className="text-[var(--color-muted)]">Vintage</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">
                      {product.attributes.vintage}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-[var(--color-bg)] p-3 border border-[var(--color-border)]">
                    <dt className="text-[var(--color-muted)]">{t.product.style}</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">
                      {t.sweetness[product.attributes.sweetness]}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-[var(--color-bg)] p-3 border border-[var(--color-border)]">
                    <dt className="text-[var(--color-muted)]">Alcohol (ABV)</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">
                      {product.attributes.abv}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-[var(--color-bg)] p-3 border border-[var(--color-border)]">
                    <dt className="text-[var(--color-muted)]">Bottle Volume</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">
                      {product.attributes.volumeMl} ml
                    </dd>
                  </div>
                </dl>

                <div className="space-y-2 text-xs">
                  <p>
                    <strong className="font-semibold text-[var(--color-ink)]">Tasting notes: </strong>
                    <span className="text-[var(--color-muted)]">
                      {product.attributes.tastingNotes.join(' · ')}
                    </span>
                  </p>
                  <p>
                    <strong className="font-semibold text-[var(--color-ink)]">Table pairings: </strong>
                    <span className="text-[var(--color-muted)]">
                      {product.attributes.pairings.join(' · ')}
                    </span>
                  </p>
                  <p className="text-[var(--color-wine)]">
                    <strong>Allergen notice: </strong>
                    {product.attributes.allergens.join(', ')}
                  </p>
                </div>
              </div>
            )}

            {product.attributes.kind === 'laundry' && (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3 text-xs">
                <h3 className="font-serif-editorial text-base font-semibold">
                  Wash Performance &amp; Care Details
                </h3>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="laundry">{product.attributes.washes} Washes</Badge>
                  <Badge tone="neutral">Scent: {product.attributes.scent}</Badge>
                  {product.attributes.ecoFriendly && <Badge tone="success">Eco-Minded Formula</Badge>}
                  {product.attributes.sensitiveSkin && (
                    <Badge tone="body">Sensitive Skin Friendly</Badge>
                  )}
                </div>
                <p className="leading-relaxed text-[var(--color-muted)]">
                  <strong className="text-[var(--color-ink)]">Usage: </strong>
                  {product.attributes.usageNotes}
                </p>
                <p className="leading-relaxed text-[var(--color-muted)]">
                  <strong className="text-[var(--color-ink)]">Ingredients: </strong>
                  {product.attributes.keyIngredients}
                </p>
              </div>
            )}

            {product.attributes.kind === 'body' && (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3 text-xs">
                <h3 className="font-serif-editorial text-base font-semibold">
                  Formulation &amp; Skin Suitability
                </h3>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="body">{product.attributes.skinType}</Badge>
                  {product.attributes.dermatologicallyTested && (
                    <Badge tone="success">Dermatologically Tested</Badge>
                  )}
                  {product.attributes.vegan && <Badge tone="success">Vegan</Badge>}
                </div>
                <p className="text-[var(--color-muted)]">
                  <strong className="text-[var(--color-ink)]">Scent profile: </strong>
                  {product.attributes.scent}
                </p>
                <p className="leading-relaxed text-[var(--color-muted)]">
                  <strong className="text-[var(--color-ink)]">Key ingredients: </strong>
                  {product.attributes.keyIngredients}
                </p>
              </div>
            )}

            {product.attributes.kind === 'gadgets' && (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3 text-xs">
                <h3 className="font-serif-editorial text-base font-semibold">
                  {locale === 'de' ? 'Technische Daten & Lieferumfang' : 'Specifications & Box Contents'}
                </h3>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="gadgets">{product.attributes.powerSpec}</Badge>
                  <Badge tone="success">{product.attributes.warranty}</Badge>
                </div>
                {product.attributes.keyFeatures.length > 0 && (
                  <ul className="list-disc space-y-1 pl-4 text-[var(--color-muted)]">
                    {product.attributes.keyFeatures.map((feat) => (
                      <li key={feat}>{feat}</li>
                    ))}
                  </ul>
                )}
                {product.attributes.whatsInBox && (
                  <p className="leading-relaxed text-[var(--color-muted)]">
                    <strong className="text-[var(--color-ink)]">
                      {locale === 'de' ? 'Lieferumfang: ' : 'In the box: '}
                    </strong>
                    {product.attributes.whatsInBox}
                  </p>
                )}
              </div>
            )}
          </div>

          <Link
            to={`/category/${product.category_slug}`}
            className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.product.backTo} {translateCategory(product.category_slug, locale).name}
          </Link>
        </div>
      </div>

      {/* Related products */}
      {related.length > 0 && (
        <section className="mt-20 border-t border-[var(--color-border)] pt-14">
          <h2 className="font-serif-editorial text-2xl font-semibold text-[var(--color-ink)] sm:text-3xl">
            {t.product.youMayAlsoLike}
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
