// Supabase Edge Function: create-order
// Validates checkout payload with Zod, checks live product prices & stock,
// enforces 18+ verification for wine, computes GHS totals server-side,
// and creates orders + order_items + Mobile Money / COD payment records.
// Uses SUPABASE_SERVICE_ROLE_KEY strictly server-side (never exposed to browser).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { z } from 'https://esm.sh/zod@3.24.2';
import { dispatchOrderEmails } from '../_shared/orderEmail.ts';

const PAYMENT_LABELS: Record<string, string> = {
  momo_mtn: 'MTN Mobile Money (MoMo)',
  momo_telecel: 'Telecel Cash',
  momo_airteltigo: 'AirtelTigo Money (AT Money)',
  cash_on_delivery: 'Cash on Delivery / Pickup',
};

const ZONE_LABELS: Record<string, string> = {
  'greater-accra': 'Greater Accra Express',
  'ashanti-kumasi': 'Kumasi & Ashanti',
  'central-western': 'Takoradi & Cape Coast',
  'nationwide-other': 'Nationwide Regional Delivery',
  'accra-pickup': 'Accra Showroom Pickup',
};

const SHIPPING_ZONES: Record<
  string,
  { feePesewas: number; freeOverPesewas: number | null; allowsAlcohol: boolean; allowsCod: boolean }
> = {
  'greater-accra': { feePesewas: 3500, freeOverPesewas: 60000, allowsAlcohol: true, allowsCod: true },
  'ashanti-kumasi': { feePesewas: 6500, freeOverPesewas: 90000, allowsAlcohol: true, allowsCod: false },
  'central-western': { feePesewas: 6500, freeOverPesewas: null, allowsAlcohol: true, allowsCod: false },
  'nationwide-other': { feePesewas: 8500, freeOverPesewas: null, allowsAlcohol: false, allowsCod: false },
  'accra-pickup': { feePesewas: 0, freeOverPesewas: 0, allowsAlcohol: true, allowsCod: true },
};

