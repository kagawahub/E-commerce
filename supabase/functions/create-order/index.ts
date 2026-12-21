// Supabase Edge Function: create-order
// Validates checkout payload with Zod, checks live product prices & stock,
// computes authoritative GHS totals in pesewas, creates the order + payment record,
// and initializes a Paystack Ghana GHS transaction when PAYSTACK_SECRET_KEY is configured.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { z } from 'https://esm.sh/zod@3.24.2';
import { dispatchOrderEmails } from '../_shared/orderEmail.ts';

const PAYMENT_LABELS: Record<string, string> = {
  momo_mtn: 'MTN MoMo',
  momo_telecel: 'Telecel Cash',
  momo_airteltigo: 'AT Money',
  cash_on_delivery: 'Cash on Delivery / Pickup',
};

const PAYSTACK_MOMO_PROVIDERS: Record<string, 'mtn' | 'vod' | 'atl'> = {
  momo_mtn: 'mtn',
  momo_telecel: 'vod',
  momo_airteltigo: 'atl',
};

const ZONE_LABELS: Record<string, string> = {
  'greater-accra-delivery': 'Delivery (Greater Accra · Uber / Bolt / Yango)',
  'greater-accra': 'Delivery (Greater Accra)',
  'accra-pickup': 'Pick up (Agblezaa, Spintex)',
};

const SHIPPING_ZONES: Record<
  string,
  { feePesewas: number; freeOverPesewas: number | null; allowsAlcohol: boolean; allowsCod: boolean }
> = {
  'greater-accra-delivery': { feePesewas: 0, freeOverPesewas: null, allowsAlcohol: true, allowsCod: true },
  'greater-accra': { feePesewas: 0, freeOverPesewas: null, allowsAlcohol: true, allowsCod: true },
  'accra-pickup': { feePesewas: 0, freeOverPesewas: 0, allowsAlcohol: true, allowsCod: true },
};

const checkoutSchema = z.object({
  guestName: z.string().trim().min(2).max(120),
  guestEmail: z.string().trim().email(),
  guestPhone: z.string().trim().regex(/^(\+233|0)[235]\d{8}$/, 'Valid Ghana phone required'),
  shippingZoneId: z.string().min(1),
  address: z.object({
    streetLine: z.string().trim().max(200).optional().default('Greater Accra'),
    landmark: z.string().trim().max(150).optional().default(''),
    city: z.string().trim().max(80).optional().default('Accra'),
    region: z.string().trim().max(80).optional().default('Greater Accra'),
    ghanaPostGps: z.string().trim().max(30).optional().default(''),
  }),
  paymentMethod: z.enum(['momo_mtn', 'momo_telecel', 'momo_airteltigo', 'cash_on_delivery']),
  momoNumber: z.string().trim().optional().default(''),
  ageVerified18Plus: z.boolean().optional().default(true),
  notes: z.string().trim().max(400).optional().default(''),
  callbackUrl: z.string().url().optional(),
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

function normalizeToLocalGhanaPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('233') && digits.length === 12) return `0${digits.slice(3)}`;
  return digits;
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

    if (input.paymentMethod !== 'cash_on_delivery') {
      const cleanMomo = input.momoNumber.replace(/[\s-()]/g, '');
      if (!/^(\+233|0)[235]\d{8}$/.test(cleanMomo)) {
        return jsonResponse({ error: 'Enter a valid Ghana Mobile Money number' }, 400);
      }
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const paystackSecretKey = Deno.env.get('PAYSTACK_SECRET_KEY') ?? '';
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    let customerId: string | null = null;
    const authHeader = req.headers.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.replace('Bearer ', '');
      const { data: userData } = await adminClient.auth.getUser(token);
      if (userData.user) {
        customerId = userData.user.id;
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

    // Authoritative server-side price & stock lookup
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

    const shippingPesewas =
      zone.freeOverPesewas !== null && subtotalPesewas >= zone.freeOverPesewas ? 0 : zone.feePesewas;
    const totalPesewas = subtotalPesewas + shippingPesewas;
    const orderNumber = `DS-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const paymentReference = `PAY-${orderNumber}`;
    const pickupCode =
      input.shippingZoneId === 'accra-pickup'
        ? String(Math.floor(1000 + Math.random() * 9000))
        : null;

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
        payment_status: 'awaiting_momo',
        order_status: 'pending',
        contains_alcohol: containsAlcohol,
        age_verified_18_plus: true,
        pickup_confirmed: false,
        pickup_code: pickupCode,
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

    const cleanMomo = normalizeToLocalGhanaPhone(input.momoNumber);
    const maskedPhone =
      cleanMomo.length >= 6 ? `${cleanMomo.slice(0, 4)}****${cleanMomo.slice(-2)}` : null;

    await adminClient.from('payments').insert({
      order_id: order.id,
      provider: paystackSecretKey ? 'paystack' : 'momo_ghana',
      provider_reference: paymentReference,
      method: input.paymentMethod,
      momo_phone_masked: maskedPhone,
      amount_pesewas: totalPesewas,
      currency: 'GHS',
      status: 'pending',
    });

    // If PAYSTACK_SECRET_KEY is configured, initialize hosted Paystack GHS checkout
    if (paystackSecretKey) {
      const safeCallback =
        input.callbackUrl &&
        (input.callbackUrl.startsWith('https://desistas.vercel.app') ||
          input.callbackUrl.startsWith('http://localhost:'))
          ? input.callbackUrl
          : 'https://desistas.vercel.app/checkout';

      const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${paystackSecretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: input.guestEmail,
          amount: totalPesewas, // GHS pesewas (integer minor units)
          currency: 'GHS',
          reference: paymentReference,
          callback_url: safeCallback,
          channels: ['mobile_money', 'card'],
          metadata: {
            order_id: order.id,
            order_number: orderNumber,
            customer_name: input.guestName,
            customer_phone: input.guestPhone,
            shipping_zone_id: input.shippingZoneId,
            momo_provider: PAYSTACK_MOMO_PROVIDERS[input.paymentMethod] ?? 'mtn',
            momo_phone: cleanMomo,
          },
        }),
      });

      const paystackJson = (await paystackRes.json()) as {
        status: boolean;
        message?: string;
        data?: { authorization_url: string; access_code: string; reference: string };
      };

      if (!paystackRes.ok || !paystackJson.status || !paystackJson.data?.authorization_url) {
        throw new Error(paystackJson.message ?? 'Paystack initialization failed');
      }

      return jsonResponse(
        {
          order: {
            ...order,
            momo_phone_masked: maskedPhone,
            items: insertedItems ?? [],
          },
          paystack: paystackJson.data,
        },
        201,
      );
    }

    // Fallback mode when PAYSTACK_SECRET_KEY is not set yet: decrement stock & send emails now
    await Promise.all(
      stockUpdates.map((u) =>
        adminClient.from('products').update({ stock: u.nextStock }).eq('id', u.id),
      ),
    );

    const addressSummary = [input.address.streetLine, input.address.city, input.address.region]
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
        items: lineItems,
        notes: input.notes,
      });
    } catch {
      // Non-blocking
    }

    return jsonResponse(
      {
        order: {
          ...order,
          momo_phone_masked: maskedPhone,
          items: insertedItems ?? [],
        },
        paystack: null,
      },
      201,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return jsonResponse({ error: message }, 500);
  }
});
