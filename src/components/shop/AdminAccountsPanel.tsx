import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { useAdminAccounts } from '@/hooks/useCatalog';
import {
  createAdminAccount,
  removeAdminAccount,
  resetAdminPassword,
  updateAdminRole,
} from '@/lib/dataService';
import { formatShortDate } from '@/lib/utils';
import type { AdminAccount, AdminRole } from '@/types/database';

interface AdminAccountsPanelProps {
  onToast: (message: string) => void;
}

function generateStrongPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export function AdminAccountsPanel({ onToast }: AdminAccountsPanelProps) {
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useAdminAccounts(true);
  const admins = data?.admins ?? [];
  const callerRole = data?.callerRole ?? 'admin';
  const canManageAdmins = callerRole === 'admin';

  // Create form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<AdminRole>('manager');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Per-row action states
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminAccount | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resettingPw, setResettingPw] = useState(false);

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (fullName.trim().length < 2) {
      setFormError('Enter the admin full name.');
      return;
    }
    if (!email.trim().includes('@')) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters.');
      return;
    }

    setCreating(true);
    try {
      const res = await createAdminAccount({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role,
      });
      queryClient.setQueryData(['admin-accounts'], { admins: res.admins, callerRole });
      setFullName('');
      setEmail('');
      setPassword('');
      setRole('manager');
      onToast(res.message);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create admin account');
    } finally {
      setCreating(false);
    }
  }

  async function handleRoleChange(admin: AdminAccount, nextRole: AdminRole) {
    if (admin.role === nextRole) return;
    setBusyUserId(admin.user_id);
    try {
      const res = await updateAdminRole(admin.user_id, nextRole);
      queryClient.setQueryData(['admin-accounts'], { admins: res.admins, callerRole });
      onToast(res.message);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update role');
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleRemoveAdmin(admin: AdminAccount) {
    setBusyUserId(admin.user_id);
    try {
      const res = await removeAdminAccount(admin.user_id);
      queryClient.setQueryData(['admin-accounts'], { admins: res.admins, callerRole });
      onToast(res.message);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to revoke admin access');
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget || newPassword.length < 8) return;
    setResettingPw(true);
    try {
      const res = await resetAdminPassword(resetTarget.user_id, newPassword);
      onToast(res.message);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to reset password');
    } finally {
      setResettingPw(false);
    }
  }

  return (
    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Create Admin Account Form */}
      <div className="min-w-0 lg:col-span-5">
        <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <UserPlus className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-serif-editorial text-lg font-bold text-[var(--color-heading)]">
                Create Admin Account
              </h2>
              <p className="text-xs text-[var(--color-muted)]">
                Add a new Owner or Shop Manager (or promote an existing email).
              </p>
            </div>
          </div>

          {!canManageAdmins ? (
            <p className="mt-5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-xs text-[var(--color-muted)]">
              You are signed in as a <strong>Manager</strong>. Only full{' '}
              <strong>Owner / Admin</strong> accounts can create or modify other admin accounts.
            </p>
          ) : (
            <form onSubmit={(e) => void handleCreateAdmin(e)} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                  Full Name *
                </label>
                <Input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Akua Mensah"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                  Email Address *
                </label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="manager@desistas.com"
                  required
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--color-ink)]">
                    Password (min 8 chars) *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPassword(generateStrongPassword());
                      setShowPassword(true);
                    }}
                    className="cursor-pointer text-[11px] font-semibold text-[var(--color-primary)] hover:underline"
                  >
                    Generate strong password
                  </button>
                </div>
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                  Access Level
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRole('manager')}
                    className={`cursor-pointer rounded-[var(--radius-md)] border p-3 text-left transition-all ${
                      role === 'manager'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/70'
                        : 'border-[var(--color-border)] bg-[var(--color-bg)]'
                    }`}
                  >
                    <p className="text-xs font-bold text-[var(--color-primary)]">Shop Manager</p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                      Products, stock, prices &amp; orders
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('admin')}
                    className={`cursor-pointer rounded-[var(--radius-md)] border p-3 text-left transition-all ${
                      role === 'admin'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/70'
                        : 'border-[var(--color-border)] bg-[var(--color-bg)]'
                    }`}
                  >
                    <p className="text-xs font-bold text-[var(--color-primary)]">Owner / Admin</p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                      Full control + manage admins
                    </p>
                  </button>
                </div>
              </div>

              {formError && (
                <p className="rounded-[var(--radius-sm)] bg-[var(--color-danger-bg)] px-3 py-2 text-xs text-[var(--color-danger)]">
                  {formError}
                </p>
              )}

              <Button type="submit" className="w-full rounded-full" disabled={creating}>
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating Account…
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    Create Admin Account
                  </>
                )}
              </Button>
            </form>
          )}
        </div>
      </div>

      {/* Active Admin Roster */}
      <div className="min-w-0 lg:col-span-7">
        <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif-editorial text-lg font-bold text-[var(--color-heading)]">
                Active Admin Accounts ({admins.length})
              </h2>
              <p className="text-xs text-[var(--color-muted)]">
                Accounts listed here bypass the customer view on sign-in and open this portal
                directly.
              </p>
            </div>
            <Badge tone="primary">RLS Protected</Badge>
          </div>

          {isLoading ? (
            <div className="mt-6 flex items-center justify-center py-10 text-sm text-[var(--color-muted)]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading admin roster…
            </div>
          ) : error ? (
            <p className="mt-5 rounded-[var(--radius-md)] bg-[var(--color-danger-bg)] p-4 text-xs text-[var(--color-danger)]">
              {error instanceof Error ? error.message : 'Unable to load admin accounts'}
            </p>
          ) : (
            <div className="mt-5 space-y-3">
              {admins.map((admin) => {
                const isBusy = busyUserId === admin.user_id;
                return (
                  <div
                    key={admin.user_id}
                    className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)]/70 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] text-white">
                          {admin.role === 'admin' ? (
                            <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
                          ) : (
                            <Shield className="h-4 w-4" />
                          )}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-[var(--color-heading)]">
                              {admin.full_name}
                            </p>
                            <Badge tone={admin.role === 'admin' ? 'accent' : 'neutral'}>
                              {admin.role === 'admin' ? 'Owner / Admin' : 'Manager'}
                            </Badge>
                            {admin.is_self && <Badge tone="primary">You</Badge>}
                          </div>
                          <p className="mt-0.5 break-all text-xs text-[var(--color-ink)]">{admin.email}</p>
                          <p className="mt-1 text-[11px] text-[var(--color-muted)]">
                            Added {formatShortDate(admin.created_at)} ·{' '}
                            {admin.last_sign_in_at
                              ? `Last sign-in ${formatShortDate(admin.last_sign_in_at)}`
                              : 'Never signed in yet'}
                          </p>
                        </div>
                      </div>

                      {canManageAdmins && (
                        <div className="flex flex-wrap items-center gap-2">
                          {!admin.is_self && (
                            <select
                              aria-label={`Role for ${admin.email}`}
                              value={admin.role}
                              disabled={isBusy}
                              onChange={(e) =>
                                void handleRoleChange(admin, e.target.value as AdminRole)
                              }
                              className="h-8 rounded-full border border-[var(--color-border-strong)] bg-white px-3 text-xs font-medium text-[var(--color-ink)]"
                            >
                              <option value="admin">Owner / Admin</option>
                              <option value="manager">Manager</option>
                            </select>
                          )}

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => {
                              setResetTarget(admin);
                              setNewPassword(generateStrongPassword());
                            }}
                            className="h-8 rounded-full px-3 text-xs"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Reset Password
                          </Button>

                          {!admin.is_self && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRemoveAdmin(admin)}
                              title="Revoke admin access"
                              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#FCA5A5] bg-white px-3 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-[#FEE2E2] disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              Revoke
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Inline Password Reset Form */}
                    {resetTarget?.user_id === admin.user_id && (
                      <form
                        onSubmit={(e) => void handleResetPassword(e)}
                        className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--color-border)] pt-3"
                      >
                        <Input
                          type="text"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="New password (min 8 chars)"
                          className="h-9 flex-1 bg-white text-xs"
                          minLength={8}
                          required
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={resettingPw || newPassword.length < 8}
                        >
                          {resettingPw ? 'Saving…' : 'Set Password'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setResetTarget(null)}
                        >
                          Cancel
                        </Button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
