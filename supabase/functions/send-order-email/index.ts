// Supabase Edge Function: send-order-email
// Standalone endpoint for sending / resending branded customer receipts & owner alerts via Resend.
// Staff only (public.admin_users). Checkout and Paystack settlement do not call this endpoint:
// they import dispatchOrderEmails directly, so automatic order emails need no staff session.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { dispatchOrderEmails, type OrderEmailInput } from '../_shared/orderEmail.ts';
import { requireStaff } from '../_shared/staffAuth.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const adminClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const staff = await requireStaff(req, adminClient);
  if (!staff.ok) {
    return new Response(JSON.stringify({ error: staff.error }), {
      status: staff.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const payload = (await req.json()) as OrderEmailInput;
  const result = await dispatchOrderEmails(payload);

  return new Response(
    JSON.stringify({
      ...result,
      orderNumber: payload.orderNumber,
      note: result.skipped
        ? 'RESEND_API_KEY not configured yet. Run `npx supabase secrets set RESEND_API_KEY=... OWNER_ALERT_EMAIL=...` to enable live emails.'
        : undefined,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
});
