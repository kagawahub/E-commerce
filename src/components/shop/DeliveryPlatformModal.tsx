import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, Copy, ExternalLink, MapPin, X } from 'lucide-react';
import { Button } from '@/components/ui/Primitives';
import {
  buildDeliveryPlatformUrl,
  SHOP_CONFIG,
  type DeliveryPlatformId,
} from '@/config/shop';
import { cn } from '@/lib/utils';

interface DeliveryPlatformModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderNumber?: string;
  selectedPlatform: DeliveryPlatformId | null;
  onSelectPlatform: (platform: DeliveryPlatformId) => void;
}

export function DeliveryPlatformModal({
  open,
  onOpenChange,
  orderNumber,
  selectedPlatform,
  onSelectPlatform,
}: DeliveryPlatformModalProps) {
  const [copied, setCopied] = useState(false);

  function copyPickupAddress() {
    const text = `${SHOP_CONFIG.contact.pickupCoords.nickname} — ${SHOP_CONFIG.contact.location} (${SHOP_CONFIG.contact.phone})${orderNumber ? ` · Order ${orderNumber}` : ''}`;
    try {
      void navigator.clipboard?.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  }

  function handleChoosePlatform(platform: DeliveryPlatformId) {
    copyPickupAddress();
    onSelectPlatform(platform);
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[var(--color-ink)]/45 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby="delivery-platform-desc"
          className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[94vw] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg)] p-6 shadow-2xl focus:outline-none"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
                Greater Accra Delivery
              </p>
              <Dialog.Title className="mt-1 font-serif-editorial text-2xl font-semibold text-[var(--color-ink)]">
                Proceed to Delivery App
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close delivery app selector"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          <p
            id="delivery-platform-desc"
            className="mt-2 text-xs leading-relaxed text-[var(--color-muted)]"
          >
            Choose <strong className="text-[var(--color-ink)]">Uber</strong>,{' '}
            <strong className="text-[var(--color-ink)]">Bolt</strong>, or{' '}
            <strong className="text-[var(--color-ink)]">Yango</strong> to open the platform with our
            pickup location set — then enter your destination directly on the platform.
          </p>

          {/* Shop Pickup Location Card */}
          <div className="mt-5 flex items-start justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-primary)]" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                  Pickup Location (Shop)
                </p>
                <p className="text-sm font-semibold text-[var(--color-ink)]">
                  {SHOP_CONFIG.contact.pickupCoords.nickname}
                </p>
                <p className="text-xs text-[var(--color-muted)]">
                  {SHOP_CONFIG.contact.location} · {SHOP_CONFIG.contact.phone}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={copyPickupAddress}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--color-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-ink)] hover:border-[var(--color-primary)]"
            >
              {copied ? (
                <Check className="h-3 w-3 text-[var(--color-success)]" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          {/* 3 Platform Links: Uber, Bolt, Yango (native <a> links avoid popup blockers & support app Universal Links) */}
          <div className="mt-5 space-y-2.5">
            {SHOP_CONFIG.deliveryPlatforms.map((platform) => {
              const isSelected = selectedPlatform === platform.id;
              const platformUrl = buildDeliveryPlatformUrl(platform.id);
              return (
                <a
                  key={platform.id}
                  href={platformUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleChoosePlatform(platform.id)}
                  className={cn(
                    'group flex w-full cursor-pointer items-center justify-between gap-4 rounded-[var(--radius-lg)] border p-4 text-left transition-all hover:border-[var(--color-primary)] hover:shadow-sm',
                    isSelected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/50'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)]',
                  )}
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className="flex h-11 w-14 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-xs font-bold tracking-wide"
                      style={{
                        backgroundColor: platform.badgeBg,
                        color: platform.badgeText,
                      }}
                    >
                      {platform.name}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[var(--color-ink)]">
                        {platform.subtitle}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--color-muted)]">{platform.note}</p>
                    </div>
                  </div>
                  <ExternalLink
                    className="h-4 w-4 shrink-0 text-[var(--color-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-primary)]"
                    aria-hidden="true"
                  />
                </a>
              );
            })}
          </div>

          {copied && (
            <p className="mt-3 rounded-[var(--radius-sm)] bg-[var(--color-success-bg)] px-3 py-2 text-xs font-medium text-[var(--color-success)]">
              Pickup address copied! If the app asks for pickup, paste{' '}
              <strong>De Sista&apos;s (Agblezaa, Spintex)</strong>.
            </p>
          )}

          <div className="mt-5 flex justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
