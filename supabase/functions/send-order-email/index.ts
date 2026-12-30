// Supabase Edge Function: send-order-email
// Staff-only endpoint for sending order receipts OR automatic customer status-update emails via Resend.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import {
  dispatchOrderEmails,
  dispatchOrderStatusEmail,
  type OrderEmailInput,
  type OrderEmailLineItem,
} from '../_shared/orderEmail.ts';
import { requireStaff } from '../_shared/staffAuth.ts';

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  if (req.method === 'OPTIONS') {
    return handleCorsPreflight(req);
  }

  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
  }

  const adminClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const staff = await requireStaff(req, adminClient);
  if (!staff.ok) {
    return jsonResponse({ error: staff.error }, staff.status);
  }

  const body = (await req.json().catch(() => null)) as
    | ({ type: 'status_update'; orderId: string; orderStatus?: string })
    | ({ type?: 'receipt' } & OrderEmailInput)
    | null;

  if (!body) {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  if (body.type === 'status_update' && 'orderId' in body && body.orderId) {
    const { data: order, error } = await adminClient
      .from('orders')
      .select('order_number, order_status, guest_name, guest_email, shipping_zone_id, total_pesewas, pickup_code, pickup_confirmed, order_items(product_name, unit_label, quantity, line_total_pesewas)')
      .eq('id', body.orderId)
      .maybeSingle();

    if (error || !order) {
      return jsonResponse({ error: 'Order not found' }, 404);
    }

    if (!order.guest_email) {
      return jsonResponse({ customerSent: false, skipped: true });
    }

    const result = await dispatchOrderStatusEmail({
      orderNumber: order.order_number as string,
      orderStatus: (body.orderStatus || order.order_status) as string,
      customerName: (order.guest_name as string) || 'Customer',
      customerEmail: order.guest_email as string,
      shippingZoneId: (order.shipping_zone_id as string) || 'greater-accra-delivery',
      totalPesewas: Number(order.total_pesewas ?? 0),
      items: ((order.order_items ?? []) as OrderEmailLineItem[]),
      pickupCode: (order.pickup_code as string | null) ?? null,
      pickupConfirmed: Boolean(order.pickup_confirmed),
    });

    return jsonResponse({
      ...result,
      orderNumber: order.order_number,
      note: result.skipped
        ? 'RESEND_API_KEY not configured yet. Set RESEND_API_KEY in Supabase Secrets to enable live status emails.'
        : undefined,
    });
  }

  const payload = body as OrderEmailInput;
  const result = await dispatchOrderEmails(payload);

  return jsonResponse({
    ...result,
    orderNumber: payload.orderNumber,
    note: result.skipped
      ? 'RESEND_API_KEY not configured yet. Run `npx supabase secrets set RESEND_API_KEY=... OWNER_ALERT_EMAIL=...` to enable live emails.'
      : undefined,
  });
});
