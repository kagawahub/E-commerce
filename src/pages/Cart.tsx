import { Link } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, Wine } from 'lucide-react';
import { Button } from '@/components/ui/Primitives';
import { SHOP_CONFIG } from '@/config/shop';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { formatMoney } from '@/lib/utils';
import {
  selectCartHasWine,
  selectCartSubtotal,
  useCartStore,
} from '@/store/cartStore';

export function CartPage() {
  useDocumentMeta({ title: 'Your Basket' });

  const items = useCartStore((s) => s.items);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const clearCart = useCartStore((s) => s.clearCart);

  const subtotal = selectCartSubtotal(items);
  const hasWine = selectCartHasWine(items);
  const freeOver = SHOP_CONFIG.freeDeliveryHeroThresholdPesewas;
  const remaining = Math.max(0, freeOver - subtotal);

  if (items.length === 0) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--color-surface-subtle)] text-[var(--color-primary)]">
          <ShoppingBag className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="mt-4 font-serif-editorial text-3xl font-semibold">Your basket is empty</h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Discover authentic German breads, coffees, wines, laundry detergents, and skincare.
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
                  {item.unitLabel} · {formatMoney(item.pricePesewas)} each
                </p>
              </div>

              <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                <span className="font-semibold text-base text-[var(--color-ink)]">
                  {formatMoney(item.pricePesewas * item.quantity)}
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
            {remaining === 0 ? (
              <span className="font-medium text-[var(--color-success)]">
                Eligible for Free Greater Accra Express Delivery!
              </span>
            ) : (
              <span>
                Add <strong>{formatMoney(remaining)}</strong> more for free Greater Accra delivery.
              </span>
            )}
          </div>

          {hasWine && (
            <div className="mt-3 flex items-start gap-2 rounded-[var(--radius-md)] border border-[#E7C6CE] bg-[var(--color-wine-soft)] p-3 text-xs text-[var(--color-wine)]">
              <Wine className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>18+ age confirmation required at checkout for wine items.</span>
            </div>
          )}

          <dl className="mt-5 space-y-2.5 border-t border-[var(--color-border)] pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--color-muted)]">Subtotal</dt>
              <dd className="font-semibold text-[var(--color-ink)]">{formatMoney(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--color-muted)]">Delivery (Ghana)</dt>
              <dd className="text-[var(--color-muted)]">Calculated at checkout</dd>
            </div>
          </dl>

          <p className="mt-3 text-xs text-[var(--color-muted)]">{SHOP_CONFIG.currency.vatLabel}.</p>

          <Link to="/checkout" className="mt-6 block">
            <Button size="lg" className="w-full">
              Proceed to Checkout
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </aside>
      </div>
    </div>
  );
}
