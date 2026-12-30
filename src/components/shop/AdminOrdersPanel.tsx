import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { CashPaymentButton } from '@/components/shop/CashPaymentButton';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { getPaymentMethod } from '@/config/shop';
import { updateOrderStatusAdmin } from '@/lib/dataService';
import {
  canTakeCash,
  isOrderPaid,
  isReleaseStatus,
  PAYMENT_STATUS_LABELS,
} from '@/lib/orderPayment';
import { cn, formatMoney, formatShortDate } from '@/lib/utils';
import type { Order, OrderStatus } from '@/types/database';

const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'packed',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

interface AdminOrdersPanelProps {
  orders: Order[];
  newOrdersCount: number;
  onToast: (msg: string) => void;
}

export function AdminOrdersPanel({ orders, newOrdersCount, onToast }: AdminOrdersPanelProps) {
  const queryClient = useQueryClient();
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<
    'all' | 'needs_action' | 'paid' | 'delivered' | 'cancelled'
  >('all');
  const [visibleAdminOrders, setVisibleAdminOrders] = useState(10);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter === 'needs_action') {
        const actionable =
          (o.order_status === 'pending' || o.order_status === 'confirmed') &&
          (isOrderPaid(o) || o.payment_status === 'cod_due');
        if (!actionable) return false;
      } else if (orderFilter === 'paid') {
        if (!isOrderPaid(o)) return false;
      } else if (orderFilter === 'delivered') {
        if (o.order_status !== 'delivered') return false;
      } else if (orderFilter === 'cancelled') {
        if (o.order_status !== 'cancelled') return false;
      }
      if (!q) return true;
      const itemsText = o.items.map((i) => i.product_name).join(' ');
      return `${o.order_number} ${o.guest_name} ${o.guest_phone} ${o.guest_email} ${itemsText}`
        .toLowerCase()
        .includes(q);
    });
  }, [orders, orderSearch, orderFilter]);

  async function handleOrderStatus(orderId: string, nextStatus: OrderStatus) {
    try {
      await updateOrderStatusAdmin(orderId, nextStatus);
      onToast('Order status updated');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update order status');
    }
    await queryClient.invalidateQueries({ queryKey: ['orders'] });
  }

  async function handleCashPaid(orderNumber: string) {
    await queryClient.invalidateQueries({ queryKey: ['orders'] });
    onToast(`${orderNumber} marked as paid in cash`);
  }

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--color-muted)]">
          Check payment and live buyer pickup confirmations before releasing parcels at Agblezaa, Spintex.
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void queryClient.invalidateQueries({ queryKey: ['orders'] })}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Orders
        </Button>
      </div>

      {/* Orders Search & Status Filters */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[var(--color-muted)]" />
          <Input
            type="search"
            value={orderSearch}
            onChange={(e) => {
              setOrderSearch(e.target.value);
              setVisibleAdminOrders(10);
            }}
            placeholder="Search order #, name, phone, or item…"
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `All (${orders.length})` },
              { id: 'needs_action', label: `Needs Action (${newOrdersCount})` },
              { id: 'paid', label: 'Paid Only' },
              { id: 'delivered', label: 'Delivered' },
              { id: 'cancelled', label: 'Cancelled' },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => {
                setOrderFilter(pill.id);
                setVisibleAdminOrders(10);
              }}
              className={cn(
                'cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                orderFilter === pill.id
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-primary)]',
              )}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-10 text-center text-sm text-[var(--color-muted)]">
          {orders.length === 0
            ? 'No orders placed yet. Complete a test checkout with Paystack or Cash at Pickup to see it appear here immediately.'
            : 'No orders match your current search or filter.'}
        </div>
      ) : (
        <>
          {filteredOrders.slice(0, visibleAdminOrders).map((order) => (
            <div
              key={order.id}
              className={cn(
                'min-w-0 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5',
                order.order_status === 'cancelled' && 'opacity-70',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 break-words">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-semibold text-[var(--color-ink)]">
                      {order.order_number} · {order.guest_name}
                    </p>
                    {order.order_status === 'cancelled' && !isOrderPaid(order) ? (
                      <Badge tone="neutral">Cancelled</Badge>
                    ) : (
                      <Badge tone={isOrderPaid(order) ? 'success' : 'warning'}>
                        {PAYMENT_STATUS_LABELS[order.payment_status]}
                      </Badge>
                    )}
                    {!isOrderPaid(order) &&
                      order.stock_status === 'released' &&
                      order.order_status !== 'cancelled' && (
                        <Badge tone="warning">
                          <Clock className="h-3 w-3" />
                          Hold Ended, Items Back on Sale
                        </Badge>
                      )}
                    {isOrderPaid(order) && order.stock_status === 'short' && (
                      <Badge tone="warning">
                        <ShieldAlert className="h-3 w-3" />
                        Paid, but Out of Stock
                      </Badge>
                    )}
                    {order.shipping_zone_id === 'accra-pickup' &&
                      order.order_status !== 'delivered' &&
                      order.order_status !== 'cancelled' &&
                      (!isOrderPaid(order) || order.stock_status === 'short' ? (
                        <Badge tone="warning">
                          <ShieldAlert className="h-3 w-3" />
                          Do Not Release
                        </Badge>
                      ) : order.pickup_confirmed ? (
                        <Badge tone="success">
                          <CheckCircle2 className="h-3 w-3" />
                          Buyer Confirmed Pickup — Safe to Release
                        </Badge>
                      ) : (
                        <Badge tone="warning">
                          <Clock className="h-3 w-3" />
                          Awaiting Buyer Pickup Confirmation
                        </Badge>
                      ))}
                    {order.pickup_code &&
                      order.order_status !== 'delivered' &&
                      order.order_status !== 'cancelled' && (
                        <Badge tone="neutral">Code: {order.pickup_code}</Badge>
                      )}
                  </div>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">
                    {formatShortDate(order.created_at)} · {order.guest_phone} ·{' '}
                    {getPaymentMethod(order.payment_method).label}
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">
                    {order.shipping_address.streetLine}, {order.shipping_address.city},{' '}
                    {order.shipping_address.region}
                  </p>
                  {order.notes && (
                    <p className="mt-1 text-xs font-medium text-[var(--color-primary)]">
                      Note: {order.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {canTakeCash(order) && (
                    <CashPaymentButton
                      order={order}
                      onPaid={() => void handleCashPaid(order.order_number)}
                    />
                  )}
                  <span className="font-serif-editorial text-xl font-semibold text-[var(--color-primary)]">
                    {formatMoney(order.total_pesewas)}
                  </span>
                  <select
                    aria-label={`Order status for ${order.order_number}`}
                    value={order.order_status}
                    onChange={(e) =>
                      void handleOrderStatus(order.id, e.target.value as OrderStatus)
                    }
                    className="h-9 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-2.5 text-xs font-medium capitalize"
                  >
                    {ORDER_STATUSES.map((st) => (
                      <option
                        key={st}
                        value={st}
                        disabled={
                          isReleaseStatus(st) && !isOrderPaid(order) && st !== order.order_status
                        }
                      >
                        {st.replaceAll('_', ' ')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <ul
                aria-label={`Items to pack for ${order.order_number}`}
                className="mt-3 space-y-1 border-t border-[var(--color-border)] pt-3 text-sm text-[var(--color-ink)]"
              >
                {order.items.map((item) => (
                  <li key={item.id} className="flex justify-between gap-3">
                    <span className="min-w-0 break-words">
                      <strong>{item.quantity} ×</strong> {item.product_name}
                      {item.unit_label && (
                        <span className="text-[var(--color-muted)]"> · {item.unit_label}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-[var(--color-muted)]">
                      {formatMoney(item.line_total_pesewas)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {visibleAdminOrders < filteredOrders.length && (
            <div className="pt-2 text-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setVisibleAdminOrders((count) => count + 10)}
              >
                View more orders ({filteredOrders.length - visibleAdminOrders} remaining)
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
