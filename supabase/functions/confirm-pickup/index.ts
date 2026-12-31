// Supabase Edge Function: confirm-pickup
// Called by the buyer right before De Sista's staff hands the parcel to them or their rider.
// Verifies either authenticated order ownership OR matching order_number + Ghana phone number,
// and refuses any order whose payment has not been received.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { z } from 'https://esm.sh/zod@3.24.2';
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { sendOwnerPaymentAlert } from '../_shared/ownerAlert.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';

const confirmSchema = z.object({
  orderNumber: z.string().trim().min(4).max(40),
  phone: z.string().trim().optional().default(''),
  action: z.enum(['confirm', 'cancel']).optional().default('confirm'),
});

const UNPAID_MESSAGE =
  'Payment for this order has not been received yet, so pickup cannot be confirmed.';

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('233') && digits.length === 12) return `0${digits.slice(3)}`;
  return digits;
}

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
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  try {
    const adminClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const limited = await enforceRateLimit(req, adminClient, {
      scope: 'confirm-pickup',
      limit: 15,
      windowSeconds: 600,
    });
    if (limited) return limited;

    const body = await req.json().catch(() => null);
    const parsed = confirmSchema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse({ error: 'Invalid pickup confirmation request' }, 400);
    }

    let authUserId: string | null = null;
    const authHeader = req.headers.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.replace('Bearer ', '');
      const { data: userData } = await adminClient.auth.getUser(token);
      authUserId = userData.user?.id ?? null;
    }

    const inputRef = parsed.data.orderNumber.trim();
    const isFourDigitCode = /^\d{4}$/.test(inputRef);
    const normalizedInputPhone = parsed.data.phone ? normalizePhone(parsed.data.phone) : '';

    type PickupOrderRow = {
      id: string;
      order_number: string;
      customer_id: string | null;
      guest_name: string;
      guest_phone: string;
      shipping_zone_id: string;
      payment_status: string;
      order_status: string;
      total_pesewas: number;
      pickup_confirmed: boolean;
      pickup_confirmed_at: string | null;
    };

    const ORDER_SELECT =
      'id, order_number, customer_id, guest_name, guest_phone, shipping_zone_id, payment_status, order_status, total_pesewas, pickup_confirmed, pickup_confirmed_at';

    let order: PickupOrderRow | null = null;
    let authorized = false;

    if (isFourDigitCode) {
      const { data: candidates, error } = await adminClient
        .from('orders')
        .select(ORDER_SELECT)
        .eq('pickup_code', inputRef)
        .order('created_at', { ascending: false })
        .limit(10);

      if (error || !candidates || candidates.length === 0) {
        return jsonResponse({ error: 'Order not found. Check your 4-digit pickup code or order number.' }, 404);
      }

      const matched = (candidates as PickupOrderRow[]).find(
        (row) =>
          (authUserId && row.customer_id === authUserId) ||
          (normalizedInputPhone && normalizePhone(row.guest_phone) === normalizedInputPhone),
      );

      if (matched) {
        order = matched;
        authorized = true;
      } else {
        order = candidates[0] as PickupOrderRow;
      }
    } else {
      const { data, error } = await adminClient
        .from('orders')
        .select(ORDER_SELECT)
        .eq('order_number', inputRef.toUpperCase())
        .maybeSingle();

      if (error || !data) {
        return jsonResponse({ error: 'Order not found. Check your 4-digit pickup code or order number.' }, 404);
      }

      order = data as PickupOrderRow;
      if (authUserId && order.customer_id && authUserId === order.customer_id) {
        authorized = true;
      } else if (normalizedInputPhone && normalizedInputPhone === normalizePhone(order.guest_phone)) {
        authorized = true;
      }
    }

    if (!authorized) {
      return jsonResponse(
        { error: 'Phone number does not match this order. Please enter the phone used at checkout.' },
        403,
      );
    }

    if (parsed.data.action === 'cancel') {
      if (order.shipping_zone_id !== 'accra-pickup') {
        return jsonResponse(
          { error: 'Only Showroom Pickup orders can be cancelled on this page.' },
          400,
        );
      }

      if (order.order_status === 'cancelled') {
        return jsonResponse({
          order_number: order.order_number,
          cancelled: true,
          was_paid: order.payment_status === 'paid',
        });
      }

      if (
        order.order_status === 'delivered' ||
        order.order_status === 'out_for_delivery' ||
        order.pickup_confirmed
      ) {
        return jsonResponse(
          {
            error:
              'This order has already been confirmed for pickup or handed over and cannot be cancelled.',
          },
          409,
        );
      }

      const { error: cancelErr } = await adminClient
        .from('orders')
        .update({ order_status: 'cancelled' })
        .eq('id', order.id);

      if (cancelErr) {
        throw new Error(cancelErr.message);
      }

      const wasPaid = order.payment_status === 'paid';
      if (wasPaid) {
        await sendOwnerPaymentAlert('buyer_cancelled', {
          orderNumber: order.order_number,
          customerName: order.guest_name || 'Customer',
          customerPhone: order.guest_phone || '',
          totalPesewas: Number(order.total_pesewas ?? 0),
        }).catch(() => {
          // Don't fail cancellation if alert email cannot be dispatched
        });
      }

      return jsonResponse({
        order_number: order.order_number,
        cancelled: true,
        was_paid: wasPaid,
      });
    }

    if (order.order_status === 'cancelled') {
      return jsonResponse(
        { error: 'This order has been cancelled and cannot be picked up.' },
        409,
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
