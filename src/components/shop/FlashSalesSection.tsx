import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Clock, Plus, Zap } from 'lucide-react';
import { useFlashSales, useProducts } from '@/hooks/useCatalog';
import { cn, formatMoney } from '@/lib/utils';
import { useCartStore } from '@/store/cartStore';
import type { Product } from '@/types/database';

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `${days}d : ${pad(hours)}h : ${pad(minutes)}m : ${pad(seconds)}s`;
  }
  return `${pad(hours)}h : ${pad(minutes)}m : ${pad(seconds)}s`;
}

export function FlashSalesSection() {
  const { data: flashSales } = useFlashSales();
  const { data: products = [] } = useProducts();
  const addItem = useCartStore((s) => s.addItem);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const config = flashSales?.config;
  const endsMs = config ? new Date(config.ends_at).getTime() : 0;

  const isLive = Boolean(
    config?.is_visible &&
      Number.isFinite(endsMs) &&
      nowMs < endsMs,
  );

  useEffect(() => {
    if (!config?.is_visible || !Number.isFinite(endsMs)) return;
    if (Date.now() >= endsMs) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [config?.is_visible, endsMs]);

  const saleCards = useMemo(() => {
    if (!flashSales?.items?.length) return [];
    const productById = new Map<string, Product>(products.map((p) => [p.id, p]));
    return flashSales.items
      .map((item) => {
        const product = productById.get(item.product_id);
        if (!product || !product.is_active) return null;
        if (item.sale_price_pesewas >= product.price_pesewas) return null;
        const discountPct = Math.max(
          1,
          Math.round(((product.price_pesewas - item.sale_price_pesewas) / product.price_pesewas) * 100),
        );
        return {
          item,
          product,
          discountPct,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [flashSales?.items, products]);

  if (!isLive || saleCards.length === 0 || !config) {
    return null;
  }

  const remainingMs = Math.max(0, endsMs - nowMs);

  function handleQuickAdd(product: Product, salePricePesewas: number) {
    if (product.stock <= 0) return;
    addItem({ ...product, price_pesewas: salePricePesewas }, 1);
    setAddedIds((prev) => ({ ...prev, [product.id]: true }));
    window.setTimeout(() => {
      setAddedIds((prev) => ({ ...prev, [product.id]: false }));
    }, 1200);
  }

  function scrollByCards(direction: -1 | 1) {
    scrollerRef.current?.scrollBy({
      left: direction * 500,
      behavior: 'smooth',
    });
  }

  return (
    <section
      aria-label={config.title || 'Flash Sales'}
      className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8 lg:pt-14"
    >
      <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-r from-[#14532D] via-[#15803D] to-[#166534] p-4 shadow-[0_24px_48px_-18px_rgba(20,83,45,0.4)] sm:p-6">
        {/* Subtle decorative glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#22C55E]/25 blur-3xl"
        />

        {/* Header Row */}
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="inline-flex items-center gap-2 font-serif-editorial text-2xl font-bold tracking-tight !text-white sm:text-[1.75rem]">
              <Zap className="h-6 w-6 fill-[#4ADE80] text-[#4ADE80]" aria-hidden="true" />
              {config.title || 'Flash Sales'}
            </h2>

            <div
              role="timer"
              aria-live="off"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold tabular-nums text-[#14532D] shadow-sm sm:text-sm"
            >
              <Clock className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
              <span>{formatCountdown(remainingMs)}</span>
            </div>
          </div>

          <Link
            to="/flash-sales"
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#14532D] shadow-sm transition-transform duration-200 hover:-translate-y-0.5 hover:bg-[#F0FDF4] sm:text-sm"
          >
            See All
            <ArrowRight className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
          </Link>
        </div>

        {/* Horizontal Scrollable Flash Sale Cards with Extreme Left/Right Arrows */}
        <div className="relative mt-5">
          {saleCards.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => scrollByCards(-1)}
                aria-label="Scroll flash sales left"
                className="absolute -left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#BBF7D0] bg-white/95 text-[#14532D] shadow-lg transition-all hover:scale-105 hover:bg-white sm:-left-3"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => scrollByCards(1)}
                aria-label="Scroll flash sales right"
                className="absolute -right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#BBF7D0] bg-white/95 text-[#14532D] shadow-lg transition-all hover:scale-105 hover:bg-white sm:-right-3"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          <div
            ref={scrollerRef}
            className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-2 [scrollbar-color:rgba(255,255,255,0.35)_transparent] [scrollbar-width:thin] sm:gap-3.5 sm:px-1"
          >
          {saleCards.map(({ item, product, discountPct }) => {
            const outOfStock = product.stock <= 0;
            const justAdded = Boolean(addedIds[product.id]);

            return (
              <article
                key={item.id}
                className="group flex w-[calc(50%-5px)] shrink-0 snap-start flex-col overflow-hidden rounded-[14px] bg-white shadow-md transition-transform duration-200 hover:-translate-y-1 sm:w-[228px] sm:rounded-[18px]"
              >
                {/* Image + Quick Add '+' Button */}
                <div className="relative aspect-square w-full overflow-hidden bg-[#F8FAFC]">
                  <Link to={`/product/${product.slug}`} className="block h-full w-full">
                    <img
                      src={product.images[0] ?? '/images/cat-food.jpg'}
                      alt={product.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </Link>

                  <button
                    type="button"
                    disabled={outOfStock}
                    onClick={() => handleQuickAdd(product, item.sale_price_pesewas)}
                    aria-label={`Add ${product.name} to basket at flash sale price`}
                    className={cn(
                      'absolute right-2 top-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full shadow-md transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-45 sm:right-2.5 sm:top-2.5 sm:h-9 sm:w-9',
                      justAdded
                        ? 'bg-[#22C55E] text-[#14532D] scale-105'
                        : 'bg-[#1E293B]/90 text-white hover:bg-[#14532D]',
                    )}
                  >
                    {justAdded ? (
                      <Check className="h-4 w-4 stroke-[2.75]" aria-hidden="true" />
                    ) : (
                      <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* Stock Bar */}
                <div
                  className={cn(
                    'px-2 py-1 text-center text-[10px] font-semibold sm:px-3 sm:text-[11px]',
                    outOfStock
                      ? 'bg-[#FEE2E2] text-[#991B1B]'
                      : 'bg-[#FEF3C7] text-[#92400E]',
                  )}
                >
                  {outOfStock
                    ? 'Out of stock'
                    : `${product.stock} ${product.stock === 1 ? 'item' : 'items'} in stock`}
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col p-2.5 sm:p-3.5">
                  <Link
                    to={`/product/${product.slug}`}
                    className="line-clamp-2 text-xs font-semibold leading-snug text-[#1E293B] transition-colors hover:text-[#15803D] sm:text-sm"
                  >
                    {product.name}
                  </Link>

                  {product.unit_label && (
                    <p className="mt-0.5 truncate text-[10px] text-[#64748B] sm:text-[11px]">
                      {product.brand} · {product.unit_label}
                    </p>
                  )}

                  {/* Discounted Price + Original Strikethrough + % Badge */}
                  <div className="mt-auto pt-2 sm:pt-3">
                    <div className="text-sm font-extrabold tracking-tight text-[#14532D] sm:text-lg">
                      {formatMoney(item.sale_price_pesewas)}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 sm:gap-2">
                      <span className="text-[11px] font-medium text-[#94A3B8] line-through sm:text-xs">
                        {formatMoney(product.price_pesewas)}
                      </span>
                      <span className="rounded-md bg-[#16A34A] px-1 py-0.5 text-[10px] font-bold text-white sm:px-1.5 sm:text-[11px]">
                        -{discountPct}%
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
          </div>
        </div>
      </div>
    </section>
  );
}
