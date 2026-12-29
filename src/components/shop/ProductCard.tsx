import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Plus, Zap } from 'lucide-react';
import { Badge, Button, Skeleton } from '@/components/ui/Primitives';
import { useFlashSales } from '@/hooks/useCatalog';
import { translateBadge } from '@/i18n/translations';
import { useI18n } from '@/i18n/useI18n';
import { getEffectiveProductDeal } from '@/lib/flashSales';
import { cn, formatMoney, formatUnitPrice } from '@/lib/utils';
import { useCartStore } from '@/store/cartStore';
import type { Product } from '@/types/database';

const CATEGORY_ACCENT_STYLES: Record<Product['category_slug'], string> = {
  food: 'text-[var(--color-cat-food)]',
  wine: 'text-[var(--color-cat-wine)]',
  laundry: 'text-[var(--color-cat-laundry)]',
  'body-essentials': 'text-[var(--color-cat-body)]',
  gadgets: 'text-[var(--color-cat-gadgets)]',
};

export const ProductCard = React.memo(function ProductCard({ product }: { product: Product }) {
  const { locale, t } = useI18n();
  const { data: flashSales } = useFlashSales();
  const addItem = useCartStore((s) => s.addItem);
  const [justAdded, setJustAdded] = useState(false);

  const activeDeal = getEffectiveProductDeal(product, flashSales);
  const effectivePricePesewas = activeDeal ? activeDeal.salePricePesewas : product.price_pesewas;
  const unitPriceText = formatUnitPrice(product.unit_price_pesewas, product.unit_price_basis);
  const isNew = product.tags.includes('Neu') || product.tags.includes('New');
  const isBestseller = product.tags.includes('Bestseller');
  const isWine = product.category_slug === 'wine';
  const outOfStock = product.stock <= 0;

  function handleQuickAdd(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (outOfStock) return;
    addItem({ ...product, price_pesewas: effectivePricePesewas }, 1);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  }

  return (
    <article className="card-elevated group flex flex-col overflow-hidden">
      <Link
        to={`/product/${product.slug}`}
        className="relative block aspect-[4/5] w-full overflow-hidden bg-[var(--color-surface-subtle)]"
      >
        <img
          src={product.images[0] ?? '/images/cat-food.jpg'}
          alt={`${product.brand} ${product.name}`}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/15 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

        {/* Top-left editorial badges */}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {activeDeal && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#14532D] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
              {activeDeal.kind === 'flash' && (
                <Zap className="h-3 w-3 fill-[#4ADE80] text-[#4ADE80]" aria-hidden="true" />
              )}
              {activeDeal.kind === 'flash'
                ? `Flash Sale -${activeDeal.discountPct}%`
                : `-${activeDeal.discountPct}% OFF`}
            </span>
          )}
          {isNew && <Badge tone="primary">{translateBadge('New', locale)}</Badge>}
          {isBestseller && <Badge tone="accent">{translateBadge('Bestseller', locale)}</Badge>}
        </div>

        {outOfStock && (
          <div className="absolute inset-0 flex items-center justify-center bg-[var(--color-ink)]/45 backdrop-blur-[1px]">
            <span className="rounded-full bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-ink)]">
              {t.product.outOfStock}
            </span>
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              'text-[11px] font-semibold uppercase tracking-[0.14em]',
              CATEGORY_ACCENT_STYLES[product.category_slug],
            )}
          >
            {product.brand}
          </span>
          {product.unit_label && (
            <span className="text-xs text-[var(--color-muted)]">{product.unit_label}</span>
          )}
        </div>

        <Link
          to={`/product/${product.slug}`}
          className="mt-1.5 line-clamp-2 font-serif-editorial text-[1.06rem] font-semibold leading-snug text-[var(--color-ink)] transition-colors duration-200 hover:text-[var(--color-primary)]"
        >
          {product.name}
        </Link>

        {product.short_description && (
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--color-muted)]">
            {product.short_description}
          </p>
        )}

        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div>
            <div className="text-lg font-semibold tracking-tight text-[var(--color-ink)]">
              {formatMoney(effectivePricePesewas)}
            </div>
            {activeDeal ? (
              <div className="mt-0.5 flex items-center gap-1.5">
                <span className="text-xs text-[var(--color-muted)] line-through">
                  {formatMoney(product.price_pesewas)}
                </span>
                <span className="rounded bg-[#16A34A] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  -{activeDeal.discountPct}%
                </span>
              </div>
            ) : (
              unitPriceText && (
                <div className="text-[11px] text-[var(--color-muted)]">{unitPriceText}</div>
              )
            )}
          </div>

          <Button
            type="button"
            size="sm"
            variant={justAdded ? 'accent' : isWine ? 'wine' : 'primary'}
            disabled={outOfStock}
            onClick={handleQuickAdd}
            aria-label={`Add ${product.name} to cart`}
            className="shrink-0 rounded-full px-3.5"
          >
            {justAdded ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {t.product.added}
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {t.product.add}
              </>
            )}
          </Button>
        </div>
      </div>
    </article>
  );
});

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">
      <Skeleton className="aspect-[4/5] w-full rounded-none" />
      <div className="space-y-2.5 p-4 sm:p-5">
        <div className="flex justify-between">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3 w-12" />
        </div>
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-3.5 w-full" />
        <div className="flex items-end justify-between pt-3">
          <div className="space-y-1">
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-3 w-16" />
          </div>
          <Skeleton className="h-9 w-20 rounded-full" />
        </div>
      </div>
    </div>
  );
}
