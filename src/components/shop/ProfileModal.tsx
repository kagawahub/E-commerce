import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MapPin,
  Phone,
  Save,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import {
  deleteMyAccount,
  fetchAddresses,
  syncHomeAddressFromResidence,
  uploadProductImage,
} from '@/lib/dataService';
import { sanitizePlainText } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';

interface ProfileModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProfileModal({ open, onOpenChange }: ProfileModalProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const updateOwnProfile = useAuthStore((s) => s.updateOwnProfile);
  const updateOwnPassword = useAuthStore((s) => s.updateOwnPassword);
  const signOut = useAuthStore((s) => s.signOut);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [residence, setResidence] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Initialize fields only when the modal opens (not when `user` updates after saving,
  // which would otherwise wipe the success message and cancel the auto-close timer).
  useEffect(() => {
    if (!open) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      return;
    }
    const current = useAuthStore.getState().user;
    if (!current) return;
    setFullName(current.fullName || '');
    setPhone(current.phone || '');
    setResidence(current.residence || '');
    setAvatarUrl(current.avatarUrl || '');
    setProfileFeedback(null);
    setNewPassword('');
    setConfirmPassword('');
    setPasswordFeedback(null);
    setConfirmingDelete(false);
    setDeleteConfirmText('');
    setDeleteError(null);

    // If Place of Residence is blank, pre-fill from the user's saved "Home" address
    if (!current.residence?.trim()) {
      void fetchAddresses(current.id).then((list) => {
        const home = list.find((a) => a.label.trim().toLowerCase() === 'home');
        if (home?.streetLine) {
          setResidence((prev) => (prev.trim() ? prev : home.streetLine));
        }
      });
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  if (!user) return null;

  async function handleAvatarChange(file?: File) {
    if (!file || !user) return;
    setUploadingPhoto(true);
    setProfileFeedback(null);
    try {
      const url = await uploadProductImage(file, `avatar-${user.id}`);
      setAvatarUrl(url);
      const res = await updateOwnProfile({ avatarUrl: url });
      setProfileFeedback(
        res.error
          ? { type: 'error', text: res.error }
          : { type: 'success', text: 'Profile photo updated.' },
      );
    } catch (err) {
      setProfileFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Photo upload failed.',
      });
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileFeedback(null);
    const cleanName = sanitizePlainText(fullName);
    const cleanPhone = sanitizePlainText(phone);
    const cleanResidence = sanitizePlainText(residence);
    if (cleanName.length < 2) {
      setProfileFeedback({ type: 'error', text: 'Please enter your full name.' });
      return;
    }
    setSavingProfile(true);
    try {
      const res = await updateOwnProfile({
        fullName: cleanName,
        phone: cleanPhone,
        residence: cleanResidence,
        avatarUrl,
      });
      if (res.error) {
        setProfileFeedback({ type: 'error', text: res.error });
      } else {
        if (cleanResidence && user) {
          try {
            await syncHomeAddressFromResidence(
              {
                id: user.id,
                email: user.email,
                fullName: cleanName || user.fullName,
                phone: cleanPhone || user.phone,
              },
              cleanResidence,
            );
            await queryClient.invalidateQueries({ queryKey: ['addresses', user.id] });
          } catch {
            // Profile metadata already saved; don't block close on secondary address sync
          }
        }
        setProfileFeedback({ type: 'success', text: res.message ?? 'Profile saved successfully.' });
        closeTimerRef.current = window.setTimeout(() => {
          onOpenChange(false);
        }, 1200);
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordFeedback(null);
    if (newPassword.length < 8) {
      setPasswordFeedback({ type: 'error', text: 'Password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    setSavingPassword(true);
    try {
      const res = await updateOwnPassword(newPassword);
      if (res.error) {
        setPasswordFeedback({ type: 'error', text: res.error });
      } else {
        setNewPassword('');
        setConfirmPassword('');
        setPasswordFeedback({
          type: 'success',
          text: res.message ?? 'Password updated successfully.',
        });
      }
    } finally {
      setSavingPassword(false);
    }
  }

  const roleBadgeLabel = user.isAdmin
    ? user.adminRole === 'manager'
      ? 'Manager'
      : 'Owner / Admin'
    : 'Customer';

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[var(--color-ink)]/45 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby="profile-modal-desc"
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[90vh] w-[94vw] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl focus:outline-none"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-bg)] px-6 py-4">
            <div>
              <div className="flex items-center gap-2">
                <Dialog.Title className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
                  My Profile
                </Dialog.Title>
                <Badge tone={user.isAdmin ? 'accent' : 'neutral'}>{roleBadgeLabel}</Badge>
              </div>
              <p id="profile-modal-desc" className="mt-0.5 text-xs text-[var(--color-muted)]">
                Manage your personal details, profile photo, and account password.
              </p>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close profile modal"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 space-y-6 overflow-y-auto p-6">
            {/* Profile Photo + Personal Details */}
            <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-[#86EFAC] bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={fullName || user.email}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <User className="h-7 w-7" aria-hidden="true" />
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Upload profile photo"
                    className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[var(--color-primary)] text-white shadow-md hover:bg-[#166534] disabled:opacity-60"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    className="hidden"
                    onChange={(e) => void handleAvatarChange(e.target.files?.[0])}
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[var(--color-heading)]">
                    {fullName || user.email}
                  </p>
                  <p className="truncate text-xs text-[var(--color-muted)]">{user.email}</p>
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-1 cursor-pointer text-xs font-semibold text-[var(--color-primary)] hover:underline"
                  >
                    {uploadingPhoto ? 'Uploading photo…' : 'Change profile photo'}
                  </button>
                </div>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="prof-name" className="text-xs font-semibold text-[var(--color-heading)]">
                    Full Name *
                  </label>
                  <Input
                    id="prof-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Bossman Owusu Amoako"
                    required
                    className="mt-1"
                  />
                </div>

                <div>
                  <label htmlFor="prof-phone" className="flex items-center gap-1 text-xs font-semibold text-[var(--color-heading)]">
                    <Phone className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                    Phone Number
                  </label>
                  <Input
                    id="prof-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 055 737 2750"
                    className="mt-1"
                  />
                </div>

                <div>
                  <label htmlFor="prof-residence" className="flex items-center gap-1 text-xs font-semibold text-[var(--color-heading)]">
                    <MapPin className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                    Place of Residence
                  </label>
                  <Input
                    id="prof-residence"
                    value={residence}
                    onChange={(e) => setResidence(e.target.value)}
                    placeholder="e.g. Spintex, Accra"
                    className="mt-1"
                  />
                </div>
              </div>

              {profileFeedback && (
                <p
                  className={
                    profileFeedback.type === 'success'
                      ? 'flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--color-success-bg)] px-3 py-2 text-xs font-medium text-[var(--color-success)]'
                      : 'rounded-[var(--radius-sm)] bg-[var(--color-danger-bg)] px-3 py-2 text-xs text-[var(--color-danger)]'
                  }
                >
                  {profileFeedback.type === 'success' && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {profileFeedback.text}
                </p>
              )}

              <Button type="submit" size="sm" disabled={savingProfile} className="w-full sm:w-auto">
                {savingProfile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {savingProfile ? 'Saving Profile…' : 'Save Profile'}
              </Button>
            </form>

            {/* Security: Reset Password */}
            <form
              onSubmit={(e) => void handleUpdatePassword(e)}
              className="space-y-3.5 border-t border-[var(--color-border)] pt-5"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[var(--color-heading)]">Reset Password</h3>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="prof-new-pw" className="text-xs font-semibold text-[var(--color-ink)]">
                    New Password
                  </label>
                  <div className="relative mt-1">
                    <Input
                      id="prof-new-pw"
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min. 8 characters"
                      minLength={8}
                      required
                      className="pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-3 cursor-pointer text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="prof-confirm-pw" className="text-xs font-semibold text-[var(--color-ink)]">
                    Confirm Password
                  </label>
                  <Input
                    id="prof-confirm-pw"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    minLength={8}
                    required
                    className="mt-1"
                  />
                </div>
              </div>

              {passwordFeedback && (
                <p
                  className={
                    passwordFeedback.type === 'success'
                      ? 'flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--color-success-bg)] px-3 py-2 text-xs font-medium text-[var(--color-success)]'
                      : 'rounded-[var(--radius-sm)] bg-[var(--color-danger-bg)] px-3 py-2 text-xs text-[var(--color-danger)]'
                  }
                >
                  {passwordFeedback.type === 'success' && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {passwordFeedback.text}
                </p>
              )}

              <Button
                type="submit"
                size="sm"
                variant="outline"
                disabled={savingPassword}
                className="w-full sm:w-auto"
              >
                {savingPassword ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                {savingPassword ? 'Updating…' : 'Update Password'}
              </Button>
            </form>

            {/* Danger Zone: Delete Account (Customers only) */}
            {!user.isAdmin && (
              <div className="space-y-3 border-t border-[var(--color-border)] pt-5">
                <div className="flex items-center gap-2 text-[var(--color-danger)]">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  <h3 className="text-sm font-bold">Delete Account</h3>
                </div>
                <p className="text-xs leading-relaxed text-[var(--color-muted)]">
                  Permanently remove your login, saved addresses, and notifications. Past order
                  receipts are kept anonymously for shop records.
                </p>

                {!confirmingDelete ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-[var(--color-danger)]/40 text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)]"
                    onClick={() => {
                      setConfirmingDelete(true);
                      setDeleteConfirmText('');
                      setDeleteError(null);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete My Account
                  </Button>
                ) : (
                  <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-danger)]/30 bg-[var(--color-danger-bg)]/50 p-3.5">
                    <p className="text-xs text-[var(--color-ink)]">
                      This cannot be undone. Type <strong>DELETE</strong> below to permanently
                      delete <strong>{user.email}</strong>.
                    </p>
                    <Input
                      id="profile-delete-confirm"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="DELETE"
                      autoComplete="off"
                    />
                    {deleteError && (
                      <p className="text-xs text-[var(--color-danger)]">{deleteError}</p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={deletingAccount}
                        onClick={() => {
                          setConfirmingDelete(false);
                          setDeleteConfirmText('');
                          setDeleteError(null);
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={deletingAccount || deleteConfirmText.trim() !== 'DELETE'}
                        className="bg-[var(--color-danger)] text-white hover:bg-[var(--color-danger)]/90"
                        onClick={async () => {
                          setDeletingAccount(true);
                          setDeleteError(null);
                          try {
                            await deleteMyAccount();
                            queryClient.clear();
                            onOpenChange(false);
                            await signOut();
                            navigate('/');
                          } catch (err) {
                            setDeleteError(
                              err instanceof Error
                                ? err.message
                                : 'Unable to delete your account.',
                            );
                          } finally {
                            setDeletingAccount(false);
                          }
                        }}
                      >
                        {deletingAccount ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        {deletingAccount ? 'Deleting…' : 'Permanently Delete'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
