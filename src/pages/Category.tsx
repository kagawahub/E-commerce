import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Filter, RotateCcw, Search, SlidersHorizontal, Tag } from 'lucide-react';
import { ProductCard, ProductCardSkeleton } from '@/components/shop/ProductCard';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { useCategories, useFlashSales, useProducts } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { translateCategory } from '@/i18n/translations';
import { useI18n } from '@/i18n/useI18n';
import { getEffectiveProductDeal } from '@/lib/flashSales';
import { cn, formatMoney } from '@/lib/utils';
import type { CategorySlug, Product } from '@/types/database';

type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'newest';
type DrinkSubtype = 'all' | 'wine' | 'whisky' | 'champagne' | 'soft-drinks';

function matchesDrinkSubtype(p: Product, subtype: DrinkSubtype): boolean {
  if (subtype === 'all') return true;
  const hay = `${p.name} ${p.short_description} ${p.tags.join(' ')} ${
    p.attributes.kind === 'wine' ? `${p.attributes.grape} ${p.attributes.abv}` : ''
  }`.toLowerCase();
  if (subtype === 'whisky') return hay.includes('whisky') || hay.includes('whiskey');
  if (subtype === 'champagne') {
    return hay.includes('champagne') || hay.includes('sekt') || hay.includes('sparkling');
  }
  if (subtype === 'soft-drinks') {
    return (
      hay.includes('soft drink') ||
      hay.includes('alcohol-free') ||
      hay.includes('0.0%') ||
      hay.includes('spezi') ||
      hay.includes('apfelschorle') ||
      hay.includes('soda')
    );
  }
  // Default 'wine': non-whisky, non-soft-drink wine bottles
  return (
    !matchesDrinkSubtype(p, 'whisky') &&
    !matchesDrinkSubtype(p, 'soft-drinks')
  );
}

const BANNER_STYLES: Record<string, string> = {
  food: 'bg-[var(--color-cat-food-bg)] border-[#86EFAC]',
  wine: 'bg-[var(--color-cat-wine-bg)] border-[#86EFAC]',
  laundry: 'bg-[var(--color-cat-laundry-bg)] border-[#86EFAC]',
  'body-essentials': 'bg-[var(--color-cat-body-bg)] border-[#86EFAC]',
  gadgets: 'bg-[var(--color-cat-gadgets-bg)] border-[#86EFAC]',
  all: 'bg-[var(--color-surface-subtle)] border-[var(--color-border)]',
};

export function CategoryPage() {
  const { locale, t } = useI18n();
  const { slug } = useParams<{ slug?: CategorySlug }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const { data: categories = [] } = useCategories();
  const { data: products = [], isLoading } = useProducts({ categorySlug: slug });
  const { data: flashSales } = useFlashSales();

  const localizedCat = slug ? translateCategory(slug, locale) : null;

  useDocumentMeta({
    title: localizedCat ? localizedCat.name : t.categoryPage.allGoodsTitle,
    description: localizedCat?.description ?? t.categoryPage.allGoodsDesc,
  });

  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') ?? '');
  const [selectedBrand, setSelectedBrand] = useState<string>(searchParams.get('brand') ?? '');
  const [maxPriceGhs, setMaxPriceGhs] = useState<number>(2000);
  const [sortBy, setSortBy] = useState<SortOption>(
    (searchParams.get('sort') as SortOption) || 'featured',
  );
  const [wineRegion, setWineRegion] = useState('');
  const [wineSweetness, setWineSweetness] = useState('');
  const [wineGrape, setWineGrape] = useState('');
  const [drinkSubtype, setDrinkSubtype] = useState<DrinkSubtype>('all');
  const [onSaleOnly, setOnSaleOnly] = useState(searchParams.get('sale') === '1');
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

    const effectivePrice = (p: Product) =>
      getEffectiveProductDeal(p, flashSales)?.salePricePesewas ?? p.price_pesewas;

    const list = products.filter((p) => {
      if (effectivePrice(p) > maxPesewas) return false;
      if (selectedBrand && p.brand !== selectedBrand) return false;
      if (onSaleOnly && !getEffectiveProductDeal(p, flashSales)) return false;

      if (q) {
        const hay = `${p.name} ${p.brand} ${p.short_description} ${p.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (slug === 'wine' && drinkSubtype !== 'all' && !matchesDrinkSubtype(p, drinkSubtype)) {
        return false;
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
        sorted.sort((a, b) => effectivePrice(a) - effectivePrice(b));
        break;
      case 'price-desc':
        sorted.sort((a, b) => effectivePrice(b) - effectivePrice(a));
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
    flashSales,
    slug,
    searchQuery,
    selectedBrand,
    maxPriceGhs,
    onSaleOnly,
    drinkSubtype,
    wineRegion,
    wineGrape,
    wineSweetness,
    dietaryTag,
    ecoOrSensitive,
    sortBy,
  ]);

  const onSaleCount = useMemo(
    () => products.filter((p) => Boolean(getEffectiveProductDeal(p, flashSales))).length,
    [products, flashSales],
  );

  const hasActiveFilters = Boolean(
    searchQuery ||
      selectedBrand ||
      maxPriceGhs < 2000 ||
      onSaleOnly ||
      drinkSubtype !== 'all' ||
      wineRegion ||
      wineGrape ||
      wineSweetness ||
      dietaryTag ||
      ecoOrSensitive,
  );

  function resetFilters() {
    setSearchQuery('');
    setSelectedBrand('');
    setMaxPriceGhs(2000);
    setOnSaleOnly(false);
    setDrinkSubtype('all');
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
      </div>

      {/* Quick Sub-Filters: Wine & Spirits types + On Sale pill */}
      {(slug === 'wine' || onSaleCount > 0) && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {slug === 'wine' &&
            (
              [
                { id: 'all', label: 'All Drinks' },
                { id: 'wine', label: 'Wine' },
                { id: 'whisky', label: 'Whisky' },
                { id: 'champagne', label: 'Champagne & Sekt' },
                { id: 'soft-drinks', label: 'Soft Drinks (0%)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDrinkSubtype(opt.id)}
                className={cn(
                  'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  drinkSubtype === opt.id
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-primary)]',
                )}
              >
                {opt.label}
              </button>
            ))}

          {onSaleCount > 0 && (
            <button
              type="button"
              onClick={() => setOnSaleOnly((v) => !v)}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                onSaleOnly
                  ? 'bg-[#16A34A] text-white shadow-xs'
                  : 'border border-[#86EFAC] bg-[#F0FDF4] text-[#14532D] hover:bg-[#DCFCE7]',
              )}
            >
              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
              On Sale ({onSaleCount})
            </button>
          )}
        </div>
      )}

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
              max={2000}
              step={20}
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
            <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">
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
            <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">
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
