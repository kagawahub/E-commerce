import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, ShieldCheck, Store } from 'lucide-react';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { SHOP_CONFIG } from '@/config/shop';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { confirmOrderPickup } from '@/lib/dataService';

export function PickupConfirmPage() {
  const { orderNumber: paramOrder } = useParams<{ orderNumber?: string }>();
  useDocumentMeta({ title: 'Confirm Pickup Handover' });

  const [orderNumber, setOrderNumber] = useState(paramOrder ?? '');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<{
    order_number: string;
    pickup_confirmed_at: string;
  } | null>(null);

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!orderNumber.trim()) {
      setError('Enter your 4-digit pickup code (e.g. 1547) or order number (e.g. DS-2026-XXXXXX)');
      return;
    }
    setLoading(true);
    try {
      const res = await confirmOrderPickup(orderNumber, phone);
      setConfirmed({
        order_number: res.order_number,
        pickup_confirmed_at: res.pickup_confirmed_at,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm pickup');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-7 shadow-[var(--shadow-card)]">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
          <Store className="h-6 w-6" aria-hidden="true" />
        </div>

        <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
          Agblezaa, Spintex Handover
        </p>
        <h1 className="mt-1 font-serif-editorial text-3xl font-semibold text-[var(--color-ink)]">
          Confirm Pickup
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted)]">
          Confirm here right when you or your rider are at{' '}
          <strong className="text-[var(--color-ink)]">{SHOP_CONFIG.contact.location}</strong> so our
          team knows it is safe to release your parcel.
        </p>

        {confirmed ? (
          <div className="mt-6 space-y-4 rounded-[var(--radius-lg)] border border-[#BBDAC9] bg-[var(--color-success-bg)] p-5">
            <div className="flex items-center gap-2 text-[var(--color-success)]">
              <CheckCircle2 className="h-5 w-5" />
              <span className="font-semibold text-sm">Pickup Confirmed!</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-ink)]">
              Order <strong>{confirmed.order_number}</strong> is now marked{' '}
              <Badge tone="success">Buyer Confirmed Pickup</Badge> in De Sista&apos;s Admin Portal.
              Our staff can now hand your items over to you or your rider.
            </p>
            <Link to="/shop" className="inline-block">
              <Button size="sm">Back to Shop</Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void handleConfirm(e)} className="mt-6 space-y-4">
            <div>
              <label htmlFor="pickup-order" className="text-xs font-medium text-[var(--color-ink)]">
                4-Digit Pickup Code or Order Number *
              </label>
              <Input
                id="pickup-order"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="e.g. 1547 or DS-2026-AB12CD"
                required
                className="mt-1.5 uppercase"
              />
            </div>

            <div>
              <label htmlFor="pickup-phone" className="text-xs font-medium text-[var(--color-ink)]">
                Phone Number Used at Checkout *
              </label>
              <Input
                id="pickup-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 055 737 2750"
                required
                className="mt-1.5"
              />
            </div>

            {error && (
              <p className="rounded-[var(--radius-sm)] bg-[var(--color-danger-bg)] p-2.5 text-xs text-[var(--color-danger)]">
                {error}
              </p>
            )}

            <Button type="submit" size="lg" disabled={loading} className="w-full">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {loading ? 'Confirming…' : 'Confirm Pickup (Release Parcel)'}
            </Button>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--color-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-primary)]" />
              Protects your order before handover to you or a rider
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
