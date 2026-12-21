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
    symbol: '₵',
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
      allowsCod: true,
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
      subtitle: 'Uber Package / Ride',
      note: 'Opens Uber with Agblezaa, Spintex as pickup and your address as destination.',
      badgeBg: '#1B1B1F',
      badgeText: '#FFFFFF',
    },
    {
      id: 'bolt' as const,
      name: 'Bolt',
      subtitle: 'Bolt Send / Ride',
      note: 'Opens Bolt and copies our Spintex pickup & your destination for instant paste.',
      badgeBg: '#2EB872',
      badgeText: '#FFFFFF',
    },
    {
      id: 'yango' as const,
      name: 'Yango',
      subtitle: 'Yango Delivery / Ride',
      note: 'Opens Yango route from Agblezaa, Spintex to your Greater Accra destination.',
      badgeBg: '#D92D20',
      badgeText: '#FFFFFF',
    },
  ],
  paymentMethods: [
    {
      id: 'momo_mtn',
      label: 'MTN Mobile Money (MoMo)',
      shortLabel: 'MTN MoMo',
      category: 'momo',
      description: 'Instant approval prompt sent directly to your MTN MoMo handset.',
      prefixes: ['024', '025', '053', '054', '055', '059'],
      accentBg: '#FDF6DC',
      accentText: '#7D5C00',
    },
    {
      id: 'momo_telecel',
      label: 'Telecel Cash',
      shortLabel: 'Telecel Cash',
      category: 'momo',
      description: 'Fast Mobile Money checkout using your Telecel (formerly Vodafone) number.',
      prefixes: ['020', '050'],
      accentBg: '#FBECEB',
      accentText: '#8C1D18',
    },
    {
      id: 'momo_airteltigo',
      label: 'AirtelTigo Money (AT Money)',
      shortLabel: 'AT Money',
      category: 'momo',
      description: 'Pay seamlessly via AirtelTigo Money wallet prompt.',
      prefixes: ['026', '027', '056', '057'],
      accentBg: '#ECF2FA',
      accentText: '#1F4B82',
    },
    {
      id: 'cash_on_delivery',
      label: 'Cash on Delivery / Pickup',
      shortLabel: 'Cash on Delivery',
      category: 'cash',
      description:
        'Pay in Ghana Cedis (₵) cash on delivery or at our Agblezaa, Spintex pickup counter.',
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

export function buildDeliveryPlatformUrl(
  platform: DeliveryPlatformId,
  destination: { address: string; lat?: number; lng?: number },
): string {
  const pickup = SHOP_CONFIG.contact.pickupCoords;
  const destAddress = destination.address.trim()
    ? `${destination.address.trim()}, Greater Accra, Ghana`
    : 'Accra, Ghana';

  if (platform === 'uber') {
    const params = new URLSearchParams({
      action: 'setPickup',
      'pickup[latitude]': String(pickup.lat),
      'pickup[longitude]': String(pickup.lng),
      'pickup[nickname]': pickup.nickname,
      'pickup[formatted_address]': pickup.formattedAddress,
      'dropoff[formatted_address]': destAddress,
    });
    if (destination.lat !== undefined && destination.lng !== undefined) {
      params.set('dropoff[latitude]', String(destination.lat));
      params.set('dropoff[longitude]', String(destination.lng));
    }
    return `https://m.uber.com/ul/?${params.toString()}`;
  }

  if (platform === 'yango') {
    const params = new URLSearchParams({
      'start-lat': String(pickup.lat),
      'start-lon': String(pickup.lng),
      ref: 'desistas',
    });
    if (destination.lat !== undefined && destination.lng !== undefined) {
      params.set('end-lat', String(destination.lat));
      params.set('end-lon', String(destination.lng));
    }
    return `https://yango.go.link/route?${params.toString()}`;
  }

  // Bolt universal web/app link (Bolt manages address fields interactively inside the app/web UI)
  const boltParams = new URLSearchParams({
    pickup: pickup.formattedAddress,
    destination: destAddress,
  });
  return `https://m.bolt.eu/?${boltParams.toString()}`;
}
