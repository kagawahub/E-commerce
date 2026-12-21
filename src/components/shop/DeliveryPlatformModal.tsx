import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, ExternalLink, MapPin, QrCode, Smartphone, X } from 'lucide-react';
import { Button } from '@/components/ui/Primitives';
import {
  buildDeliveryAppDeepLink,
  buildDeliveryPlatformUrl,
  buildDeliveryQrHandoffUrl,
  getDeliveryPlatform,
  getPickupCopyText,
  isMobileBrowser,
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
  const mobile = isMobileBrowser();
  const activePlatformId: DeliveryPlatformId = selectedPlatform ?? 'yango';
  const activePlatform = getDeliveryPlatform(activePlatformId);

  function copyPickupAddress() {
    const text = getPickupCopyText(orderNumber);
    try {
      void navigator.clipboard?.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 3500);
    } catch {
      // Ignore clipboard errors
    }
  }

  function handleSelectPlatform(platform: DeliveryPlatformId) {
    copyPickupAddress();
    onSelectPlatform(platform);
  }

  const qrUrl = buildDeliveryQrHandoffUrl(activePlatformId, orderNumber);
  const appDeepLink = buildDeliveryAppDeepLink(activePlatformId);
  const webDeliveryUrl = buildDeliveryPlatformUrl(activePlatformId);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[var(--color-ink)]/45 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby="delivery-platform-desc"
          className="fixed left-1/2 top-1/2 z-50 max-h-[92vh] w-[94vw] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg)] p-6 shadow-2xl focus:outline-none"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--color-accent)]">
                Greater Accra Package Delivery
              </p>
              <Dialog.Title className="mt-1 font-serif-editorial text-2xl font-semibold text-[var(--color-ink)]">
                Book Your Delivery Rider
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
            Package delivery (<strong className="text-[var(--color-ink)]">Uber Package</strong>,{' '}
            <strong className="text-[var(--color-ink)]">Bolt Send</strong>, and{' '}
            <strong className="text-[var(--color-ink)]">Yango Delivery</strong>) runs inside each
            service&apos;s mobile app. Choose your preferred service below to launch the app on your
            phone or scan the QR code from desktop.
          </p>

          {/* Shop Pickup Location Card */}
          <div className="mt-4 flex items-start justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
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
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--color-border)] px-3 py-1.5 text-[11px] font-medium text-[var(--color-ink)] hover:border-[var(--color-primary)]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[var(--color-success)]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>

          {/* 3 Platform Selector Cards */}
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            {SHOP_CONFIG.deliveryPlatforms.map((platform) => {
              const isSelected = activePlatformId === platform.id;
              return (
                <button
                  key={platform.id}
                  type="button"
                  onClick={() => handleSelectPlatform(platform.id)}
                  className={cn(
                    'flex cursor-pointer flex-col items-start rounded-[var(--radius-lg)] border p-3.5 text-left transition-all hover:border-[var(--color-primary)]',
                    isSelected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/60 ring-1 ring-[var(--color-primary)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)]',
                  )}
                >
                  <span
                    className="inline-flex rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-bold tracking-wide"
                    style={{
                      backgroundColor: platform.badgeBg,
                      color: platform.badgeText,
                    }}
                  >
                    {platform.name}
                  </span>
                  <p className="mt-2 text-sm font-semibold text-[var(--color-ink)]">
                    {platform.subtitle}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                    Mode: <strong className="text-[var(--color-ink)]">{platform.inAppModeLabel}</strong>
                  </p>
                </button>
              );
            })}
          </div>

          {/* Active Platform Smart App Launch + Desktop QR Handoff */}
          <div className="mt-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              {!mobile && (
                <div className="flex shrink-0 flex-col items-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white p-3">
                  <QRCodeSVG value={qrUrl} size={124} level="M" />
                  <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                    <QrCode className="h-3 w-3" />
                    Scan on phone
                  </span>
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-2.5">
                <p className="text-sm font-semibold text-[var(--color-ink)]">
                  {mobile
                    ? `Launch ${activePlatform.subtitle} on your phone`
                    : `Scan with your phone to open ${activePlatform.subtitle}`}
                </p>
                <p className="text-xs leading-relaxed text-[var(--color-muted)]">
                  {activePlatform.inAppStepHint}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={appDeepLink}
                    onClick={copyPickupAddress}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-primary-hover)]"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    Open {activePlatform.name} App
                  </a>

                  <a
                    href={webDeliveryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={copyPickupAddress}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)] transition-colors hover:border-[var(--color-primary)]"
                  >
                    {activePlatform.subtitle} Site
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-[var(--color-muted)]">
                  <span>Don&apos;t have the app?</span>
                  <a
                    href={activePlatform.androidStoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[var(--color-primary)] underline"
                  >
                    Google Play
                  </a>
                  <a
                    href={activePlatform.iosStoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[var(--color-primary)] underline"
                  >
                    App Store
                  </a>
                </div>
              </div>
            </div>

            {copied && (
              <p className="mt-3 rounded-[var(--radius-sm)] bg-[var(--color-success-bg)] px-3 py-2 text-xs font-medium text-[var(--color-success)]">
                Pickup address copied! Paste{' '}
                <strong>De Sista&apos;s (Agblezaa, Spintex)</strong> inside {activePlatform.name}.
              </p>
            )}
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
