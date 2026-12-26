// Shared Paystack settlement helper for verify-payment and payment-webhook.
// The settle_order_payment database function marks the payment succeeded and the order paid in one
// transaction, and tells exactly one caller that it did so. Only that caller sends emails.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { dispatchOrderEmails, type OrderEmailLineItem } from './orderEmail.ts';
import { sendOwnerPaymentAlert } from './ownerAlert.ts';

const PAYMENT_LABELS: Record<string, string> = {
  momo_mtn: 'MTN MoMo (Paystack)',
  momo_telecel: 'Telecel Cash (Paystack)',
  momo_airteltigo: 'AT Money (Paystack)',
  cash_on_delivery: 'Cash on Delivery / Pickup',
};

const ZONE_LABELS: Record<string, string> = {
  'greater-accra-delivery': 'Delivery (Greater Accra · Uber / Bolt / Yango)',
  'greater-accra': 'Delivery (Greater Accra)',
  'accra-pickup': 'Pick up (Agblezaa, Spintex)',
};

type SettlementOutcome = 'settled' | 'short' | 'cancelled' | 'duplicate' | 'already_settled';

interface SettledOrder {
  id: string;
  order_number: string;
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  payment_method: string;
  shipping_zone_id: string;
  shipping_address: { streetLine?: string; city?: string; region?: string } | null;
  subtotal_pesewas: number;
  shipping_pesewas: number;
  total_pesewas: number;
  notes: string | null;
  momo_phone_masked: string | null;
  items: OrderEmailLineItem[];
}

export async function settlePaidOrder(
  adminClient: SupabaseClient,
  reference: string,
  paystackData?: Record<string, unknown>,
): Promise<SettledOrder> {
  const { data, error } = await adminClient.rpc('settle_order_payment', {
    p_reference: reference,
    p_metadata: paystackData ?? {},
  });

  if (error || !data) {
    throw new Error(error?.message ?? 'Payment could not be settled');
  }

  const { outcome, order } = data as { outcome: SettlementOutcome; order: SettledOrder };

  try {
    if (outcome === 'settled') {
      const addr = order.shipping_address ?? {};
      await dispatchOrderEmails({
        orderNumber: order.order_number,
        customerName: order.guest_name,
        customerEmail: order.guest_email,
        customerPhone: order.guest_phone,
        paymentMethodLabel: PAYMENT_LABELS[order.payment_method] ?? order.payment_method,
        shippingZoneName: ZONE_LABELS[order.shipping_zone_id] ?? order.shipping_zone_id,
        addressSummary: [addr.streetLine, addr.city, addr.region].filter(Boolean).join(', '),
        subtotalPesewas: order.subtotal_pesewas,
        shippingPesewas: order.shipping_pesewas,
        totalPesewas: order.total_pesewas,
        items: order.items,
        notes: order.notes ?? '',
        pickupCode: (order as SettledOrder & { pickup_code?: string | null }).pickup_code ?? null,
      });
    } else if (outcome !== 'already_settled') {
      // Paid, but it cannot simply be fulfilled: the owner has to refund or restock
      console.error(`Payment ${reference} needs attention: ${outcome}`);
      await sendOwnerPaymentAlert(outcome, {
        orderNumber: order.order_number,
        customerName: order.guest_name,
        customerPhone: order.guest_phone,
        totalPesewas: order.total_pesewas,
      });
    }
  } catch (err) {
    // Never fail payment verification if email service is unavailable
    console.error(`Emails for ${order.order_number} failed:`, err);
  }

  return order;
}
