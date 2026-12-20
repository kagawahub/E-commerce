import type { PaymentMethodId } from '@/types/database';

export interface ShippingZoneConfig {
  id: string;
  name: string;
  regionLabel: string;
  eta: string;
  feePesewas: number;
  freeOverPesewas: number | null;
  allowsAlcohol: boolean;
  allowsCod: boolean;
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
  },
  compliance: {
    minimumAlcoholAge: 18,
    alcoholNotice:
      'German wine is sold strictly to customers aged 18 and above. Valid photo ID may be requested upon delivery or pickup.',
    placeholderNotice:
      'Sample placeholder catalog & indicative GHS prices. Configure Supabase keys and update inventory before launch.',
  },
  freeDeliveryHeroThresholdPesewas: 60000, // ₵600.00 in Greater Accra
  shippingZones: [
    {
      id: 'greater-accra',
      name: 'Greater Accra Express',
      regionLabel: 'Greater Accra (Accra, East Legon, Airport, Osu, Tema, Spintex)',
      eta: 'Same-day or next business day',
      feePesewas: 3500, // ₵35.00
      freeOverPesewas: 60000, // Free over ₵600.00
      allowsAlcohol: true,
      allowsCod: true,
      description: 'Temperature-minded courier delivery across Greater Accra.',
    },
    {
      id: 'ashanti-kumasi',
      name: 'Kumasi & Ashanti',
      regionLabel: 'Ashanti Region',
      eta: '1–2 business days',
      feePesewas: 6500, // ₵65.00
      freeOverPesewas: 90000, // Free over ₵900.00
      allowsAlcohol: true,
      allowsCod: false,
      description: 'Insulated parcel dispatch to Kumasi and surrounding towns.',
    },
    {
      id: 'central-western',
      name: 'Takoradi & Cape Coast',
      regionLabel: 'Central & Western Regions',
      eta: '1–2 business days',
      feePesewas: 6500, // ₵65.00
      freeOverPesewas: null,
      allowsAlcohol: true,
      allowsCod: false,
      description: 'Reliable coastal courier delivery with protective bottle packaging.',
    },
    {
      id: 'nationwide-other',
      name: 'Nationwide Regional Delivery',
      regionLabel: 'Eastern, Volta, Northern, Bono & Other Regions',
      eta: '2–3 business days',
      feePesewas: 8500, // ₵85.00
      freeOverPesewas: null,
      allowsAlcohol: false,
      allowsCod: false,
      description: 'Standard parcel courier. Pantry, laundry, and body care only (wine restricted).',
    },
    {
      id: 'accra-pickup',
      name: 'Spintex Showroom Pickup',
      regionLabel: "De Sista's Pickup Point · Agblezaa, Spintex, Accra",
      eta: 'Ready within 2 hours (Mon – Sat, 8 AM – 9 PM)',
      feePesewas: 0,
      freeOverPesewas: 0,
      allowsAlcohol: true,
      allowsCod: true,
      description: 'Collect in person at Agblezaa, Spintex at no cost. Cash or Mobile Money accepted on pickup.',
    },
  ] satisfies ShippingZoneConfig[],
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
        'Pay in Ghana Cedis (₵) cash directly to our rider or at our Accra pickup point.',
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
