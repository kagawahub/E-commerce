import { formatMoney } from '@/lib/utils';
import type { AdminAuditLog } from '@/types/database';

export interface AuditDetailItem {
  label: string;
  from?: string;
  to?: string;
  value?: string;
}

const FIELD_LABELS: Record<string, string> = {
  // Product columns
  name: 'Product Name',
  slug: 'URL Slug',
  brand: 'Brand',
  short_description: 'Short Description',
  description: 'Description',
  category_id: 'Department',
  price_pesewas: 'Price',
  discount_price_pesewas: 'Discount Price',
  unit_label: 'Pack Size',
  unit_price_pesewas: 'Unit Price',
  unit_price_basis: 'Unit Price Basis',
  stock: 'Stock',
  images: 'Photos',
  tags: 'Tags',
  is_active: 'Storefront Visibility',
  is_featured: 'Featured on Home',

  // Nested product attributes
  kind: 'Department Type',
  origin: 'Origin',
  ingredients: 'Ingredients',
  allergens: 'Allergens',
  dietary: 'Dietary Labels',
  energy: 'Energy (per 100g)',
  fat: 'Fat (per 100g)',
  carbs: 'Carbs (per 100g)',
  fibre: 'Fibre (per 100g)',
  protein: 'Protein (per 100g)',
  salt: 'Salt (per 100g)',
  vintage: 'Vintage',
  grape: 'Grape Variety',
  region: 'Wine Region',
  abv: 'Alcohol (ABV)',
  volumeMl: 'Bottle Volume',
  sweetness: 'Sweetness',
  tastingNotes: 'Tasting Notes',
  pairings: 'Food Pairings',
  washes: 'Washes per Pack',
  scent: 'Scent',
  ecoFriendly: 'Eco-Friendly',
  sensitiveSkin: 'Sensitive Skin',
  usageNotes: 'Usage Notes',
  keyIngredients: 'Key Ingredients',
  skinType: 'Skin Type',
  dermatologicallyTested: 'Dermatologically Tested',
  vegan: 'Vegan',
  powerSpec: 'Power Spec',
  warranty: 'Warranty',
  keyFeatures: 'Key Features',
  whatsInBox: "What's in the Box",

  // Site settings columns
  store_name: 'Store Name',
  announcement_text: 'Announcement Bar',
  hero_title: 'Hero Headline',
  hero_subtitle: 'Hero Subtitle',
  contact_phone: 'Contact Phone',
  whatsapp_digits: 'WhatsApp Number',
  contact_email: 'Contact Email',
  pickup_address: 'Pickup Address',
  opening_hours: 'Opening Hours',
  maintenance_mode: 'Maintenance Mode',
  maintenance_message: 'Maintenance Message',
  delivery_enabled: 'Greater Accra Delivery',
  pickup_enabled: 'Spintex Pickup',
  momo_mtn_enabled: 'MTN MoMo',
  momo_telecel_enabled: 'Telecel Cash',
  momo_airteltigo_enabled: 'AT Money',
  whatsapp_button_enabled: 'WhatsApp Button',
  language_switcher_enabled: 'Language Switcher',

  // Flash Sales
  is_visible: 'Landing Page Visibility',
  title: 'Section Title',
  starts_at: 'Sale Start',
  ends_at: 'Sale End',
  sale_price_pesewas: 'Flash Sale Price',
};

const YES_NO_KEYS = new Set([
  'is_featured',
  'ecoFriendly',
  'sensitiveSkin',
  'dermatologicallyTested',
  'vegan',
]);

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Cash',
  cash_on_delivery: 'Cash at Pickup',
  momo_mtn: 'MTN MoMo',
  momo_telecel: 'Telecel Cash',
  momo_airteltigo: 'AT Money',
  card: 'Card',
  none: 'None',
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  packed: 'Packed',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  paid: 'Paid',
  awaiting_momo: 'Awaiting MoMo',
  failed: 'Failed',
  refunded: 'Refunded',
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDiffPair(value: unknown): value is { from: unknown; to: unknown } {
  return isPlainObject(value) && 'from' in value && 'to' in value && Object.keys(value).length === 2;
}

