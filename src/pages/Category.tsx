import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Filter, RotateCcw, Search, SlidersHorizontal, Wine } from 'lucide-react';
import { ProductCard, ProductCardSkeleton } from '@/components/shop/ProductCard';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { useCategories, useProducts } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { translateCategory } from '@/i18n/translations';
import { useI18n } from '@/i18n/useI18n';
import { cn, formatMoney } from '@/lib/utils';
import type { CategorySlug } from '@/types/database';

type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'newest';

const BANNER_STYLES: Record<string, string> = {
  food: 'bg-[var(--color-cat-food-bg)] border-[#ECD6BA]',
  wine: 'bg-[var(--color-cat-wine-bg)] border-[#E7C6CE]',
  laundry: 'bg-[var(--color-cat-laundry-bg)] border-[#C8DCE9]',
  'body-essentials': 'bg-[var(--color-cat-body-bg)] border-[#CADBCE]',
  all: 'bg-[var(--color-surface-subtle)] border-[var(--color-border)]',
};

export function CategoryPage() {
  const { locale, t } = useI18n();
  const { slug } = useParams<{ slug?: CategorySlug }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const { data: categories = [] } = useCategories();
  const { data: products = [], isLoading } = useProducts({ categorySlug: slug });

  const localizedCat = slug ? translateCategory(slug, locale) : null;

  useDocumentMeta({
    title: localizedCat ? localizedCat.name : t.categoryPage.allGoodsTitle,
    description: localizedCat?.description ?? t.categoryPage.allGoodsDesc,
  });

  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') ?? '');
  const [selectedBrand, setSelectedBrand] = useState<string>(searchParams.get('brand') ?? '');
  const [maxPriceGhs, setMaxPriceGhs] = useState<number>(500);
  const [sortBy, setSortBy] = useState<SortOption>(
    (searchParams.get('sort') as SortOption) || 'featured',
  );
  const [wineRegion, setWineRegion] = useState('');
  const [wineSweetness, setWineSweetness] = useState('');
  const [wineGrape, setWineGrape] = useState('');
  const [dietaryTag, setDietaryTag] = useState('');
  const [ecoOrSensitive, setEcoOrSensitive] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Extract dynamic filter options from loaded products
  const filterMeta = useMemo(() => {
    const brands = new Set<string>();
    const regions = new Set<string>();
    const grapes = new Set<string>();
    for (const p of products) {
      brands.add(p.brand);
      if (p.attributes.kind === 'wine') {
        regions.add(p.attributes.region);
        grapes.add(p.attributes.grape);
      }
    }
    return {
      brands: Array.from(brands).sort(),
      regions: Array.from(regions).sort(),
      grapes: Array.from(grapes).sort(),
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const maxPesewas = maxPriceGhs * 100;

    const list = products.filter((p) => {
      if (p.price_pesewas > maxPesewas) return false;
      if (selectedBrand && p.brand !== selectedBrand) return false;

      if (q) {
        const hay = `${p.name} ${p.brand} ${p.short_description} ${p.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (p.attributes.kind === 'wine') {
        if (wineRegion && p.attributes.region !== wineRegion) return false;
        if (wineGrape && p.attributes.grape !== wineGrape) return false;
        if (wineSweetness && p.attributes.sweetness !== wineSweetness) return false;
      }

      if (dietaryTag && p.attributes.kind === 'food') {
        if (!p.attributes.dietary.includes(dietaryTag as 'vegan' | 'vegetarian' | 'gluten-free')) {
          return false;
        }
      }

      if (ecoOrSensitive) {
        if (p.attributes.kind === 'laundry' && !p.attributes.ecoFriendly && !p.attributes.sensitiveSkin) {
          return false;
        }
        if (p.attributes.kind === 'body' && !p.attributes.vegan) {
          return false;
        }
      }

      return true;
    });

    const sorted = [...list];
    switch (sortBy) {
      case 'price-asc':
        sorted.sort((a, b) => a.price_pesewas - b.price_pesewas);
        break;
      case 'price-desc':
        sorted.sort((a, b) => b.price_pesewas - a.price_pesewas);
        break;
      case 'newest':
        sorted.sort((a, b) => b.created_at.localeCompare(a.created_at));
        break;
      default:
        sorted.sort((a, b) => Number(b.is_featured) - Number(a.is_featured));
    }
    return sorted;
  }, [
    products,
    searchQuery,
    selectedBrand,
    maxPriceGhs,
    wineRegion,
    wineGrape,
    wineSweetness,
    dietaryTag,
    ecoOrSensitive,
    sortBy,
  ]);

  const hasActiveFilters = Boolean(
    searchQuery ||
      selectedBrand ||
      maxPriceGhs < 500 ||
      wineRegion ||
      wineGrape ||
      wineSweetness ||
      dietaryTag ||
      ecoOrSensitive,
  );

  function resetFilters() {
    setSearchQuery('');
    setSelectedBrand('');
    setMaxPriceGhs(500);
    setWineRegion('');
    setWineGrape('');
    setWineSweetness('');
    setDietaryTag('');
    setEcoOrSensitive(false);
    setSearchParams({});
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-6 text-xs text-[var(--color-muted)]">
        <Link to="/" className="hover:text-[var(--color-primary)]">
          {t.product.home}
        </Link>
        <span className="mx-2">/</span>
        <span className="font-medium text-[var(--color-ink)]">
          {localizedCat ? localizedCat.name : t.nav.allGoods}
        </span>
      </nav>

      {/* Category Banner */}
      <div
        className={cn(
          'rounded-[var(--radius-xl)] border p-6 sm:p-10',
          BANNER_STYLES[slug ?? 'all'] ?? BANNER_STYLES.all,
        )}
      >
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-primary)]">
              {localizedCat ? localizedCat.subtitle : t.categoryPage.allStoreEyebrow}
            </p>
            <h1 className="mt-2 font-serif-editorial text-3xl font-semibold text-[var(--color-ink)] sm:text-4xl">
              {localizedCat ? localizedCat.name : t.categoryPage.allGoodsTitle}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--color-muted)] sm:text-base">
              {localizedCat?.description ?? t.categoryPage.allGoodsDesc}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/shop">
              <Badge tone={!slug ? 'primary' : 'neutral'} className="px-3 py-1.5 text-xs">
                {t.categoryPage.allPill}
              </Badge>
            </Link>
            {categories.map((cat) => (
              <Link key={cat.id} to={`/category/${cat.slug}`}>
                <Badge
                  tone={slug === cat.slug ? 'primary' : 'neutral'}
                  className="px-3 py-1.5 text-xs"
                >
                  {translateCategory(cat.slug, locale).name}
                </Badge>
              </Link>
            ))}
          </div>
        </div>

        {/* Wine 18+ compliance banner */}
        {slug === 'wine' && (
          <div className="mt-6 flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[#E7C6CE] bg-white/80 px-4 py-3 text-xs text-[var(--color-wine)]">
            <Wine className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.product.alcoholNotice}</span>
          </div>
        )}
      </div>

      {/* Controls row */}
      <div className="mt-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            {t.categoryPage.filters}
          </Button>
          <p className="text-sm text-[var(--color-muted)]">
            {t.categoryPage.showing}{' '}
            <span className="font-semibold text-[var(--color-ink)]">{filteredProducts.length}</span>{' '}
            {filteredProducts.length === 1 ? t.categoryPage.item : t.categoryPage.items}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label htmlFor="sort-select" className="text-xs font-medium text-[var(--color-muted)]">
            {t.categoryPage.sortBy}
          </label>
          <select
            id="sort-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="h-10 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
          >
            <option value="featured">{t.categoryPage.sortFeatured}</option>
            <option value="price-asc">{t.categoryPage.sortPriceAsc}</option>
            <option value="price-desc">{t.categoryPage.sortPriceDesc}</option>
            <option value="newest">{t.categoryPage.sortNewest}</option>
          </select>
        </div>
      </div>

      {/* Main layout: Sidebar Filters + Product Grid */}
      <div className="mt-6 grid gap-8 lg:grid-cols-12">
        <aside
          aria-label="Catalog filters"
          className={cn(
            'space-y-6 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 lg:col-span-3 lg:block lg:self-start',
            mobileFiltersOpen ? 'block' : 'hidden',
          )}
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif-editorial text-lg font-semibold">
              <Filter className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              {t.categoryPage.refine}
            </h2>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                {t.categoryPage.reset}
              </button>
            )}
          </div>

          {/* Keyword search */}
          <div>
            <label htmlFor="cat-search" className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
              {t.categoryPage.keyword}
            </label>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[var(--color-muted)]" />
              <Input
                id="cat-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.categoryPage.filterPlaceholder}
                className="pl-9"
              />
            </div>
          </div>

          {/* Max Price */}
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="max-price" className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                {t.categoryPage.maxPrice}
              </label>
              <span className="text-xs font-semibold text-[var(--color-primary)]">
                {t.categoryPage.upTo} {formatMoney(maxPriceGhs * 100)}
              </span>
            </div>
            <input
              id="max-price"
              type="range"
              min={60}
              max={500}
              step={10}
              value={maxPriceGhs}
              onChange={(e) => setMaxPriceGhs(Number(e.target.value))}
              className="mt-2.5 w-full accent-[var(--color-primary)]"
            />
          </div>

          {/* Brand */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
              {t.categoryPage.brand}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {filterMeta.brands.map((brand) => (
                <button
                  key={brand}
                  type="button"
                  onClick={() => setSelectedBrand(selectedBrand === brand ? '' : brand)}
                  className={cn(
                    'cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors',
                    selectedBrand === brand
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink)] hover:border-[var(--color-primary)]',
                  )}
                >
                  {brand}
                </button>
              ))}
            </div>
          </div>

          {/* Wine-specific filters */}
          {slug === 'wine' && (
            <>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                  Wine Region
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {filterMeta.regions.map((region) => (
                    <button
                      key={region}
                      type="button"
                      onClick={() => setWineRegion(wineRegion === region ? '' : region)}
                      className={cn(
                        'cursor-pointer rounded-full px-3 py-1 text-xs font-medium',
                        wineRegion === region
                          ? 'bg-[var(--color-wine)] text-white'
                          : 'border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink)]',
                      )}
                    >
                      {region}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                  Grape Varietal
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {filterMeta.grapes.map((grape) => (
                    <button
                      key={grape}
                      type="button"
                      onClick={() => setWineGrape(wineGrape === grape ? '' : grape)}
                      className={cn(
                        'cursor-pointer rounded-full px-3 py-1 text-xs font-medium',
                        wineGrape === grape
                          ? 'bg-[var(--color-wine)] text-white'
                          : 'border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink)]',
                      )}
                    >
                      {grape}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                  {t.categoryPage.sweetnessStyle}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(['trocken', 'halbtrocken', 'lieblich'] as const).map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => setWineSweetness(wineSweetness === style ? '' : style)}
                      className={cn(
                        'cursor-pointer rounded-full px-3 py-1 text-xs font-medium',
                        wineSweetness === style
                          ? 'bg-[var(--color-wine)] text-white'
                          : 'border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink)]',
                      )}
                    >
                      {t.sweetness[style]}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Food dietary filter */}
          {slug === 'food' && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                Dietary Preferences
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(['vegan', 'vegetarian', 'gluten-free'] as const).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setDietaryTag(dietaryTag === tag ? '' : tag)}
                    className={cn(
                      'cursor-pointer rounded-full px-3 py-1 text-xs font-medium capitalize',
                      dietaryTag === tag
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink)]',
                    )}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Laundry / Body preference */}
          {(slug === 'laundry' || slug === 'body-essentials') && (
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--color-ink)]">
              <input
                type="checkbox"
                checked={ecoOrSensitive}
                onChange={(e) => setEcoOrSensitive(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--color-primary)]"
              />
              <span>
                {slug === 'laundry' ? 'Eco-friendly & sensitive skin' : 'Vegan formulas only'}
              </span>
            </label>
          )}
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9">
          {isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <ProductCardSkeleton key={idx} />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-16 text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
                No Matching Goods
              </p>
              <h3 className="mt-2 font-serif-editorial text-2xl font-semibold text-[var(--color-ink)]">
                We couldn&apos;t find items matching those filters
              </h3>
              <p className="mt-2 max-w-md text-sm text-[var(--color-muted)]">
                Try broadening your price cap or clearing active filters to explore our German
                selection.
              </p>
              <Button variant="primary" className="mt-6 rounded-full" onClick={resetFilters}>
                Clear All Filters
              </Button>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
