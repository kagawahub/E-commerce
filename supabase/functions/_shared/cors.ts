// Strict CORS allowlist for De Sista's Supabase Edge Functions.
// Never falls back to wildcard `*`. Supports production domain, Vercel previews
// for this project, local dev servers, and optional ALLOWED_ORIGINS env var.

const DEFAULT_ORIGIN = 'https://desistas.vercel.app';

const STATIC_ALLOWED_ORIGINS = new Set<string>([
  'https://desistas.vercel.app',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
]);

const VERCEL_PREVIEW_PATTERN = /^https:\/\/desistas-[a-z0-9-]+\.vercel\.app$/;

function isAllowedOrigin(origin: string): boolean {
  if (STATIC_ALLOWED_ORIGINS.has(origin)) return true;
  if (VERCEL_PREVIEW_PATTERN.test(origin)) return true;

  const extra = (typeof Deno !== 'undefined' ? Deno.env.get('ALLOWED_ORIGINS') : undefined) ?? '';
  if (extra) {
    const customList = extra
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (customList.includes(origin)) return true;
  }
  return false;
}

export function getCorsHeaders(req: Request, methods = 'POST, OPTIONS'): Record<string, string> {
  const origin = req.headers.get('Origin')?.trim() ?? '';
  const allowOrigin = origin && isAllowedOrigin(origin) ? origin : DEFAULT_ORIGIN;

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': methods,
    Vary: 'Origin',
  };
}

export function handleCorsPreflight(req: Request, methods = 'POST, OPTIONS'): Response {
  return new Response('ok', { headers: getCorsHeaders(req, methods) });
}
