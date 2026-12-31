import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Clock, ShoppingBag, Zap } from 'lucide-react';
import { ProductCard, ProductCardSkeleton } from '@/components/shop/ProductCard';
import { Button } from '@/components/ui/Primitives';
import { useFlashSales, useProducts } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { isFlashSaleLive } from '@/lib/flashSales';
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

export function FlashSalesPage() {
  const { data: flashSales, isFetching: flashFetching } = useFlashSales();
  const { data: products = [], isLoading: productsLoading } = useProducts();
  const [nowMs, setNowMs] = useState(() => Date.now());

  const config = flashSales.config;
  const title = config.title || 'Flash Sales';
  const endsMs = new Date(config.ends_at).getTime();
  const isLive = isFlashSaleLive(config, nowMs);

  useDocumentMeta({
    title: `${title} — De Sista's`,
    description: "Limited-time Flash Sales on authentic German goods at De Sista's, Greater Accra.",
  });

  useEffect(() => {
    if (!config.is_visible || !Number.isFinite(endsMs) || Date.now() >= endsMs) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [config.is_visible, endsMs]);

  const saleProducts = useMemo(() => {
    if (!isLive || !flashSales.items.length) return [];
    const byId = new Map<string, Product>(products.map((p) => [p.id, p]));
    return flashSales.items
      .map((item) => {
        const product = byId.get(item.product_id);
        if (!product || !product.is_active) return null;
        if (item.sale_price_pesewas >= product.price_pesewas) return null;
        return product;
      })
      .filter((p): p is Product => p !== null);
  }, [isLive, flashSales.items, products]);

  const remainingMs = Math.max(0, endsMs - nowMs);
  const isLoading = productsLoading && flashFetching;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="mb-5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary)] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Home
        </Link>
      </div>

      {/* Flash Sales Banner Header */}
      <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-r from-[#14532D] via-[#15803D] to-[#166534] p-6 text-white shadow-[0_24px_48px_-18px_rgba(20,83,45,0.4)] sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#22C55E]/25 blur-3xl"
        />

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="inline-flex items-center gap-2 font-serif-editorial text-3xl font-bold tracking-tight !text-white sm:text-4xl">
                <Zap className="h-7 w-7 fill-[#4ADE80] text-[#4ADE80]" aria-hidden="true" />
                {title}
              </h1>
              {isLive && (
                <div
                  role="timer"
                  aria-live="off"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-sm font-bold tabular-nums text-[#14532D] shadow-sm"
                >
                  <Clock className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                  <span>{formatCountdown(remainingMs)}</span>
                </div>
              )}
            </div>
            <p className="mt-2 max-w-2xl text-sm text-white/85">
              {isLive && saleProducts.length > 0
                ? `Showing ${saleProducts.length} limited-time Flash Sale ${saleProducts.length === 1 ? 'deal' : 'deals'}. Discounted prices apply automatically at checkout while the timer is active.`
                : 'No Flash Sales are active right now. Check back soon or explore our full German catalog.'}
            </p>
          </div>

          <Link to="/shop">
            <Button
              variant="outline"
              size="sm"
              className="border-white/40 bg-white/10 text-white hover:bg-white hover:text-[#14532D]"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              Browse All Goods
            </Button>
          </Link>
        </div>
      </div>

      {/* Flash Sale Products Grid */}
      <div className="mt-8">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        ) : saleProducts.length === 0 ? (
          <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-12 text-center shadow-[var(--shadow-card)]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <Zap className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-serif-editorial text-2xl font-semibold text-[var(--color-heading)]">
              Flash Sales Have Ended
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--color-muted)]">
              All limited-time deals have wrapped up for now. Browse our full collection of German
              groceries, wines, laundry, body essentials, and gadgets.
            </p>
            <div className="mt-6">
              <Link to="/shop">
                <Button>Explore All Goods</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {saleProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