const checkoutSchema = z.object({
  guestName: z.string().trim().min(2).max(120),
  guestEmail: z.string().trim().email(),
  guestPhone: z.string().trim().regex(/^(\+233|0)[235]\d{8}$/, 'Valid Ghana phone required'),
  shippingZoneId: z.string().min(1),
  address: z.object({
    streetLine: z.string().trim().min(3).max(200),
    landmark: z.string().trim().max(150).optional().default(''),
    city: z.string().trim().min(2).max(80),
    region: z.string().trim().min(2).max(80),
    ghanaPostGps: z.string().trim().max(30).optional().default(''),
  }),
  paymentMethod: z.enum(['momo_mtn', 'momo_telecel', 'momo_airteltigo', 'cash_on_delivery']),
  momoNumber: z.string().trim().optional().default(''),
  ageVerified18Plus: z.boolean(),
  notes: z.string().trim().max(400).optional().default(''),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1),
});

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  try {
    const body = await req.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse({ error: 'Invalid checkout data', details: parsed.error.flatten() }, 400);
    }

    const input = parsed.data;
    const zone = SHIPPING_ZONES[input.shippingZoneId];
    if (!zone) {
      return jsonResponse({ error: 'Unsupported shipping zone' }, 400);
    }

    if (input.paymentMethod === 'cash_on_delivery' && !zone.allowsCod) {
      return jsonResponse(
        { error: 'Cash on Delivery is only available in Greater Accra or Accra Showroom Pickup' },
        400,
      );
    }

    if (input.paymentMethod !== 'cash_on_delivery') {
      const cleanMomo = input.momoNumber.replace(/[\s-()]/g, '');
      if (!/^(\+233|0)[235]\d{8}$/.test(cleanMomo)) {
        return jsonResponse({ error: 'Enter a valid Ghana Mobile Money number' }, 400);
      }
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Optional authenticated user attribution (works seamlessly for guest checkout too)
    let customerId: string | null = null;
    const authHeader = req.headers.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.replace('Bearer ', '');
      const { data: userData } = await adminClient.auth.getUser(token);
      if (userData.user) {
        customerId = userData.user.id;
        // Ensure public.customers row exists before referencing it from orders.customer_id
        await adminClient.from('customers').upsert(
          {
            id: customerId,
            email: userData.user.email ?? input.guestEmail,
            full_name: input.guestName,
            phone: input.guestPhone,
          },
          { onConflict: 'id' },
        );
      }
    }

    // Load authoritative product prices, stock, and category slugs from Postgres
    const productIds = Array.from(new Set(input.items.map((i) => i.productId)));
    const { data: products, error: prodError } = await adminClient
      .from('products')
      .select('id, name, slug, unit_label, price_pesewas, stock, is_active, categories!inner(slug)')
      .in('id', productIds);

    if (prodError || !products || products.length !== productIds.length) {
      return jsonResponse({ error: 'One or more products are unavailable' }, 400);
    }

    let subtotalPesewas = 0;
    let containsAlcohol = false;
    const stockUpdates: Array<{ id: string; nextStock: number }> = [];

    const lineItems = input.items.map((item) => {
      const product = products.find((p) => p.id === item.productId)!;
      if (!product.is_active || product.stock < item.quantity) {
        throw new Error(`Insufficient stock for ${product.name}`);
      }
      const categorySlug = Array.isArray(product.categories)
        ? product.categories[0]?.slug
        : (product.categories as { slug: string } | null)?.slug;
      if (categorySlug === 'wine') containsAlcohol = true;

      const lineTotal = product.price_pesewas * item.quantity;
      subtotalPesewas += lineTotal;
      stockUpdates.push({ id: product.id, nextStock: Math.max(0, product.stock - item.quantity) });

      return {
        product_id: product.id,
        product_name: product.name,
        product_slug: product.slug,
        unit_label: product.unit_label,
        quantity: item.quantity,
        unit_price_pesewas: product.price_pesewas,
        line_total_pesewas: lineTotal,
      };
    });

    if (containsAlcohol && !input.ageVerified18Plus) {
      return jsonResponse({ error: '18+ age verification is required for wine orders' }, 400);
    }

    if (containsAlcohol && !zone.allowsAlcohol) {
      return jsonResponse(
        { error: 'Alcohol delivery is currently restricted for the selected region' },
        400,
      );
    }

    const shippingPesewas =
      zone.freeOverPesewas !== null && subtotalPesewas >= zone.freeOverPesewas ? 0 : zone.feePesewas;
    const totalPesewas = subtotalPesewas + shippingPesewas;
    const orderNumber = `DS-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

    const paymentStatus = input.paymentMethod === 'cash_on_delivery' ? 'cod_due' : 'awaiting_momo';
    const orderStatus = input.paymentMethod === 'cash_on_delivery' ? 'confirmed' : 'pending';

    const { data: order, error: orderError } = await adminClient
      .from('orders')
      .insert({
        order_number: orderNumber,
        customer_id: customerId,
        guest_email: input.guestEmail,
        guest_name: input.guestName,
        guest_phone: input.guestPhone,
        shipping_zone_id: input.shippingZoneId,
        shipping_address: input.address,
        payment_method: input.paymentMethod,
        payment_status: paymentStatus,
        order_status: orderStatus,
        contains_alcohol: containsAlcohol,
        age_verified_18_plus: input.ageVerified18Plus,
        subtotal_pesewas: subtotalPesewas,
        shipping_pesewas: shippingPesewas,
        total_pesewas: totalPesewas,
        currency: 'GHS',
        notes: input.notes,
      })
      .select('*')
      .single();

    if (orderError || !order) {
      throw new Error(orderError?.message ?? 'Failed to create order');
    }

    const { data: insertedItems, error: itemsError } = await adminClient
      .from('order_items')
      .insert(lineItems.map((li) => ({ ...li, order_id: order.id })))
      .select('*');

    if (itemsError) {
      throw new Error(itemsError.message);
    }

    const cleanMomo = input.momoNumber.replace(/[\s-()]/g, '');
    const maskedPhone =
      cleanMomo.length >= 6 ? `${cleanMomo.slice(0, 4)}****${cleanMomo.slice(-2)}` : null;

    await adminClient.from('payments').insert({
      order_id: order.id,
      provider: input.paymentMethod === 'cash_on_delivery' ? 'cod' : 'momo_ghana',
      provider_reference: `PAY-${orderNumber}`,
      method: input.paymentMethod,
      momo_phone_masked: maskedPhone,
      amount_pesewas: totalPesewas,
      currency: 'GHS',
      status: 'pending',
    });

    // Decrement product stock
    await Promise.all(
      stockUpdates.map((u) =>
        adminClient.from('products').update({ stock: u.nextStock }).eq('id', u.id),
      ),
    );

    // Fire customer confirmation + owner alert emails (non-blocking if RESEND_API_KEY unset)
    const addressSummary = [
      input.address.streetLine,
      input.address.landmark,
      input.address.city,
      input.address.region,
      input.address.ghanaPostGps ? `GPS: ${input.address.ghanaPostGps}` : '',
    ]
      .filter(Boolean)
      .join(', ');

    try {
      await dispatchOrderEmails({
        orderNumber,
        customerName: input.guestName,
        customerEmail: input.guestEmail,
        customerPhone: input.guestPhone,
        paymentMethodLabel: PAYMENT_LABELS[input.paymentMethod] ?? input.paymentMethod,
        shippingZoneName: ZONE_LABELS[input.shippingZoneId] ?? input.shippingZoneId,
        addressSummary,
        subtotalPesewas,
        shippingPesewas,
        totalPesewas,
        items: lineItems.map((li) => ({
          product_name: li.product_name,
          unit_label: li.unit_label,
          quantity: li.quantity,
          line_total_pesewas: li.line_total_pesewas,
        })),
        notes: input.notes,
      });
    } catch {
      // Never block order confirmation if transactional email provider fails
    }

    return jsonResponse(
      {
        order: {
          ...order,
          momo_phone_masked: maskedPhone,
          items: insertedItems ?? [],
        },
      },
      201,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return jsonResponse({ error: message }, 500);
  }
});
