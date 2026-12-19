import * as Dialog from '@radix-ui/react-dialog';
import { Link } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, Wine, X } from 'lucide-react';
import { Button } from '@/components/ui/Primitives';
import { SHOP_CONFIG } from '@/config/shop';
import { formatMoney } from '@/lib/utils';
import {
  selectCartCount,
  selectCartHasWine,
  selectCartSubtotal,
  useCartStore,
} from '@/store/cartStore';

export function CartDrawer() {
  const items = useCartStore((s) => s.items);
  const isOpen = useCartStore((s) => s.isOpen);
  const closeCart = useCartStore((s) => s.closeCart);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);

  const subtotal = selectCartSubtotal(items);
  const count = selectCartCount(items);
  const hasWine = selectCartHasWine(items);

  const freeThreshold = SHOP_CONFIG.freeDeliveryHeroThresholdPesewas;
  const remainingForFree = Math.max(0, freeThreshold - subtotal);
  const freeProgressPct = Math.min(100, Math.round((subtotal / freeThreshold) * 100));

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => (!open ? closeCart() : undefined)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[var(--color-ink)]/40 backdrop-blur-[2px] transition-opacity" />
        <Dialog.Content
          aria-describedby="cart-drawer-description"
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-[var(--color-bg)] shadow-[var(--shadow-drawer)] focus:outline-none"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
              <Dialog.Title className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
                Your Basket
              </Dialog.Title>
              <span className="rounded-full bg-[var(--color-primary-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-primary)]">
                {count}
              </span>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close basket"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
              >
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          <p id="cart-drawer-description" className="sr-only">
            Review items in your shopping basket, adjust quantities, or proceed to checkout.
          </p>

          {/* Free delivery progress */}
          {items.length > 0 && (
            <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)]/70 px-5 py-3">
              <p className="text-xs font-medium text-[var(--color-ink)]">
                {remainingForFree === 0 ? (
                  <span className="text-[var(--color-success)]">
                    You&apos;ve unlocked free Greater Accra delivery!
                  </span>
                ) : (
                  <>
                    Add{' '}
                    <span className="font-semibold text-[var(--color-primary)]">
                      {formatMoney(remainingForFree)}
                    </span>{' '}
                    more for free Greater Accra delivery
                  </>
                )}
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-border)]">
                <div
                  className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
                  style={{ width: `${freeProgressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Items list or Empty state */}
          <div className="flex-1 overflow-y-auto px-5 py-5">
            {items.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--color-surface-subtle)] text-[var(--color-primary)]">
                  <ShoppingBag className="h-7 w-7" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-serif-editorial text-xl font-medium text-[var(--color-ink)]">
                  Your basket is empty
                </h3>
                <p className="mt-2 max-w-xs text-sm text-[var(--color-muted)]">
                  Explore authentic German pantry favourites, estate wines, laundry care, and body
                  essentials.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  <Link
                    to="/category/food"
                    onClick={closeCart}
                    className="rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-primary)]"
                  >
                    Food &amp; Pantry
                  </Link>
                  <Link
                    to="/category/wine"
                    onClick={closeCart}
                    className="rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-wine)]"
                  >
                    German Wine
                  </Link>
                  <Link
                    to="/category/laundry"
                    onClick={closeCart}
                    className="rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-primary)]"
                  >
                    Laundry
                  </Link>
                  <Link
                    to="/category/body-essentials"
                    onClick={closeCart}
                    className="rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-primary)]"
                  >
                    Body Essentials
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="space-y-4">
                {items.map((item) => (
                  <li
                    key={item.productId}
                    className="flex gap-3.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3"
                  >
                    <Link
                      to={`/product/${item.slug}`}
                      onClick={closeCart}
                      className="h-20 w-16 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-[var(--color-surface-subtle)]"
                    >
                      <img
                        src={item.image}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    </Link>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                            {item.brand}
                          </p>
                          <Link
                            to={`/product/${item.slug}`}
                            onClick={closeCart}
                            className="line-clamp-1 font-medium text-sm text-[var(--color-ink)] hover:text-[var(--color-primary)]"
                          >
                            {item.name}
                          </Link>
                          <p className="text-xs text-[var(--color-muted)]">{item.unitLabel}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(item.productId)}
                          aria-label={`Remove ${item.name}`}
                          className="cursor-pointer rounded-md p-1 text-[var(--color-muted)] hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-auto flex items-center justify-between pt-2.5">
                        <div className="inline-flex items-center rounded-full border border-[var(--color-border-strong)] bg-[var(--color-bg)]">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-7 text-center text-xs font-semibold text-[var(--color-ink)]">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                            aria-label={`Increase quantity of ${item.name}`}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <span className="text-sm font-semibold text-[var(--color-ink)]">
                          {formatMoney(item.pricePesewas * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {hasWine && (
              <div className="mt-4 flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[#E7C6CE] bg-[var(--color-wine-soft)] p-3 text-xs text-[var(--color-wine)]">
                <Wine className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Your basket includes German wine. You&apos;ll confirm 18+ age verification at
                  checkout.
                </span>
              </div>
            )}
          </div>

          {/* Footer */}
          {items.length > 0 && (
            <div className="border-t border-[var(--color-border)] bg-[var(--color-surface)] p-5">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-[var(--color-muted)]">Subtotal</span>
                <span className="font-serif-editorial text-2xl font-semibold text-[var(--color-ink)]">
                  {formatMoney(subtotal)}
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                {SHOP_CONFIG.currency.vatLabel}. Delivery calculated at checkout.
              </p>

              <div className="mt-4 flex flex-col gap-2.5">
                <Link to="/checkout" onClick={closeCart} className="w-full">
                  <Button size="lg" className="w-full">
                    Checkout (MoMo / Cash)
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
                <Link to="/cart" onClick={closeCart} className="w-full">
                  <Button variant="outline" size="md" className="w-full">
                    View Full Basket
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
