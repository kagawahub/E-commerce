// Supabase Edge Function: verify-payment
// Called after Paystack redirects the buyer back to /checkout?reference=PAY-...
// Verifies the transaction directly against Paystack's API using PAYSTACK_SECRET_KEY,
// validates currency (GHS) and exact pesewa amount, and settles the order server-side.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { settlePaidOrder } from '../_shared/paystackSettle.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';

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
      scope: 'verify-payment',
      limit: 20,
      windowSeconds: 300,
    });
    if (limited) return limited;

    const raw = (await req.json().catch(() => ({}))) as { reference?: string };
    const cleanRef = raw.reference?.trim();
    if (!cleanRef || cleanRef.length < 6) {
      return jsonResponse({ error: 'Missing payment reference' }, 400);
    }

    const paystackSecretKey = Deno.env.get('PAYSTACK_SECRET_KEY') ?? '';
    if (!paystackSecretKey) {
      return jsonResponse({ error: 'Paystack is not configured on the server yet.' }, 503);
    }

    const verifyRes = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(cleanRef)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${paystackSecretKey}`,
        },
      },
    );

    const verifyJson = (await verifyRes.json()) as {
      status: boolean;
      message?: string;
      data?: {
        status?: string;
        amount?: number;
        currency?: string;
        reference?: string;
        channel?: string;
        paid_at?: string;
      };
    };

    if (!verifyRes.ok || !verifyJson.status || !verifyJson.data) {
      return jsonResponse(
        { error: verifyJson.message ?? 'Could not verify transaction with Paystack' },
        400,
      );
    }

    const tx = verifyJson.data;
    if (tx.status !== 'success') {
      return jsonResponse(
        { error: `Payment was not completed (status: ${tx.status ?? 'unknown'}). Please try again.` },
        400,
      );
    }

    // Confirm exact GHS amount matches stored payment record
    const { data: paymentRecord } = await adminClient
      .from('payments')
      .select('amount_pesewas, currency')
      .eq('provider_reference', cleanRef)
      .maybeSingle();

    if (!paymentRecord) {
      return jsonResponse({ error: 'Order payment record not found' }, 404);
    }

    if (tx.currency !== 'GHS' || tx.amount !== paymentRecord.amount_pesewas) {
      return jsonResponse({ error: 'Verified payment amount does not match order total' }, 400);
    }

    const settledOrder = await settlePaidOrder(adminClient, cleanRef, tx as Record<string, unknown>);
    return jsonResponse({ order: settledOrder }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected verification error';
    return jsonResponse({ error: message }, 500);
  }
});
