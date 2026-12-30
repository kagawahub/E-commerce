// Supabase Edge Function: record-cash-payment
// Staff only. Marks an unpaid pickup order as paid in full with cash. The rules live in the
// record_cash_payment database function, so they apply in one transaction with the stock.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { z } from 'https://esm.sh/zod@3.24.2';
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { requireStaff } from '../_shared/staffAuth.ts';

const requestSchema = z.object({ orderId: z.string().uuid() });

// SQLSTATEs whose messages are written for staff: out of stock, and cash not allowed
const EXPLAINED_ERRORS = ['DS001', 'DS002'];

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

    const staff = await requireStaff(req, adminClient);
    if (!staff.ok) {
      return jsonResponse({ error: staff.error }, staff.status);
    }

    const parsed = requestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return jsonResponse({ error: 'Invalid order' }, 400);
    }

    const { error } = await adminClient.rpc('record_cash_payment', {
      p_order_id: parsed.data.orderId,
      p_staff_id: staff.userId,
    });
    if (error) {
      if (EXPLAINED_ERRORS.includes(error.code)) {
        return jsonResponse({ error: error.message }, 409);
      }
      throw new Error(error.message);
    }

    return jsonResponse({ paid: true });
  } catch (err) {
    console.error('record-cash-payment failed:', err);
    return jsonResponse({ error: 'Could not record the cash payment.' }, 500);
  }
});
