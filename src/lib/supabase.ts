import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const forceDemoMode = (import.meta.env.VITE_DEMO_MODE as string | undefined) === 'true';

/**
 * Only the public anon/publishable key may ever appear in frontend code.
 * The service_role key belongs exclusively to Supabase Edge Functions.
 */
export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabaseAnonKey && !forceDemoMode,
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: typeof window !== 'undefined' ? window.sessionStorage : undefined,
      },
    })
  : null;
