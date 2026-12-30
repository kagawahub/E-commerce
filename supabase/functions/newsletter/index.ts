// Supabase Edge Function: newsletter
// - action: "subscribe" (public) -> saves email in public.newsletter_subscribers and sends a welcome email via Resend
// - action: "broadcast" (staff-only via requireStaff) -> sends a Fresh Arrivals update to all subscribers via Resend

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { z } from 'https://esm.sh/zod@3.24.2';
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';
import { requireStaff } from '../_shared/staffAuth.ts';

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const subscribeSchema = z.object({
  action: z.literal('subscribe'),
  email: z.string().trim().email('Please enter a valid email address').max(160),
});

const broadcastSchema = z.object({
  action: z.literal('broadcast'),
  subject: z.string().trim().min(3, 'Subject must be at least 3 characters').max(140),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(3000),
  ctaLabel: z.string().trim().max(60).optional().default('Shop Fresh Arrivals'),
  ctaPath: z.string().trim().max(120).optional().default('/shop'),
});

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
    const body = await req.json().catch(() => null);
    if (!body) {
      return jsonResponse({ error: 'Invalid JSON request body' }, 400);
    }
    const adminClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const resendApiKey = Deno.env.get('RESEND_API_KEY') ?? '';
    const fromAddress = Deno.env.get('EMAIL_FROM') || "De Sista's <onboarding@resend.dev>";

    if (body?.action === 'subscribe') {
      const limited = await enforceRateLimit(req, adminClient, {
        scope: 'newsletter-subscribe',
        limit: 5,
        windowSeconds: 900,
      });
      if (limited) return limited;
      const parsed = subscribeSchema.safeParse(body);
      if (!parsed.success) {
        return jsonResponse(
          { error: parsed.error.issues[0]?.message ?? 'Enter a valid email address' },
          400,
        );
      }

      const normalizedEmail = parsed.data.email.toLowerCase();

      const { data: existing } = await adminClient
        .from('newsletter_subscribers')
        .select('id')
        .eq('email', normalizedEmail)
        .maybeSingle();

      if (existing) {
        return jsonResponse({ subscribed: true, alreadySubscribed: true, welcomeSent: false });
      }

      const { error: insertErr } = await adminClient
        .from('newsletter_subscribers')
        .insert({ email: normalizedEmail });

      if (insertErr) {
        throw new Error(insertErr.message);
      }

      let welcomeSent = false;
      if (resendApiKey) {
        const welcomeHtml = `
          <div style="background:#F0FDF4;padding:32px 16px;font-family:Inter,Arial,sans-serif;color:#1E293B;">
            <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #BBF7D0;border-radius:16px;padding:32px;">
              <p style="margin:0;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#15803D;font-weight:700;">De Sista's · Fresh Arrivals Dispatch</p>
              <h1 style="margin:10px 0 10px;font-size:24px;color:#14532D;">You're on the arrival list!</h1>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
                Thank you for joining De Sista's. You'll be the first to hear when new German groceries, drinks &amp; cellar bottles, laundry care, body essentials, and flash sales land at our Agblezaa, Spintex shop.
              </p>
              <div style="text-align:center;margin-top:22px;">
                <a href="https://desistas.vercel.app/shop" style="display:inline-block;background:#14532D;color:#FFFFFF;text-decoration:none;padding:12px 22px;border-radius:999px;font-size:13px;font-weight:700;">
                  Browse All German Goods →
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
              to: [normalizedEmail],
              subject: "Welcome to De Sista's Fresh Arrivals!",
              html: welcomeHtml,
            }),
          });
          welcomeSent = res.ok;
        } catch {
          welcomeSent = false;
        }
      }

      return jsonResponse({ subscribed: true, alreadySubscribed: false, welcomeSent }, 201);
    }

    if (body?.action === 'broadcast') {
      const staff = await requireStaff(req, adminClient);
      if (!staff.ok) {
        return jsonResponse({ error: staff.error }, staff.status);
      }

      const parsed = broadcastSchema.safeParse(body);
      if (!parsed.success) {
        return jsonResponse(
          { error: parsed.error.issues[0]?.message ?? 'Invalid newsletter message' },
          400,
        );
      }

      const { data: subscribers, error: listErr } = await adminClient
        .from('newsletter_subscribers')
        .select('email')
        .order('created_at', { ascending: false });

      if (listErr) throw new Error(listErr.message);

      const emails = (subscribers ?? [])
        .map((row) => String(row.email ?? '').trim())
        .filter(Boolean);

      if (emails.length === 0) {
        return jsonResponse({ error: 'No subscribers on your arrival list yet.' }, 400);
      }

      if (!resendApiKey) {
        return jsonResponse({
          sentCount: 0,
          totalCount: emails.length,
          skipped: true,
          note: 'RESEND_API_KEY is not configured in Supabase Secrets.',
        });
      }

      const rawPath = parsed.data.ctaPath.trim();
      const safePath =
        rawPath.startsWith('/') && !rawPath.startsWith('//') && !/[\s"'<>]/.test(rawPath)
          ? rawPath
          : '/shop';
      const ctaUrl = escapeHtml(`https://desistas.vercel.app${safePath}`);
      const paragraphsHtml = parsed.data.message
        .split(/\n{2,}/)
        .map(
          (para) =>
            `<p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#334155;">${escapeHtml(para).replaceAll('\n', '<br/>')}</p>`,
        )
        .join('');

      const html = `
        <div style="background:#F0FDF4;padding:32px 16px;font-family:Inter,Arial,sans-serif;color:#1E293B;">
          <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #BBF7D0;border-radius:16px;padding:32px;">
            <p style="margin:0;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#15803D;font-weight:700;">De Sista's · Fresh Arrivals Dispatch</p>
            <h1 style="margin:10px 0 14px;font-size:24px;color:#14532D;">${escapeHtml(parsed.data.subject)}</h1>
            ${paragraphsHtml}
            <div style="text-align:center;margin-top:24px;">
              <a href="${ctaUrl}" style="display:inline-block;background:#14532D;color:#FFFFFF;text-decoration:none;padding:12px 24px;border-radius:999px;font-size:13px;font-weight:700;">
                ${escapeHtml(parsed.data.ctaLabel || 'Shop Fresh Arrivals')} →
              </a>
            </div>
            <p style="margin:24px 0 0;font-size:11px;color:#64748B;text-align:center;">
              De Sista's · Agblezaa, Spintex, Accra, Ghana
            </p>
          </div>
        </div>
      `;

      let sentCount = 0;
      const results = await Promise.allSettled(
        emails.map((toEmail) =>
          fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: fromAddress,
              to: [toEmail],
              subject: `${parsed.data.subject} | De Sista's`,
              html,
            }),
          }),
        ),
      );

      for (const r of results) {
        if (r.status === 'fulfilled' && r.value.ok) sentCount += 1;
      }

      await adminClient.rpc('log_staff_action', {
        p_actor_id: staff.userId,
        p_action: 'settings_updated',
        p_target_type: 'settings',
        p_target_id: 'newsletter',
        p_target_name: 'Fresh Arrivals Dispatch',
        p_summary: `Sent "${parsed.data.subject}" to ${sentCount} of ${emails.length} subscriber(s)`,
        p_metadata: { sent_count: sentCount, total_count: emails.length },
      });

      return jsonResponse({ sentCount, totalCount: emails.length, skipped: false });
    }

    return jsonResponse({ error: 'Unsupported newsletter action' }, 400);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Newsletter request failed' },
      500,
    );
  }
});
