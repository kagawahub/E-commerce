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
  pickupCode?: string | null;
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
  return `GH₵${(pesewas / 100).toFixed(2)}`;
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
  const ownerOrderEmailsEnabled =
    (Deno.env.get('OWNER_ORDER_EMAILS') ?? 'true').trim().toLowerCase() !== 'false';
  const ownerEmail = ownerOrderEmailsEnabled ? Deno.env.get('OWNER_ALERT_EMAIL') || '' : '';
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

        ${
          input.pickupCode
            ? `<div style="margin-top:18px;padding:16px;background:#F0FDF4;border:1px solid #86EFAC;border-radius:12px;font-family:sans-serif;text-align:center;">
                <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#15803D;">Spintex Pickup Handover Code</p>
                <p style="margin:6px 0 10px;font-size:28px;font-weight:800;letter-spacing:0.18em;color:#14532D;font-family:monospace;">${escapeHtml(input.pickupCode)}</p>
                <p style="margin:0 0 14px;font-size:12px;color:#334155;line-height:1.5;">
                  Show this code to our staff at Agblezaa, Spintex and tap Confirm Pickup right before your parcel is handed to you or your rider.
                </p>
                <a href="https://desistas.vercel.app/pickup/${encodeURIComponent(input.orderNumber)}" style="display:inline-block;background:#14532D;color:#FFFFFF;text-decoration:none;padding:10px 20px;border-radius:999px;font-size:13px;font-weight:700;">
                  Confirm Pickup Now →
                </a>
              </div>`
            : ''
        }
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

export interface OrderStatusEmailInput {
  orderNumber: string;
  orderStatus: string;
  customerName: string;
  customerEmail: string;
  shippingZoneId: string;
  totalPesewas: number;
  items: OrderEmailLineItem[];
  pickupCode?: string | null;
  pickupConfirmed?: boolean;
}

function getStatusCopy(orderStatus: string, isPickup: boolean): {
  subjectPrefix: string;
  heading: string;
  body: string;
  badgeBg: string;
  badgeText: string;
  step: number;
} {
  switch (orderStatus) {
    case 'confirmed':
      return {
        subjectPrefix: 'Order Confirmed',
        heading: 'Your order is confirmed!',
        body: 'We have confirmed your order and our team is preparing your items at Agblezaa, Spintex.',
        badgeBg: '#DCFCE7',
        badgeText: '#14532D',
        step: 1,
      };
    case 'packed':
      return {
        subjectPrefix: 'Order Packed',
        heading: 'Your order has been packed!',
        body: isPickup
          ? 'Your items are packed and ready for collection at Agblezaa, Spintex.'
          : 'Your items are packed and ready for rider dispatch across Greater Accra.',
        badgeBg: '#DCFCE7',
        badgeText: '#14532D',
        step: 2,
      };
    case 'out_for_delivery':
      return {
        subjectPrefix: isPickup ? 'Ready for Pickup' : 'Out for Delivery',
        heading: isPickup ? 'Your order is ready for handover!' : 'Your order is on the way!',
        body: isPickup
          ? 'Visit De Sista\'s at Agblezaa, Spintex (or send your rider) and tap Confirm Pickup before handover.'
          : 'Your order has left our Spintex shop and is on its way to you.',
        badgeBg: '#22C55E',
        badgeText: '#14532D',
        step: 3,
      };
    case 'delivered':
      return {
        subjectPrefix: isPickup ? 'Order Collected' : 'Order Delivered',
        heading: isPickup ? 'Order collected — thank you!' : 'Order delivered — thank you!',
        body: 'Thank you for shopping with De Sista\'s. We hope you love your German goods!',
        badgeBg: '#14532D',
        badgeText: '#FFFFFF',
        step: 4,
      };
    case 'cancelled':
      return {
        subjectPrefix: 'Order Cancelled',
        heading: 'Your order has been cancelled',
        body: 'This order has been cancelled. If you have any questions or need assistance, reply or message us on WhatsApp.',
        badgeBg: '#FEE2E2',
        badgeText: '#991B1B',
        step: -1,
      };
    default:
      return {
        subjectPrefix: 'Order Update',
        heading: `Order status updated to ${orderStatus.replaceAll('_', ' ')}`,
        body: 'There is a new status update on your order with De Sista\'s.',
        badgeBg: '#F0FDF4',
        badgeText: '#14532D',
        step: 0,
      };
  }
}

