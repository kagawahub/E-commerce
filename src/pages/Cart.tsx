import { useMemo } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Primitives';
import { SHOP_CONFIG } from '@/config/shop';
import { useFlashSales, useProducts } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { resolveLiveUnitPrice } from '@/lib/flashSales';
import { formatMoney } from '@/lib/utils';
import { useCartStore } from '@/store/cartStore';

export function CartPage() {
  useDocumentMeta({ title: 'Your Basket' });
  const navigate = useNavigate();
  const [goingCheckout, setGoingCheckout] = useState(false);
  const checkoutTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (checkoutTimerRef.current !== null) window.clearTimeout(checkoutTimerRef.current);
    };
  }, []);

  const items = useCartStore((s) => s.items);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const clearCart = useCartStore((s) => s.clearCart);
  const { data: catalogProducts = [] } = useProducts();
  const { data: flashSales } = useFlashSales();

  const productById = useMemo(
    () => new Map(catalogProducts.map((p) => [p.id, p])),
    [catalogProducts],
  );

  const livePrice = (productId: string, fallback: number) =>
    resolveLiveUnitPrice(productId, fallback, productById, flashSales);

  const subtotal = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + resolveLiveUnitPrice(item.productId, item.pricePesewas, productById, flashSales) * item.quantity,
        0,
      ),
    [items, productById, flashSales],
  );

  if (items.length === 0) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--color-surface-subtle)] text-[var(--color-primary)]">
          <ShoppingBag className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="mt-4 font-serif-editorial text-3xl font-semibold">Your basket is empty</h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Discover authentic German groceries, wines &amp; spirits, laundry detergents, skincare,
          and home appliances.
        </p>
        <Link to="/shop" className="mt-6">
          <Button size="lg" className="rounded-full px-8">
            Explore All Goods
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
            Shopping Basket
          </p>
          <h1 className="mt-1 font-serif-editorial text-3xl font-semibold sm:text-4xl">
            Review Your Goods
          </h1>
        </div>
        <button
          type="button"
          onClick={clearCart}
          className="cursor-pointer text-xs font-medium text-[var(--color-muted)] underline hover:text-[var(--color-danger)]"
        >
          Clear basket
        </button>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {items.map((item) => (
            <div
              key={item.productId}
              className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:flex-row sm:items-center sm:p-5"
            >
              <Link
                to={`/product/${item.slug}`}
                className="h-28 w-24 shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)]"
              >
                <img src={item.image} alt={item.name} className="h-full w-full object-cover" />
              </Link>

              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                  {item.brand}
                </p>
                <Link
                  to={`/product/${item.slug}`}
                  className="mt-0.5 block font-serif-editorial text-lg font-medium text-[var(--color-ink)] hover:text-[var(--color-primary)]"
                >
                  {item.name}
                </Link>
                <p className="text-xs text-[var(--color-muted)]">
                  {item.unitLabel} · {formatMoney(livePrice(item.productId, item.pricePesewas))} each
                </p>
              </div>

              <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                <span className="font-semibold text-base text-[var(--color-ink)]">
                  {formatMoney(livePrice(item.productId, item.pricePesewas) * item.quantity)}
                </span>
                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center rounded-full border border-[var(--color-border-strong)] bg-[var(--color-bg)]">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                      aria-label={`Decrease ${item.name}`}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--color-surface-subtle)]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-8 text-center text-sm font-semibold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                      aria-label={`Increase ${item.name}`}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--color-surface-subtle)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(item.productId)}
                    aria-label={`Remove ${item.name}`}
                    className="cursor-pointer rounded-full p-2 text-[var(--color-muted)] hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Order Summary */}
        <aside className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 lg:col-span-4 lg:self-start">
          <h2 className="font-serif-editorial text-xl font-semibold">Order Summary</h2>

          <div className="mt-4 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] p-3.5 text-xs">
            Greater Accra: Book delivery via <strong>Uber, Bolt, or Yango</strong>, or choose free
            pickup at <strong>Agblezaa, Spintex</strong>.
          </div>

          <dl className="mt-5 space-y-2.5 border-t border-[var(--color-border)] pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--color-muted)]">Subtotal</dt>
              <dd className="font-semibold text-[var(--color-ink)]">{formatMoney(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--color-muted)]">Delivery / Pickup</dt>
              <dd className="text-[var(--color-muted)]">Choose at checkout</dd>
            </div>
          </dl>

          <p className="mt-3 text-xs text-[var(--color-muted)]">{SHOP_CONFIG.currency.vatLabel}.</p>

          <motion.div
            className="mt-6"
            animate={goingCheckout ? { scale: [1, 1.03, 1] } : { scale: 1 }}
            transition={{ duration: 0.35 }}
          >
            <Button
              type="button"
              size="lg"
              variant="primary"
              onClick={() => {
                if (goingCheckout) return;
                setGoingCheckout(true);
                checkoutTimerRef.current = window.setTimeout(() => {
                  setGoingCheckout(false);
                  navigate('/checkout');
                }, 1150);
              }}
              className={
                goingCheckout
                  ? 'pointer-events-none w-full overflow-hidden !bg-gradient-to-r !from-[#15803D] !to-[#16A34A] !text-white shadow-[0_8px_24px_-6px_rgba(22,163,74,0.65)]'
                  : 'w-full overflow-hidden'
              }
            >
              <AnimatePresence mode="wait" initial={false}>
                {goingCheckout ? (
                  <motion.span
                    key="ok"
                    initial={{ opacity: 0, y: 10, scale: 0.85 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10 }}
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
                    Opening Checkout…
                  </motion.span>
                ) : (
                  <motion.span
                    key="cta"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.16 }}
                    className="inline-flex items-center gap-2"
                  >
                    Proceed to Checkout
                    <ArrowRight className="h-4 w-4" />
                  </motion.span>
                )}
              </AnimatePresence>
            </Button>
          </motion.div>
        </aside>
      </div>
    </div>
  );
}
