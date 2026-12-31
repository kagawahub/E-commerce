import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, Zap } from 'lucide-react';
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
    if (outOfStock || justAdded) return;
    addItem({ ...product, price_pesewas: effectivePricePesewas }, 1);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1300);
  }

  return (
    <article className="card-elevated group flex flex-col overflow-hidden">
      <Link
        to={`/product/${product.slug}`}
        className="relative block aspect-square w-full overflow-hidden bg-[var(--color-surface-subtle)] sm:aspect-[4/5]"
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
        <div className="absolute left-2 top-2 flex flex-wrap gap-1 sm:left-3 sm:top-3 sm:gap-1.5">
          {activeDeal && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#14532D] px-2 py-0.5 text-[10px] font-bold text-white shadow-sm sm:gap-1 sm:px-2.5 sm:text-[11px]">
              {activeDeal.kind === 'flash' && (
                <Zap className="h-2.5 w-2.5 fill-[#4ADE80] text-[#4ADE80] sm:h-3 sm:w-3" aria-hidden="true" />
              )}
              {activeDeal.kind === 'flash'
                ? `Flash Sale -${activeDeal.discountPct}%`
                : `-${activeDeal.discountPct}% OFF`}
            </span>
          )}
          {isNew && (
            <Badge tone="primary" className="px-2 py-0.5 text-[10px] sm:px-2.5 sm:text-xs">
              {translateBadge('New', locale)}
            </Badge>
          )}
          {isBestseller && (
            <Badge tone="accent" className="hidden px-2 py-0.5 text-[10px] sm:inline-flex sm:px-2.5 sm:text-xs">
              {translateBadge('Bestseller', locale)}
            </Badge>
          )}
        </div>

        {outOfStock && (
          <div className="absolute inset-0 flex items-center justify-center bg-[var(--color-ink)]/45 backdrop-blur-[1px]">
            <span className="rounded-full bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-ink)]">
              {t.product.outOfStock}
            </span>
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-2.5 sm:p-5">
        <div className="flex items-center justify-between gap-1.5 sm:gap-2">
          <span
            className={cn(
              'truncate text-[10px] font-semibold uppercase tracking-[0.12em] sm:text-[11px] sm:tracking-[0.14em]',
              CATEGORY_ACCENT_STYLES[product.category_slug],
            )}
          >
            {product.brand}
          </span>
          {product.unit_label && (
            <span className="shrink-0 text-[10px] text-[var(--color-muted)] sm:text-xs">
              {product.unit_label}
            </span>
          )}
        </div>

        <Link
          to={`/product/${product.slug}`}
          className="mt-1 line-clamp-2 font-serif-editorial text-[0.85rem] font-semibold leading-snug text-[var(--color-ink)] transition-colors duration-200 hover:text-[var(--color-primary)] sm:mt-1.5 sm:text-[1.06rem]"
        >
          {product.name}
        </Link>

        {product.short_description && (
          <p className="mt-1.5 hidden line-clamp-2 text-xs leading-relaxed text-[var(--color-muted)] sm:block">
            {product.short_description}
          </p>
        )}

        <div className="mt-auto flex flex-col items-stretch gap-2 pt-2.5 sm:flex-row sm:items-end sm:justify-between sm:gap-3 sm:pt-4">
          <div className="min-w-0">
            <div className="text-[0.95rem] font-semibold tracking-tight text-[var(--color-ink)] sm:text-lg">
              {formatMoney(effectivePricePesewas)}
            </div>
            {activeDeal ? (
              <div className="mt-0.5 flex flex-wrap items-center gap-1 sm:gap-1.5">
                <span className="text-[11px] text-[var(--color-muted)] line-through sm:text-xs">
                  {formatMoney(product.price_pesewas)}
                </span>
                <span className="rounded bg-[#16A34A] px-1 py-0.5 text-[9px] font-bold text-white sm:px-1.5 sm:text-[10px]">
                  -{activeDeal.discountPct}%
                </span>
              </div>
            ) : (
              unitPriceText && (
                <div className="truncate text-[10px] text-[var(--color-muted)] sm:text-[11px]">
                  {unitPriceText}
                </div>
              )
            )}
          </div>

          <Button
            type="button"
            size="sm"
            variant={isWine ? 'wine' : 'primary'}
            disabled={outOfStock}
            onClick={handleQuickAdd}
            aria-label={`Add ${product.name} to cart`}
            className={cn(
              'h-8 w-full shrink-0 overflow-hidden rounded-full px-3 text-xs sm:h-9 sm:w-auto sm:px-3.5 sm:text-sm',
              justAdded &&
                'pointer-events-none !bg-gradient-to-r !from-[#15803D] !to-[#16A34A] !text-white shadow-[0_6px_18px_-4px_rgba(22,163,74,0.6)]',
            )}
          >
            <AnimatePresence mode="wait" initial={false}>
              {justAdded ? (
                <motion.span
                  key="added"
                  initial={{ opacity: 0, scale: 0.75, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.85, y: -6 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                  className="inline-flex items-center gap-1 font-bold"
                >
                  <span aria-hidden="true">✅</span>
                  {t.product.added}
                </motion.span>
              ) : (
                <motion.span
                  key="add"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="inline-flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.product.add}
                </motion.span>
              )}
            </AnimatePresence>
          </Button>
        </div>
      </div>
    </article>
  );
});

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">
      <Skeleton className="aspect-square w-full rounded-none sm:aspect-[4/5]" />
      <div className="space-y-2 p-2.5 sm:space-y-2.5 sm:p-5">
        <div className="flex justify-between">
          <Skeleton className="h-3 w-16 sm:w-20" />
          <Skeleton className="h-3 w-10 sm:w-12" />
        </div>
        <Skeleton className="h-4 w-4/5 sm:h-5" />
        <Skeleton className="hidden h-3.5 w-full sm:block" />
        <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-end sm:justify-between sm:pt-3">
          <div className="space-y-1">
            <Skeleton className="h-4 w-16 sm:h-5 sm:w-20" />
            <Skeleton className="h-3 w-12 sm:w-16" />
          </div>
          <Skeleton className="h-8 w-full rounded-full sm:h-9 sm:w-20" />
        </div>
      </div>
    </div>
  );
}
