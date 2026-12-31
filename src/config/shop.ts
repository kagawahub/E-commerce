import type { PaymentMethodId } from '@/types/database';

export type DeliveryPlatformId = 'uber' | 'bolt' | 'yango';

export interface ShippingZoneConfig {
  id: 'greater-accra-delivery' | 'accra-pickup';
  name: string;
  regionLabel: string;
  eta: string;
  feePesewas: number;
  freeOverPesewas: number | null;
  allowsAlcohol: boolean;
  allowsCod: boolean;
  feeDisplayLabel: string;
  description: string;
}

export interface PaymentMethodConfig {
  id: PaymentMethodId;
  label: string;
  shortLabel: string;
  category: 'momo' | 'cash';
  description: string;
  prefixes?: string[];
  accentBg: string;
  accentText: string;
}

export const SHOP_CONFIG = {
  brandName: "De Sista's",
  tagline: 'Curated German Goods in Ghana',
  currency: {
    code: 'GHS' as const,
    symbol: 'GH₵',
    locale: 'en-GH',
    minorUnitFactor: 100,
    vatIncluded: true,
    vatLabel: 'Prices include applicable VAT & import duties',
  },
  contact: {
    email: 'hello@desistas.example',
    phone: '+233 (0) 55 737 2750',
    /** International digits only (no +, no spaces), e.g. '233557372750' */
    whatsappDigits: '233557372750',
    location: 'Agblezaa, Spintex, Accra, Ghana',
    hours: 'Mon – Sat · 8:00 AM – 9:00 PM GMT',
    pickupCoords: {
      lat: 5.6295,
      lng: -0.0955,
      nickname: "De Sista's (Agblezaa, Spintex)",
      formattedAddress: 'Agblezaa, Spintex, Accra, Ghana',
    },
  },
  compliance: {
    minimumAlcoholAge: 18,
    alcoholNotice: '',
    placeholderNotice:
      'Sample placeholder catalog & indicative GHS prices. Update inventory anytime in /admin.',
  },
  serviceAreaLabel: 'Greater Accra Only',
  shippingZones: [
    {
      id: 'greater-accra-delivery',
      name: 'Delivery (Greater Accra)',
      regionLabel: 'Book a rider via Uber, Bolt, or Yango',
      eta: 'Same-day dispatch from Agblezaa, Spintex',
      feePesewas: 0,
      freeOverPesewas: null,
      allowsAlcohol: true,
      allowsCod: false,
      feeDisplayLabel: 'Rider fare on app',
      description:
        'Choose Uber, Bolt, or Yango to send a rider from De Sista’s (Agblezaa, Spintex) directly to your Greater Accra destination.',
    },
    {
      id: 'accra-pickup',
      name: 'Pick up (Agblezaa, Spintex)',
      regionLabel: "De Sista's Pickup Point · Agblezaa, Spintex, Accra",
      eta: 'Ready within 2 hours (Mon – Sat, 8:00 AM – 9:00 PM)',
      feePesewas: 0,
      freeOverPesewas: 0,
      allowsAlcohol: true,
      allowsCod: true,
      feeDisplayLabel: 'Free',
      description:
        'Pick up in person or send your own rider to collect from Agblezaa, Spintex. Cash or Mobile Money accepted.',
    },
  ] satisfies ShippingZoneConfig[],
  deliveryPlatforms: [
    {
      id: 'uber' as const,
      name: 'Uber',
      subtitle: 'Uber Package / Courier',
      inAppModeLabel: 'Package / Courier',
      note: 'Opens the Uber app with Agblezaa, Spintex pinned — select Package / Courier inside the app.',
      inAppStepHint:
        'Inside the Uber app, select Package / Courier (pickup is pre-pinned at Agblezaa, Spintex) and enter your destination.',
      androidStoreUrl: 'https://play.google.com/store/apps/details?id=com.ubercab',
      iosStoreUrl: 'https://apps.apple.com/app/uber/id368677368',
      badgeBg: '#1B1B1F',
      badgeText: '#FFFFFF',
    },
    {
      id: 'bolt' as const,
      name: 'Bolt',
      subtitle: 'Bolt Send',
      inAppModeLabel: 'Send',
      note: 'Opens the Bolt app and copies Agblezaa, Spintex — tap Send inside Bolt and paste pickup.',
      inAppStepHint:
        'Inside the Bolt app, tap Send, paste De Sista’s (Agblezaa, Spintex) as pickup, and enter your destination.',
      androidStoreUrl: 'https://play.google.com/store/apps/details?id=ee.mtakso.client',
      iosStoreUrl: 'https://apps.apple.com/app/bolt-request-a-ride/id675033630',
      badgeBg: '#2EB872',
      badgeText: '#FFFFFF',
    },
    {
      id: 'yango' as const,
      name: 'Yango',
      subtitle: 'Yango Delivery',
      inAppModeLabel: 'Delivery',
      note: 'Opens the Yango app and copies Agblezaa, Spintex — tap Delivery inside Yango and paste pickup.',
      inAppStepHint:
        'Inside the Yango app, tap Delivery, paste De Sista’s (Agblezaa, Spintex) as pickup, and enter your destination.',
      androidStoreUrl: 'https://play.google.com/store/apps/details?id=com.yandex.yango',
      iosStoreUrl: 'https://apps.apple.com/app/yango-different-from-a-taxi/id1437157286',
      badgeBg: '#D92D20',
      badgeText: '#FFFFFF',
    },
  ],
  /** Cash orders are held this long. Keep in step with CASH_HOLD_HOURS in create-order. */
  cashHoldHours: 48,
  paymentMethods: [
    {
      id: 'momo_mtn',
      label: 'MTN MoMo',
      shortLabel: 'MTN MoMo',
      category: 'momo',
      description: 'MTN Mobile Money',
      prefixes: ['024', '025', '053', '054', '055', '059'],
      accentBg: '#FDF6DC',
      accentText: '#7D5C00',
    },
    {
      id: 'momo_telecel',
      label: 'Telecel Cash',
      shortLabel: 'Telecel Cash',
      category: 'momo',
      description: 'Telecel Mobile Money',
      prefixes: ['020', '050'],
      accentBg: '#FBECEB',
      accentText: '#8C1D18',
    },
    {
      id: 'momo_airteltigo',
      label: 'AT Money',
      shortLabel: 'AT Money',
      category: 'momo',
      description: 'AirtelTigo Money',
      prefixes: ['026', '027', '056', '057'],
      accentBg: '#ECF2FA',
      accentText: '#1F4B82',
    },
    {
      id: 'cash_on_delivery',
      label: 'Cash at Pickup',
      shortLabel: 'Cash at Pickup',
      category: 'cash',
      description: 'Pay in cash when you collect',
      accentBg: '#EAF5EF',
      accentText: '#1F3A34',
    },
  ] satisfies PaymentMethodConfig[],
} as const;

