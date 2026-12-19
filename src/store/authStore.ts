import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { UserProfile } from '@/types/database';

interface AuthState {
  user: UserProfile | null;
  loading: boolean;
  initialized: boolean;
  initAuth: () => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<{ error?: string }>;
  signUpWithPassword: (
    email: string,
    password: string,
    fullName: string,
  ) => Promise<{ error?: string; message?: string }>;
  signInDemo: (role: 'customer' | 'admin') => void;
  signOut: () => Promise<void>;
}

async function checkIsAdmin(userId: string): Promise<boolean> {
  if (!supabase) return false;
  const { data } = await supabase
    .from('admin_users')
    .select('role')
    .eq('user_id', userId)
    .maybeSingle();
  return Boolean(data);
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      loading: false,
      initialized: false,

      initAuth: async () => {
        if (get().initialized) return;
        if (!isSupabaseConfigured || !supabase) {
          set({ initialized: true });
          return;
        }
        set({ loading: true });
        const { data } = await supabase.auth.getUser();
        if (data.user) {
          const isAdmin = await checkIsAdmin(data.user.id);
          set({
            user: {
              id: data.user.id,
              email: data.user.email ?? '',
              fullName: (data.user.user_metadata?.full_name as string | undefined) ?? '',
              phone: (data.user.user_metadata?.phone as string | undefined) ?? '',
              isAdmin,
            },
            loading: false,
            initialized: true,
          });
        } else {
          set({ user: null, loading: false, initialized: true });
        }
      },

      signInWithPassword: async (email, password) => {
        if (!isSupabaseConfigured || !supabase) {
          set({
            user: {
              id: 'demo-customer-1',
              email,
              fullName: email.split('@')[0] || 'Valued Customer',
              phone: '0244123456',
              isAdmin: email.toLowerCase().includes('admin'),
              isDemo: true,
            },
          });
          return {};
        }

        set({ loading: true });
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error || !data.user) {
          set({ loading: false });
          return { error: error?.message ?? 'Sign in failed' };
        }
        const isAdmin = await checkIsAdmin(data.user.id);
        set({
          user: {
            id: data.user.id,
            email: data.user.email ?? email,
            fullName: (data.user.user_metadata?.full_name as string | undefined) ?? '',
            phone: '',
            isAdmin,
          },
          loading: false,
        });
        return {};
      },

      signUpWithPassword: async (email, password, fullName) => {
        if (!isSupabaseConfigured || !supabase) {
          set({
            user: {
              id: 'demo-customer-1',
              email,
              fullName: fullName || 'Valued Customer',
              phone: '0244123456',
              isAdmin: false,
              isDemo: true,
            },
          });
          return { message: 'Demo account created and signed in.' };
        }

        set({ loading: true });
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
        set({ loading: false });
        if (error) return { error: error.message };
        if (data.user) {
          await supabase.from('customers').upsert({
            id: data.user.id,
            email,
            full_name: fullName,
          });
        }
        return { message: 'Account created! Please check your email to confirm.' };
      },

      signInDemo: (role) => {
        set({
          user:
            role === 'admin'
              ? {
                  id: 'demo-admin-1',
                  email: 'owner@desistas.example',
                  fullName: "De Sista's Owner (Demo)",
                  phone: '0240000000',
                  isAdmin: true,
                  isDemo: true,
                }
              : {
                  id: 'demo-customer-1',
                  email: 'ama.mensah@example.com',
                  fullName: 'Ama Mensah (Demo)',
                  phone: '0244123456',
                  isAdmin: false,
                  isDemo: true,
                },
        });
      },

      signOut: async () => {
        if (isSupabaseConfigured && supabase) {
          await supabase.auth.signOut();
        }
        set({ user: null });
      },
    }),
    {
      name: 'de-sistas-auth-v1',
      partialize: (state) => ({ user: state.user }),
    },
  ),
);
