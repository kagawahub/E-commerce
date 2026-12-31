// Tells the owner about a payment that cannot simply be fulfilled.
// Uses the same server-only secrets as orderEmail.ts.

const REASONS = {
  short:
    'The buyer paid after their 30-minute stock hold had ended, and at least one item had sold out. The order is paid but not confirmed. Restock and confirm it, or refund the buyer in Paystack.',
  cancelled:
    'The buyer paid for an order that had already been cancelled. Refund the buyer in Paystack, or reopen the order.',
  duplicate:
    'The buyer paid online for an order that was already paid, for example in cash. Refund the online payment in Paystack.',
  buyer_cancelled:
    'The buyer cancelled their paid pickup order on the Confirm Pickup page. Reserved stock has been returned automatically — please refund the buyer in Paystack.',
};

export async function sendOwnerPaymentAlert(
  reason: keyof typeof REASONS,
  order: {
    orderNumber: string;
    customerName: string;
    customerPhone: string;
    totalPesewas: number;
  },
): Promise<void> {
  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  const ownerEmail = Deno.env.get('OWNER_ALERT_EMAIL');
  if (!resendApiKey || !ownerEmail) return;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: Deno.env.get('EMAIL_FROM') || "De Sista's <onboarding@resend.dev>",
      to: [ownerEmail],
      subject: `Action needed: paid order ${order.orderNumber}`,
      text: [
        REASONS[reason],
        '',
        `Order: ${order.orderNumber}`,
        `Amount paid: GH₵${(order.totalPesewas / 100).toFixed(2)}`,
        `Buyer: ${order.customerName}, ${order.customerPhone}`,
      ].join('\n'),
    }),
  });
  if (!res.ok) throw new Error(`Owner alert was refused with status ${res.status}`);
}