export function getShippingZone(zoneId: string): ShippingZoneConfig {
  return (
    SHOP_CONFIG.shippingZones.find((z) => z.id === zoneId) ?? SHOP_CONFIG.shippingZones[0]!
  );
}

export function calculateShippingPesewas(zoneId: string, subtotalPesewas: number): number {
  const zone = getShippingZone(zoneId);
  if (zone.freeOverPesewas !== null && subtotalPesewas >= zone.freeOverPesewas) {
    return 0;
  }
  return zone.feePesewas;
}

export function getPaymentMethod(methodId: PaymentMethodId): PaymentMethodConfig {
  return (
    SHOP_CONFIG.paymentMethods.find((m) => m.id === methodId) ?? SHOP_CONFIG.paymentMethods[0]!
  );
}

export function getDeliveryPlatform(platform: DeliveryPlatformId) {
  return (
    SHOP_CONFIG.deliveryPlatforms.find((p) => p.id === platform) ?? SHOP_CONFIG.deliveryPlatforms[0]!
  );
}

export function getPickupCopyText(orderNumber?: string): string {
  return `${SHOP_CONFIG.contact.pickupCoords.nickname} — ${SHOP_CONFIG.contact.location} (${SHOP_CONFIG.contact.phone})${orderNumber ? ` · Order ${orderNumber}` : ''}`;
}

export function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

/**
 * Native mobile app URI scheme to launch the installed delivery app directly.
 * - Uber supports pre-pinning the pickup coordinates via uber://?action=setPickup
 * - Bolt & Yango open directly into their native mobile apps where Send / Delivery mode lives
 */
export function buildDeliveryAppDeepLink(
  platform: DeliveryPlatformId,
  destination?: { address?: string; lat?: number; lng?: number },
): string {
  const pickup = SHOP_CONFIG.contact.pickupCoords;

  if (platform === 'uber') {
    const params = new URLSearchParams({
      action: 'setPickup',
      'pickup[latitude]': String(pickup.lat),
      'pickup[longitude]': String(pickup.lng),
      'pickup[nickname]': pickup.nickname,
      'pickup[formatted_address]': pickup.formattedAddress,
    });
    if (destination?.address?.trim()) {
      params.set(
        'dropoff[formatted_address]',
        `${destination.address.trim()}, Greater Accra, Ghana`,
      );
    }
    if (destination?.lat !== undefined && destination?.lng !== undefined) {
      params.set('dropoff[latitude]', String(destination.lat));
      params.set('dropoff[longitude]', String(destination.lng));
    }
    return `uber://?${params.toString()}`;
  }

  if (platform === 'yango') {
    return 'yango://';
  }

  return 'bolt://';
}

/**
 * Official Ghana delivery-focused web page for desktop browsers or users without the app installed.
 */
export function buildDeliveryPlatformUrl(platform: DeliveryPlatformId): string {
  if (platform === 'uber') {
    return 'https://www.uber.com/gh/en/item-delivery/';
  }

  if (platform === 'yango') {
    return 'https://delivery.yango.com/gh-en/';
  }

  return 'https://bolt.eu/en-gh/cities/accra/';
}

/**
 * HTTPS handoff link encoded into the desktop QR code so phone cameras open De Sista's
 * mobile launcher page cleanly and launch the native app in 1 tap.
 */
export function buildDeliveryQrHandoffUrl(
  platform: DeliveryPlatformId,
  orderNumber?: string,
): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'https://desistas.vercel.app';
  const query = orderNumber ? `?order=${encodeURIComponent(orderNumber)}` : '';
  return `${origin}/deliver/${platform}${query}`;
}
