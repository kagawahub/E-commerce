import { describe, expect, it } from 'vitest';
import { extractAuditDetails, formatAuditSummary } from '@/lib/auditDetails';

describe('extractAuditDetails and formatAuditSummary', () => {
  it('unpacks nested product attributes and formats GHS pesewas diffs cleanly', () => {
    const log = {
      action: 'product_updated' as const,
      summary: 'Updated attributes, unit price pesewas',
      metadata: {
        unit_price_pesewas: { from: 5500, to: 6500 },
        attributes: {
          from: {
            kind: 'food',
            origin: 'Germany',
            ingredients: '100% Pure Sunflower Oil',
            allergens: [],
            nutritionPer100g: {
              energy: '3700 kJ / 900 kcal',
              fat: '100g',
              carbs: '0g',
              fibre: '0g',
              protein: '0g',
              salt: '0g',
            },
          },
          to: {
            kind: 'food',
            origin: 'Bavaria, Germany',
            ingredients: '100% Pure Sunflower Oil',
            allergens: [],
            nutritionPer100g: {
              energy: '3400 kJ / 828 kcal',
              fat: '100g',
              carbs: '0g',
              fibre: '0g',
              protein: '0g',
              salt: '0g',
            },
          },
        },
      },
    };

    const details = extractAuditDetails(log);
    expect(details).toEqual([
      {
        label: 'Energy (per 100g)',
        from: '3700 kJ / 900 kcal',
        to: '3400 kJ / 828 kcal',
      },
      {
        label: 'Origin',
        from: 'Germany',
        to: 'Bavaria, Germany',
      },
      {
        label: 'Unit Price',
        from: 'GH₵55.00',
        to: 'GH₵65.00',
      },
    ]);

    expect(formatAuditSummary(log, details)).toBe('Updated: Energy (per 100g), Origin, Unit Price');
  });

  it('resolves department names, visibility booleans, and photo changes', () => {
    const details = extractAuditDetails(
      {
        action: 'product_updated',
        metadata: {
          category_id: { from: 'cat-food', to: 'cat-gadgets' },
          is_active: { from: true, to: false },
          images: { from: ['https://cdn.example/old.jpg'], to: ['https://cdn.example/new.jpg'] },
        },
      },
      { 'cat-food': 'Food & Groceries', 'cat-gadgets': 'Gadgets' },
    );

    expect(details).toEqual([
      { label: 'Department', from: 'Food & Groceries', to: 'Gadgets' },
      { label: 'Primary Photo', from: 'old.jpg', to: 'new.jpg' },
      {
        label: 'Storefront Visibility',
        from: 'Visible on storefront',
        to: 'Hidden from storefront',
      },
    ]);
  });

  it('formats site settings diffs with friendly labels', () => {
    const log = {
      action: 'settings_updated' as const,
      summary: 'Changed announcement text, maintenance mode',
      metadata: {
        announcement_text: { from: 'Old banner', to: 'New Spintex banner' },
        maintenance_mode: { from: false, to: true },
      },
    };

    const details = extractAuditDetails(log);
    expect(details).toEqual([
      { label: 'Announcement Bar', from: 'Old banner', to: 'New Spintex banner' },
      { label: 'Maintenance Mode', from: 'Disabled', to: 'Enabled' },
    ]);
    expect(formatAuditSummary(log, details)).toBe(
      'Updated settings: Announcement Bar, Maintenance Mode',
    );
  });

  it('extracts walk-in sale and order status metadata', () => {
    const saleDetails = extractAuditDetails({
      action: 'walk_in_sale_logged',
      metadata: {
        quantity_delta: -2,
        unit_price_pesewas: 18500,
        total_pesewas: 37000,
        payment_method: 'momo_mtn',
        buyer_name: 'Kofi Mensah',
        notes: 'Spintex counter',
      },
    });

    expect(saleDetails).toEqual([
      { label: 'Quantity Change', value: '-2 units' },
      { label: 'Unit Price', value: 'GH₵185.00' },
      { label: 'Total', value: 'GH₵370.00' },
      { label: 'Payment Method', value: 'MTN MoMo' },
      { label: 'Buyer', value: 'Kofi Mensah' },
      { label: 'Note', value: 'Spintex counter' },
    ]);

    const orderDetails = extractAuditDetails({
      action: 'order_status_changed',
      metadata: {
        from: 'confirmed',
        to: 'out_for_delivery',
        payment_status: 'paid',
      },
    });

    expect(orderDetails).toEqual([
      { label: 'Order Status', from: 'Confirmed', to: 'Out for Delivery' },
      { label: 'Payment Status', value: 'Paid' },
    ]);
  });
});