export function humanizeFieldKey(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function truncate(text: string, maxLen = 140): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatImageLabel(url: unknown): string {
  if (typeof url !== 'string' || !url.trim()) return 'photo';
  const clean = url.split('?')[0] ?? url;
  const segment = clean.split('/').filter(Boolean).pop();
  return segment ? truncate(segment, 36) : 'photo';
}

export function formatFieldValue(
  key: string,
  value: unknown,
  categoryNames?: Record<string, string>,
): string {
  if (value === null || value === undefined || value === '') return 'None';

  if (key.endsWith('_pesewas') && typeof value === 'number' && Number.isFinite(value)) {
    return formatMoney(value);
  }

  if (key === 'stock' && typeof value === 'number' && Number.isFinite(value)) {
    return `${value} ${value === 1 ? 'unit' : 'units'}`;
  }

  if (key === 'volumeMl' && typeof value === 'number' && Number.isFinite(value)) {
    return `${value} ml`;
  }

  if (key === 'category_id' && typeof value === 'string') {
    return categoryNames?.[value] ?? value;
  }

  if (key === 'is_active' && typeof value === 'boolean') {
    return value ? 'Visible on storefront' : 'Hidden from storefront';
  }

  if (typeof value === 'boolean') {
    if (YES_NO_KEYS.has(key)) return value ? 'Yes' : 'No';
    return value ? 'Enabled' : 'Disabled';
  }

  if (key === 'images' && Array.isArray(value)) {
    const count = value.length;
    if (count === 0) return 'No photos';
    return `${count} ${count === 1 ? 'photo' : 'photos'}`;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return 'None';
    return truncate(value.map((item) => String(item)).join(', '));
  }

  if (key === 'payment_method' && typeof value === 'string') {
    return PAYMENT_LABELS[value] ?? value.replaceAll('_', ' ');
  }

  if ((key === 'order_status' || key === 'payment_status') && typeof value === 'string') {
    return STATUS_LABELS[value] ?? value.replaceAll('_', ' ');
  }

  if (typeof value === 'string') {
    return truncate(value.trim());
  }

  if (typeof value === 'number') {
    return String(value);
  }

  if (isPlainObject(value)) {
    const entries = Object.entries(value)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([k, v]) => `${humanizeFieldKey(k)}: ${formatFieldValue(k, v, categoryNames)}`);
    return entries.length > 0 ? truncate(entries.join(' · '), 160) : 'None';
  }

  return String(value);
}

function diffNestedObjects(
  fromObj: Record<string, unknown>,
  toObj: Record<string, unknown>,
  categoryNames?: Record<string, string>,
  depth = 0,
): AuditDetailItem[] {
  const keys = Array.from(new Set([...Object.keys(fromObj), ...Object.keys(toObj)])).sort();
  const items: AuditDetailItem[] = [];

  for (const key of keys) {
    const a = fromObj[key];
    const b = toObj[key];
    if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) continue;

    if (depth < 2 && (isPlainObject(a) || isPlainObject(b))) {
      const nested = diffNestedObjects(
        isPlainObject(a) ? a : {},
        isPlainObject(b) ? b : {},
        categoryNames,
        depth + 1,
      );
      items.push(...nested);
      continue;
    }

    items.push({
      label: humanizeFieldKey(key),
      from: formatFieldValue(key, a, categoryNames),
      to: formatFieldValue(key, b, categoryNames),
    });
  }

  return items;
}

function diffImagesField(fromVal: unknown, toVal: unknown): AuditDetailItem {
  const fromArr = Array.isArray(fromVal) ? fromVal : [];
  const toArr = Array.isArray(toVal) ? toVal : [];

  if (fromArr.length !== toArr.length) {
    return {
      label: 'Photos',
      from: `${fromArr.length} ${fromArr.length === 1 ? 'photo' : 'photos'}`,
      to: `${toArr.length} ${toArr.length === 1 ? 'photo' : 'photos'}`,
    };
  }

  if (fromArr.length === 1 && toArr.length === 1 && fromArr[0] !== toArr[0]) {
    return {
      label: 'Primary Photo',
      from: formatImageLabel(fromArr[0]),
      to: formatImageLabel(toArr[0]),
    };
  }

  return {
    label: 'Photos',
    value: `Updated photo list (${toArr.length} ${toArr.length === 1 ? 'photo' : 'photos'})`,
  };
}

/**
 * Extracts structured, human-readable detail rows from an `admin_audit_logs` record's metadata.
 * Works immediately on both historical and newly written database log entries.
 */
