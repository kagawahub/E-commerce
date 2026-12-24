// Supabase Edge Function: manage-admins
// Secure server-side admin account management for De Sista's Owner Portal.
// Authenticates the caller via Supabase JWT + public.admin_users check,
// and uses the service role strictly on the server to list, create/promote,
// update roles, reset passwords, or revoke admin accounts.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { z } from 'https://esm.sh/zod@3.24.2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

const requestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }),
  z.object({
    action: z.literal('create'),
    email: z.string().trim().email(),
    fullName: z.string().trim().min(2).max(120),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    role: z.enum(['admin', 'manager']).default('manager'),
  }),
  z.object({
    action: z.literal('update_role'),
    userId: z.string().uuid(),
    role: z.enum(['admin', 'manager']),
  }),
  z.object({
    action: z.literal('remove'),
    userId: z.string().uuid(),
  }),
  z.object({
    action: z.literal('reset_password'),
    userId: z.string().uuid(),
    newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
  }),
]);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Authentication required' }, 401);
    }

    const token = authHeader.replace('Bearer ', '').trim();
    const adminClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: callerData, error: callerErr } = await adminClient.auth.getUser(token);
    if (callerErr || !callerData.user) {
      return jsonResponse({ error: 'Invalid or expired session. Please sign in again.' }, 401);
    }
    const caller = callerData.user;

    const { data: callerAdmin } = await adminClient
      .from('admin_users')
      .select('user_id, role')
      .eq('user_id', caller.id)
      .maybeSingle();

    if (!callerAdmin || callerAdmin.role !== 'admin') {
      return jsonResponse(
        { error: 'Forbidden: Only Owner / Admin accounts can view or manage admin accounts.' },
        403,
      );
    }

    const raw = await req.json();
    const parsed = requestSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonResponse(
        {
          error: parsed.error.issues[0]?.message ?? 'Invalid request payload',
          details: parsed.error.flatten(),
        },
        400,
      );
    }

    const input = parsed.data;

    // The change itself is already saved, so a failure here must be seen rather than swallowed
    async function logStaffChange(action: string, userId: string, email: string, summary: string) {
      const { error } = await adminClient.rpc('log_staff_action', {
        p_actor_id: caller.id,
        p_action: action,
        p_target_type: 'staff',
        p_target_id: userId,
        p_target_name: email || userId,
        p_summary: summary,
      });
      if (error) {
        console.error(`Activity log entry ${action} failed:`, error.message);
        throw new Error('The change was saved, but it could not be added to the activity log.');
      }
    }

    async function emailOf(userId: string): Promise<string> {
      const { data } = await adminClient.auth.admin.getUserById(userId);
      return data?.user?.email ?? '';
    }

    const roleLabel = (role: 'admin' | 'manager') => (role === 'admin' ? 'Owner / Admin' : 'Manager');

    async function fetchAdminRoster() {
      const { data: adminRows, error: rowsErr } = await adminClient
        .from('admin_users')
        .select('user_id, role, created_at')
        .order('created_at', { ascending: true });

      if (rowsErr) throw new Error(rowsErr.message);

      const userIds = (adminRows ?? []).map((r) => r.user_id as string);
      const { data: customerRows } = userIds.length
        ? await adminClient.from('customers').select('id, email, full_name').in('id', userIds)
        : { data: [] };

      const customerMap = new Map(
        (customerRows ?? []).map((c) => [
          c.id as string,
          { email: c.email as string, fullName: (c.full_name as string) ?? '' },
        ]),
      );

      const enriched = await Promise.all(
        (adminRows ?? []).map(async (row) => {
          const uid = row.user_id as string;
          const { data: authInfo } = await adminClient.auth.admin.getUserById(uid);
          const authUser = authInfo?.user;
          const cust = customerMap.get(uid);
          return {
            user_id: uid,
            role: row.role as 'admin' | 'manager',
            email: authUser?.email ?? cust?.email ?? '',
            full_name:
              cust?.fullName ||
              (authUser?.user_metadata?.full_name as string | undefined) ||
              (authUser?.email?.split('@')[0] ?? 'Admin'),
            created_at: row.created_at as string,
            last_sign_in_at: authUser?.last_sign_in_at ?? null,
            is_self: uid === caller.id,
          };
        }),
      );

      return enriched;
    }

    if (input.action === 'list') {
      const admins = await fetchAdminRoster();
      return jsonResponse({ admins, callerRole: callerAdmin.role });
    }

    if (input.action === 'create') {
      const normalizedEmail = input.email.toLowerCase();
      let targetUserId: string | null = null;
      let promotedExisting = false;

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email: normalizedEmail,
        password: input.password,
        email_confirm: true,
        user_metadata: { full_name: input.fullName },
      });

      if (createErr) {
        // If user already exists in auth.users, find them and promote to admin
        const { data: existingList } = await adminClient.auth.admin.listUsers({
          page: 1,
          perPage: 1000,
        });
        const existing = existingList?.users?.find(
          (u) => u.email?.toLowerCase() === normalizedEmail,
        );
        if (!existing) {
          return jsonResponse({ error: createErr.message }, 400);
        }
        targetUserId = existing.id;
        promotedExisting = true;
        await adminClient.auth.admin.updateUserById(existing.id, {
          password: input.password,
          email_confirm: true,
          user_metadata: {
            ...(existing.user_metadata ?? {}),
            full_name: input.fullName,
          },
        });
      } else if (created.user) {
        targetUserId = created.user.id;
      }

      if (!targetUserId) {
        return jsonResponse({ error: 'Could not create admin user' }, 500);
      }

      await adminClient.from('customers').upsert(
        {
          id: targetUserId,
          email: normalizedEmail,
          full_name: input.fullName,
          phone: '',
        },
        { onConflict: 'id' },
      );

      const { error: upsertErr } = await adminClient
        .from('admin_users')
        .upsert({ user_id: targetUserId, role: input.role }, { onConflict: 'user_id' });

      if (upsertErr) {
        return jsonResponse({ error: upsertErr.message }, 500);
      }

      await logStaffChange(
        'staff_added',
        targetUserId,
        normalizedEmail,
        promotedExisting
          ? `Gave an existing account ${roleLabel(input.role)} access and set its password`
          : `Created a ${roleLabel(input.role)} account`,
      );

      const admins = await fetchAdminRoster();
      return jsonResponse({
        admins,
        message: promotedExisting
          ? `Promoted ${normalizedEmail} to ${input.role === 'admin' ? 'Owner / Admin' : 'Manager'} and updated password.`
          : `Created ${input.role === 'admin' ? 'Owner / Admin' : 'Manager'} account for ${normalizedEmail}.`,
      });
    }

    if (input.action === 'update_role') {
      if (input.userId === caller.id && input.role !== 'admin') {
        return jsonResponse(
          { error: 'You cannot demote your own Owner account while signed in.' },
          400,
        );
      }

      if (input.role === 'manager') {
        const { count } = await adminClient
          .from('admin_users')
          .select('*', { count: 'exact', head: true })
          .eq('role', 'admin');
        if ((count ?? 0) <= 1) {
          return jsonResponse(
            { error: 'At least one full Owner / Admin account must remain.' },
            400,
          );
        }
      }

      const { error: updErr } = await adminClient
        .from('admin_users')
        .update({ role: input.role })
        .eq('user_id', input.userId);

      if (updErr) return jsonResponse({ error: updErr.message }, 500);

      await logStaffChange(
        'staff_role_changed',
        input.userId,
        await emailOf(input.userId),
        `Changed role to ${roleLabel(input.role)}`,
      );

      const admins = await fetchAdminRoster();
      return jsonResponse({ admins, message: 'Admin role updated.' });
    }

    if (input.action === 'remove') {
      if (input.userId === caller.id) {
        return jsonResponse(
          { error: 'You cannot remove your own active admin account.' },
          400,
        );
      }

      const { data: targetRow } = await adminClient
        .from('admin_users')
        .select('role')
        .eq('user_id', input.userId)
        .maybeSingle();

      if (targetRow?.role === 'admin') {
        const { count } = await adminClient
          .from('admin_users')
          .select('*', { count: 'exact', head: true })
          .eq('role', 'admin');
        if ((count ?? 0) <= 1) {
          return jsonResponse(
            { error: 'Cannot remove the last remaining Owner / Admin account.' },
            400,
          );
        }
      }

      const { error: delErr } = await adminClient
        .from('admin_users')
        .delete()
        .eq('user_id', input.userId);

      if (delErr) return jsonResponse({ error: delErr.message }, 500);

      await logStaffChange(
        'staff_removed',
        input.userId,
        await emailOf(input.userId),
        'Removed staff access',
      );

      const admins = await fetchAdminRoster();
      return jsonResponse({ admins, message: 'Admin access revoked.' });
    }

    if (input.action === 'reset_password') {
      const { error: pwErr } = await adminClient.auth.admin.updateUserById(input.userId, {
        password: input.newPassword,
      });
      if (pwErr) return jsonResponse({ error: pwErr.message }, 500);

      await logStaffChange(
        'staff_password_reset',
        input.userId,
        await emailOf(input.userId),
        'Reset the password',
      );
      return jsonResponse({ message: 'Admin password updated successfully.' });
    }

    return jsonResponse({ error: 'Unsupported action' }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected error managing admins';
    return jsonResponse({ error: message }, 500);
  }
});
