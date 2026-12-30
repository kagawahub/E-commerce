import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { clearSessionActivity, recordSessionActivity } from '@/lib/sessionActivity';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { useCartStore } from '@/store/cartStore';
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
    phone?: string,
  ) => Promise<{ error?: string; message?: string; signedIn?: boolean }>;
  signInWithMagicLink: (email: string) => Promise<{ error?: string; message?: string }>;
  resetPassword: (email: string) => Promise<{ error?: string; message?: string }>;
  updateOwnPassword: (newPassword: string) => Promise<{ error?: string; message?: string }>;
  updateOwnProfile: (patch: {
    fullName?: string;
    phone?: string;
    residence?: string;
    avatarUrl?: string;
  }) => Promise<{ error?: string; message?: string }>;
  signInDemo: (role: 'customer' | 'admin') => void;
  signOut: () => Promise<void>;
}

let authListenerAttached = false;

async function hydrateProfile(
  authUser: { id: string; email?: string; user_metadata?: Record<string, unknown> },
): Promise<UserProfile> {
  if (!supabase) {
    return {
      id: authUser.id,
      email: authUser.email ?? '',
      fullName: (authUser.user_metadata?.full_name as string | undefined) ?? '',
      phone: (authUser.user_metadata?.phone as string | undefined) ?? '',
      isAdmin: false,
    };
  }

  const [{ data: adminRow }, { data: customerRow }] = await Promise.all([
    supabase.from('admin_users').select('role').eq('user_id', authUser.id).maybeSingle(),
    supabase
      .from('customers')
      .select('full_name, phone, avatar_url, residence')
      .eq('id', authUser.id)
      .maybeSingle(),
  ]);

  const metaName = (authUser.user_metadata?.full_name as string | undefined) ?? '';
  const metaPhone = (authUser.user_metadata?.phone as string | undefined) ?? '';
  const metaAvatar = (authUser.user_metadata?.avatar_url as string | undefined) ?? '';
  const metaResidence = (authUser.user_metadata?.residence as string | undefined) ?? '';
  const fullName = (customerRow?.full_name as string | undefined) || metaName;
  const phone = (customerRow?.phone as string | undefined) || metaPhone;
  const avatarUrl = (customerRow?.avatar_url as string | undefined) || metaAvatar;
  const residence = (customerRow?.residence as string | undefined) || metaResidence;

  // Ensure customer profile row exists for authenticated user
  if (!customerRow && authUser.email) {
    await supabase.from('customers').upsert(
      {
        id: authUser.id,
        email: authUser.email,
        full_name: fullName,
        phone,
        avatar_url: avatarUrl,
        residence,
      },
      { onConflict: 'id' },
    );
  }

  return {
    id: authUser.id,
    email: authUser.email ?? '',
    fullName,
    phone,
    avatarUrl,
    residence,
    isAdmin: Boolean(adminRow),
    adminRole: (adminRow?.role as 'admin' | 'manager' | undefined) ?? undefined,
  };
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
          const profile = await hydrateProfile(data.user);
          set({ user: profile, loading: false, initialized: true });
        } else {
          set({ user: null, loading: false, initialized: true });
        }

        if (!authListenerAttached) {
          authListenerAttached = true;
          supabase.auth.onAuthStateChange((_event, session) => {
            if (!session?.user) {
              clearSessionActivity();
              set({ user: null });
              return;
            }
            if (_event === 'SIGNED_IN') {
              recordSessionActivity();
            }
            void hydrateProfile(session.user).then((profile) => {
              set({ user: profile });
              void useCartStore.getState().syncToSupabase(profile.id);
            });
          });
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
          return { error: error?.message ?? 'Invalid email or password' };
        }
        const profile = await hydrateProfile(data.user);
        set({ user: profile, loading: false });
        void useCartStore.getState().syncToSupabase(profile.id);
        return {};
      },

      signUpWithPassword: async (email, password, fullName, phone = '') => {
        if (!isSupabaseConfigured || !supabase) {
          set({
            user: {
              id: 'demo-customer-1',
              email,
              fullName: fullName || 'Valued Customer',
              phone: phone || '0244123456',
              isAdmin: false,
              isDemo: true,
            },
          });
          return { message: 'Account created and signed in.', signedIn: true };
        }

        set({ loading: true });
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/account`,
            data: { full_name: fullName, phone },
          },
        });

        if (error) {
          set({ loading: false });
          return { error: error.message };
        }

        // If Supabase Auto-Confirm is enabled, a live session is returned right away
        if (data.session && data.user) {
          const profile = await hydrateProfile(data.user);
          set({ user: profile, loading: false });
          void useCartStore.getState().syncToSupabase(profile.id);
          return { message: "Welcome to De Sista's! Your account is ready.", signedIn: true };
        }

        set({ loading: false });
        return {
          message:
            'Account created! Please check your email inbox and click the confirmation link to activate your account.',
          signedIn: false,
        };
      },

      signInWithMagicLink: async (email) => {
        if (!isSupabaseConfigured || !supabase) {
          return { message: 'Demo mode active — sign in directly with email and password.' };
        }
        set({ loading: true });
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: `${window.location.origin}/account` },
        });
        set({ loading: false });
        if (error) return { error: error.message };
        return { message: 'Magic sign-in link sent! Check your email inbox.' };
      },

      resetPassword: async (email) => {
        if (!isSupabaseConfigured || !supabase) {
          return { message: 'Password reset emails require live Supabase Auth.' };
        }
        set({ loading: true });
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/account`,
        });
        set({ loading: false });
        if (error) return { error: error.message };
        return { message: 'Password reset instructions sent to your email.' };
      },

      updateOwnPassword: async (newPassword) => {
        if (newPassword.length < 8) {
          return { error: 'Password must be at least 8 characters.' };
        }
        if (!isSupabaseConfigured || !supabase) {
          return { message: 'Password updated (demo mode).' };
        }
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) return { error: error.message };
        return { message: 'Your password has been updated successfully.' };
      },

      updateOwnProfile: async (patch) => {
        const current = get().user;
        if (!current) return { error: 'Not signed in.' };

        const nextFullName = patch.fullName !== undefined ? patch.fullName.trim() : current.fullName;
        const nextPhone = patch.phone !== undefined ? patch.phone.trim() : current.phone;
        const nextResidence =
          patch.residence !== undefined ? patch.residence.trim() : (current.residence ?? '');
        const nextAvatarUrl =
          patch.avatarUrl !== undefined ? patch.avatarUrl : (current.avatarUrl ?? '');

        if (isSupabaseConfigured && supabase) {
          const { error: dbErr } = await supabase.from('customers').upsert(
            {
              id: current.id,
              email: current.email,
              full_name: nextFullName,
              phone: nextPhone,
              residence: nextResidence,
              avatar_url: nextAvatarUrl,
            },
            { onConflict: 'id' },
          );
          if (dbErr) return { error: dbErr.message };

          const { error: metaErr } = await supabase.auth.updateUser({
            data: {
              full_name: nextFullName,
              phone: nextPhone,
              residence: nextResidence,
              avatar_url: nextAvatarUrl,
            },
          });
          if (metaErr) return { error: metaErr.message };
        }

        set({
          user: {
            ...current,
            fullName: nextFullName,
            phone: nextPhone,
            residence: nextResidence,
            avatarUrl: nextAvatarUrl,
          },
        });
        return { message: 'Profile saved successfully.' };
      },

      signInDemo: (role) => {
        // Never allow client-side demo impersonation when live Supabase Auth is configured
        if (isSupabaseConfigured) return;
        set({
          user:
            role === 'admin'
              ? {
                  id: 'demo-admin-1',
                  email: 'owner@desistas.example',
                  fullName: "De Sista's Owner (Demo)",
                  phone: '0557372750',
                  isAdmin: true,
                  adminRole: 'admin',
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
        clearSessionActivity();
        if (isSupabaseConfigured && supabase) {
          await supabase.auth.signOut();
        }
        set({ user: null });
      },
    }),
    {
      name: 'de-sistas-auth-v1',
      storage: createJSONStorage(() => window.sessionStorage),
      partialize: (state) => ({ user: state.user }),
    },
  ),
);
