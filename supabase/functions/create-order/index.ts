// Supabase Edge Function: create-order
// Validates checkout payload with Zod, checks live product prices & stock,
// computes authoritative GHS totals in pesewas, creates the order + payment record while holding
// its stock, and initializes a Paystack Ghana GHS transaction. Cash orders skip Paystack and are
// for pickup only. Without PAYSTACK_SECRET_KEY it refuses every order that is not cash, because
// the order could not be paid for.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { z } from 'https://esm.sh/zod@3.24.2';
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { dispatchOrderEmails } from '../_shared/orderEmail.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';

// How long an unpaid order keeps its stock: enough to approve a MoMo prompt or retry a card.
const STOCK_HOLD_MINUTES = 30;

// How long a cash order is kept for the buyer to collect. The checkout page states this too.
const CASH_HOLD_HOURS = 48;

// SQLSTATE raised by create_held_order when an item has sold out
const OUT_OF_STOCK = 'DS001';

const PAYSTACK_MOMO_PROVIDERS: Record<string, 'mtn' | 'vod' | 'atl'> = {
  momo_mtn: 'mtn',
  momo_telecel: 'vod',
  momo_airteltigo: 'atl',
};

const SHIPPING_ZONES: Record<
  string,
  { feePesewas: number; freeOverPesewas: number | null; allowsAlcohol: boolean; allowsCod: boolean }
