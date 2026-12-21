import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { buildDeliveryPlatformUrl, calculateShippingPesewas } from '@/config/shop';
import { DEMO_PRODUCTS } from '@/data/demoCatalog';
import { translateBadge } from '@/i18n/translations';
import {
  createProductAdmin,
  deleteProductAdmin,
  fetchProducts,
  updateFullProductAdmin,
} from '@/lib/dataService';
import { formatMoney, formatUnitPrice, slugify } from '@/lib/utils';
import { checkoutFormSchema, createProductSchema } from '@/lib/validators';
import { HomePage } from '@/pages/Home';
import { selectCartCount, selectCartHasWine, selectCartSubtotal, useCartStore } from '@/store/cartStore';
import { useLanguageStore } from '@/store/languageStore';

describe('De Sista’s currency & Ghana shipping config', () => {
  it('formats integer pesewas into GHS (₵) cleanly', () => {
    expect(formatMoney(19500)).toBe('₵195.00');
    expect(formatMoney(7800)).toBe('₵78.00');
    expect(formatUnitPrice(39000, 'per kg')).toBe('₵390.00 per kg');
  });

  it('builds Greater Accra Uber, Bolt, and Yango links with Agblezaa Spintex pickup', () => {
    expect(calculateShippingPesewas('greater-accra-delivery', 55000)).toBe(0);
    expect(calculateShippingPesewas('accra-pickup', 10000)).toBe(0);

    const uberUrl = buildDeliveryPlatformUrl('uber', { address: 'East Legon, Accra' });
    expect(uberUrl).toContain('https://m.uber.com/ul/');
    expect(uberUrl).toContain('Agblezaa');
    expect(uberUrl).toContain('East+Legon');

    const yangoUrl = buildDeliveryPlatformUrl('yango', {
      address: 'Osu, Accra',
      lat: 5.556,
      lng: -0.175,
    });
    expect(yangoUrl).toContain('https://yango.go.link/route');
    expect(yangoUrl).toContain('start-lat=5.6295');
    expect(yangoUrl).toContain('end-lat=5.556');

    const boltUrl = buildDeliveryPlatformUrl('bolt', { address: 'Tema' });
    expect(boltUrl).toContain('https://m.bolt.eu/');
  });
});

describe('Ghana Checkout Zod Validator (Greater Accra Delivery, Pickup & MoMo)', () => {
  const validBase = {
    guestName: 'Ama Mensah',
    guestEmail: 'ama@example.com',
    guestPhone: '0244123456',
    shippingZoneId: 'greater-accra-delivery' as const,
    streetLine: '14 Boundary Road, East Legon',
    landmark: 'Near A&C Mall',
    city: 'Accra',
    region: 'Greater Accra',
    ghanaPostGps: 'GD-042-8190',
    deliveryPlatform: 'uber' as const,
    pickupConfirmed: false,
    paymentMethod: 'momo_mtn' as const,
    momoNumber: '0244123456',
    ageVerified18Plus: true,
    notes: '',
    containsAlcohol: true,
  };

  it('accepts Greater Accra delivery with Uber, Bolt, or Yango', () => {
    const res = checkoutFormSchema.safeParse(validBase);
    expect(res.success).toBe(true);
  });

  it('requires clicking Confirm Pickup for Spintex pickup orders', () => {
    const unconfirmed = checkoutFormSchema.safeParse({
      ...validBase,
      shippingZoneId: 'accra-pickup',
      pickupConfirmed: false,
    });
    expect(unconfirmed.success).toBe(false);

    const confirmed = checkoutFormSchema.safeParse({
      ...validBase,
      shippingZoneId: 'accra-pickup',
      pickupConfirmed: true,
    });
    expect(confirmed.success).toBe(true);
  });

  it('requires a valid Ghana MoMo phone number for Mobile Money payments', () => {
    const res = checkoutFormSchema.safeParse({
      ...validBase,
      momoNumber: '12345',
    });
    expect(res.success).toBe(false);
  });
});

describe('Cart store', () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
  });

  it('adds items, tracks subtotal in pesewas, and detects wine in basket', () => {
    const foodItem = DEMO_PRODUCTS.find((p) => p.category_slug === 'food')!;
    const wineItem = DEMO_PRODUCTS.find((p) => p.category_slug === 'wine')!;

    useCartStore.getState().addItem(foodItem, 2);
    expect(selectCartCount(useCartStore.getState().items)).toBe(2);
    expect(selectCartHasWine(useCartStore.getState().items)).toBe(false);

    useCartStore.getState().addItem(wineItem, 1);
    const items = useCartStore.getState().items;
    expect(selectCartCount(items)).toBe(3);
    expect(selectCartHasWine(items)).toBe(true);
    expect(selectCartSubtotal(items)).toBe(foodItem.price_pesewas * 2 + wineItem.price_pesewas);
  });
});

describe('HomePage render', () => {
  it('renders the hero headline and curated German departments', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <HomePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.getByRole('heading', {
        name: /Everyday German craftsmanship, thoughtfully curated for home/i,
      }),
    ).toBeInTheDocument();

    expect(await screen.findByRole('heading', { name: 'Food & Pantry' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'German Wine' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Laundry & Home' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Body Essentials' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Gadgets & Appliances' })).toBeInTheDocument();
  });
});

describe('Admin product creation validator & slugify', () => {
  it('generates clean ASCII URL slugs', () => {
    expect(slugify('Dr. Loosen Spätburgunder 2023')).toBe('dr-loosen-spatburgunder-2023');
  });

  it('allows quick product creation with only name, price, and department', () => {
    const missingPrice = createProductSchema.safeParse({
      name: 'Boss Iron',
      categorySlug: 'laundry',
      priceGhs: '',
    });
    expect(missingPrice.success).toBe(false);

    const quickAdd = createProductSchema.safeParse({
      name: 'Boss Iron',
      categorySlug: 'laundry',
      priceGhs: 145,
    });
    expect(quickAdd.success).toBe(true);
    if (quickAdd.success) {
      expect(quickAdd.data.stock).toBe(10);
      expect(quickAdd.data.brand).toBe('');
    }
  });
  it('creates, edits, and deletes a product cleanly via admin service', async () => {
    const parsed = createProductSchema.parse({
      name: 'Boss Iron',
      categorySlug: 'laundry',
      priceGhs: 145,
    });
    const created = await createProductAdmin(parsed, []);
    expect(created.name).toBe('Boss Iron');
    expect(created.price_pesewas).toBe(14500);

    const updated = await updateFullProductAdmin(
      created.id,
      createProductSchema.parse({
        name: 'Boss Steam Iron',
        brand: 'Bosch',
        categorySlug: 'laundry',
        priceGhs: 220,
        stock: 8,
      }),
      created.images,
    );
    expect(updated.name).toBe('Boss Steam Iron');
    expect(updated.price_pesewas).toBe(22000);
    expect(updated.stock).toBe(8);

    await deleteProductAdmin(created.id);
    const remaining = await fetchProducts({ includeInactive: true });
    expect(remaining.some((p) => p.id === created.id)).toBe(false);
  });
});

describe('Language switcher (English default + German)', () => {
  it('defaults to English and translates badges cleanly between EN and DE', () => {
    expect(useLanguageStore.getState().locale).toBe('en');
    expect(translateBadge('Neu', 'en')).toBe('New');
    expect(translateBadge('New', 'de')).toBe('Neu');

    useLanguageStore.getState().setLocale('de');
    expect(useLanguageStore.getState().locale).toBe('de');
    useLanguageStore.getState().setLocale('en');
    expect(useLanguageStore.getState().locale).toBe('en');
  });
});
