// Supabase Edge Function: payment-webhook
// Receives signed Mobile Money / Paystack / Hubtel payment webhooks and marks
// orders paid strictly server-side using SUPABASE_SERVICE_ROLE_KEY.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';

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
  return expected === signature;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get('x-payment-signature') ?? req.headers.get('x-paystack-signature');
  const secret = Deno.env.get('PAYMENT_WEBHOOK_SECRET') ?? '';

  const isValid = await verifySignature(rawBody, signature, secret);
  if (!isValid) {
    return new Response(JSON.stringify({ error: 'Invalid webhook signature' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const event = JSON.parse(rawBody) as {
    event: string;
    data?: { reference?: string; status?: string };
  };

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

  const isSuccess = event.event === 'charge.success' || event.data?.status === 'success';
  const { data: payment } = await adminClient
    .from('payments')
    .update({ status: isSuccess ? 'succeeded' : 'failed' })
    .eq('provider_reference', reference)
    .select('order_id')
    .single();

  if (payment?.order_id) {
    await adminClient
      .from('orders')
      .update({
        payment_status: isSuccess ? 'paid' : 'failed',
        order_status: isSuccess ? 'confirmed' : 'pending',
      })
      .eq('id', payment.order_id);
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
