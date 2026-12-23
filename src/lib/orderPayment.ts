import type { Order, OrderStatus, PaymentStatus } from '@/types/database';

/** Statuses that mean the parcel has left the shop. Mirrors enforce_paid_before_release() in SQL. */
const RELEASE_STATUSES: readonly OrderStatus[] = ['out_for_delivery', 'delivered'];

export const UNPAID_RELEASE_MESSAGE =
  'This order has not been paid, so it cannot be released yet.';

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Not Paid',
  awaiting_momo: 'Not Paid — Awaiting MoMo',
  paid: 'Paid',
  cod_due: 'Not Paid — Cash Due',
  failed: 'Not Paid — Payment Failed',
  refunded: 'Refunded',
};

export function isOrderPaid(order: Pick<Order, 'payment_status'>): boolean {
  return order.payment_status === 'paid';
}

/** Staff can take cash for any unpaid pickup order. Mirrors record_cash_payment() in SQL. */
export function canTakeCash(
  order: Pick<Order, 'payment_status' | 'order_status' | 'shipping_zone_id'>,
): boolean {
  return (
    order.shipping_zone_id === 'accra-pickup' &&
    order.order_status !== 'cancelled' &&
    order.payment_status !== 'paid' &&
    order.payment_status !== 'refunded'
  );
}

export function isReleaseStatus(status: OrderStatus): boolean {
  return RELEASE_STATUSES.includes(status);
}
