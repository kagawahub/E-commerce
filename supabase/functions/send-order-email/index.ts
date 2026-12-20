// Supabase Edge Function: send-order-email
// Standalone endpoint for sending / resending branded customer receipts & owner alerts via Resend.

import { dispatchOrderEmails, type OrderEmailInput } from '../_shared/orderEmail.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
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
