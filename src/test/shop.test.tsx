import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  buildDeliveryAppDeepLink,
  buildDeliveryPlatformUrl,
  buildDeliveryQrHandoffUrl,
  calculateShippingPesewas,
} from '@/config/shop';
import { DEMO_PRODUCTS } from '@/data/demoCatalog';
import { translateBadge } from '@/i18n/translations';
import * as dataService from '@/lib/dataService';
import {
  createAdminAccount,
  createProductAdmin,
  deleteProductAdmin,
  fetchAdminAuditLogs,
  fetchInventoryMovements,
  fetchProducts,
  fetchSiteSettings,
  logAdminAudit,
  recordInventoryMovement,
  removeAdminAccount,
  revertInventoryMovement,
  updateAdminRole,
  updateFullProductAdmin,
  updateSiteSettingsAdmin,
} from '@/lib/dataService';
import { formatMoney, formatUnitPrice, slugify } from '@/lib/utils';
import { checkoutFormSchema, createProductSchema } from '@/lib/validators';
import { AccountPage } from '@/pages/account/Account';
import { CheckoutPage } from '@/pages/Checkout';
import { DeliverLaunchPage } from '@/pages/DeliverLaunch';
import { HomePage } from '@/pages/Home';
import { useAuthStore } from '@/store/authStore';
import { selectCartCount, selectCartHasWine, selectCartSubtotal, useCartStore } from '@/store/cartStore';
import { useLanguageStore } from '@/store/languageStore';

describe('De Sista’s currency & Ghana shipping config', () => {
  it('formats integer pesewas into GHS (₵) cleanly', () => {
    expect(formatMoney(19500)).toBe('₵195.00');
    expect(formatMoney(7800)).toBe('₵78.00');
    expect(formatUnitPrice(39000, 'per kg')).toBe('₵390.00 per kg');
  });

  it('builds native mobile app deep links, official Ghana delivery URLs, and QR handoff links', () => {
    expect(calculateShippingPesewas('greater-accra-delivery', 55000)).toBe(0);
    expect(calculateShippingPesewas('accra-pickup', 10000)).toBe(0);

    const uberApp = buildDeliveryAppDeepLink('uber');
    expect(uberApp).toContain('uber://?');
    expect(uberApp).toContain('Agblezaa');
    expect(buildDeliveryAppDeepLink('bolt')).toBe('bolt://');
    expect(buildDeliveryAppDeepLink('yango')).toBe('yango://');

    expect(buildDeliveryPlatformUrl('uber')).toBe('https://www.uber.com/gh/en/item-delivery/');
    expect(buildDeliveryPlatformUrl('yango')).toBe('https://delivery.yango.com/gh-en/');
    expect(buildDeliveryPlatformUrl('bolt')).toBe('https://bolt.eu/en-gh/cities/accra/');

    expect(buildDeliveryQrHandoffUrl('yango', 'DS-2026-TEST99')).toContain(
      '/deliver/yango?order=DS-2026-TEST99',
    );
  });
});