export async function dispatchOrderStatusEmail(
  input: OrderStatusEmailInput,
): Promise<{ customerSent: boolean; skipped?: boolean }> {
  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  if (!resendApiKey) {
    return { customerSent: false, skipped: true };
  }

  const fromAddress = Deno.env.get('EMAIL_FROM') || "De Sista's <onboarding@resend.dev>";
  const isPickup = input.shippingZoneId === 'accra-pickup';
  const copy = getStatusCopy(input.orderStatus, isPickup);
  const itemsHtml = buildItemsTableHtml(input.items);

  const steps = isPickup
    ? ['Confirmed', 'Packed', 'Ready', 'Collected']
    : ['Confirmed', 'Packed', 'On the Way', 'Delivered'];

  const progressHtml =
    copy.step >= 0
      ? `<table width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0 22px;table-layout:fixed;">
          <tr>
            ${steps
              .map((label, idx) => {
                const reached = copy.step >= idx + 1;
                return `<td style="padding:0 3px;vertical-align:top;">
                  <div style="height:6px;border-radius:999px;background:${reached ? '#14532D' : '#DCFCE7'};"></div>
                  <div style="margin-top:6px;font-family:sans-serif;font-size:11px;font-weight:600;color:${reached ? '#14532D' : '#64748B'};">${label}</div>
                </td>`;
              })
              .join('')}
          </tr>
        </table>`
      : '';

  const html = `
    <div style="background:#F0FDF4;padding:32px 16px;font-family:Inter,Arial,sans-serif;color:#1E293B;">
      <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #BBF7D0;border-radius:16px;padding:32px;">
        <p style="margin:0;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#15803D;font-weight:700;">De Sista's · Order Status Update</p>
        <div style="margin-top:12px;">
          <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${copy.badgeBg};color:${copy.badgeText};font-size:12px;font-weight:700;">
            ${escapeHtml(copy.subjectPrefix)}
          </span>
        </div>
        <h1 style="margin:12px 0 8px;font-size:24px;color:#14532D;">${escapeHtml(copy.heading)}</h1>
        <p style="margin:0;font-size:14px;line-height:1.6;color:#334155;">
          Hi ${escapeHtml(input.customerName)}, ${escapeHtml(copy.body)}
        </p>

        ${progressHtml}

        <p style="margin:0 0 8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#64748B;">
          Order ${escapeHtml(input.orderNumber)}
        </p>
        <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:16px;">
          ${itemsHtml}
        </table>

        <table width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;">
          <tr>
            <td style="padding:8px 0 0;font-weight:700;color:#14532D;">Total (GHS)</td>
            <td align="right" style="padding:8px 0 0;font-weight:700;font-size:17px;color:#14532D;">${formatGhs(input.totalPesewas)}</td>
          </tr>
        </table>

        ${
          isPickup &&
          input.pickupCode &&
          !input.pickupConfirmed &&
          input.orderStatus !== 'delivered' &&
          input.orderStatus !== 'cancelled'
            ? `<div style="margin-top:18px;padding:16px;background:#F0FDF4;border:1px solid #86EFAC;border-radius:12px;text-align:center;">
                <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#15803D;">Pickup Handover Code</p>
                <p style="margin:6px 0 10px;font-size:26px;font-weight:800;letter-spacing:0.18em;color:#14532D;font-family:monospace;">${escapeHtml(input.pickupCode)}</p>
                <a href="https://desistas.vercel.app/pickup/${encodeURIComponent(input.orderNumber)}" style="display:inline-block;background:#15803D;color:#FFFFFF;text-decoration:none;padding:10px 20px;border-radius:999px;font-size:13px;font-weight:700;">
                  Confirm Pickup Now →
                </a>
              </div>`
            : ''
        }

        <div style="margin-top:24px;text-align:center;">
          <a href="https://desistas.vercel.app/account" style="display:inline-block;background:#14532D;color:#FFFFFF;text-decoration:none;padding:12px 22px;border-radius:999px;font-size:13px;font-weight:700;">
            Track Your Order Status →
          </a>
        </div>
      </div>
    </div>
  `;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [input.customerEmail],
        subject: `${copy.subjectPrefix} — ${input.orderNumber} | De Sista's`,
        html,
      }),
    });
    return { customerSent: res.ok };
  } catch {
    return { customerSent: false };
  }
}
