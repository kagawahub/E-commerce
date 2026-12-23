// Supabase Edge Function: confirm-pickup
// Called by the buyer right before De Sista's staff hands the parcel to them or their rider.
// Verifies either authenticated order ownership OR matching order_number + Ghana phone number,
// and refuses any order whose payment has not been received.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { z } from 'https://esm.sh/zod@3.24.2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const confirmSchema = z.object({
  orderNumber: z.string().trim().min(5).max(40),
  phone: z.string().trim().optional().default(''),
});

const UNPAID_MESSAGE =
  'Payment for this order has not been received yet, so pickup cannot be confirmed.';

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('233') && digits.length === 12) return `0${digits.slice(3)}`;
  return digits;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  try {
    const body = await req.json();
    const parsed = confirmSchema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse({ error: 'Invalid pickup confirmation request' }, 400);
    }

    const adminClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: order, error } = await adminClient
      .from('orders')
      .select('id, order_number, customer_id, guest_phone, shipping_zone_id, payment_status, pickup_confirmed, pickup_confirmed_at')
      .eq('order_number', parsed.data.orderNumber.toUpperCase())
      .maybeSingle();

    if (error || !order) {
      return jsonResponse({ error: 'Order not found. Check your order reference number.' }, 404);
    }

    // Authorize either via signed-in customer_id OR matching order phone number
    let authorized = false;
    const authHeader = req.headers.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.replace('Bearer ', '');
      const { data: userData } = await adminClient.auth.getUser(token);
      if (userData.user && order.customer_id && userData.user.id === order.customer_id) {
        authorized = true;
      }
    }

    if (!authorized && parsed.data.phone) {
      if (normalizePhone(parsed.data.phone) === normalizePhone(order.guest_phone)) {
        authorized = true;
      }
    }

    if (!authorized) {
      return jsonResponse(
        { error: 'Phone number does not match this order. Please enter the phone used at checkout.' },
        403,
      );
    }

    // Checked before the already-confirmed shortcut so an unpaid order never reads as released
    if (order.payment_status !== 'paid') {
      return jsonResponse({ error: UNPAID_MESSAGE }, 409);
    }

    if (order.pickup_confirmed) {
      return jsonResponse({
        order_number: order.order_number,
        pickup_confirmed: true,
        pickup_confirmed_at: order.pickup_confirmed_at,
      });
    }

    const confirmedAt = new Date().toISOString();
    const { data: updated, error: updateErr } = await adminClient
      .from('orders')
      .update({
        pickup_confirmed: true,
        pickup_confirmed_at: confirmedAt,
      })
      .eq('id', order.id)
      .eq('payment_status', 'paid')
      .select('id')
      .maybeSingle();

    if (updateErr) {
      throw new Error(updateErr.message);
    }
    if (!updated) {
      return jsonResponse({ error: UNPAID_MESSAGE }, 409);
    }

    return jsonResponse({
      order_number: order.order_number,
      pickup_confirmed: true,
      pickup_confirmed_at: confirmedAt,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return jsonResponse({ error: message }, 500);
  }
});