describe('Ghana Checkout Zod Validator (Greater Accra Delivery, Pickup & MoMo)', () => {
  const validBase = {
    guestName: 'Ama Mensah',
    guestEmail: 'ama@example.com',
    guestPhone: '0244123456',
    shippingZoneId: 'greater-accra-delivery' as const,
    paymentMethod: 'momo_mtn' as const,
    momoNumber: '0244123456',
  };

  it('accepts Greater Accra checkout without requiring destination address inputs', () => {
    const res = checkoutFormSchema.safeParse(validBase);
    expect(res.success).toBe(true);
  });

  it('allows placing a Spintex pickup order so buyer confirms pickup later at handover', () => {
    const pickupOrder = checkoutFormSchema.safeParse({
      ...validBase,
      shippingZoneId: 'accra-pickup',
      pickupConfirmed: false,
    });
    expect(pickupOrder.success).toBe(true);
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

    expect(await screen.findByRole('heading', { name: 'Food & Groceries' })).toBeInTheDocument();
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

describe('Paystack checkout callback verification', () => {
  it('clears the verifying spinner and reveals confirmation + delivery modal even under StrictMode', async () => {
    const spy = vi.spyOn(dataService, 'verifyPaystackPayment').mockResolvedValueOnce({
      id: 'ord-test-1',
      order_number: 'DS-2026-TEST99',
      customer_id: null,
      guest_email: 'buyer@example.com',
      guest_name: 'Ama Mensah',
      guest_phone: '0551234987',
      shipping_zone_id: 'greater-accra-delivery',
      shipping_address: {
        streetLine: 'Greater Accra Delivery',
        landmark: '',
        city: 'Accra',
        region: 'Greater Accra',
        ghanaPostGps: '',
      },
      payment_method: 'momo_mtn',
      payment_status: 'paid',
      order_status: 'confirmed',
      contains_alcohol: false,
      age_verified_18_plus: true,
      pickup_confirmed: false,
      pickup_confirmed_at: null,
      pickup_code: null,
      subtotal_pesewas: 19500,
      shipping_pesewas: 0,
      total_pesewas: 19500,
      currency: 'GHS',
      notes: '',
      momo_phone_masked: '0551****87',
      items: [
        {
          id: 'oi-1',
          product_id: 'prod-1',
          product_name: 'Classic Filter Coffee',
          product_slug: 'classic-filter-coffee',
          unit_label: '500g',
          quantity: 1,
          unit_price_pesewas: 19500,
          line_total_pesewas: 19500,
        },
      ],
      created_at: new Date().toISOString(),
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/checkout?reference=PAY-DS-2026-TEST99']}>
            <Routes>
              <Route path="/checkout" element={<CheckoutPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </StrictMode>,
    );

    await waitFor(() => {
      expect(screen.getByText(/DS-2026-TEST99/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Verifying your Paystack payment/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Payment Verified/i)).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('renders the /deliver/:platform mobile handoff page with native app link and mode instructions', () => {
    render(
      <MemoryRouter initialEntries={['/deliver/yango?order=DS-2026-TEST99']}>
        <Routes>
          <Route path="/deliver/:platform" element={<DeliverLaunchPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /Launch Yango Delivery/i })).toBeInTheDocument();
    expect(screen.getByText(/Order DS-2026-TEST99/i)).toBeInTheDocument();
    const appLink = screen.getByRole('link', { name: /Open Yango App Now/i });
    expect(appLink).toHaveAttribute('href', 'yango://');
  });
});

describe('Admin redirect, admin accounts, and site settings controls', () => {
  it('redirects signed-in admin users straight from /login to /admin', async () => {
    useAuthStore.setState({
      user: {
        id: 'admin-1',
        email: 'owner@desistas.example',
        fullName: 'Owner',
        phone: '0557372750',
        isAdmin: true,
        adminRole: 'admin',
      },
      initialized: true,
      loading: false,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<AccountPage defaultMode="login" />} />
            <Route path="/admin" element={<h1>Owner Admin Portal</h1>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Owner Admin Portal/i })).toBeInTheDocument();
    });

    useAuthStore.setState({ user: null });
  });

  it('creates, updates role, and revokes admin accounts and saves live site settings', async () => {
    const created = await createAdminAccount({
      fullName: 'Akua Manager',
      email: 'akua@desistas.com',
      password: 'Password123!',
      role: 'manager',
    });
    const added = created.admins.find((a) => a.email === 'akua@desistas.com');
    expect(added).toBeDefined();
    expect(added?.role).toBe('manager');

    const promoted = await updateAdminRole(added!.user_id, 'admin');
    expect(promoted.admins.find((a) => a.user_id === added!.user_id)?.role).toBe('admin');

    const removed = await removeAdminAccount(added!.user_id);
    expect(removed.admins.some((a) => a.user_id === added!.user_id)).toBe(false);

    const saved = await updateSiteSettingsAdmin({
      announcement_text: 'Fresh shipment arrived!',
      maintenance_mode: true,
    });
    expect(saved.announcement_text).toBe('Fresh shipment arrived!');
    expect(saved.maintenance_mode).toBe(true);

    const reloaded = await fetchSiteSettings();
    expect(reloaded.announcement_text).toBe('Fresh shipment arrived!');
    await updateSiteSettingsAdmin({ announcement_text: '', maintenance_mode: false });
  });

  it('logs walk-in sales, adjusts stock up/down, and reverts stock cleanly on undo', async () => {
    const products = await fetchProducts({ includeInactive: true });
    const target = products[0]!;
    const initialStock = target.stock;

    // Walk-in sale deducts stock and calculates GHS total
    const sale = await recordInventoryMovement({
      productId: target.id,
      movementType: 'walk_in_sale',
      quantity: 2,
      paymentMethod: 'cash',
      buyerName: 'Walk-in Test',
    });
    expect(sale.nextStock).toBe(initialStock - 2);
    expect(sale.movement.quantity_delta).toBe(-2);
    expect(sale.movement.total_pesewas).toBe(target.price_pesewas * 2);

    // Restock adds stock
    const restock = await recordInventoryMovement({
      productId: target.id,
      movementType: 'restock',
      quantity: 5,
      notes: 'Restock test',
    });
    expect(restock.nextStock).toBe(initialStock + 3);

    const ledger = await fetchInventoryMovements();
    expect(ledger.some((m) => m.id === sale.movement.id)).toBe(true);
    expect(ledger.some((m) => m.id === restock.movement.id)).toBe(true);

    // Undo both movements and confirm exact stock restoration
    await revertInventoryMovement(restock.movement);
    await revertInventoryMovement(sale.movement);
    const restored = (await fetchProducts({ includeInactive: true })).find(
      (p) => p.id === target.id,
    );
    expect(restored?.stock).toBe(initialStock);
  });

  it('records append-only audit trace entries with actor name, role, action, and timestamp', async () => {
    const entry = await logAdminAudit({
      actorId: 'mgr-1',
      actorName: 'Barima Gyamfi Adusei',
      actorEmail: 'b.adusei@gmail.com',
      actorRole: 'manager',
      action: 'stock_subtracted',
      targetType: 'inventory',
      targetId: 'prod-105',
      targetName: 'Pure Sunflower Cooking Oil',
      summary: 'Subtracted -2 units (stock 45 → 43)',
    });
    expect(entry).not.toBeNull();
    expect(entry?.actor_name).toBe('Barima Gyamfi Adusei');
    expect(entry?.actor_role).toBe('manager');

    const logs = await fetchAdminAuditLogs();
    expect(logs.some((l) => l.id === entry?.id && l.summary.includes('45 → 43'))).toBe(true);
  });
});
