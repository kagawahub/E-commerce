import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  Check,
  Copy,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  X,
} from 'lucide-react';
import { Button, Input } from '@/components/ui/Primitives';
import {
  buildDeliveryPlatformUrl,
  SHOP_CONFIG,
  type DeliveryPlatformId,
} from '@/config/shop';
import { cn } from '@/lib/utils';

interface DeliveryPlatformModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  destinationAddress: string;
  onDestinationChange: (nextAddress: string) => void;
  selectedPlatform: DeliveryPlatformId | null;
  onSelectPlatform: (
    platform: DeliveryPlatformId,
    coords?: { lat: number; lng: number },
  ) => void;
}

export function DeliveryPlatformModal({
  open,
  onOpenChange,
  destinationAddress,
  onDestinationChange,
  selectedPlatform,
  onSelectPlatform,
}: DeliveryPlatformModalProps) {
  const [localDest, setLocalDest] = useState(destinationAddress);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | undefined>(undefined);
  const [locating, setLocating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setLocalDest(destinationAddress);
    }
  }, [open, destinationAddress]);

  function handleUseMyLocation() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        if (!localDest.trim()) {
          const label = `My Greater Accra Location (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`;
          setLocalDest(label);
          onDestinationChange(label);
        }
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  function copyTripDetails() {
    const summary = `Pickup: ${SHOP_CONFIG.contact.pickupCoords.nickname} — ${SHOP_CONFIG.contact.location} (${SHOP_CONFIG.contact.phone})\nDestination: ${localDest.trim() || 'Greater Accra'}`;
    try {
      void navigator.clipboard?.writeText(summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors in restricted browsers
    }
  }

  function handleChoosePlatform(platform: DeliveryPlatformId) {
    const trimmed = localDest.trim();
    if (trimmed !== destinationAddress) {
      onDestinationChange(trimmed);
    }
    copyTripDetails();
    onSelectPlatform(platform, coords);

    const url = buildDeliveryPlatformUrl(platform, {
      address: trimmed || 'Accra',
      lat: coords?.lat,
      lng: coords?.lng,
    });
    window.open(url, '_blank', 'noopener,noreferrer');
    onOpenChange(false);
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
                Choose Your Delivery App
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

          <p id="delivery-platform-desc" className="mt-2 text-xs leading-relaxed text-[var(--color-muted)]">
            Select Uber, Bolt, or Yango to open the platform with{' '}
            <strong className="text-[var(--color-ink)]">Agblezaa, Spintex</strong> set as the pickup
            point and your Greater Accra address as the destination.
          </p>

          {/* Route preview card */}
          <div className="mt-5 space-y-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-primary)]" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                    Pickup Location (Shop)
                  </p>
                  <p className="text-sm font-medium text-[var(--color-ink)]">
                    {SHOP_CONFIG.contact.pickupCoords.nickname}
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {SHOP_CONFIG.contact.location} · {SHOP_CONFIG.contact.phone}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={copyTripDetails}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--color-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-ink)] hover:border-[var(--color-primary)]"
              >
                {copied ? <Check className="h-3 w-3 text-[var(--color-success)]" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="border-t border-[var(--color-border)] pt-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="modal-destination"
                  className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]"
                >
                  <Navigation className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                  Your Destination (Greater Accra)
                </label>
                <button
                  type="button"
                  onClick={handleUseMyLocation}
                  disabled={locating}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[var(--color-primary)] hover:underline disabled:opacity-60"
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  {locating ? 'Locating…' : coords ? 'GPS pin attached' : 'Use GPS pin'}
                </button>
              </div>
              <Input
                id="modal-destination"
                value={localDest}
                onChange={(e) => {
                  setLocalDest(e.target.value);
                  onDestinationChange(e.target.value);
                }}
                placeholder="e.g. East Legon, Airport Residential, Osu, Tema…"
                className="mt-1.5"
              />
            </div>
          </div>

          {/* 3 Platform Buttons: Uber, Bolt, Yango */}
          <div className="mt-5 space-y-2.5">
            {SHOP_CONFIG.deliveryPlatforms.map((platform) => {
              const isSelected = selectedPlatform === platform.id;
              return (
                <button
                  key={platform.id}
                  type="button"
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
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              Done
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
