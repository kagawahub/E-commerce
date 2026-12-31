import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, ShieldCheck, Store, XCircle } from 'lucide-react';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { SHOP_CONFIG } from '@/config/shop';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { cancelOrderPickup, confirmOrderPickup } from '@/lib/dataService';

export function PickupConfirmPage() {
  const { orderNumber: paramOrder } = useParams<{ orderNumber?: string }>();
  useDocumentMeta({ title: 'Confirm Pickup Handover' });

  const [orderNumber, setOrderNumber] = useState(paramOrder ?? '');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<{
    order_number: string;
    pickup_confirmed_at: string;
  } | null>(null);
  const [cancelled, setCancelled] = useState<{
    order_number: string;
    was_paid: boolean;
  } | null>(null);

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setConfirmingCancel(false);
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

  async function handleCancelPickup() {
    setError(null);
    if (!orderNumber.trim()) {
      setError('Enter your 4-digit pickup code or order number to cancel.');
      setConfirmingCancel(false);
      return;
    }
    if (!phone.trim()) {
      setError('Enter the phone number used at checkout to cancel.');
      setConfirmingCancel(false);
      return;
    }
    setCancelling(true);
    try {
      const res = await cancelOrderPickup(orderNumber, phone);
      setCancelled({
        order_number: res.order_number,
        was_paid: res.was_paid,
      });
      setConfirmingCancel(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel pickup order');
      setConfirmingCancel(false);
    } finally {
      setCancelling(false);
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
              <span className="text-sm font-semibold">Pickup Confirmed!</span>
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
        ) : cancelled ? (
          <div className="mt-6 space-y-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-5">
            <div className="flex items-center gap-2 text-[var(--color-danger)]">
              <XCircle className="h-5 w-5" />
              <span className="text-sm font-semibold">Pickup Order Cancelled</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--color-ink)]">
              Order <strong>{cancelled.order_number}</strong> has been cancelled and reserved items
              have been returned to stock.
              {cancelled.was_paid && (
                <>
                  {' '}
                  Since this order was already paid online, our team at Agblezaa, Spintex has been
                  notified to process your refund.
                </>
              )}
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

            <Button type="submit" size="lg" disabled={loading || cancelling} className="w-full">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {loading ? 'Confirming…' : 'Confirm Pickup (Release Parcel)'}
            </Button>

            {!confirmingCancel ? (
              <Button
                type="button"
                size="md"
                variant="outline"
                disabled={loading || cancelling}
                className="w-full border-[var(--color-danger)]/40 text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)]"
                onClick={() => {
                  setError(null);
                  if (!orderNumber.trim() || !phone.trim()) {
                    setError(
                      'Enter your 4-digit pickup code (or order number) and checkout phone number first.',
                    );
                    return;
                  }
                  setConfirmingCancel(true);
                }}
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Cancel Pickup Order
              </Button>
            ) : (
              <div className="space-y-2.5 rounded-[var(--radius-md)] border border-[var(--color-danger)]/35 bg-[var(--color-danger-bg)]/60 p-3.5 text-center">
                <p className="text-xs font-medium text-[var(--color-ink)]">
                  Are you sure you want to cancel pickup order{' '}
                  <strong>{orderNumber.trim().toUpperCase()}</strong>?
                </p>
                <div className="flex items-center justify-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={cancelling}
                    onClick={() => setConfirmingCancel(false)}
                  >
                    Keep Order
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={cancelling}
                    className="bg-[var(--color-danger)] text-white hover:bg-[var(--color-danger)]/90"
                    onClick={() => void handleCancelPickup()}
                  >
                    {cancelling ? 'Cancelling…' : 'Yes, Cancel Order'}
                  </Button>
                </div>
              </div>
            )}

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
