// Supabase Edge Function: yango-delivery
// Server-side integration scaffold for Yango Delivery for Business API v2 (Accra, Ghana).
// Staff only (public.admin_users): every action requires a signed-in Owner / Admin or Manager.
// Supports:
//   - action: "status"   -> reports whether YANGO_DELIVERY_API_TOKEN is configured
//   - action: "estimate" -> calls POST /b2b/cargo/integration/v2/check-price for a live GHS quote
//   - action: "dispatch" -> verifies the order is paid in public.orders and creates an idempotent
//                           delivery claim via POST /b2b/cargo/integration/v2/claims/create
//
// Activation:
//   npx supabase secrets set YANGO_DELIVERY_API_TOKEN="<token>" --remote=wvdkymufqutbgxphyapb

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { z } from 'https://esm.sh/zod@3.24.2';
import { requireStaff } from '../_shared/staffAuth.ts';

const YANGO_API_BASE = 'https://b2b.taxi.yandex.net/b2b/cargo/integration/v2';

// De Sista's showroom pickup point in GeoJSON [longitude, latitude] order required by Yango API
const SHOP_PICKUP = {
  coordinates: [-0.0955, 5.6295] as [number, number],
  fullname: "De Sista's, Agblezaa, Spintex, Accra, Ghana",
  contactName: "De Sista's Showroom",
  contactPhone: '+233557372750',
  contactEmail: 'ghowusuboss@gmail.com',
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

const estimateSchema = z.object({
  action: z.literal('estimate'),
  dropoffAddress: z.string().trim().min(3).max(200),
  dropoffLat: z.number().min(4.5).max(11.5),
  dropoffLng: z.number().min(-3.5).max(1.5),
  itemCount: z.number().int().min(1).max(50).optional().default(1),
});

const dispatchSchema = z.object({
  action: z.literal('dispatch'),
  orderNumber: z.string().trim().min(6).max(40),
  dropoffAddress: z.string().trim().min(3).max(200),
  dropoffLat: z.number().min(4.5).max(11.5),
  dropoffLng: z.number().min(-3.5).max(1.5),
  dropoffComment: z.string().trim().max(250).optional().default(''),
});

const statusSchema = z.object({
  action: z.literal('status'),
});

const requestSchema = z.discriminatedUnion('action', [
  statusSchema,
  estimateSchema,
  dispatchSchema,
]);

function normalizeToE164Ghana(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('233') && digits.length === 12) return `+${digits}`;
  if (digits.startsWith('0') && digits.length === 10) return `+233${digits.slice(1)}`;
  return `+${digits}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  try {
    const adminClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const staff = await requireStaff(req, adminClient);
    if (!staff.ok) {
      return jsonResponse({ error: staff.error }, staff.status);
    }

    const raw = await req.json();
    const parsed = requestSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonResponse({ error: 'Invalid request payload', details: parsed.error.flatten() }, 400);
    }

    const token = Deno.env.get('YANGO_DELIVERY_API_TOKEN') ?? '';
    const input = parsed.data;

    if (input.action === 'status') {
      return jsonResponse({
        configured: Boolean(token),
        provider: 'yango_delivery_ghana',
        pickup: SHOP_PICKUP.fullname,
      });
    }

    if (!token) {
      return jsonResponse(
        {
          configured: false,
          error:
            'Yango Delivery for Business API is not activated yet. Add YANGO_DELIVERY_API_TOKEN to Supabase Secrets once your Yango Business account is approved.',
        },
        503,
      );
    }

    const yangoHeaders = {
      Authorization: `Bearer ${token}`,
      'Accept-Language': 'en',
      'Content-Type': 'application/json',
    };

    if (input.action === 'estimate') {
      const checkRes = await fetch(`${YANGO_API_BASE}/check-price`, {
        method: 'POST',
        headers: yangoHeaders,
        body: JSON.stringify({
          items: [
            {
              quantity: input.itemCount,
              size: { length: 0.3, width: 0.25, height: 0.2 },
              weight: 2.0,
            },
          ],
          route_points: [
            { coordinates: SHOP_PICKUP.coordinates, fullname: SHOP_PICKUP.fullname },
            {
              coordinates: [input.dropoffLng, input.dropoffLat],
              fullname: `${input.dropoffAddress}, Greater Accra, Ghana`,
            },
          ],
          requirements: { taxi_class: 'courier' },
        }),
      });

      const checkJson = (await checkRes.json()) as Record<string, unknown>;
      if (!checkRes.ok) {
        return jsonResponse(
          { error: String(checkJson.message ?? 'Could not fetch Yango Delivery quote') },
          502,
        );
      }

      return jsonResponse({
        configured: true,
        estimate: checkJson,
      });
    }

    // action === 'dispatch' — strictly require an already-paid order in Supabase
    const { data: order, error: orderErr } = await adminClient
      .from('orders')
      .select('id, order_number, guest_name, guest_phone, guest_email, payment_status, total_pesewas, order_items(*)')
      .eq('order_number', input.orderNumber.toUpperCase())
      .maybeSingle();

    if (orderErr || !order) {
      return jsonResponse({ error: 'Order not found' }, 404);
    }

    if (order.payment_status !== 'paid') {
      return jsonResponse(
        { error: 'Order payment must be verified before dispatching a Yango courier' },
        400,
      );
    }

    const orderItems = (order.order_items ?? []) as Array<{
      product_name: string;
      quantity: number;
      unit_price_pesewas: number;
    }>;

    const claimItems = orderItems.map((item) => ({
      pickup_point: 1,
      dropoff_point: 2,
      title: item.product_name,
      quantity: item.quantity,
      cost_value: (item.unit_price_pesewas / 100).toFixed(2),
      cost_currency: 'GHS',
      weight: 0.8,
      size: { length: 0.25, width: 0.2, height: 0.15 },
    }));

    const requestId = `desistas-${order.order_number}`;
    const createRes = await fetch(
      `${YANGO_API_BASE}/claims/create?request_id=${encodeURIComponent(requestId)}`,
      {
        method: 'POST',
        headers: yangoHeaders,
        body: JSON.stringify({
          comment: `De Sista's Order ${order.order_number}`,
          items: claimItems,
          route_points: [
            {
              point_id: 1,
              visit_order: 1,
              type: 'source',
              address: {
                coordinates: SHOP_PICKUP.coordinates,
                fullname: SHOP_PICKUP.fullname,
              },
              contact: {
                name: SHOP_PICKUP.contactName,
                phone: SHOP_PICKUP.contactPhone,
                email: SHOP_PICKUP.contactEmail,
              },
              external_order_id: order.order_number,
            },
            {
              point_id: 2,
              visit_order: 2,
              type: 'destination',
              address: {
                coordinates: [input.dropoffLng, input.dropoffLat],
                fullname: `${input.dropoffAddress}, Greater Accra, Ghana`,
                comment: input.dropoffComment || undefined,
              },
              contact: {
                name: order.guest_name,
                phone: normalizeToE164Ghana(order.guest_phone),
                email: order.guest_email,
              },
              external_order_id: order.order_number,
            },
          ],
          client_requirements: { taxi_class: 'courier' },
        }),
      },
    );

    const claimJson = (await createRes.json()) as { id?: string; status?: string; message?: string };
    if (!createRes.ok || !claimJson.id) {
      return jsonResponse(
        { error: claimJson.message ?? 'Could not create Yango Delivery claim' },
        502,
      );
    }

    return jsonResponse({
      configured: true,
      orderNumber: order.order_number,
      claimId: claimJson.id,
      status: claimJson.status ?? 'new',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected Yango Delivery error';
    return jsonResponse({ error: message }, 500);
  }
});
