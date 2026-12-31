import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  Truck,
  Wine,
} from 'lucide-react';
import { FlashSalesSection } from '@/components/shop/FlashSalesSection';
import { ProductCard, ProductCardSkeleton } from '@/components/shop/ProductCard';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { useCategories, useProducts, useSiteSettings } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { translateCategory } from '@/i18n/translations';
import { useI18n } from '@/i18n/useI18n';
import { subscribeNewsletter } from '@/lib/dataService';
import { cn } from '@/lib/utils';
import type { CategorySlug } from '@/types/database';

const CATEGORY_BADGE_TONE = {
  food: 'food',
  wine: 'wine',
  laundry: 'laundry',
  body: 'body',
  gadgets: 'gadgets',
} as const;

export function HomePage() {
  const { locale, t } = useI18n();
  const showcaseScrollRef = useRef<HTMLDivElement | null>(null);

  function scrollShowcase(direction: 'left' | 'right') {
    const el = showcaseScrollRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.8));
    el.scrollBy({ left: direction === 'left' ? -step : step, behavior: 'smooth' });
  }

  useDocumentMeta({
    title: "De Sista's — Curated German Goods in Ghana",
    description:
      'Shop authentic German pantry staples, estate wines, laundry care, and body essentials delivered across Ghana. Pay with Mobile Money or Cash on Delivery.',
  });

  const { data: categories = [], isLoading: catsLoading } = useCategories();
  const { data: products = [], isLoading: productsLoading } = useProducts();
  const { data: siteSettings } = useSiteSettings();
  const [activeFilter, setActiveFilter] = useState<'featured' | CategorySlug>('featured');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSaved, setNewsletterSaved] = useState(false);
  const [newsletterAlready, setNewsletterAlready] = useState(false);
  const [newsletterSubmitting, setNewsletterSubmitting] = useState(false);
  const [newsletterError, setNewsletterError] = useState<string | null>(null);

  const displayedProducts = useMemo(() => {
    if (activeFilter === 'featured') {
      return products.filter((p) => p.is_featured).slice(0, 8);
    }
    return products.filter((p) => p.category_slug === activeFilter).slice(0, 8);
  }, [products, activeFilter]);

  async function handleNewsletter(e: React.FormEvent) {
    e.preventDefault();
    if (!newsletterEmail.trim() || newsletterSubmitting) return;
    setNewsletterError(null);
    setNewsletterSubmitting(true);
    try {
      const res = await subscribeNewsletter(newsletterEmail);
      setNewsletterAlready(res.alreadySubscribed);
      setNewsletterSaved(true);
      setNewsletterEmail('');
    } catch (err) {
      setNewsletterError(err instanceof Error ? err.message : 'Unable to subscribe right now.');
    } finally {
      setNewsletterSubmitting(false);
    }
  }

  return (
    <div>
      {/* HERO SECTION */}
      <section className="hero-mesh-bg relative overflow-hidden border-b border-[var(--color-border)]">
        {/* Ambient luminous green orbs */}
        <div
          aria-hidden="true"
          className="orb-float pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#22C55E]/22 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="orb-float-delayed pointer-events-none absolute -right-24 top-10 h-96 w-96 rounded-full bg-[#86EFAC]/30 blur-3xl"
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-10 sm:px-6 md:py-14 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-16">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#86EFAC] bg-white px-4 py-1.5 text-xs font-semibold text-[#14532D] shadow-xs">
              <Sparkles className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
              <span>{t.home.heroBadge}</span>
            </div>

            <h1 className="mt-6 font-serif-editorial text-4xl font-bold leading-[1.06] tracking-tight text-[#14532D] sm:text-5xl lg:text-[3.25rem]">
              {siteSettings.hero_title || t.home.heroTitle}
            </h1>

            <p className="mt-5 max-w-lg text-base leading-relaxed text-[#334155] sm:text-lg">
              {siteSettings.hero_subtitle || t.home.heroSubtitle}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link to="/shop">
                <Button size="lg" className="rounded-full px-8">
                  {t.home.heroCta}
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
                </Button>
              </Link>
              <Link
                to="/category/wine"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-white px-5 py-3 text-sm font-semibold text-[#14532D] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#22C55E] hover:bg-[#DCFCE7]"
              >
                {t.home.heroWineLink}
                <ArrowRight className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
              </Link>
            </div>

            {/* Fresh trust indicators */}
            <div className="mt-9 grid grid-cols-1 gap-3 border-t border-[var(--color-border)] pt-6 text-xs font-medium text-[#334155] sm:grid-cols-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#DCFCE7] text-[#14532D]">
                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>{t.home.trustAccra}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#22C55E]/20 text-[#14532D]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>{t.home.trustPayments}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#DCFCE7] text-[#14532D]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>{t.home.trustAuthentic}</span>
              </div>
            </div>
          </motion.div>

          {/* Expanded Modern Hero Showcase */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7"
          >
            <div className="group relative overflow-hidden rounded-[28px] border border-white bg-white p-2 shadow-[0_28px_64px_-16px_rgba(20,83,45,0.26)] ring-1 ring-[#22C55E]/25">
              <div className="relative overflow-hidden rounded-[22px]">
                <img
                  src="/images/hero-modern.jpg"
                  alt="Sunlit showcase of De Sista's five German departments: sunflower cooking oil, strawberry preserve, emerald Riesling wine, laundry detergent, botanical body wash, and sleek electric kettle"
                  className="aspect-[4/3] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] lg:min-h-[500px]"
                  fetchPriority="high"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#14532D]/50 via-[#14532D]/15 to-transparent" />

                {/* Floating live highlight badge */}
                <div className="absolute right-4 top-4 hidden items-center gap-2 rounded-full border border-white/80 bg-white/92 px-3.5 py-1.5 text-xs font-semibold text-[#14532D] shadow-md backdrop-blur-md sm:inline-flex">
                  <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
                  <span>Fresh Arrivals · Greater Accra</span>
                </div>

                {/* Bottom glass department card */}
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3 rounded-[18px] border border-white/80 bg-white/95 px-5 py-3.5 shadow-xl backdrop-blur-md">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#15803D]">
                      {t.home.heroCardTitle}
                    </p>
                    <p className="text-sm font-semibold text-[#334155] sm:text-[15px]">
                      {t.home.heroCardItems}
                    </p>
                  </div>
                  <span className="hidden rounded-full bg-[#22C55E] px-4 py-1.5 text-xs font-bold text-[#14532D] shadow-xs sm:inline-block">
                    {t.home.heroCardPrice}
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* FLASH SALES SECTION (shown when enabled & live in Admin) */}
      <FlashSalesSection />

      {/* FOUR DEPARTMENTS */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8 lg:pt-24">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
              {t.home.aislesEyebrow}
            </p>
            <h2 className="mt-2 font-serif-editorial text-3xl font-semibold text-[var(--color-ink)] sm:text-4xl">
              {t.home.aislesHeading}
            </h2>
          </div>
          <Link
            to="/shop"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-primary)] hover:underline"
          >
            {t.home.viewCatalog}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {catsLoading
            ? Array.from({ length: 5 }).map((_, i) => <ProductCardSkeleton key={i} />)
            : categories.map((cat, idx) => {
                const localized = translateCategory(cat.slug, locale);
                return (
                  <motion.div
                    key={cat.id}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.4, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <Link
                      to={`/category/${cat.slug}`}
                      className="card-elevated group relative flex h-full flex-col overflow-hidden"
                    >
                      <div className="relative aspect-square overflow-hidden bg-[var(--color-surface-subtle)]">
                        <img
                          src={cat.image_url}
                          alt={localized.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/20 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                        <div className="absolute left-3.5 top-3.5">
                          <Badge tone={CATEGORY_BADGE_TONE[cat.accent_token]}>
                            {localized.subtitle}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex flex-1 flex-col p-5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)] transition-colors group-hover:text-[var(--color-primary)]">
                            {localized.name}
                          </h3>
                          <ArrowRight
                            className="h-4 w-4 text-[var(--color-muted)] transition-transform duration-200 group-hover:translate-x-1.5 group-hover:text-[var(--color-primary)]"
                            aria-hidden="true"
                          />
                        </div>
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--color-muted)]">
                          {localized.description}
                        </p>
                      </div>
                    </Link>
                  </motion.div>
                );
              })}
        </div>
      </section>

      {/* FEATURED / FILTERED SHOWCASE */}
      <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8 lg:pt-28">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
              {t.home.featuredEyebrow}
            </p>
            <h2 className="mt-2 font-serif-editorial text-3xl font-semibold text-[var(--color-ink)] sm:text-4xl">
              {t.home.featuredHeading}
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Filter featured products by department"
            className="flex flex-wrap gap-2"
          >
            {(
              [
                { id: 'featured', label: t.home.tabFeatured },
                { id: 'food', label: t.nav.food },
                { id: 'wine', label: t.nav.wine },
                { id: 'laundry', label: t.nav.laundry },
                { id: 'body-essentials', label: t.categories['body-essentials'].name },
                { id: 'gadgets', label: t.nav.gadgets },
              ] as const
            ).map((tab) => {
              const isActive = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => setActiveFilter(tab.id)}
                  className={cn(
                    'relative cursor-pointer rounded-full px-4 py-2 text-xs font-semibold transition-colors',
                    isActive
                      ? 'text-white'
                      : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]',
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="home-filter-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-0 rounded-full bg-gradient-to-r from-[#14532D] to-[#16A34A] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative mt-8">
          {/* Mobile-only carousel navigation arrows */}
          <button
            type="button"
            onClick={() => scrollShowcase('left')}
            aria-label="Previous bestsellers"
            className="absolute -left-2 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#BBF7D0] bg-white/95 text-[#14532D] shadow-md backdrop-blur-sm transition hover:bg-[#F0FDF4] active:scale-95 sm:hidden"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => scrollShowcase('right')}
            aria-label="Next bestsellers"
            className="absolute -right-2 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#BBF7D0] bg-white/95 text-[#14532D] shadow-md backdrop-blur-sm transition hover:bg-[#F0FDF4] active:scale-95 sm:hidden"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>

          <AnimatePresence mode="wait">
            <motion.div
              ref={showcaseScrollRef}
              key={activeFilter}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-3 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4 [&::-webkit-scrollbar]:hidden"
            >
              {productsLoading
                ? Array.from({ length: 8 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="w-[78vw] max-w-[290px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                    >
                      <ProductCardSkeleton />
                    </div>
                  ))
                : displayedProducts.map((product) => (
                    <div
                      key={product.id}
                      className="w-[78vw] max-w-[290px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                    >
                      <ProductCard product={product} />
                    </div>
                  ))}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-10 text-center">
          <Link to="/shop">
            <Button variant="outline" size="lg" className="rounded-full px-8">
              {t.home.exploreAll}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </section>

      {/* EDITORIAL WINE CELLAR FEATURE */}
      <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8 lg:pt-28">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="group overflow-hidden rounded-[var(--radius-xl)] border border-[#BBF7D0] bg-gradient-to-br from-white via-[#F0FDF4] to-[#DCFCE7] shadow-[0_20px_50px_-20px_rgba(20,83,45,0.2)]"
        >
          <div className="grid items-center lg:grid-cols-12">
            <div className="p-8 sm:p-12 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#14532D] px-3.5 py-1 text-xs font-semibold text-white shadow-xs">
                <Wine className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
                <span>{t.home.wineBadge}</span>
              </div>
              <h2 className="mt-5 font-serif-editorial text-3xl font-bold leading-tight text-[var(--color-ink)] sm:text-4xl">
                {t.home.wineHeading}
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--color-muted)] sm:text-base">
                {t.home.wineBody}
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-4">
                <Link to="/category/wine">
                  <Button variant="wine" size="lg" className="rounded-full px-7">
                    {t.home.wineCta}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </div>
            <div className="h-full overflow-hidden lg:col-span-5">
              <img
                src="/images/cat-wine.jpg"
                alt="German Riesling and Pinot Noir wine bottles beside a crystal wine glass"
                loading="lazy"
                className="h-full min-h-[300px] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              />
            </div>
          </div>
        </motion.div>
      </section>

      {/* THE DE SISTA'S STANDARD + NEWSLETTER */}
      <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8 lg:pt-28">
        <div className="grid gap-6 md:grid-cols-3">
          {t.home.pillars.map((pillar, idx) => {
            const topBars = [
              'from-[#14532D] to-[#22C55E]',
              'from-[#22C55E] to-[#4ADE80]',
              'from-[#334155] to-[#14532D]',
            ];
            return (
              <motion.div
                key={pillar.title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="card-elevated relative overflow-hidden p-7"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r',
                    topBars[idx % topBars.length],
                  )}
                />
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--color-primary)]">
                  {pillar.eyebrow}
                </p>
                <h3 className="mt-3 font-serif-editorial text-xl font-bold text-[var(--color-ink)]">
                  {pillar.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-muted)]">
                  {pillar.body}
                </p>
              </motion.div>
            );
          })}
        </div>

        {/* Newsletter card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="relative mt-14 overflow-hidden rounded-[var(--radius-xl)] bg-gradient-to-r from-[#14532D] via-[#166534] to-[#15803D] px-6 py-10 text-white shadow-[0_24px_54px_-18px_rgba(20,83,45,0.55)] sm:px-12 sm:py-14"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#22C55E]/30 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-[#86EFAC]/20 blur-3xl"
          />
          <div className="relative mx-auto flex max-w-3xl flex-col items-center text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#86EFAC]">
              {t.home.newsletterEyebrow}
            </p>
            <h2 className="mt-2 font-serif-editorial text-3xl font-bold text-white sm:text-4xl">
              {t.home.newsletterHeading}
            </h2>
            <p className="mt-3 max-w-lg text-sm text-[#DCFCE7]">{t.home.newsletterBody}</p>
            {newsletterSaved ? (
              <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/15 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm">
                <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
                {newsletterAlready
                  ? "You're already on the arrival list!"
                  : t.home.newsletterSuccess}
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleNewsletter(e)}
                className="mt-7 w-full max-w-md"
              >
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <label htmlFor="newsletter-email" className="sr-only">
                    Email address
                  </label>
                  <Input
                    id="newsletter-email"
                    type="email"
                    required
                    disabled={newsletterSubmitting}
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder={t.home.newsletterPlaceholder}
                    className="border-white/50 bg-white text-[#334155] shadow-sm"
                  />
                  <Button
                    type="submit"
                    variant="accent"
                    disabled={newsletterSubmitting}
                    className="shrink-0 rounded-full px-6"
                  >
                    {newsletterSubmitting ? 'Joining…' : t.home.newsletterCta}
                  </Button>
                </div>
                {newsletterError && (
                  <p className="mt-2.5 text-xs font-medium text-[#FEF08A]">{newsletterError}</p>
                )}
              </form>
            )}
          </div>
        </motion.div>
      </section>
    </div>
  );
}
