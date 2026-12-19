import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, MapPin, Package, ShieldCheck, User } from 'lucide-react';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { getPaymentMethod } from '@/config/shop';
import { useOrders } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { getDemoAddresses, saveDemoAddress } from '@/lib/dataService';
import { isSupabaseConfigured } from '@/lib/supabase';
import { formatMoney, formatShortDate } from '@/lib/utils';
import { authSchema } from '@/lib/validators';
import { useAuthStore } from '@/store/authStore';

export function AccountPage() {
  useDocumentMeta({ title: 'My Account' });

  const user = useAuthStore((s) => s.user);
  const signInWithPassword = useAuthStore((s) => s.signInWithPassword);
  const signUpWithPassword = useAuthStore((s) => s.signUpWithPassword);
  const signInDemo = useAuthStore((s) => s.signInDemo);
  const signOut = useAuthStore((s) => s.signOut);

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [addresses, setAddresses] = useState(() => getDemoAddresses());
  const [newStreet, setNewStreet] = useState('');
  const [newCity, setNewCity] = useState('Accra');

  const { data: orders = [] } = useOrders({
    customerId: user?.id,
    enabled: Boolean(user),
  });

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const parsed = authSchema.safeParse({ email, password, fullName });
    if (!parsed.success) {
      setFeedback(parsed.error.issues[0]?.message ?? 'Please check your credentials');
      return;
    }
    if (mode === 'login') {
      const res = await signInWithPassword(email, password);
      if (res.error) setFeedback(res.error);
    } else {
      const res = await signUpWithPassword(email, password, fullName);
      setFeedback(res.error ?? res.message ?? null);
    }
  }

  function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!newStreet.trim() || !user) return;
    const updated = saveDemoAddress({
      label: 'Saved Delivery',
      recipientName: user.fullName || 'Customer',
      phone: user.phone || '0240000000',
      streetLine: newStreet.trim(),
      landmark: '',
      city: newCity.trim() || 'Accra',
      region: 'Greater Accra',
      ghanaPostGps: '',
      isDefault: false,
    });
    setAddresses(updated);
    setNewStreet('');
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-7 shadow-[var(--shadow-card)]">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
            De Sista&apos;s Account
          </p>
          <h1 className="mt-1 font-serif-editorial text-3xl font-semibold">
            {mode === 'login' ? 'Welcome back' : 'Create an account'}
          </h1>
          <p className="mt-1.5 text-xs text-[var(--color-muted)]">
            Track your Ghana orders, view receipts, and save delivery addresses.
          </p>

          <form onSubmit={handleAuth} className="mt-6 space-y-4">
            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-name" className="text-xs font-medium">
                  Full Name
                </label>
                <Input
                  id="auth-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ama Mensah"
                  className="mt-1"
                />
              </div>
            )}
            <div>
              <label htmlFor="auth-email" className="text-xs font-medium">
                Email
              </label>
              <Input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="auth-password" className="text-xs font-medium">
                Password
              </label>
              <Input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1"
              />
            </div>

            {feedback && (
              <p className="rounded-[var(--radius-sm)] bg-[var(--color-surface-subtle)] p-2.5 text-xs text-[var(--color-ink)]">
                {feedback}
              </p>
            )}

            <Button type="submit" size="lg" className="w-full">
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </Button>
          </form>

          <button
            type="button"
            onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
            className="mt-4 w-full cursor-pointer text-center text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            {mode === 'login'
              ? 'New to De Sista’s? Create an account'
              : 'Already have an account? Sign in'}
          </button>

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
          <p className="mt-1 text-sm text-[var(--color-muted)]">{user.email}</p>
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
          <h2 className="flex items-center gap-2 font-serif-editorial text-2xl font-semibold">
            <Package className="h-5 w-5 text-[var(--color-primary)]" />
            Order History
          </h2>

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
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-[var(--color-ink)]">
                        {order.order_number}
                      </p>
                      <p className="text-xs text-[var(--color-muted)]">
                        {formatShortDate(order.created_at)} ·{' '}
                        {getPaymentMethod(order.payment_method).shortLabel}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone="primary" className="capitalize">
                        {order.order_status.replaceAll('_', ' ')}
                      </Badge>
                      <span className="font-semibold text-sm text-[var(--color-ink)]">
                        {formatMoney(order.total_pesewas)}
                      </span>
                    </div>
                  </div>
                  <ul className="mt-3 space-y-1 border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-muted)]">
                    {order.items.map((item) => (
                      <li key={item.id} className="flex justify-between">
                        <span>
                          {item.quantity} × {item.product_name}
                        </span>
                        <span>{formatMoney(item.line_total_pesewas)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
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
            {addresses.map((addr) => (
              <div
                key={addr.id}
                className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--color-ink)]">{addr.label}</span>
                  {addr.isDefault && <Badge tone="success">Default</Badge>}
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
            ))}

            <form
              onSubmit={handleAddAddress}
              className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg)] p-4 space-y-3"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                Add Delivery Address
              </p>
              <Input
                value={newStreet}
                onChange={(e) => setNewStreet(e.target.value)}
                placeholder="Street & landmark (e.g. Cantonments Rd)"
              />
              <Input
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                placeholder="City (e.g. Accra, Kumasi)"
              />
              <Button type="submit" size="sm" variant="secondary">
                Save Address
              </Button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
