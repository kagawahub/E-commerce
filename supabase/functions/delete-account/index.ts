// Supabase Edge Function: delete-account
// Allows an authenticated customer to permanently delete their own account.
// - Verifies the caller's Supabase JWT on the server.
// - Blocks Owner / Manager staff accounts from self-deletion here.
// - Requires explicit confirmation payload `{ confirm: "DELETE" }`.
// - Cascades deletion of customer profile, saved addresses, cart items, and
//   notifications while keeping past orders intact (customer_id -> null) for
//   shop accounting.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { z } from 'https://esm.sh/zod@3.24.2';
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { enforceRateLimit } from '../_shared/rateLimit.ts';

const requestSchema = z.object({
  confirm: z.literal('DELETE', {
    errorMap: () => ({ message: 'Type DELETE to confirm permanent account deletion.' }),
  }),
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
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Authentication required.' }, 401);
    }

    const token = authHeader.replace('Bearer ', '').trim();
    const adminClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const limited = await enforceRateLimit(req, adminClient, {
      scope: 'delete-account',
      limit: 5,
      windowSeconds: 900,
    });
    if (limited) return limited;

    const { data: callerData, error: callerErr } = await adminClient.auth.getUser(token);
    if (callerErr || !callerData.user) {
      return jsonResponse({ error: 'Invalid or expired session. Please sign in again.' }, 401);
    }
    const caller = callerData.user;

    const raw = await req.json().catch(() => ({}));
    const parsed = requestSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonResponse(
        { error: parsed.error.issues[0]?.message ?? 'Invalid confirmation payload.' },
        400,
      );
    }

    // Prevent staff (Owner / Manager) accounts from self-deleting via the customer endpoint
    const { data: staffRow } = await adminClient
      .from('admin_users')
      .select('user_id')
      .eq('user_id', caller.id)
      .maybeSingle();

    if (staffRow) {
      return jsonResponse(
        {
          error:
            'Staff accounts cannot be deleted here. Ask the shop Owner to remove your access in the Admin Portal.',
        },
        403,
      );
    }

    const { error: deleteErr } = await adminClient.auth.admin.deleteUser(caller.id);
    if (deleteErr) {
      return jsonResponse({ error: deleteErr.message || 'Unable to delete account.' }, 500);
    }

    return jsonResponse({ deleted: true });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unexpected server error.' },
      500,
    );
  }
});
