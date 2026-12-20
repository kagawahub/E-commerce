import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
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
      <section className="relative overflow-hidden border-b border-[var(--color-border)] bg-[var(--color-bg)]">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-primary)] shadow-2xs">
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
              <span>{t.home.heroBadge}</span>
            </div>

            <h1 className="mt-6 font-serif-editorial text-4xl font-semibold leading-[1.08] tracking-tight text-[var(--color-ink)] sm:text-5xl lg:text-[3.5rem]">
              {t.home.heroTitle}
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--color-muted)] sm:text-lg">
              {t.home.heroSubtitle}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to="/shop">
                <Button size="lg" className="rounded-full px-8">
                  {t.home.heroCta}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link
                to="/category/wine"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-wine)] underline-offset-4 hover:underline"
              >
                {t.home.heroWineLink}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {/* Quiet trust indicators */}
            <div className="mt-10 grid grid-cols-1 gap-3 border-t border-[var(--color-border)] pt-6 text-xs text-[var(--color-muted)] sm:grid-cols-3">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
                <span>{t.home.trustAccra}</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-[var(--color-primary)]"
                  aria-hidden="true"
                />
                <span>{t.home.trustPayments}</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-[var(--color-primary)]"
                  aria-hidden="true"
                />
                <span>{t.home.trustAuthentic}</span>
              </div>
            </div>
          </motion.div>

          {/* Editorial Hero Visual */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6"
          >
            <div className="relative overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] shadow-[var(--shadow-card-hover)]">
              <img
                src="/images/hero-editorial.jpg"
                alt="Curated German sourdough bread, Mosel Riesling wine, botanical laundry bottle, and amber apothecary body wash arranged on warm limestone"
                className="aspect-[16/11] w-full object-cover sm:aspect-[16/10]"
                fetchPriority="high"
              />
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-white/40 bg-[var(--color-bg)]/90 px-4 py-3 backdrop-blur-md">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-primary)]">
                    {t.home.heroCardTitle}
                  </p>
                  <p className="text-sm font-medium text-[var(--color-ink)]">
                    {t.home.heroCardItems}
                  </p>
                </div>
                <span className="hidden rounded-full bg-[var(--color-accent-soft)] px-3 py-1 text-xs font-semibold text-[#7C5F17] sm:inline-block">
                  {t.home.heroCardPrice}
                </span>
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

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {catsLoading
            ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />)
            : categories.map((cat) => {
                const localized = translateCategory(cat.slug, locale);
                return (
                  <Link
                    key={cat.id}
                    to={`/category/${cat.slug}`}
                    className="card-elevated group relative flex flex-col overflow-hidden"
                  >
                    <div className="relative aspect-square overflow-hidden bg-[var(--color-surface-subtle)]">
                      <img
                        src={cat.image_url}
                        alt={localized.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                      <div className="absolute left-3.5 top-3.5">
                        <Badge tone={CATEGORY_BADGE_TONE[cat.accent_token]}>
                          {localized.subtitle}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)] group-hover:text-[var(--color-primary)]">
                          {localized.name}
                        </h3>
                        <ArrowRight
                          className="h-4 w-4 text-[var(--color-muted)] transition-transform duration-200 group-hover:translate-x-1 group-hover:text-[var(--color-primary)]"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--color-muted)]">
                        {localized.description}
                      </p>
                    </div>
                  </Link>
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
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={activeFilter === tab.id}
                onClick={() => setActiveFilter(tab.id)}
                className={cn(
                  'cursor-pointer rounded-full px-4 py-2 text-xs font-medium transition-colors',
                  activeFilter === tab.id
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-primary)]',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {productsLoading
            ? Array.from({ length: 8 }).map((_, idx) => <ProductCardSkeleton key={idx} />)
            : displayedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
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
        <div className="overflow-hidden rounded-[var(--radius-xl)] border border-[#E7C6CE] bg-[var(--color-wine-soft)]">
          <div className="grid items-center lg:grid-cols-12">
            <div className="p-8 sm:p-12 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-[var(--color-wine)] px-3 py-1 text-xs font-medium text-white">
                <Wine className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.home.wineBadge}</span>
              </div>
              <h2 className="mt-5 font-serif-editorial text-3xl font-semibold leading-tight text-[var(--color-ink)] sm:text-4xl">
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
                <span className="text-xs text-[var(--color-wine)]">{t.home.wineAgeNote}</span>
              </div>
            </div>
            <div className="h-full lg:col-span-5">
              <img
                src="/images/cat-wine.jpg"
                alt="German Riesling and Pinot Noir wine bottles beside a crystal wine glass"
                loading="lazy"
                className="h-full min-h-[300px] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* THE DE SISTA'S STANDARD + NEWSLETTER */}
      <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8 lg:pt-28">
        <div className="grid gap-6 md:grid-cols-3">
          {t.home.pillars.map((pillar) => (
            <div
              key={pillar.title}
              className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-7"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-accent)]">
                {pillar.eyebrow}
              </p>
              <h3 className="mt-3 font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
                {pillar.title}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-muted)]">
                {pillar.body}
              </p>
            </div>
          ))}
        </div>

        {/* Newsletter card */}
        <div className="mt-14 rounded-[var(--radius-xl)] bg-[var(--color-primary)] px-6 py-10 text-white sm:px-12 sm:py-14">
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-accent)]">
              {t.home.newsletterEyebrow}
            </p>
            <h2 className="mt-2 font-serif-editorial text-3xl font-semibold text-white sm:text-4xl">
              {t.home.newsletterHeading}
            </h2>
            <p className="mt-3 max-w-lg text-sm text-white/75">{t.home.newsletterBody}</p>
            {newsletterSaved ? (
              <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/15 px-5 py-2.5 text-sm font-medium text-white">
                <CheckCircle2 className="h-4 w-4 text-[var(--color-accent)]" />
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
                  className="border-white/25 bg-white text-[var(--color-ink)]"
                />
                <Button type="submit" variant="accent" className="shrink-0 px-6">
                  {t.home.newsletterCta}
                </Button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
