import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Check, Copy, ExternalLink, MapPin, MessageCircle, Smartphone } from 'lucide-react';
import { Badge, Button } from '@/components/ui/Primitives';
import {
  buildDeliveryAppDeepLink,
  buildDeliveryPlatformUrl,
  getDeliveryPlatform,
  getPickupCopyText,
  SHOP_CONFIG,
  type DeliveryPlatformId,
} from '@/config/shop';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { buildWhatsAppUrl } from '@/lib/utils';

const VALID_PLATFORMS = new Set<DeliveryPlatformId>(['uber', 'bolt', 'yango']);

export function DeliverLaunchPage() {
  const { platform: rawPlatform } = useParams<{ platform: string }>();
  const [searchParams] = useSearchParams();
  const orderNumber = searchParams.get('order') ?? undefined;

  const platformId: DeliveryPlatformId = VALID_PLATFORMS.has(rawPlatform as DeliveryPlatformId)
    ? (rawPlatform as DeliveryPlatformId)
    : 'yango';
  const platform = getDeliveryPlatform(platformId);
  const [copied, setCopied] = useState(false);

  useDocumentMeta({
    title: `Open ${platform.subtitle} — De Sista's Delivery`,
  });

  function copyPickup() {
    try {
      void navigator.clipboard?.writeText(getPickupCopyText(orderNumber));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 3500);
    } catch {
      // Ignore clipboard errors
    }
  }

  const appDeepLink = buildDeliveryAppDeepLink(platformId);
  const webDeliveryUrl = buildDeliveryPlatformUrl(platformId);

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-card)] sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="inline-flex rounded-[var(--radius-sm)] px-3 py-1 text-xs font-bold tracking-wide"
            style={{ backgroundColor: platform.badgeBg, color: platform.badgeText }}
          >
            {platform.name}
          </span>
          {orderNumber && <Badge tone="primary">Order {orderNumber}</Badge>}
        </div>

        <h1 className="mt-4 font-serif-editorial text-2xl font-semibold text-[var(--color-ink)]">
          Launch {platform.subtitle}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
          {platform.inAppStepHint}
        </p>

        {/* Pickup Location Copy Card */}
        <div className="mt-5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-primary)]" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                  Pickup Location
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
              onClick={copyPickup}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-primary)]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[var(--color-success)]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
        </div>

        {/* Quick 3-Step Checklist */}
        <ol className="mt-5 space-y-2 text-xs text-[var(--color-muted)]">
          <li className="flex items-start gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] font-semibold text-[var(--color-primary)]">
              1
            </span>
            <span>
              Tap <strong className="text-[var(--color-ink)]">Open {platform.name} App</strong>{' '}
              below (copies our shop pickup address automatically).
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] font-semibold text-[var(--color-primary)]">
              2
            </span>
            <span>
              Inside {platform.name}, choose{' '}
              <strong className="text-[var(--color-ink)]">{platform.inAppModeLabel}</strong> mode.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] font-semibold text-[var(--color-primary)]">
              3
            </span>
            <span>
              Set pickup to{' '}
              <strong className="text-[var(--color-ink)]">
                De Sista&apos;s (Agblezaa, Spintex)
              </strong>{' '}
              and enter your Greater Accra drop-off destination.
            </span>
          </li>
        </ol>

        {/* Primary App Launcher CTA */}
        <div className="mt-6 flex flex-col gap-2.5">
          <a
            href={appDeepLink}
            onClick={copyPickup}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--color-primary)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-primary-hover)]"
          >
            <Smartphone className="h-4 w-4" />
            Open {platform.name} App Now
          </a>

          <a
            href={webDeliveryUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={copyPickup}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-5 py-2.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-primary)]"
          >
            Open {platform.subtitle} Website
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Store Install Links */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-[var(--color-muted)]">
          <span>Install {platform.name}:</span>
          <a
            href={platform.androidStoreUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[var(--color-primary)] underline"
          >
            Google Play
          </a>
          <a
            href={platform.iosStoreUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[var(--color-primary)] underline"
          >
            Apple App Store
          </a>
        </div>

        {/* Switch Platform or Message Shop */}
        <div className="mt-6 border-t border-[var(--color-border)] pt-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
            Or switch delivery app
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {SHOP_CONFIG.deliveryPlatforms
              .filter((p) => p.id !== platformId)
              .map((other) => (
                <Link
                  key={other.id}
                  to={`/deliver/${other.id}${orderNumber ? `?order=${encodeURIComponent(orderNumber)}` : ''}`}
                  className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-ink)] hover:border-[var(--color-primary)]"
                >
                  Use {other.subtitle}
                </Link>
              ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <a
              href={buildWhatsAppUrl(
                `Hello De Sista's! I am booking a ${platform.subtitle} rider${orderNumber ? ` for Order ${orderNumber}` : ''} from Agblezaa, Spintex.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary)] underline"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Notify shop on WhatsApp
            </a>
            <Link to="/">
              <Button variant="ghost" size="sm">
                Back to Store
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
