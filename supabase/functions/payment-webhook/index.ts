// Supabase Edge Function: payment-webhook
// Receives Paystack webhooks signed with HMAC-SHA512 (`x-paystack-signature`)
// using PAYSTACK_SECRET_KEY and idempotently marks orders paid server-side.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { settlePaidOrder } from '../_shared/paystackSettle.ts';

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifySignature(payload: string, signature: string | null, secret: string): Promise<boolean> {
  if (!signature || !secret) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign'],
  );
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  const expected = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return timingSafeHexEqual(expected, signature.trim().toLowerCase());
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get('x-paystack-signature') ?? req.headers.get('x-payment-signature');
  const secret =
    Deno.env.get('PAYSTACK_SECRET_KEY') || Deno.env.get('PAYMENT_WEBHOOK_SECRET') || '';

  const isValid = await verifySignature(rawBody, signature, secret);
  if (!isValid) {
    return new Response(JSON.stringify({ error: 'Invalid webhook signature' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let event: {
    event: string;
    data?: { reference?: string; status?: string; amount?: number; currency?: string };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const reference = event.data?.reference;
  if (!reference) {
    return new Response(JSON.stringify({ error: 'Missing payment reference' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const adminClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  if (event.event === 'charge.success' && event.data?.status === 'success') {
    const { data: payment } = await adminClient
      .from('payments')
      .select('amount_pesewas')
      .eq('provider_reference', reference)
      .maybeSingle();

    if (payment && event.data.currency === 'GHS' && event.data.amount === payment.amount_pesewas) {
      await settlePaidOrder(adminClient, reference, event.data as Record<string, unknown>);
    }
  } else if (event.event === 'charge.failed') {
    // Only a pending payment can fail: this event can arrive after a successful retry.
    // The stock hold keeps running, because the buyer can try again on the same payment page.
    const { data: payment } = await adminClient
      .from('payments')
      .update({ status: 'failed' })
      .eq('provider_reference', reference)
      .eq('status', 'pending')
      .select('order_id')
      .maybeSingle();

    if (payment?.order_id) {
      await adminClient
        .from('orders')
        .update({ payment_status: 'failed' })
        .eq('id', payment.order_id)
        .neq('payment_status', 'paid');
    }
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
