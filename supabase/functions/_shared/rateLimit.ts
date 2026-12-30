// Shared IP-based rate limiter backed by public.check_rate_limit() in Postgres.
// Returns null when allowed, or a ready-to-send 429 Response when limit is exceeded.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
import { getCorsHeaders } from './cors.ts';

export function getClientIp(req: Request): string {
  const cf = req.headers.get('cf-connecting-ip')?.trim();
  if (cf) return cf;

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }

  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  return 'unknown';
}

export async function enforceRateLimit(
  req: Request,
  adminClient: SupabaseClient,
  options: {
    scope: string;
    limit: number;
    windowSeconds: number;
    identifier?: string;
  },
): Promise<Response | null> {
  const subject = options.identifier?.trim() || getClientIp(req);
  const bucket = `${options.scope}:${subject}`;

  try {
    const { data, error } = await adminClient.rpc('check_rate_limit', {
      p_bucket: bucket,
      p_limit: options.limit,
      p_window_seconds: options.windowSeconds,
    });

    if (error || !data) {
      return null;
    }

    const result = data as {
      allowed?: boolean;
      retry_after_seconds?: number;
    };

    if (result.allowed === false) {
      const retryAfter = Math.max(1, Number(result.retry_after_seconds ?? 60));
      return new Response(
        JSON.stringify({
          error: `Too many requests. Please wait ${retryAfter} seconds and try again.`,
        }),
        {
          status: 429,
          headers: {
            ...getCorsHeaders(req),
            'Content-Type': 'application/json',
            'Retry-After': String(retryAfter),
          },
        },
      );
    }

    return null;
  } catch {
    return null;
  }
}
