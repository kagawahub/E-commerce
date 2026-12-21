// Shared Paystack settlement helper for verify-payment and payment-webhook.
// Idempotently marks payment succeeded + order paid/confirmed, decrements stock once,
// and dispatches customer receipt + owner alert emails once.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { dispatchOrderEmails } from './orderEmail.ts';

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

export async function settlePaidOrder(
  adminClient: SupabaseClient,
  reference: string,
  paystackData?: Record<string, unknown>,
) {
  const { data: payment, error: payErr } = await adminClient
    .from('payments')
    .select('id, order_id, status, amount_pesewas, momo_phone_masked')
    .eq('provider_reference', reference)
    .maybeSingle();

  if (payErr || !payment) {
    throw new Error('Payment record not found for reference');
  }

  const alreadySettled = payment.status === 'succeeded';

  if (!alreadySettled) {
    await adminClient
      .from('payments')
      .update({
        status: 'succeeded',
        metadata: paystackData ?? {},
      })
      .eq('id', payment.id);

    await adminClient
      .from('orders')
      .update({
        payment_status: 'paid',
        order_status: 'confirmed',
      })
      .eq('id', payment.order_id);
  }

  const { data: order, error: ordErr } = await adminClient
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', payment.order_id)
    .single();

  if (ordErr || !order) {
    throw new Error('Order record not found');
  }

  const items = (order.order_items ?? []) as Array<{
    id: string;
    product_id: string | null;
    product_name: string;
    product_slug: string;
    unit_label: string;
    quantity: number;
    unit_price_pesewas: number;
    line_total_pesewas: number;
  }>;

  if (!alreadySettled) {
    // Decrement product stock exactly once upon confirmed payment
    for (const item of items) {
      if (!item.product_id) continue;
      const { data: prod } = await adminClient
        .from('products')
        .select('stock')
        .eq('id', item.product_id)
        .maybeSingle();
      if (prod && typeof prod.stock === 'number') {
        await adminClient
          .from('products')
          .update({ stock: Math.max(0, prod.stock - item.quantity) })
          .eq('id', item.product_id);
      }
    }

    // Dispatch customer receipt & owner alert email once
    const addr = (order.shipping_address ?? {}) as {
      streetLine?: string;
      city?: string;
      region?: string;
    };
    const addressSummary = [addr.streetLine, addr.city, addr.region].filter(Boolean).join(', ');
    try {
      await dispatchOrderEmails({
        orderNumber: order.order_number as string,
        customerName: order.guest_name as string,
        customerEmail: order.guest_email as string,
        customerPhone: order.guest_phone as string,
        paymentMethodLabel:
          PAYMENT_LABELS[order.payment_method as string] ?? (order.payment_method as string),
        shippingZoneName:
          ZONE_LABELS[order.shipping_zone_id as string] ?? (order.shipping_zone_id as string),
        addressSummary,
        subtotalPesewas: order.subtotal_pesewas as number,
        shippingPesewas: order.shipping_pesewas as number,
        totalPesewas: order.total_pesewas as number,
        items,
        notes: (order.notes as string) ?? '',
      });
    } catch {
      // Never fail payment verification if email service is unavailable
    }
  }

  return {
    ...order,
    momo_phone_masked: payment.momo_phone_masked,
    items,
  };
}
