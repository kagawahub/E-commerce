import type { Order, OrderStatus } from '@/types/database';

const RECENT_ORDERS_KEY = 'de_sistas_recent_orders_v1';

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; tone: 'neutral' | 'primary' | 'accent' | 'success' | 'warning'; step: number }
> = {
  pending: { label: 'Pending', tone: 'neutral', step: 0 },
  confirmed: { label: 'Confirmed', tone: 'primary', step: 1 },
  packed: { label: 'Packed', tone: 'accent', step: 2 },
  out_for_delivery: { label: 'Out for Delivery', tone: 'primary', step: 3 },
  delivered: { label: 'Delivered', tone: 'success', step: 4 },
  cancelled: { label: 'Cancelled', tone: 'warning', step: -1 },
};

export function saveRecentOrder(order: Order): void {
  try {
    const existing = readRecentOrders();
    const deduped = [order, ...existing.filter((o) => o.order_number !== order.order_number)].slice(
      0,
      15,
    );
    localStorage.setItem(RECENT_ORDERS_KEY, JSON.stringify(deduped));
  } catch {
    // Ignore storage quota errors
  }
}

export function readRecentOrders(): Order[] {
  try {
    const raw = localStorage.getItem(RECENT_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Order[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
