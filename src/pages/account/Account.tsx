import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  LogOut,
  Mail,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { consumeSessionExpiredMessage } from '@/lib/sessionActivity';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { getPaymentMethod } from '@/config/shop';
import { useAddresses, useOrders } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { useI18n } from '@/i18n/useI18n';
import { addAddress, confirmOrderPickup, deleteAddress, deleteMyAccount } from '@/lib/dataService';
import { isOrderPaid, PAYMENT_STATUS_LABELS } from '@/lib/orderPayment';
import { ORDER_STATUS_META } from '@/lib/recentOrders';
import { isSupabaseConfigured } from '@/lib/supabase';
import { cn, formatMoney, formatShortDate } from '@/lib/utils';
import { authSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';

interface AccountPageProps {
  defaultMode?: 'login' | 'signup';
}

export function AccountPage({ defaultMode = 'login' }: AccountPageProps) {
  const { locale } = useI18n();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTarget = searchParams.get('redirect');

  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.loading);
  const signInWithPassword = useAuthStore((s) => s.signInWithPassword);
  const signUpWithPassword = useAuthStore((s) => s.signUpWithPassword);
  const signInWithMagicLink = useAuthStore((s) => s.signInWithMagicLink);
  const resetPassword = useAuthStore((s) => s.resetPassword);
  const signInDemo = useAuthStore((s) => s.signInDemo);
  const signOut = useAuthStore((s) => s.signOut);

  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'login' | 'signup' | 'magic'>(defaultMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const [newLabel, setNewLabel] = useState('Home');
  const [newStreet, setNewStreet] = useState('');
  const [newLandmark, setNewLandmark] = useState('');
  const [newCity, setNewCity] = useState('Accra');
  const [newRegion, setNewRegion] = useState('Greater Accra');
  const [newGps, setNewGps] = useState('');
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [confirmingOrderNum, setConfirmingOrderNum] = useState<string | null>(null);
  const [pickupFeedback, setPickupFeedback] = useState<string | null>(null);
  const [visibleOrdersCount, setVisibleOrdersCount] = useState(6);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useDocumentMeta({
    title: user
      ? 'My Account'
      : mode === 'signup'
        ? 'Create Account'
        : 'Sign In',
  });

  useEffect(() => {
    setMode(defaultMode);
    const expiredMsg = consumeSessionExpiredMessage();
    setFeedback(expiredMsg ? { type: 'error', text: expiredMsg } : null);
  }, [defaultMode]);

  useEffect(() => {
    if (!user) return;
    if (redirectTarget && redirectTarget.startsWith('/')) {
      navigate(redirectTarget, { replace: true });
      return;
    }
    if (user.isAdmin) {
      navigate('/admin', { replace: true });
    }
  }, [user, redirectTarget, navigate]);

  const { data: orders = [] } = useOrders({
    customerId: user?.id,
    enabled: Boolean(user),
  });
  const { data: addresses = [] } = useAddresses(user?.id);

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (mode === 'magic') {
      if (!email.trim() || !email.includes('@')) {
        setFeedback({ type: 'error', text: 'Enter a valid email address.' });
        return;
      }
      const res = await signInWithMagicLink(email.trim());
      setFeedback(
        res.error
          ? { type: 'error', text: res.error }
          : { type: 'success', text: res.message ?? 'Magic link sent!' },
      );
      return;
    }

    const parsed = authSchema.safeParse({ email, password, fullName });
    if (!parsed.success) {
      setFeedback({
        type: 'error',
        text: parsed.error.issues[0]?.message ?? 'Please check your credentials',
      });
      return;
    }

    if (mode === 'signup') {
      if (fullName.trim().length < 2) {
        setFeedback({ type: 'error', text: 'Please enter your full name.' });
        return;
      }
      if (password !== confirmPassword) {
        setFeedback({ type: 'error', text: 'Passwords do not match.' });
        return;
      }
      const res = await signUpWithPassword(
        email.trim(),
        password,
        fullName.trim(),
        phone.trim(),
      );
      if (res.error) {
        setFeedback({ type: 'error', text: res.error });
      } else if (res.message) {
        setFeedback({ type: 'success', text: res.message });
      }
      return;
    }

    const res = await signInWithPassword(email.trim(), password);
    if (res.error) {
      setFeedback({ type: 'error', text: res.error });
    }
  }

  async function handleForgotPassword() {
    setFeedback(null);
    if (!email.trim() || !email.includes('@')) {
      setFeedback({
        type: 'error',
        text: 'Enter your email address above first, then click Forgot password.',
      });
      return;
    }
    const res = await resetPassword(email.trim());
    setFeedback(
      res.error
        ? { type: 'error', text: res.error }
        : { type: 'success', text: res.message ?? 'Reset email sent.' },
    );
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!newStreet.trim() || !user) return;
    setAddressError(null);
    setSavingAddress(true);
    try {
      await addAddress(
        {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          phone: user.phone,
        },
        {
          label: newLabel.trim() || 'Home',
          recipientName: user.fullName || 'Customer',
          phone: user.phone || '0240000000',
          streetLine: newStreet.trim(),
          landmark: newLandmark.trim(),
          city: newCity.trim() || 'Accra',
          region: newRegion.trim() || 'Greater Accra',
          ghanaPostGps: newGps.trim(),
          isDefault: addresses.length === 0,
        },
      );
      await queryClient.invalidateQueries({ queryKey: ['addresses', user.id] });
      setNewStreet('');
      setNewLandmark('');
      setNewGps('');
    } catch (err) {
      setAddressError(err instanceof Error ? err.message : 'Unable to save address');
    } finally {
      setSavingAddress(false);
    }
  }

  async function handleDeleteAddress(addressId: string) {
    if (!user) return;
    await deleteAddress(user.id, addressId);
    await queryClient.invalidateQueries({ queryKey: ['addresses', user.id] });
  }

  async function handleConfirmOrderPickup(orderNumber: string, orderPhone: string) {
    setPickupFeedback(null);
    setConfirmingOrderNum(orderNumber);
    try {
      await confirmOrderPickup(orderNumber, orderPhone);
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
      setPickupFeedback(`Pickup confirmed for ${orderNumber}! Staff are cleared to hand it over.`);
    } catch (err) {
      setPickupFeedback(err instanceof Error ? err.message : 'Unable to confirm pickup');
    } finally {
      setConfirmingOrderNum(null);
    }
  }

  // Admin accounts go straight to the Owner Admin Portal (no customer account screen flash)
  if (user?.isAdmin && (!redirectTarget || redirectTarget === '/admin')) {
    return null;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 sm:py-16">
        <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-7 shadow-[var(--shadow-card)] sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
            De Sista&apos;s Account
          </p>

          {/* Clear Sign In / Create Account Tabs */}
          <div
            role="tablist"
            aria-label="Account authentication mode"
            className="mt-4 grid grid-cols-2 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login' || mode === 'magic'}
              onClick={() => {
                setMode('login');
                setFeedback(null);
              }}
              className={cn(
                'cursor-pointer rounded-full py-2 text-xs font-semibold transition-colors',
                mode === 'login' || mode === 'magic'
                  ? 'bg-[var(--color-primary)] text-white shadow-xs'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]',
              )}
            >
              {locale === 'de' ? 'Anmelden' : 'Sign In'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                setFeedback(null);
              }}
              className={cn(
                'cursor-pointer rounded-full py-2 text-xs font-semibold transition-colors',
                mode === 'signup'
                  ? 'bg-[var(--color-primary)] text-white shadow-xs'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]',
              )}
            >
              {locale === 'de' ? 'Konto erstellen' : 'Create Account'}
            </button>
          </div>

          <h1 className="mt-5 font-serif-editorial text-2xl font-semibold sm:text-3xl">
            {mode === 'signup'
              ? locale === 'de'
                ? 'Neues Kundenkonto'
                : 'Join De Sista’s'
              : mode === 'magic'
                ? 'Sign in with Email Link'
                : locale === 'de'
                  ? 'Willkommen zurück'
                  : 'Welcome back'}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
            {mode === 'signup'
              ? 'Save your Greater Accra addresses, track orders, and confirm pickups in one tap.'
              : 'Sign in to view your orders, confirm pickups, and check out faster.'}
          </p>

          <form onSubmit={(e) => void handleAuth(e)} className="mt-6 space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label htmlFor="auth-name" className="text-xs font-medium text-[var(--color-ink)]">
                    Full Name *
                  </label>
                  <Input
                    id="auth-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ama Mensah"
                    className="mt-1"
                  />
                </div>
                <div>
                  <label htmlFor="auth-phone" className="text-xs font-medium text-[var(--color-ink)]">
                    Ghana Phone Number (optional)
                  </label>
                  <Input
                    id="auth-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 024 123 4567"
                    className="mt-1"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="text-xs font-medium text-[var(--color-ink)]">
                Email Address *
              </label>
              <Input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1"
              />
            </div>

            {mode !== 'magic' && (
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="auth-password"
                    className="text-xs font-medium text-[var(--color-ink)]"
                  >
                    Password *
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => void handleForgotPassword()}
                      className="cursor-pointer text-[11px] font-medium text-[var(--color-primary)] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative mt-1">
                  <Input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="text-xs font-medium text-[var(--color-ink)]"
                >
                  Confirm Password *
                </label>
                <Input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="mt-1"
                />
              </div>
            )}

            {feedback && (
              <p
                role="alert"
                className={cn(
                  'rounded-[var(--radius-sm)] p-3 text-xs leading-relaxed',
                  feedback.type === 'error'
                    ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                    : 'bg-[var(--color-success-bg)] text-[var(--color-success)]',
                )}
              >
                {feedback.text}
              </p>
            )}

            <Button type="submit" size="lg" disabled={authLoading} className="w-full">
              {authLoading
                ? 'Please wait…'
                : mode === 'signup'
                  ? 'Create Buyer Account'
                  : mode === 'magic'
                    ? 'Send Magic Sign-In Link'
                    : 'Sign In'}
            </Button>
          </form>

          {mode !== 'signup' && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'magic' ? 'login' : 'magic');
                  setFeedback(null);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--color-primary)] hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                {mode === 'magic'
                  ? 'Use email & password instead'
                  : 'Or sign in with a passwordless email link'}
              </button>
            </div>
          )}

          {!isSupabaseConfigured && (
            <div className="mt-6 border-t border-[var(--color-border)] pt-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                Instant Demo Access (No Supabase keys configured yet)
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => signInDemo('customer')}
                >
                  <User className="h-3.5 w-3.5" />
                  Demo Customer
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => signInDemo('admin')}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Demo Owner
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-border)] pb-6">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-serif-editorial text-3xl font-semibold">
              Hello, {user.fullName || user.email}
            </h1>
            {user.isAdmin && <Badge tone="accent">Owner / Admin</Badge>}
          </div>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {user.email}
            {user.phone ? ` · ${user.phone}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {user.isAdmin && (
            <Link to="/admin">
              <Button variant="secondary" size="sm">
                <ShieldCheck className="h-4 w-4" />
                Open Admin Portal
              </Button>
            </Link>
          )}
          <Button variant="outline" size="sm" onClick={() => void signOut()}>
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Orders */}
        <section className="lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-serif-editorial text-2xl font-semibold">
              <Package className="h-5 w-5 text-[var(--color-primary)]" />
              Order History ({orders.length})
            </h2>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void queryClient.invalidateQueries({ queryKey: ['orders'] })}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Status
            </Button>
          </div>

          {pickupFeedback && (
            <div className="mt-3 rounded-[var(--radius-md)] bg-[var(--color-success-bg)] px-4 py-2.5 text-xs font-medium text-[var(--color-success)]">
              {pickupFeedback}
            </div>
          )}

          {orders.length === 0 ? (
            <div className="mt-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center">
              <p className="text-sm text-[var(--color-muted)]">
                You haven&apos;t placed an order yet.
              </p>
              <Link to="/shop" className="mt-4 inline-block">
                <Button size="sm">Start Shopping</Button>
              </Link>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {orders.slice(0, visibleOrdersCount).map((order) => {
                const statusMeta = ORDER_STATUS_META[order.order_status] ?? {
                  label: order.order_status.replaceAll('_', ' '),
                  tone: 'neutral' as const,
                  step: 0,
                };
                const paid = isOrderPaid(order);
                const steps =
                  order.shipping_zone_id === 'accra-pickup'
                    ? ['Confirmed', 'Packed', 'Ready', 'Collected']
                    : ['Confirmed', 'Packed', 'On the Way', 'Delivered'];

                return (
                  <div
                    key={order.id}
                    className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[var(--color-ink)]">
                          {order.order_number}
                        </p>
                        <p className="text-xs text-[var(--color-muted)]">
                          {formatShortDate(order.created_at)} ·{' '}
                          {getPaymentMethod(order.payment_method).shortLabel} ·{' '}
                          {order.shipping_zone_id === 'accra-pickup'
                            ? 'Spintex Pickup'
                            : 'Greater Accra Delivery'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={paid ? 'success' : 'neutral'}>
                          {PAYMENT_STATUS_LABELS[order.payment_status] ?? order.payment_status}
                        </Badge>
                        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                        <span className="ml-1 text-sm font-semibold text-[var(--color-ink)]">
                          {formatMoney(order.total_pesewas)}
                        </span>
                      </div>
                    </div>

                    {/* Visual Order Progress Bar */}
                    {order.order_status !== 'cancelled' && (
                      <div className="mt-3.5 grid grid-cols-4 gap-1.5">
                        {steps.map((stepLabel, idx) => {
                          const reached = statusMeta.step >= idx + 1;
                          return (
                            <div key={stepLabel} className="space-y-1">
                              <div
                                className={cn(
                                  'h-1.5 rounded-full transition-colors',
                                  reached ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-border)]',
                                )}
                              />
                              <p
                                className={cn(
                                  'text-[10px] font-semibold',
                                  reached ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted)]',
                                )}
                              >
                                {stepLabel}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <ul className="mt-3 space-y-1.5 border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-ink)]">
                      {order.items.map((item) => (
                        <li key={item.id} className="flex justify-between gap-2">
                          <Link
                            to={`/product/${item.product_slug}`}
                            className="hover:text-[var(--color-primary)] hover:underline"
                          >
                            <span className="font-semibold">{item.quantity} ×</span>{' '}
                            {item.product_name}
                            {item.unit_label && (
                              <span className="text-[var(--color-muted)]"> · {item.unit_label}</span>
                            )}
                          </Link>
                          <span className="shrink-0 font-medium text-[var(--color-muted)]">
                            {formatMoney(item.line_total_pesewas)}
                          </span>
                        </li>
                      ))}
                    </ul>

                  {order.shipping_zone_id === 'accra-pickup' &&
                    order.order_status !== 'delivered' &&
                    order.order_status !== 'cancelled' && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3">
                      {order.pickup_confirmed ? (
                        <Badge tone="success">
                          <CheckCircle2 className="h-3 w-3" />
                          Pickup Confirmed — Ready for Handover
                        </Badge>
                      ) : (
                        <>
                          <span className="text-xs text-[var(--color-muted)]">
                            {order.pickup_code ? (
                              <>
                                Handover Code:{' '}
                                <strong className="font-mono text-[var(--color-ink)]">
                                  {order.pickup_code}
                                </strong>
                              </>
                            ) : (
                              'Confirm right before item is handed to you or your rider'
                            )}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            disabled={confirmingOrderNum === order.order_number}
                            onClick={() =>
                              void handleConfirmOrderPickup(order.order_number, order.guest_phone)
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {confirmingOrderNum === order.order_number
                              ? 'Confirming…'
                              : 'Confirm Pickup'}
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                  </div>
                );
              })}

              {visibleOrdersCount < orders.length && (
                <div className="pt-2 text-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setVisibleOrdersCount((count) => count + 6)}
                  >
                    View more orders ({orders.length - visibleOrdersCount} remaining)
                  </Button>
                </div>
              )}

              {visibleOrdersCount > 6 && visibleOrdersCount >= orders.length && (
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleOrdersCount(6)}
                    className="cursor-pointer text-xs font-semibold text-[var(--color-muted)] hover:text-[var(--color-primary)] hover:underline"
                  >
                    Show fewer orders
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Saved Ghana Addresses */}
        <section className="lg:col-span-5">
          <h2 className="flex items-center gap-2 font-serif-editorial text-2xl font-semibold">
            <MapPin className="h-5 w-5 text-[var(--color-primary)]" />
            Saved Addresses
          </h2>

          <div className="mt-4 space-y-3">
            {addresses.length === 0 ? (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-xs text-[var(--color-muted)]">
                No delivery addresses saved yet. Add your Greater Accra address below.
              </div>
            ) : (
              addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[var(--color-ink)]">{addr.label}</span>
                      {addr.isDefault && <Badge tone="success">Default</Badge>}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAddress(addr.id)}
                      aria-label={`Delete ${addr.label}`}
                      className="cursor-pointer rounded-md p-1 text-[var(--color-muted)] hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">
                    {addr.streetLine}
                    {addr.landmark ? `, ${addr.landmark}` : ''}
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {addr.city}, {addr.region}{' '}
                    {addr.ghanaPostGps ? `· GPS: ${addr.ghanaPostGps}` : ''}
                  </p>
                </div>
              ))
            )}

            <form
              onSubmit={(e) => void handleAddAddress(e)}
              className="space-y-3 rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg)] p-4"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                Add Delivery Address
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <Input
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="Label (Home, Office)"
                />
                <Input
                  value={newGps}
                  onChange={(e) => setNewGps(e.target.value)}
                  placeholder="GhanaPostGPS (optional)"
                />
              </div>
              <Input
                value={newStreet}
                onChange={(e) => setNewStreet(e.target.value)}
                placeholder="Street & house number (e.g. 14 Boundary Rd)"
                required
              />
              <Input
                value={newLandmark}
                onChange={(e) => setNewLandmark(e.target.value)}
                placeholder="Nearest landmark (e.g. Near A&C Mall)"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <Input
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  placeholder="Area (e.g. East Legon, Spintex)"
                  required
                />
                <Input
                  value={newRegion}
                  onChange={(e) => setNewRegion(e.target.value)}
                  placeholder="Region"
                  required
                />
              </div>
              {addressError && (
                <p className="text-xs text-[var(--color-danger)]">{addressError}</p>
              )}
              <Button type="submit" size="sm" variant="secondary" disabled={savingAddress}>
                {savingAddress ? 'Saving…' : 'Save Address'}
              </Button>
            </form>

            {/* Delete Account (Customer self-service) */}
            {!user.isAdmin && (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-danger)]/25 bg-[var(--color-danger-bg)]/45 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-danger)]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Delete Account
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">
                      Permanently remove your login, saved addresses, and notifications. Past order
                      receipts are kept anonymously for shop records.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-3 border-[var(--color-danger)]/40 text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)]"
                  onClick={() => {
                    setDeleteConfirmText('');
                    setDeleteError(null);
                    setDeleteModalOpen(true);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete My Account
                </Button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Confirm Account Deletion Modal */}
      <Dialog.Root
        open={deleteModalOpen}
        onOpenChange={(open) => {
          if (!deletingAccount) setDeleteModalOpen(open);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-2xl focus:outline-none">
            <div className="flex items-center gap-2.5 text-[var(--color-danger)]">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-danger-bg)]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <Dialog.Title className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
                Delete your account?
              </Dialog.Title>
            </div>

            <Dialog.Description className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">
              This action is <strong>permanent and cannot be undone</strong>. Your account (
              <span className="font-medium text-[var(--color-ink)]">{user.email}</span>), saved
              addresses, and notifications will be permanently removed. Past orders remain on file
              for shop accounting.
            </Dialog.Description>

            <div className="mt-4">
              <label
                htmlFor="delete-account-confirm"
                className="mb-1.5 block text-xs font-medium text-[var(--color-ink)]"
              >
                Type <strong>DELETE</strong> to confirm
              </label>
              <Input
                id="delete-account-confirm"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                autoComplete="off"
              />
            </div>

            {deleteError && (
              <p className="mt-3 rounded-[var(--radius-sm)] bg-[var(--color-danger-bg)] px-3 py-2 text-xs text-[var(--color-danger)]">
                {deleteError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deletingAccount}
                onClick={() => setDeleteModalOpen(false)}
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
                    setDeleteModalOpen(false);
                    queryClient.clear();
                    await signOut();
                    setFeedback({
                      type: 'success',
                      text: 'Your account has been permanently deleted.',
                    });
                  } catch (err) {
                    setDeleteError(
                      err instanceof Error ? err.message : 'Unable to delete your account.',
                    );
                  } finally {
                    setDeletingAccount(false);
                  }
                }}
              >
                {deletingAccount ? 'Deleting…' : 'Permanently Delete'}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
