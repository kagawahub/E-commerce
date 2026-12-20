// Shared Resend transactional email dispatcher for De Sista's Edge Functions.
// Uses server-only secrets: RESEND_API_KEY, EMAIL_FROM, OWNER_ALERT_EMAIL.

export interface OrderEmailLineItem {
  product_name: string;
  unit_label: string;
  quantity: number;
  line_total_pesewas: number;
}

export interface OrderEmailInput {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  paymentMethodLabel: string;
  shippingZoneName: string;
  addressSummary: string;
  subtotalPesewas: number;
  shippingPesewas: number;
  totalPesewas: number;
  items: OrderEmailLineItem[];
  notes?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatGhs(pesewas: number): string {
  return `₵${(pesewas / 100).toFixed(2)}`;
}

function buildItemsTableHtml(items: OrderEmailLineItem[]): string {
  return items
    .map(
      (item) => `
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #E7E1D6; font-family: sans-serif; font-size: 14px; color: #1B1B1F;">
          ${item.quantity} × ${escapeHtml(item.product_name)}${item.unit_label ? ` <span style="color:#6B6B75;font-size:12px;">(${escapeHtml(item.unit_label)})</span>` : ''}
        </td>
        <td align="right" style="padding: 8px 0; border-bottom: 1px solid #E7E1D6; font-family: sans-serif; font-size: 14px; font-weight: 600; color: #1B1B1F;">
          ${formatGhs(item.line_total_pesewas)}
        </td>
      </tr>`,
    )
    .join('');
}

export async function dispatchOrderEmails(
  input: OrderEmailInput,
): Promise<{ customerSent: boolean; ownerSent: boolean; skipped?: boolean }> {
  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  if (!resendApiKey) {
    return { customerSent: false, ownerSent: false, skipped: true };
  }

  const fromAddress = Deno.env.get('EMAIL_FROM') || "De Sista's <onboarding@resend.dev>";
  const ownerEmail = Deno.env.get('OWNER_ALERT_EMAIL') || '';
  const itemsHtml = buildItemsTableHtml(input.items);

  const customerHtml = `
    <div style="background:#FBF9F6;padding:32px 16px;font-family:Georgia,serif;color:#1B1B1F;">
      <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E7E1D6;border-radius:16px;padding:32px;">
        <p style="margin:0;font-family:sans-serif;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#C8A24A;font-weight:700;">De Sista's · German Goods in Ghana</p>
        <h1 style="margin:8px 0 12px;font-size:26px;color:#1F3A34;">Thank you, ${escapeHtml(input.customerName)}!</h1>
        <p style="margin:0 0 20px;font-family:sans-serif;font-size:14px;line-height:1.6;color:#6B6B75;">
          We have received your order <strong style="color:#1B1B1F;">${escapeHtml(input.orderNumber)}</strong>.
        </p>

        <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:16px;">
          ${itemsHtml}
        </table>

        <table width="100%" cellspacing="0" cellpadding="0" style="font-family:sans-serif;font-size:14px;">
          <tr><td style="padding:4px 0;color:#6B6B75;">Subtotal</td><td align="right">${formatGhs(input.subtotalPesewas)}</td></tr>
          <tr><td style="padding:4px 0;color:#6B6B75;">Delivery (${escapeHtml(input.shippingZoneName)})</td><td align="right">${input.shippingPesewas === 0 ? 'Free' : formatGhs(input.shippingPesewas)}</td></tr>
          <tr><td style="padding:10px 0 0;font-weight:700;font-size:16px;color:#1F3A34;">Total (GHS)</td><td align="right" style="padding:10px 0 0;font-weight:700;font-size:18px;color:#1F3A34;">${formatGhs(input.totalPesewas)}</td></tr>
        </table>

        <div style="margin-top:20px;padding:14px;background:#FBF9F6;border:1px solid #E7E1D6;border-radius:12px;font-family:sans-serif;font-size:13px;color:#6B6B75;line-height:1.5;">
          <div><strong style="color:#1B1B1F;">Payment:</strong> ${escapeHtml(input.paymentMethodLabel)}</div>
          <div><strong style="color:#1B1B1F;">Delivery Address:</strong> ${escapeHtml(input.addressSummary)}</div>
        </div>
      </div>
    </div>
  `;

  const sends: Array<Promise<Response>> = [
    fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [input.customerEmail],
        subject: `Order Confirmed — ${input.orderNumber} | De Sista's`,
        html: customerHtml,
      }),
    }),
  ];

  if (ownerEmail) {
    const ownerHtml = `
      <div style="font-family:sans-serif;color:#1B1B1F;padding:24px;background:#FBF9F6;">
        <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E7E1D6;border-radius:14px;padding:24px;">
          <h2 style="margin:0 0 8px;color:#1F3A34;">New Order: ${escapeHtml(input.orderNumber)} (${formatGhs(input.totalPesewas)})</h2>
          <p style="margin:0 0 16px;font-size:14px;color:#6B6B75;">
            <strong>Customer:</strong> ${escapeHtml(input.customerName)} (${escapeHtml(input.customerPhone)} · ${escapeHtml(input.customerEmail)})<br/>
            <strong>Payment:</strong> ${escapeHtml(input.paymentMethodLabel)}<br/>
            <strong>Delivery:</strong> ${escapeHtml(input.shippingZoneName)} — ${escapeHtml(input.addressSummary)}
            ${input.notes ? `<br/><strong>Notes:</strong> ${escapeHtml(input.notes)}` : ''}
          </p>
          <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:16px;">
            ${itemsHtml}
          </table>
          <a href="https://desistas.vercel.app/admin" style="display:inline-block;background:#1F3A34;color:#FFFFFF;text-decoration:none;padding:10px 18px;border-radius:999px;font-size:13px;font-weight:600;">
            Open Owner Admin Portal →
          </a>
        </div>
      </div>
    `;

    sends.push(
      fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [ownerEmail],
          subject: `New Order ${input.orderNumber} · ${formatGhs(input.totalPesewas)} — De Sista's`,
          html: ownerHtml,
        }),
      }),
    );
  }

  const results = await Promise.allSettled(sends);
  const customerSent = results[0]?.status === 'fulfilled' && results[0].value.ok;
  const ownerSent = Boolean(
    ownerEmail && results[1]?.status === 'fulfilled' && results[1].value.ok,
  );
  return { customerSent, ownerSent };
}
