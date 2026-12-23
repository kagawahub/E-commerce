// Shared staff gate for Edge Functions that act in the shop's name.
// The gateway's `verify_jwt` is not enough on its own: the public anon key and every
// customer session are valid JWTs, so the caller must also be listed in public.admin_users.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';

export type StaffCheck =
  | { ok: true; userId: string; role: string }
  | { ok: false; status: 401 | 403 | 500; error: string };

/** Resolves the caller from their bearer token and allows only Owner / Admin and Manager accounts. */
export async function requireStaff(req: Request, adminClient: SupabaseClient): Promise<StaffCheck> {
  const token = req.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) {
    return { ok: false, status: 401, error: 'Authentication required' };
  }

  const { data, error: userErr } = await adminClient.auth.getUser(token);
  if (userErr || !data.user) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid or expired session. Please sign in again.',
    };
  }

  const { data: staff, error: staffErr } = await adminClient
    .from('admin_users')
    .select('user_id, role')
    .eq('user_id', data.user.id)
    .maybeSingle();

  if (staffErr) {
    return { ok: false, status: 500, error: 'Could not verify staff access' };
  }
  if (!staff) {
    return { ok: false, status: 403, error: 'Forbidden: staff accounts only.' };
  }

  return { ok: true, userId: data.user.id, role: staff.role as string };
}
