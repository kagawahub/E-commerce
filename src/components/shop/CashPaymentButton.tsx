import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Banknote, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Primitives';
import { recordCashPaymentAdmin } from '@/lib/dataService';
import { formatMoney } from '@/lib/utils';
import type { Order } from '@/types/database';

interface CashPaymentButtonProps {
  order: Order;
  onPaid: () => void;
}

/** Records cash for an unpaid pickup order, after staff confirm the amount they received. */
export function CashPaymentButton({ order, onPaid }: CashPaymentButtonProps) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setSaving(true);
    setError(null);
    try {
      await recordCashPaymentAdmin(order.id);
      setOpen(false);
      onPaid();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the cash payment.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
    >
      <Dialog.Trigger asChild>
        <Button size="sm" variant="outline">
          <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
          Mark as Paid in Cash
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[var(--color-ink)]/45 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-2xl focus:outline-none">
          <Dialog.Title className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
            Received {formatMoney(order.total_pesewas)} in cash?
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
            This marks {order.order_number} for {order.guest_name} as paid in full, so it can be
            handed over. It can&apos;t be undone here.
          </Dialog.Description>
          {error && (
            <p
              role="alert"
              className="mt-4 rounded-[var(--radius-sm)] bg-[var(--color-danger-bg)] px-3 py-2 text-xs text-[var(--color-danger)]"
            >
              {error}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-2.5">
            <Dialog.Close asChild>
              <Button variant="outline" size="sm">
                Cancel
              </Button>
            </Dialog.Close>
            <Button size="sm" disabled={saving} onClick={() => void handleConfirm()}>
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              {saving ? 'Saving…' : 'Yes, Cash Received'}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
