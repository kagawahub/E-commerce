import { useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { Badge, Button } from '@/components/ui/Primitives';
import { useFlashSales, useOrders, useProducts } from '@/hooks/useCatalog';
import { useI18n } from '@/i18n/useI18n';
import { confirmOrderPickup } from '@/lib/dataService';
import { resolveLiveUnitPrice } from '@/lib/flashSales';
import { isOrderPaid, PAYMENT_STATUS_LABELS } from '@/lib/orderPayment';
import { ORDER_STATUS_META, readRecentOrders, saveRecentOrder } from '@/lib/recentOrders';
import { cn, formatMoney, formatShortDate } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { selectCartCount, useCartStore } from '@/store/cartStore';

export function CartDrawer() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const items = useCartStore((s) => s.items);
  const isOpen = useCartStore((s) => s.isOpen);
  const closeCart = useCartStore((s) => s.closeCart);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [drawerTab, setDrawerTab] = useState<'basket' | 'orders'>('basket');
  const [confirmingOrderNum, setConfirmingOrderNum] = useState<string | null>(null);
  const [recentRevision, setRecentRevision] = useState(0);
  const [goingCheckout, setGoingCheckout] = useState(false);
  const checkoutTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (checkoutTimerRef.current !== null) window.clearTimeout(checkoutTimerRef.current);
    };
  }, []);

  const { data: accountOrders = [], isLoading: ordersLoading } = useOrders({
    customerId: user?.id,
    enabled: Boolean(user?.id) && isOpen,
  });
  const { data: catalogProducts = [] } = useProducts();
  const { data: flashSales } = useFlashSales();

  const productById = useMemo(
    () => new Map(catalogProducts.map((p) => [p.id, p])),
    [catalogProducts],
  );

  const liveUnitPrice = (productId: string, fallback: number) =>
    resolveLiveUnitPrice(productId, fallback, productById, flashSales);

  const displayedOrders = useMemo(() => {
    void recentRevision;
    if (user?.id) return accountOrders;
    return isOpen ? readRecentOrders() : [];
  }, [user?.id, accountOrders, isOpen, recentRevision]);

  async function handleConfirmDrawerPickup(order: (typeof displayedOrders)[number]) {
    setConfirmingOrderNum(order.order_number);
    try {
      const res = await confirmOrderPickup(order.order_number, order.guest_phone);
      saveRecentOrder({
        ...order,
        pickup_confirmed: res.pickup_confirmed,
        pickup_confirmed_at: res.pickup_confirmed_at,
      });
      setRecentRevision((r) => r + 1);
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
    } finally {
      setConfirmingOrderNum(null);
    }
  }

  const subtotal = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + resolveLiveUnitPrice(item.productId, item.pricePesewas, productById, flashSales) * item.quantity,
        0,
      ),
    [items, productById, flashSales],
  );
  const count = selectCartCount(items);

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
                {t.cart.yourBasket}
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
            Review items in your shopping basket, adjust quantities, check your order history, or proceed to checkout.
          </p>

          {/* Drawer Tab Switcher: Basket | My Orders */}
          <div className="border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5 pb-3 pt-2">
            <div
              role="tablist"
              aria-label="Basket and order history"
              className="grid grid-cols-2 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'basket'}
                onClick={() => setDrawerTab('basket')}
                className={cn(
                  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold transition-colors',
                  drawerTab === 'basket'
                    ? 'bg-[var(--color-primary)] text-white shadow-xs'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]',
                )}
              >
                <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                Basket ({count})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'orders'}
                onClick={() => setDrawerTab('orders')}
                className={cn(
                  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold transition-colors',
                  drawerTab === 'orders'
                    ? 'bg-[var(--color-primary)] text-white shadow-xs'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]',
                )}
              >
                <Package className="h-3.5 w-3.5" aria-hidden="true" />
                My Orders ({displayedOrders.length})
              </button>
            </div>
          </div>

          {/* Greater Accra fulfillment strip */}
          {drawerTab === 'basket' && items.length > 0 && (
            <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)]/70 px-5 py-3">
              <p className="text-xs font-medium text-[var(--color-ink)]">
                Greater Accra: Delivery via <strong>Uber, Bolt &amp; Yango</strong> or Free Spintex
                Pickup
              </p>
            </div>
          )}

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto px-5 py-5">
            {drawerTab === 'orders' ? (
              ordersLoading ? (
                <div className="flex items-center justify-center py-12 text-sm text-[var(--color-muted)]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading your orders…
                </div>
              ) : displayedOrders.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--color-surface-subtle)] text-[var(--color-primary)]">
                    <Package className="h-7 w-7" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-serif-editorial text-xl font-medium text-[var(--color-ink)]">
                    No orders yet
                  </h3>
                  <p className="mt-2 max-w-xs text-sm text-[var(--color-muted)]">
                    {user
                      ? 'Once you buy or order items, they will appear here with their live status.'
                      : 'Sign in to view your full order history and live delivery or pickup status.'}
                  </p>
                  <div className="mt-6 flex flex-wrap justify-center gap-2">
                    {!user && (
                      <Link to="/login?redirect=/account" onClick={closeCart}>
                        <Button size="sm">Sign In to View Orders</Button>
                      </Link>
                    )}
                    <Link to="/shop" onClick={closeCart}>
                      <Button size="sm" variant={user ? 'primary' : 'outline'}>
                        Browse All Goods
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {displayedOrders.map((order) => {
                    const statusMeta = ORDER_STATUS_META[order.order_status] ?? {
                      label: order.order_status.replaceAll('_', ' '),
                      tone: 'neutral' as const,
                      step: 0,
                    };
                    const paid = isOrderPaid(order);

                    return (
                      <div
                        key={order.id}
                        className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[var(--color-heading)]">
                              {order.order_number}
                            </p>
                            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[var(--color-muted)]">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {formatShortDate(order.created_at)}
                            </p>
                          </div>
                          <div className="flex flex-wrap justify-end gap-1">
                            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                            <Badge tone={paid ? 'success' : 'neutral'}>
                              {PAYMENT_STATUS_LABELS[order.payment_status] ?? order.payment_status}
                            </Badge>
                          </div>
                        </div>

                        <ul className="mt-2.5 space-y-1 border-t border-[var(--color-border)]/70 pt-2 text-xs text-[var(--color-ink)]">
                          {order.items.map((item) => (
                            <li key={item.id} className="flex items-center justify-between gap-2">
                              <Link
                                to={`/product/${item.product_slug}`}
                                onClick={closeCart}
                                className="min-w-0 truncate hover:text-[var(--color-primary)] hover:underline"
                              >
                                <span className="font-semibold">{item.quantity} ×</span>{' '}
                                {item.product_name}
                              </Link>
                              <span className="shrink-0 text-[var(--color-muted)]">
                                {formatMoney(item.line_total_pesewas)}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-2.5 flex items-center justify-between border-t border-[var(--color-border)]/70 pt-2 text-xs">
                          <span className="text-[var(--color-muted)]">
                            {order.shipping_zone_id === 'accra-pickup'
                              ? 'Spintex Pickup'
                              : 'Greater Accra Delivery'}
                          </span>
                          <span className="font-bold text-[var(--color-primary)]">
                            {formatMoney(order.total_pesewas)}
                          </span>
                        </div>

                        {order.shipping_zone_id === 'accra-pickup' &&
                          order.order_status !== 'delivered' &&
                          order.order_status !== 'cancelled' && (
                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)]/70 pt-2">
                              {order.pickup_confirmed ? (
                                <Badge tone="success">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Pickup Confirmed
                                </Badge>
                              ) : (
                                <>
                                  <span className="text-[11px] text-[var(--color-muted)]">
                                    {order.pickup_code ? (
                                      <>
                                        Code:{' '}
                                        <strong className="font-mono text-[var(--color-heading)]">
                                          {order.pickup_code}
                                        </strong>
                                      </>
                                    ) : (
                                      'Confirm at handover'
                                    )}
                                  </span>
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={confirmingOrderNum === order.order_number}
                                    onClick={() => void handleConfirmDrawerPickup(order)}
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    {confirmingOrderNum === order.order_number
                                      ? 'Confirming…'
                                      : 'Confirm Pickup'}
                                  </Button>
                                </>
                              )}
                            </div>
                          )}
                      </div>
                    );
                  })}

                  <Link to="/account" onClick={closeCart} className="block pt-1">
                    <Button variant="outline" size="sm" className="w-full">
                      View Full Order Details
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </Link>
                </div>
              )
            ) : items.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--color-surface-subtle)] text-[var(--color-primary)]">
                  <ShoppingBag className="h-7 w-7" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-serif-editorial text-xl font-medium text-[var(--color-ink)]">
                  {t.cart.emptyTitle}
                </h3>
                <p className="mt-2 max-w-xs text-sm text-[var(--color-muted)]">
                  {t.cart.emptyBody}
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  <Link
                    to="/category/food"
                    onClick={closeCart}
                    className="rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-primary)]"
                  >
                    {t.categories.food.name}
                  </Link>
                  <Link
                    to="/category/wine"
                    onClick={closeCart}
                    className="rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-wine)]"
                  >
                    {t.categories.wine.name}
                  </Link>
                  <Link
                    to="/category/laundry"
                    onClick={closeCart}
                    className="rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-primary)]"
                  >
                    {t.categories.laundry.name}
                  </Link>
                  <Link
                    to="/category/body-essentials"
                    onClick={closeCart}
                    className="rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-primary)]"
                  >
                    {t.categories['body-essentials'].name}
                  </Link>
                  <Link
                    to="/category/gadgets"
                    onClick={closeCart}
                    className="rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-primary)]"
                  >
                    {t.categories.gadgets.name}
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
                          {formatMoney(liveUnitPrice(item.productId, item.pricePesewas) * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Footer */}
          {drawerTab === 'basket' && items.length > 0 && (
            <div className="border-t border-[var(--color-border)] bg-[var(--color-surface)] p-5">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-[var(--color-muted)]">{t.cart.subtotal}</span>
                <span className="font-serif-editorial text-2xl font-semibold text-[var(--color-ink)]">
                  {formatMoney(subtotal)}
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                {t.product.vatIncluded}. {t.cart.deliveryNote}
              </p>

              <div className="mt-4 flex flex-col gap-2.5">
                <motion.div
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
                        closeCart();
                        navigate('/checkout');
                      }, 1150);
                    }}
                    className={cn(
                      'w-full overflow-hidden',
                      goingCheckout &&
                        'pointer-events-none !bg-gradient-to-r !from-[#15803D] !to-[#16A34A] !text-white shadow-[0_8px_24px_-6px_rgba(22,163,74,0.65)]',
                    )}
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
                          {t.cart.checkoutCta}
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </Button>
                </motion.div>
                <Link to="/cart" onClick={closeCart} className="w-full">
                  <Button variant="outline" size="md" className="w-full">
                    {t.cart.viewFullBasket}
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