> = {
  'greater-accra-delivery': { feePesewas: 0, freeOverPesewas: null, allowsAlcohol: true, allowsCod: false },
  'greater-accra': { feePesewas: 0, freeOverPesewas: null, allowsAlcohol: true, allowsCod: false },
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

function normalizeToLocalGhanaPhone(raw: string): string {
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
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const limited = await enforceRateLimit(req, adminClient, {
      scope: 'create-order',
      limit: 10,
      windowSeconds: 600,
    });
    if (limited) return limited;

    const body = await req.json().catch(() => null);
    if (!body) {
      return jsonResponse({ error: 'Invalid JSON request body' }, 400);
    }
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse({ error: 'Invalid checkout data', details: parsed.error.flatten() }, 400);
    }

    const input = parsed.data;
    const zone = SHIPPING_ZONES[input.shippingZoneId];
    if (!zone) {
      return jsonResponse({ error: 'Unsupported shipping zone' }, 400);
    }

    const isCash = input.paymentMethod === 'cash_on_delivery';
    if (isCash && !zone.allowsCod) {
      return jsonResponse({ error: 'Cash is only accepted when you pick up your order' }, 400);
    }

    const paystackSecretKey = Deno.env.get('PAYSTACK_SECRET_KEY') ?? '';
    if (!isCash && !paystackSecretKey) {
      console.error('create-order refused: PAYSTACK_SECRET_KEY is not set');
      return jsonResponse(
        { error: 'Online payment is not available right now, so we could not take your order.' },
        503,
      );
    }

    if (isCash) {
      // A cash order holds stock for days without any payment, so each phone gets one at a time
      const phone = normalizeToLocalGhanaPhone(input.guestPhone);
      const { data: openCashOrders, error: openError } = await adminClient
        .from('orders')
        .select('id')
        .in('guest_phone', [phone, `+233${phone.slice(1)}`])
        .eq('payment_status', 'cod_due')
        .in('stock_status', ['held', 'committed']);
      if (openError) throw new Error(openError.message);
      if (openCashOrders?.length) {
        return jsonResponse(
          {
            error:
              'This phone number already has a cash order waiting for pickup. Please collect it first, or pay for this one with Mobile Money.',
          },
          409,
        );
      }
    }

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

    // Free stock from abandoned checkouts first, including this buyer's own earlier attempt
    const { error: releaseError } = await adminClient.rpc('release_stock_holds', {
      p_email: input.guestEmail,
      p_phone: input.guestPhone,
    });
    if (releaseError) console.error('release_stock_holds failed:', releaseError.message);

    // Authoritative server-side price lookup (including active Flash Sales and product discounts). create_held_order makes the final stock check.
    const productIds = Array.from(new Set(input.items.map((i) => i.productId)));
    const { data: products, error: prodError } = await adminClient
      .from('products')
      .select('id, name, slug, unit_label, price_pesewas, discount_price_pesewas, categories!inner(slug)')
      .in('id', productIds);

    if (prodError || !products || products.length !== productIds.length) {
      return jsonResponse({ error: 'One or more products are unavailable' }, 400);
    }

    // Apply discounted Flash Sale prices only when the sale is visible and within its live window
    const flashPriceByProduct = new Map<string, number>();
    const { data: flashConfig } = await adminClient
      .from('flash_sale_config')
      .select('is_visible, starts_at, ends_at')
      .eq('id', 'default')
      .maybeSingle();

    const nowMs = Date.now();
    const flashIsLive =
      Boolean(flashConfig?.is_visible) &&
      new Date(flashConfig!.starts_at).getTime() <= nowMs &&
      new Date(flashConfig!.ends_at).getTime() > nowMs;

    if (flashIsLive) {
      const { data: flashItems } = await adminClient
        .from('flash_sale_items')
        .select('product_id, sale_price_pesewas')
        .in('product_id', productIds);
      for (const fi of flashItems ?? []) {
        if (typeof fi.sale_price_pesewas === 'number' && fi.sale_price_pesewas > 0) {
          flashPriceByProduct.set(fi.product_id as string, fi.sale_price_pesewas);
        }
      }
    }

    let subtotalPesewas = 0;
    let containsAlcohol = false;

    const lineItems = input.items.map((item) => {
      const product = products.find((p) => p.id === item.productId)!;
      const categorySlug = Array.isArray(product.categories)
        ? product.categories[0]?.slug
        : (product.categories as { slug: string } | null)?.slug;
      if (categorySlug === 'wine') containsAlcohol = true;

      const flashPrice = flashPriceByProduct.get(product.id);
      const productDiscount =
        typeof product.discount_price_pesewas === 'number' &&
        product.discount_price_pesewas > 0 &&
        product.discount_price_pesewas < product.price_pesewas
          ? product.discount_price_pesewas
          : undefined;
      const effectivePrice =
        flashPrice !== undefined && flashPrice < product.price_pesewas
          ? flashPrice
          : productDiscount !== undefined
            ? productDiscount
            : product.price_pesewas;
      const lineTotal = effectivePrice * item.quantity;
      subtotalPesewas += lineTotal;

      return {
        product_id: product.id,
        product_name: product.name,
        product_slug: product.slug,
        unit_label: product.unit_label,
        quantity: item.quantity,
        unit_price_pesewas: effectivePrice,
        line_total_pesewas: lineTotal,
      };
    });

    const shippingPesewas =
      zone.freeOverPesewas !== null && subtotalPesewas >= zone.freeOverPesewas ? 0 : zone.feePesewas;
    const totalPesewas = subtotalPesewas + shippingPesewas;
    const orderNumber = `DS-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const paymentReference = `${isCash ? 'CASH' : 'PAY'}-${orderNumber}`;
    const pickupCode =
      input.shippingZoneId === 'accra-pickup'
        ? String(Math.floor(1000 + Math.random() * 9000))
        : null;

    const cleanMomo = isCash ? '' : normalizeToLocalGhanaPhone(input.momoNumber);
    const maskedPhone =
      cleanMomo.length >= 6 ? `${cleanMomo.slice(0, 4)}****${cleanMomo.slice(-2)}` : null;

    const { data: order, error: orderError } = await adminClient.rpc('create_held_order', {
      p_order: {
        order_number: orderNumber,
        customer_id: customerId,
        guest_email: input.guestEmail,
        guest_name: input.guestName,
        guest_phone: input.guestPhone,
        shipping_zone_id: input.shippingZoneId,
        shipping_address: input.address,
        payment_method: input.paymentMethod,
        payment_status: isCash ? 'cod_due' : 'awaiting_momo',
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
      },
      p_items: lineItems,
      p_payment: {
        provider: isCash ? 'cash' : 'paystack',
        provider_reference: paymentReference,
        method: input.paymentMethod,
        momo_phone_masked: maskedPhone,
      },
      p_hold_minutes: isCash ? CASH_HOLD_HOURS * 60 : STOCK_HOLD_MINUTES,
    });

    if (orderError?.code === OUT_OF_STOCK) {
      return jsonResponse({ error: orderError.message }, 409);
    }
    if (orderError || !order) {
      throw new Error(orderError?.message ?? 'Failed to create order');
    }

    if (isCash) {
      try {
        await dispatchOrderEmails({
          orderNumber,
          customerName: input.guestName,
          customerEmail: input.guestEmail,
          customerPhone: input.guestPhone,
          paymentMethodLabel: `Not paid yet. Cash due at pickup, within ${CASH_HOLD_HOURS} hours`,
          shippingZoneName: 'Pick up (Agblezaa, Spintex)',
          addressSummary: [input.address.streetLine, input.address.city, input.address.region]
            .filter(Boolean)
            .join(', '),
          subtotalPesewas,
          shippingPesewas,
          totalPesewas,
          items: lineItems,
          notes: input.notes,
          pickupCode,
        });
      } catch (err) {
        // The order stands even if the email service is unavailable
        console.error(`Emails for ${orderNumber} failed:`, err);
      }
      return jsonResponse({ order: { ...order, momo_phone_masked: null }, paystack: null }, 201);
    }

    // Initialize hosted Paystack GHS checkout (strictly validate callback origin via URL parser)
    let safeCallback = 'https://desistas.vercel.app/checkout';
    if (input.callbackUrl) {
      try {
        const parsedUrl = new URL(input.callbackUrl);
        if (
          parsedUrl.origin === 'https://desistas.vercel.app' ||
          (parsedUrl.protocol === 'http:' && parsedUrl.hostname === 'localhost')
        ) {
          safeCallback = parsedUrl.toString();
        }
      } catch {
        // Keep default safe callback
      }
    }

    let paystack: { authorization_url: string; access_code: string; reference: string };
    try {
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
      paystack = paystackJson.data;
    } catch (err) {
      // The buyer never reached the payment page: cancelling returns the stock at once
      const { error: cancelError } = await adminClient
        .from('orders')
        .update({ order_status: 'cancelled', payment_status: 'failed' })
        .eq('id', order.id);
      if (cancelError) console.error(`Could not cancel ${orderNumber}:`, cancelError.message);
      throw err;
    }

    return jsonResponse(
      {
        order: { ...order, momo_phone_masked: maskedPhone },
        paystack,
      },
      201,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return jsonResponse({ error: message }, 500);
  }
});