export function extractAuditDetails(
  log: Pick<AdminAuditLog, 'action' | 'metadata'>,
  categoryNames?: Record<string, string>,
): AuditDetailItem[] {
  const meta = log.metadata;
  if (!isPlainObject(meta) || Object.keys(meta).length === 0) {
    return [];
  }

  if (
    log.action === 'product_updated' ||
    log.action === 'product_visibility_toggled' ||
    log.action === 'product_photo_updated' ||
    log.action === 'settings_updated' ||
    ((log.action === 'stock_added' || log.action === 'stock_subtracted') && isDiffPair(meta.stock))
  ) {
    const items: AuditDetailItem[] = [];
    for (const key of Object.keys(meta).sort()) {
      const entry = meta[key];
      if (!isDiffPair(entry)) continue;

      if (key === 'attributes' && (isPlainObject(entry.from) || isPlainObject(entry.to))) {
        const nested = diffNestedObjects(
          isPlainObject(entry.from) ? entry.from : {},
          isPlainObject(entry.to) ? entry.to : {},
          categoryNames,
        );
        if (nested.length > 0) {
          items.push(...nested);
        }
        continue;
      }

      if (key === 'images') {
        items.push(diffImagesField(entry.from, entry.to));
        continue;
      }

      items.push({
        label: humanizeFieldKey(key),
        from: formatFieldValue(key, entry.from, categoryNames),
        to: formatFieldValue(key, entry.to, categoryNames),
      });
    }
    return items;
  }

  if (log.action === 'product_created' || log.action === 'product_deleted') {
    const items: AuditDetailItem[] = [];
    if (typeof meta.price_pesewas === 'number') {
      items.push({ label: 'Price', value: formatMoney(meta.price_pesewas) });
    }
    if (typeof meta.stock === 'number') {
      items.push({ label: 'Stock', value: formatFieldValue('stock', meta.stock) });
    }
    return items;
  }

  if (
    log.action === 'walk_in_sale_logged' ||
    log.action === 'stock_added' ||
    log.action === 'stock_subtracted' ||
    log.action === 'inventory_movement_undone'
  ) {
    const items: AuditDetailItem[] = [];
    if (typeof meta.quantity_delta === 'number') {
      const sign = meta.quantity_delta > 0 ? '+' : '';
      items.push({
        label: 'Quantity Change',
        value: `${sign}${meta.quantity_delta} ${Math.abs(meta.quantity_delta) === 1 ? 'unit' : 'units'}`,
      });
    }
    if (typeof meta.unit_price_pesewas === 'number' && meta.unit_price_pesewas > 0) {
      items.push({ label: 'Unit Price', value: formatMoney(meta.unit_price_pesewas) });
    }
    if (typeof meta.total_pesewas === 'number' && meta.total_pesewas > 0) {
      items.push({ label: 'Total', value: formatMoney(meta.total_pesewas) });
    }
    if (typeof meta.payment_method === 'string' && meta.payment_method !== 'none') {
      items.push({
        label: 'Payment Method',
        value: formatFieldValue('payment_method', meta.payment_method),
      });
    }
    if (typeof meta.buyer_name === 'string' && meta.buyer_name.trim()) {
      items.push({ label: 'Buyer', value: meta.buyer_name.trim() });
    }
    if (typeof meta.notes === 'string' && meta.notes.trim()) {
      items.push({ label: 'Note', value: truncate(meta.notes.trim()) });
    }
    return items;
  }

  if (log.action === 'order_status_changed') {
    const items: AuditDetailItem[] = [];
    if (typeof meta.from === 'string' || typeof meta.to === 'string') {
      items.push({
        label: 'Order Status',
        from: formatFieldValue('order_status', meta.from),
        to: formatFieldValue('order_status', meta.to),
      });
    }
    if (typeof meta.payment_status === 'string') {
      items.push({
        label: 'Payment Status',
        value: formatFieldValue('payment_status', meta.payment_status),
      });
    }
    return items;
  }

  if (log.action === 'cash_payment_recorded') {
    const items: AuditDetailItem[] = [];
    if (typeof meta.total_pesewas === 'number') {
      items.push({ label: 'Amount Received', value: formatMoney(meta.total_pesewas) });
    }
    return items;
  }

  return [];
}

/**
 * Produces a clean, human-readable headline summary for an activity log entry.
 * Replaces raw database column lists (e.g. "Updated attributes, unit price pesewas")
 * with friendly field names derived from the structured diffs.
 */
export function formatAuditSummary(
  log: Pick<AdminAuditLog, 'action' | 'summary'>,
  details: AuditDetailItem[],
): string {
  if (
    (log.action === 'product_updated' || log.action === 'settings_updated') &&
    details.length > 0
  ) {
    const verb = log.action === 'settings_updated' ? 'Updated settings' : 'Updated';
    const labels = details.map((d) => d.label);
    return `${verb}: ${labels.join(', ')}`;
  }
  return log.summary;
}
