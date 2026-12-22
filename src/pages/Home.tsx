import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Truck,
  Wine,
} from 'lucide-react';
import { ProductCard, ProductCardSkeleton } from '@/components/shop/ProductCard';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { useCategories, useProducts } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { translateCategory } from '@/i18n/translations';
import { useI18n } from '@/i18n/useI18n';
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

  useDocumentMeta({
    title: "De Sista's — Curated German Goods in Ghana",
    description:
      'Shop authentic German pantry staples, estate wines, laundry care, and body essentials delivered across Ghana. Pay with Mobile Money or Cash on Delivery.',
  });

  const { data: categories = [], isLoading: catsLoading } = useCategories();
  const { data: products = [], isLoading: productsLoading } = useProducts();
  const [activeFilter, setActiveFilter] = useState<'featured' | CategorySlug>('featured');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSaved, setNewsletterSaved] = useState(false);

  const displayedProducts = useMemo(() => {
    if (activeFilter === 'featured') {
      return products.filter((p) => p.is_featured).slice(0, 8);
    }
    return products.filter((p) => p.category_slug === activeFilter).slice(0, 8);
  }, [products, activeFilter]);

  function handleNewsletter(e: React.FormEvent) {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setNewsletterSaved(true);
    setNewsletterEmail('');
  }

  return (
    <div>
      {/* HERO SECTION */}
      <section className="hero-mesh-bg relative overflow-hidden border-b border-[var(--color-border)]">
        {/* Ambient luminous orbs */}
        <div
          aria-hidden="true"
          className="orb-float pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#14B8A6]/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="orb-float-delayed pointer-events-none absolute -right-24 top-10 h-96 w-96 rounded-full bg-[#F59E0B]/18 blur-3xl"
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#99F6E4] bg-white/90 px-4 py-1.5 text-xs font-semibold text-[#0F766E] shadow-xs backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
              <span>{t.home.heroBadge}</span>
            </div>

            <h1 className="mt-6 font-serif-editorial text-4xl font-bold leading-[1.06] tracking-tight text-[var(--color-ink)] sm:text-5xl lg:text-[3.5rem]">
              {t.home.heroTitle}
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--color-muted)] sm:text-lg">
              {t.home.heroSubtitle}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to="/shop">
                <Button size="lg" className="rounded-full px-8">
                  {t.home.heroCta}
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
                </Button>
              </Link>
              <Link
                to="/category/wine"
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-wine-soft)] px-5 py-3 text-sm font-semibold text-[#BE123C] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FECDD3]"
              >
                {t.home.heroWineLink}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {/* Bright trust indicators */}
            <div className="mt-10 grid grid-cols-1 gap-3 border-t border-[var(--color-border)] pt-6 text-xs font-medium text-[var(--color-muted)] sm:grid-cols-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#CCFBF1] text-[#0D9488]">
                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>{t.home.trustAccra}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FEF3C7] text-[#D97706]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>{t.home.trustPayments}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0284C7]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>{t.home.trustAuthentic}</span>
              </div>
            </div>
          </motion.div>

          {/* Editorial Hero Visual */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6"
          >
            <div className="group relative overflow-hidden rounded-[var(--radius-xl)] border border-white/80 bg-[var(--color-surface-subtle)] p-1.5 shadow-[0_24px_56px_-16px_rgba(13,148,136,0.28)] ring-1 ring-[#0D9488]/15">
              <div className="relative overflow-hidden rounded-[20px]">
                <img
                  src="/images/hero-editorial.jpg"
                  alt="Curated German sourdough bread, Mosel Riesling wine, botanical laundry bottle, and amber apothecary body wash arranged on warm limestone"
                  className="aspect-[16/11] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] sm:aspect-[16/10]"
                  fetchPriority="high"
                />
                <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-900/35 via-transparent to-transparent" />
                <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-white/70 bg-white/92 px-4 py-3 shadow-lg backdrop-blur-md">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#0D9488]">
                      {t.home.heroCardTitle}
                    </p>
                    <p className="text-sm font-semibold text-[var(--color-ink)]">
                      {t.home.heroCardItems}
                    </p>
                  </div>
                  <span className="hidden rounded-full bg-gradient-to-r from-[#F59E0B] to-[#F97316] px-3.5 py-1 text-xs font-bold text-white shadow-xs sm:inline-block">
                    {t.home.heroCardPrice}
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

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
                      className="absolute inset-0 -z-0 rounded-full bg-gradient-to-r from-[#0D9488] to-[#059669] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeFilter}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4"
          >
            {productsLoading
              ? Array.from({ length: 8 }).map((_, idx) => <ProductCardSkeleton key={idx} />)
              : displayedProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
          </motion.div>
        </AnimatePresence>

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
          className="group overflow-hidden rounded-[var(--radius-xl)] border border-[#FDA4AF] bg-gradient-to-br from-[#FFF1F2] via-[#FFE4E6] to-[#FEF3C7] shadow-[0_20px_50px_-20px_rgba(225,29,72,0.25)]"
        >
          <div className="grid items-center lg:grid-cols-12">
            <div className="p-8 sm:p-12 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E11D48] to-[#F43F5E] px-3.5 py-1 text-xs font-semibold text-white shadow-xs">
                <Wine className="h-3.5 w-3.5" aria-hidden="true" />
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
              'from-[#0D9488] to-[#14B8A6]',
              'from-[#F59E0B] to-[#F97316]',
              'from-[#0284C7] to-[#4F46E5]',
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
          className="relative mt-14 overflow-hidden rounded-[var(--radius-xl)] bg-gradient-to-r from-[#0F766E] via-[#0D9488] to-[#0284C7] px-6 py-10 text-white shadow-[0_24px_54px_-18px_rgba(13,148,136,0.55)] sm:px-12 sm:py-14"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#FBBF24]/25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-white/15 blur-3xl"
          />
          <div className="relative mx-auto flex max-w-3xl flex-col items-center text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#FDE68A]">
              {t.home.newsletterEyebrow}
            </p>
            <h2 className="mt-2 font-serif-editorial text-3xl font-bold text-white sm:text-4xl">
              {t.home.newsletterHeading}
            </h2>
            <p className="mt-3 max-w-lg text-sm text-white/90">{t.home.newsletterBody}</p>
            {newsletterSaved ? (
              <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/20 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm">
                <CheckCircle2 className="h-4 w-4 text-[#FDE68A]" />
                {t.home.newsletterSuccess}
              </div>
            ) : (
              <form
                onSubmit={handleNewsletter}
                className="mt-7 flex w-full max-w-md flex-col gap-2.5 sm:flex-row"
              >
                <label htmlFor="newsletter-email" className="sr-only">
                  Email address
                </label>
                <Input
                  id="newsletter-email"
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder={t.home.newsletterPlaceholder}
                  className="border-white/40 bg-white text-[var(--color-ink)] shadow-sm"
                />
                <Button type="submit" variant="accent" className="shrink-0 rounded-full px-6">
                  {t.home.newsletterCta}
                </Button>
              </form>
            )}
          </div>
        </motion.div>
      </section>
    </div>
  );
}
