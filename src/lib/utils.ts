import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { SHOP_CONFIG } from '@/config/shop';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Strips ASCII control characters and HTML angle brackets from plain-text form inputs
 * so untrusted user input cannot inject markup or invisible control bytes.
 */
export function sanitizePlainText(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/[<>]/g, '').trim();
}

const ghsFormatter = new Intl.NumberFormat(SHOP_CONFIG.currency.locale, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats an integer amount in pesewas into Ghana Cedis display string, e.g. "₵185.00".
 */
export function formatMoney(pesewas: number): string {
  const major = pesewas / SHOP_CONFIG.currency.minorUnitFactor;
  return `${SHOP_CONFIG.currency.symbol}${ghsFormatter.format(major)}`;
}

export function formatUnitPrice(
  unitPricePesewas: number | null,
  unitPriceBasis: string | null,
): string | null {
  if (unitPricePesewas === null || !unitPriceBasis) return null;
  return `${formatMoney(unitPricePesewas)} ${unitPriceBasis}`;
}

export function maskPhoneNumber(phone: string): string {
  const clean = phone.replace(/\s+/g, '');
  if (clean.length < 6) return clean;
  return `${clean.slice(0, 4)}****${clean.slice(-2)}`;
}

export function sanitizeText(value: string): string {
  return value.replace(/[<>]/g, '').trim();
}

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-GH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-GH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function buildWhatsAppUrl(message: string, customDigits?: string): string {
  const digits = (customDigits || SHOP_CONFIG.contact.whatsappDigits).replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
