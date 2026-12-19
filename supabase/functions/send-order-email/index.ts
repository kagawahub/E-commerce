// Supabase Edge Function: send-order-email
// Sends transactional order confirmation emails via Resend (configure RESEND_API_KEY).

interface OrderEmailPayload {
  to: string;
  customerName: string;
  orderNumber: string;
  totalFormatted: string;
  paymentMethodLabel: string;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const payload = (await req.json()) as OrderEmailPayload;
  const resendApiKey = Deno.env.get('RESEND_API_KEY');

  if (!resendApiKey) {
    return new Response(
      JSON.stringify({
        sent: false,
        note: 'RESEND_API_KEY not set — email logged only in local/staging mode.',
        orderNumber: payload.orderNumber,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: "De Sista's <orders@desistas.example>",
      to: [payload.to],
      subject: `Order Confirmed — ${payload.orderNumber} | De Sista's`,
      html: `
        <div style="font-family: Georgia, serif; color: #1B1B1F; background: #FBF9F6; padding: 32px;">
          <h1 style="color: #1F3A34; margin-bottom: 8px;">De Sista's</h1>
          <p style="font-family: sans-serif;">Hello ${payload.customerName},</p>
          <p style="font-family: sans-serif;">Thank you for your order <strong>${payload.orderNumber}</strong>.</p>
          <p style="font-family: sans-serif;">Total: <strong>${payload.totalFormatted}</strong> (${payload.paymentMethodLabel})</p>
          <p style="font-family: sans-serif; color: #6B6B75; font-size: 13px;">Curated German Goods · Delivered across Ghana</p>
        </div>
      `,
    }),
  });

  return new Response(JSON.stringify({ sent: response.ok }), {
    status: response.ok ? 200 : 502,
    headers: { 'Content-Type': 'application/json' },
  });
});
