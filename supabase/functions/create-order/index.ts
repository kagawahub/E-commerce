// Supabase Edge Function: create-order
// Validates checkout payload with Zod, checks live product prices & stock,
// enforces 18+ verification for wine, computes GHS totals server-side,
// and creates pending orders + Mobile Money / COD payment records.
// Uses SUPABASE_SERVICE_ROLE_KEY strictly server-side (never exposed to browser).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { z } from 'https://esm.sh/zod@4.1.12';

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
  momoNumber: z.string().trim().optional(),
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
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ error: 'Invalid checkout data', details: parsed.error.flatten() }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const input = parsed.data;
    const zone = SHIPPING_ZONES[input.shippingZoneId];
    if (!zone) {
      return new Response(JSON.stringify({ error: 'Unsupported shipping zone' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (input.paymentMethod === 'cash_on_delivery' && !zone.allowsCod) {
      return new Response(
        JSON.stringify({ error: 'Cash on Delivery is only available in Greater Accra or Store Pickup' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Optional authenticated user attribution
    let customerId: string | null = null;
    const authHeader = req.headers.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.replace('Bearer ', '');
      const { data: userData } = await adminClient.auth.getUser(token);
      customerId = userData.user?.id ?? null;
    }

    // Load authoritative product prices & categories from Postgres
    const productIds = input.items.map((i) => i.productId);
    const { data: products, error: prodError } = await adminClient
      .from('products')
      .select('id, name, slug, unit_label, price_pesewas, stock, is_active, categories(slug)')
      .in('id', productIds);

    if (prodError || !products || products.length !== productIds.length) {
      return new Response(JSON.stringify({ error: 'One or more products are unavailable' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let subtotalPesewas = 0;
    let containsAlcohol = false;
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
      return new Response(JSON.stringify({ error: '18+ age verification is required for wine orders' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (containsAlcohol && !zone.allowsAlcohol) {
      return new Response(
        JSON.stringify({ error: 'Alcohol delivery is currently restricted for the selected region' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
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
      .select('id, order_number, total_pesewas, payment_status, order_status')
      .single();

    if (orderError || !order) {
      throw new Error(orderError?.message ?? 'Failed to create order');
    }

    await adminClient.from('order_items').insert(
      lineItems.map((li) => ({ ...li, order_id: order.id })),
    );

    const maskedPhone = input.momoNumber
      ? `${input.momoNumber.slice(0, 4)}****${input.momoNumber.slice(-2)}`
      : null;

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

    return new Response(JSON.stringify({ order }), {
      status: 201,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
