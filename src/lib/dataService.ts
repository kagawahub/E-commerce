import { DEMO_CATEGORIES, DEMO_PRODUCTS } from '@/data/demoCatalog';
import { calculateShippingPesewas, SHOP_CONFIG } from '@/config/shop';
import {
  canTakeCash,
  isOrderPaid,
  isReleaseStatus,
  UNPAID_RELEASE_MESSAGE,
} from '@/lib/orderPayment';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { maskPhoneNumber, slugify } from '@/lib/utils';
import type { CheckoutPayload, CreateProductFormValues } from '@/lib/validators';
import type {
  AdminAccount,
  AdminAuditLog,
  AdminRole,
  Category,
  CategorySlug,
  CustomerNotification,
  FlashSaleConfig,
  FlashSaleData,
  FlashSaleItem,
  InventoryMovement,
  InventoryMovementType,
  InventoryPaymentMethod,
  NewsletterSubscriber,
  Order,
  OrderStatus,
  Product,
  ProductAttributes,
  SavedAddress,
  SiteSettings,
} from '@/types/database';

const DEMO_PRODUCTS_KEY = 'de_sistas_demo_products_v1';
const DEMO_ORDERS_KEY = 'de_sistas_demo_orders_v1';
const DEMO_ADDRESSES_KEY = 'de_sistas_demo_addresses_v1';

function readDemoProducts(): Product[] {
  try {
    const raw = localStorage.getItem(DEMO_PRODUCTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Product[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback to seed catalog
  }
  return DEMO_PRODUCTS;
}

function writeDemoProducts(products: Product[]): void {
  try {
    localStorage.setItem(DEMO_PRODUCTS_KEY, JSON.stringify(products));
  } catch {
    // Ignore quota issues in restricted browsing modes
  }
}

function readDemoOrders(): Order[] {
  try {
    const raw = localStorage.getItem(DEMO_ORDERS_KEY);
    if (raw) return JSON.parse(raw) as Order[];
  } catch {
    // Ignore parse error
  }
  return [];
}

function writeDemoOrders(orders: Order[]): void {
  try {
    localStorage.setItem(DEMO_ORDERS_KEY, JSON.stringify(orders));
  } catch {
    // Ignore quota issues
  }
}

export async function fetchCategories(): Promise<Category[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('categories')
      .select('id, slug, name, subtitle, description, accent_token, image_url, parent_id, sort_order')
      .order('sort_order', { ascending: true });

    if (!error && data && data.length > 0) {
      return data as Category[];
    }
  }
  return DEMO_CATEGORIES;
}

export async function fetchProducts(options?: {
  categorySlug?: CategorySlug;
  includeInactive?: boolean;
}): Promise<Product[]> {
  if (isSupabaseConfigured && supabase) {
    let query = supabase
      .from('products')
      .select('*, categories!inner(slug)')
      .order('created_at', { ascending: false });

    if (!options?.includeInactive) {
      query = query.eq('is_active', true);
    }

    if (options?.categorySlug) {
      query = query.eq('categories.slug', options.categorySlug);
    }

    const { data, error } = await query;
    if (!error && data) {
      return data.map((row) => {
        const catRel = row.categories as { slug: CategorySlug } | Array<{ slug: CategorySlug }>;
        const categorySlug = Array.isArray(catRel) ? catRel[0]!.slug : catRel.slug;
        return {
          ...row,
          category_slug: categorySlug,
        } as Product;
      });
    }
  }

  let items = readDemoProducts();
  if (!options?.includeInactive) {
    items = items.filter((p) => p.is_active);
  }
  if (options?.categorySlug) {
    items = items.filter((p) => p.category_slug === options.categorySlug);
  }
  return items;
}

export async function fetchProductBySlug(slug: string): Promise<Product | null> {
  const all = await fetchProducts();
  return all.find((p) => p.slug === slug) ?? null;
}

export interface CreateOrderInput {
  checkout: CheckoutPayload;
  items: Array<{ product: Product; quantity: number }>;
  customerId: string | null;
}

export interface SubmitOrderResult {
  order: Order;
  paystackUrl: string | null;
}

export async function submitOrder(input: CreateOrderInput): Promise<SubmitOrderResult> {
  const { checkout, items, customerId } = input;
  const isCash = checkout.paymentMethod === 'cash_on_delivery';

  if (isSupabaseConfigured && supabase) {
    const callbackUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/checkout` : undefined;

    const { data, error } = await supabase.functions.invoke('create-order', {
      body: {
        guestName: checkout.guestName,
        guestEmail: checkout.guestEmail,
        guestPhone: checkout.guestPhone,
        shippingZoneId: checkout.shippingZoneId,
        address: {
          streetLine: checkout.streetLine,
          landmark: checkout.landmark,
          city: checkout.city,
          region: checkout.region,
          ghanaPostGps: checkout.ghanaPostGps,
        },
        paymentMethod: checkout.paymentMethod,
        momoNumber: isCash ? '' : checkout.momoNumber,
        ageVerified18Plus: checkout.ageVerified18Plus,
        notes: checkout.notes,
        callbackUrl,
        items: items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
      },
    });

    if (error) {
      throw new Error(
        await readFunctionError(
          error,
          error.message?.includes('404') || error.message?.includes('Failed to send')
            ? 'Checkout Edge Function (create-order) is not deployed to Supabase yet. Deploy supabase/functions/create-order or set VITE_DEMO_MODE=true in .env to test locally.'
            : error.message || 'Unable to create order via server',
        ),
      );
    }

    const payload = data as {
      error?: string;
      order: Order;
      paystack?: { authorization_url?: string } | null;
    };
    if (payload.error) {
      throw new Error(payload.error);
    }

    return {
      order: payload.order,
      paystackUrl: payload.paystack?.authorization_url ?? null,
    };
  }

  // Built-in Demo Fallback: mirrors server calculation accurately in pesewas
  const subtotalPesewas = items.reduce(
    (sum, item) => sum + item.product.price_pesewas * item.quantity,
    0,
  );
  const shippingPesewas = calculateShippingPesewas(checkout.shippingZoneId, subtotalPesewas);
  const totalPesewas = subtotalPesewas + shippingPesewas;
  const randomCode = Math.random().toString(36).slice(2, 8).toUpperCase();
  const orderNumber = `DS-${new Date().getFullYear()}-${randomCode}`;

  const order: Order = {
    id: `ord-${Date.now()}`,
    order_number: orderNumber,
    customer_id: customerId,
    guest_email: checkout.guestEmail,
    guest_name: checkout.guestName,
    guest_phone: checkout.guestPhone,
    shipping_zone_id: checkout.shippingZoneId,
    shipping_address: {
      streetLine: checkout.streetLine,
      landmark: checkout.landmark,
      city: checkout.city,
      region: checkout.region,
      ghanaPostGps: checkout.ghanaPostGps,
    },
    payment_method: checkout.paymentMethod,
    payment_status: isCash ? 'cod_due' : 'awaiting_momo',
    order_status: 'pending',
    contains_alcohol: checkout.containsAlcohol,
    age_verified_18_plus: checkout.ageVerified18Plus,
    pickup_confirmed: false,
    pickup_confirmed_at: null,
    pickup_code:
      checkout.shippingZoneId === 'accra-pickup'
        ? String(Math.floor(1000 + Math.random() * 9000))
        : null,
    subtotal_pesewas: subtotalPesewas,
    shipping_pesewas: shippingPesewas,
    total_pesewas: totalPesewas,
    currency: 'GHS',
    notes: checkout.notes,
    momo_phone_masked: !isCash && checkout.momoNumber ? maskPhoneNumber(checkout.momoNumber) : null,
    items: items.map((item, idx) => ({
      id: `oi-${Date.now()}-${idx}`,
      product_id: item.product.id,
      product_name: item.product.name,
      product_slug: item.product.slug,
      unit_label: item.product.unit_label,
      quantity: item.quantity,
      unit_price_pesewas: item.product.price_pesewas,
      line_total_pesewas: item.product.price_pesewas * item.quantity,
    })),
    created_at: new Date().toISOString(),
  };

  // Decrement demo stock & persist order locally
  const existingOrders = readDemoOrders();
  writeDemoOrders([order, ...existingOrders]);

  const currentProducts = readDemoProducts();
  const qtyById = new Map(items.map((i) => [i.product.id, i.quantity]));
  const updatedProducts = currentProducts.map((p) => {
    const deducted = qtyById.get(p.id);
    if (!deducted) return p;
    return { ...p, stock: Math.max(0, p.stock - deducted) };
  });
  writeDemoProducts(updatedProducts);

  return { order, paystackUrl: null };
}

export async function verifyPaystackPayment(reference: string): Promise<Order> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Live Supabase configuration is required to verify Paystack payments.');
  }

  const { data, error } = await supabase.functions.invoke('verify-payment', {
    body: { reference },
  });

  if (error) {
    throw new Error(
      await readFunctionError(error, error.message || 'Could not verify Paystack payment'),
    );
  }

  const payload = data as { error?: string; order?: Order };
  if (payload.error || !payload.order) {
    throw new Error(payload.error ?? 'Payment verification did not succeed');
  }

  return payload.order;
}

/** Edge Function errors carry the useful message in the response body, not in error.message. */
async function readFunctionError(error: unknown, fallback: string): Promise<string> {
  const response = (error as { context?: unknown }).context;
  if (response instanceof Response) {
    try {
      const body = (await response.json()) as { error?: unknown };
      if (typeof body.error === 'string' && body.error) return body.error;
    } catch {
      // Not JSON: use the fallback
    }
  }
  return fallback;
}

export async function confirmOrderPickup(
  orderNumber: string,
  phone?: string,
): Promise<{ order_number: string; pickup_confirmed: boolean; pickup_confirmed_at: string }> {
  const cleanOrderNumber = orderNumber.trim().toUpperCase();

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.functions.invoke('confirm-pickup', {
      body: { orderNumber: cleanOrderNumber, phone: phone ?? '', action: 'confirm' },
    });

    if (error) {
      throw new Error(
        await readFunctionError(
          error,
          'Could not confirm pickup. Please verify your order number and phone.',
        ),
      );
    }

    const payload = data as {
      error?: string;
      order_number: string;
      pickup_confirmed: boolean;
      pickup_confirmed_at: string;
    };
    if (payload.error) {
      throw new Error(payload.error);
    }
    return payload;
  }

  // Demo fallback
  const confirmedAt = new Date().toISOString();
  const orders = readDemoOrders();
  const found = orders.find((o) => o.order_number.toUpperCase() === cleanOrderNumber);
  if (!found) {
    throw new Error('Order not found. Check your order reference number.');
  }
  if (!isOrderPaid(found)) {
    throw new Error(UNPAID_RELEASE_MESSAGE);
  }
  const next = orders.map((o) =>
    o.order_number.toUpperCase() === cleanOrderNumber
      ? { ...o, pickup_confirmed: true, pickup_confirmed_at: confirmedAt }
      : o,
  );
  writeDemoOrders(next);
  return {
    order_number: cleanOrderNumber,
    pickup_confirmed: true,
    pickup_confirmed_at: confirmedAt,
  };
}

export async function cancelOrderPickup(
  orderNumber: string,
  phone?: string,
): Promise<{ order_number: string; cancelled: boolean; was_paid: boolean }> {
  const cleanOrderNumber = orderNumber.trim().toUpperCase();

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.functions.invoke('confirm-pickup', {
      body: { orderNumber: cleanOrderNumber, phone: phone ?? '', action: 'cancel' },
    });

    if (error) {
      throw new Error(
        await readFunctionError(
          error,
          'Could not cancel pickup order. Please verify your code/order number and phone.',
        ),
      );
    }

    const payload = data as {
      error?: string;
      order_number: string;
      cancelled: boolean;
      was_paid: boolean;
    };
    if (payload.error) {
      throw new Error(payload.error);
    }
    return payload;
  }

  // Demo fallback
  const orders = readDemoOrders();
  const found = orders.find(
    (o) =>
      o.order_number.toUpperCase() === cleanOrderNumber ||
      (o.pickup_code && o.pickup_code === cleanOrderNumber),
  );
  if (!found) {
    throw new Error('Order not found. Check your 4-digit pickup code or order number.');
  }
  if (found.order_status === 'delivered' || found.pickup_confirmed) {
    throw new Error(
      'This order has already been confirmed for pickup or handed over and cannot be cancelled.',
    );
  }
  const next = orders.map((o) =>
    o.id === found.id ? { ...o, order_status: 'cancelled' as const } : o,
  );
  writeDemoOrders(next);
  return {
    order_number: found.order_number,
    cancelled: true,
    was_paid: isOrderPaid(found),
  };
}

export async function fetchOrders(options?: {
  customerId?: string;
  allForAdmin?: boolean;
}): Promise<Order[]> {
  if (isSupabaseConfigured && supabase) {
    let query = supabase
      .from('orders')
      .select('*, order_items(*)')
      .order('created_at', { ascending: false });

    if (!options?.allForAdmin && options?.customerId) {
      query = query.eq('customer_id', options.customerId);
    }

    const { data, error } = await query;
    if (!error && data) {
      return data.map((row) => ({
        ...row,
        items: (row.order_items ?? []) as Order['items'],
      })) as Order[];
    }
  }

  const orders = readDemoOrders();
  if (options?.allForAdmin) return orders;
  if (options?.customerId) {
    return orders.filter((o) => o.customer_id === options.customerId || o.customer_id === null);
  }
  return orders;
}

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export async function uploadProductImage(file: File, slugHint: string): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Please upload a JPG, PNG, WebP, or AVIF image.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image must be 5 MB or smaller.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const safeSlug = slugify(slugHint) || 'product';
  const objectPath = `products/${safeSlug}-${Date.now()}.${ext}`;

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.storage
      .from('product-images')
      .upload(objectPath, file, {
        cacheControl: '31536000',
        upsert: true,
        contentType: file.type,
      });

    if (error) {
      throw new Error(`Image upload failed: ${error.message}`);
    }

    const { data } = supabase.storage.from('product-images').getPublicUrl(objectPath);
    return data.publicUrl;
  }

  // Offline / Demo fallback: convert to data URL
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read selected image'));
    reader.readAsDataURL(file);
  });
}

function buildAttributesFromForm(
  values: CreateProductFormValues,
  existing?: ProductAttributes,
): ProductAttributes {
  switch (values.categorySlug) {
    case 'food': {
      const prev = existing?.kind === 'food' ? existing : null;
      const parsedAllergens = values.foodAllergens
        ? values.foodAllergens.split(',').map((s) => s.trim()).filter(Boolean)
        : prev
          ? []
          : ['See packaging label'];
      return {
        kind: 'food',
        origin: values.foodOrigin || prev?.origin || 'Germany',
        ingredients:
          values.foodIngredients ||
          prev?.ingredients ||
          'See packaging label for full ingredients.',
        allergens: parsedAllergens,
        dietary: values.foodDietary,
        nutritionPer100g: prev?.nutritionPer100g ?? {
          energy: 'See pack label',
          fat: '—',
          carbs: '—',
          fibre: '—',
          protein: '—',
          salt: '—',
        },
      };
    }
    case 'wine': {
      const prev = existing?.kind === 'wine' ? existing : null;
      return {
        kind: 'wine',
        vintage: values.wineVintage,
        grape: values.wineGrape || prev?.grape || 'German Varietal',
        region: values.wineRegion || prev?.region || 'Germany',
        abv: values.wineAbv || prev?.abv || 'See bottle label',
        volumeMl: prev?.volumeMl ?? 750,
        sweetness: values.wineSweetness,
        tastingNotes: prev?.tastingNotes ?? [values.wineRegion || 'Germany', values.wineSweetness],
        pairings: prev?.pairings ?? ['Grilled seafood', 'Poultry', 'Aged cheeses'],
        allergens: prev?.allergens ?? ['Contains sulfites'],
      };
    }
    case 'laundry': {
      const prev = existing?.kind === 'laundry' ? existing : null;
      return {
        kind: 'laundry',
        washes: values.laundryWashes,
        scent: values.laundryScent || prev?.scent || 'Classic Clean',
        ecoFriendly: values.laundryEco,
        sensitiveSkin: values.laundrySensitive,
        usageNotes: values.laundryUsage || prev?.usageNotes || 'Follow dosage guide on pack.',
        keyIngredients:
          prev?.keyIngredients ?? 'See German pack label for full surfactant declaration.',
      };
    }
    case 'body-essentials': {
      const prev = existing?.kind === 'body' ? existing : null;
      return {
        kind: 'body',
        skinType: values.bodySkinType || prev?.skinType || 'All skin types',
        scent: values.bodyScent || prev?.scent || 'Natural Botanical',
        dermatologicallyTested: prev?.dermatologicallyTested ?? true,
        vegan: values.bodyVegan,
        keyIngredients:
          values.bodyIngredients ||
          prev?.keyIngredients ||
          'See German pack label for full INCI list.',
      };
    }
    case 'gadgets': {
      const prev = existing?.kind === 'gadgets' ? existing : null;
      const parsedFeatures = values.gadgetFeatures
        ? values.gadgetFeatures.split(',').map((s) => s.trim()).filter(Boolean)
        : prev
          ? []
          : ['Engineered in Germany', 'Built for daily durability'];
      return {
        kind: 'gadgets',
        powerSpec: values.gadgetPower || prev?.powerSpec || '220–240V (Ghana compatible)',
        warranty: values.gadgetWarranty || prev?.warranty || '12-month store warranty',
        keyFeatures: parsedFeatures,
        whatsInBox: values.gadgetBox || prev?.whatsInBox || 'Main unit, power cord, and manual.',
      };
    }
  }
}

const DEFAULT_CATEGORY_IMAGES: Record<CategorySlug, string> = {
  food: '/images/cat-food-groceries.jpg',
  wine: '/images/cat-drinks.jpg',
  laundry: '/images/cat-laundry.jpg',
  'body-essentials': '/images/cat-body.jpg',
  gadgets: '/images/cat-gadgets.jpg',
};

export async function createProductAdmin(
  values: CreateProductFormValues,
  imageUrls: string[],
): Promise<Product> {
  const brand = values.brand.trim() || "De Sista's";
  const unitLabel = values.unit_label.trim();
  const shortDesc = values.short_description.trim();
  const fullDesc =
    values.description.trim() || shortDesc || `Authentic German import curated by De Sista's.`;
  const slugBase = slugify(`${brand}-${values.name}`) || `item-${Date.now()}`;
  const slug = `${slugBase}-${Math.random().toString(36).slice(2, 6)}`;
  const pricePesewas = Math.round(values.priceGhs * 100);
  const discountPricePesewas =
    typeof values.discountPriceGhs === 'number' &&
    values.discountPriceGhs > 0 &&
    Math.round(values.discountPriceGhs * 100) < pricePesewas
      ? Math.round(values.discountPriceGhs * 100)
      : null;
  const unitPricePesewas =
    typeof values.unitPriceGhs === 'number' && values.unitPriceGhs > 0
      ? Math.round(values.unitPriceGhs * 100)
      : null;

  const parsedTags = values.tags
    .split(',')
    .map((t) => t.trim())
    .filter((t) => Boolean(t) && t !== '18+');

  const images =
    imageUrls.length > 0 ? imageUrls : [DEFAULT_CATEGORY_IMAGES[values.categorySlug]];
  const attributes = buildAttributesFromForm(values);

  if (isSupabaseConfigured && supabase) {
    const { data: catRow, error: catErr } = await supabase
      .from('categories')
      .select('id')
      .eq('slug', values.categorySlug)
      .single();

    if (catErr || !catRow) {
      throw new Error('Could not resolve target department in Supabase');
    }

    const { data, error } = await supabase
      .from('products')
      .insert({
        slug,
        name: values.name,
        short_description: shortDesc,
        description: fullDesc,
        category_id: catRow.id,
        brand,
        price_pesewas: pricePesewas,
        discount_price_pesewas: discountPricePesewas,
        currency: 'GHS',
        unit_label: unitLabel,
        unit_price_pesewas: unitPricePesewas,
        unit_price_basis: values.unitPriceBasis || null,
        stock: values.stock,
        images,
        tags: parsedTags,
        attributes,
        is_active: values.is_active,
        is_featured: values.is_featured,
      })
      .select('*, categories!inner(slug)')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Failed to create product');
    }

    const catRel = data.categories as { slug: CategorySlug } | Array<{ slug: CategorySlug }>;
    const categorySlug = Array.isArray(catRel) ? catRel[0]!.slug : catRel.slug;
    return { ...data, category_slug: categorySlug } as Product;
  }

  const created: Product = {
    id: `prod-${Date.now()}`,
    slug,
    name: values.name,
    short_description: shortDesc,
    description: fullDesc,
    category_id: `cat-${values.categorySlug}`,
    category_slug: values.categorySlug,
    brand,
    price_pesewas: pricePesewas,
    discount_price_pesewas: discountPricePesewas,
    currency: 'GHS',
    unit_label: unitLabel,
    unit_price_pesewas: unitPricePesewas,
    unit_price_basis: values.unitPriceBasis || null,
    stock: values.stock,
    images,
    tags: parsedTags,
    attributes,
    is_active: values.is_active,
    is_featured: values.is_featured,
    created_at: new Date().toISOString(),
  };

  writeDemoProducts([created, ...readDemoProducts()]);
  return created;
}

/** The stock moved, for example through an online order, while the product form was open. */
export class StockChangedError extends Error {
  constructor(readonly currentStock: number) {
    super(
      `Nothing was saved, because stock changed to ${currentStock} while this form was open. Check the stock figure, then save again.`,
    );
  }
}

export async function updateFullProductAdmin(
  productId: string,
  values: CreateProductFormValues,
  imageUrls: string[],
  loadedStock: number,
  existingAttributes?: ProductAttributes,
): Promise<Product> {
  const brand = values.brand.trim() || "De Sista's";
  const unitLabel = values.unit_label.trim();
  const shortDesc = values.short_description.trim();
  const fullDesc =
    values.description.trim() || shortDesc || `Authentic German import curated by De Sista's.`;
  const pricePesewas = Math.round(values.priceGhs * 100);
  const discountPricePesewas =
    typeof values.discountPriceGhs === 'number' &&
    values.discountPriceGhs > 0 &&
    Math.round(values.discountPriceGhs * 100) < pricePesewas
      ? Math.round(values.discountPriceGhs * 100)
      : null;
  const unitPricePesewas =
    typeof values.unitPriceGhs === 'number' && values.unitPriceGhs > 0
      ? Math.round(values.unitPriceGhs * 100)
      : null;

  const parsedTags = values.tags
    .split(',')
    .map((t) => t.trim())
    .filter((t) => Boolean(t) && t !== '18+');

  const images =
    imageUrls.length > 0 ? imageUrls : [DEFAULT_CATEGORY_IMAGES[values.categorySlug]];
  const attributes = buildAttributesFromForm(values, existingAttributes);

  if (isSupabaseConfigured && supabase) {
    const { data: catRow, error: catErr } = await supabase
      .from('categories')
      .select('id')
      .eq('slug', values.categorySlug)
      .single();

    if (catErr || !catRow) {
      throw new Error('Could not resolve target department in Supabase');
    }

    const stockChanged = values.stock !== loadedStock;
    let update = supabase
      .from('products')
      .update({
        name: values.name,
        short_description: shortDesc,
        description: fullDesc,
        category_id: catRow.id,
        brand,
        price_pesewas: pricePesewas,
        discount_price_pesewas: discountPricePesewas,
        unit_label: unitLabel,
        unit_price_pesewas: unitPricePesewas,
        unit_price_basis: values.unitPriceBasis || null,
        ...(stockChanged ? { stock: values.stock } : {}),
        images,
        tags: parsedTags,
        attributes,
        is_active: values.is_active,
        is_featured: values.is_featured,
      })
      .eq('id', productId);
    // Only replaces the stock figure that the form was opened with, never a newer one
    if (stockChanged) update = update.eq('stock', loadedStock);
    const { data, error } = await update.select('*, categories!inner(slug)').maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) {
      const { data: current } = await supabase
        .from('products')
        .select('stock')
        .eq('id', productId)
        .maybeSingle();
      if (!current) throw new Error('Product not found');
      throw new StockChangedError(current.stock as number);
    }

    const catRel = data.categories as { slug: CategorySlug } | Array<{ slug: CategorySlug }>;
    const categorySlug = Array.isArray(catRel) ? catRel[0]!.slug : catRel.slug;
    return { ...data, category_slug: categorySlug } as Product;
  }

  const products = readDemoProducts();
  let updatedItem: Product | null = null;
  const next = products.map((p) => {
    if (p.id !== productId) return p;
    updatedItem = {
      ...p,
      name: values.name,
      short_description: shortDesc,
      description: fullDesc,
      category_id: `cat-${values.categorySlug}`,
      category_slug: values.categorySlug,
      brand,
      price_pesewas: pricePesewas,
      discount_price_pesewas: discountPricePesewas,
      unit_label: unitLabel,
      unit_price_pesewas: unitPricePesewas,
      unit_price_basis: values.unitPriceBasis || null,
      stock: values.stock === loadedStock ? p.stock : values.stock,
      images,
      tags: parsedTags,
      attributes,
      is_active: values.is_active,
      is_featured: values.is_featured,
    };
    return updatedItem;
  });

  if (!updatedItem) throw new Error('Product not found');
  writeDemoProducts(next);
  return updatedItem;
}

export async function deleteProductAdmin(productId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('products').delete().eq('id', productId);
    if (error) throw new Error(error.message);
    return;
  }

  const next = readDemoProducts().filter((p) => p.id !== productId);
  writeDemoProducts(next);
}

export async function updateProductAdmin(
  productId: string,
  patch: Partial<
    Pick<
      Product,
      'name' | 'brand' | 'price_pesewas' | 'discount_price_pesewas' | 'unit_label' | 'is_active' | 'images'
    >
  >,
): Promise<Product> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('products')
      .update(patch)
      .eq('id', productId)
      .select('*, categories!inner(slug)')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Unable to update product');
    }
    const catRel = data.categories as { slug: CategorySlug } | Array<{ slug: CategorySlug }>;
    const categorySlug = Array.isArray(catRel) ? catRel[0]!.slug : catRel.slug;
    return { ...data, category_slug: categorySlug } as Product;
  }

  const products = readDemoProducts();
  let updatedItem: Product | null = null;
  const next = products.map((p) => {
    if (p.id !== productId) return p;
    updatedItem = { ...p, ...patch };
    return updatedItem;
  });

  if (!updatedItem) throw new Error('Product not found');
  writeDemoProducts(next);
  return updatedItem;
}

export async function updateOrderStatusAdmin(
  orderId: string,
  orderStatus: OrderStatus,
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('orders')
      .update({ order_status: orderStatus })
      .eq('id', orderId);
    if (error) throw new Error(error.message);

    // Fire-and-forget customer status email via Resend (non-blocking)
    try {
      await supabase.functions.invoke('send-order-email', {
        body: { type: 'status_update', orderId, orderStatus },
      });
    } catch {
      // Status update already saved; email delivery is best-effort
    }
    return;
  }

  const orders = readDemoOrders();
  const target = orders.find((o) => o.id === orderId);
  if (
    target &&
    target.order_status !== orderStatus &&
    isReleaseStatus(orderStatus) &&
    !isOrderPaid(target)
  ) {
    throw new Error(UNPAID_RELEASE_MESSAGE);
  }
  const next = orders.map((o) => (o.id === orderId ? { ...o, order_status: orderStatus } : o));
  writeDemoOrders(next);
}

/** Staff received the full order total in cash at pickup. */
export async function recordCashPaymentAdmin(orderId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.functions.invoke('record-cash-payment', {
      body: { orderId },
    });
    if (error) {
      throw new Error(await readFunctionError(error, 'Could not record the cash payment.'));
    }
    return;
  }

  const orders = readDemoOrders();
  const target = orders.find((o) => o.id === orderId);
  if (!target || !canTakeCash(target)) {
    throw new Error('Cash cannot be recorded for this order.');
  }
  writeDemoOrders(
    orders.map((o) =>
      o.id === orderId
        ? {
            ...o,
            payment_status: 'paid' as const,
            payment_method: 'cash_on_delivery' as const,
            order_status: o.order_status === 'pending' ? ('confirmed' as const) : o.order_status,
          }
        : o,
    ),
  );
}

export async function fetchAddresses(customerId?: string): Promise<SavedAddress[]> {
  if (isSupabaseConfigured && supabase && customerId) {
    const { data, error } = await supabase
      .from('addresses')
      .select(
        'id, label, recipient_name, phone, street_line, landmark, city, region, ghana_post_gps, is_default',
      )
      .eq('customer_id', customerId)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });

    if (!error && data) {
      return data.map((row) => ({
        id: row.id as string,
        label: row.label as string,
        recipientName: row.recipient_name as string,
        phone: row.phone as string,
        streetLine: row.street_line as string,
        landmark: row.landmark as string,
        city: row.city as string,
        region: row.region as string,
        ghanaPostGps: row.ghana_post_gps as string,
        isDefault: Boolean(row.is_default),
      }));
    }
    return [];
  }
  return getDemoAddresses();
}

export async function addAddress(
  customer: { id: string; email: string; fullName: string; phone: string },
  address: Omit<SavedAddress, 'id'>,
): Promise<SavedAddress[]> {
  if (isSupabaseConfigured && supabase) {
    // Ensure parent customer row exists for FK integrity
    await supabase.from('customers').upsert(
      {
        id: customer.id,
        email: customer.email,
        full_name: customer.fullName || address.recipientName,
        phone: customer.phone || address.phone,
      },
      { onConflict: 'id' },
    );

    if (address.isDefault) {
      await supabase
        .from('addresses')
        .update({ is_default: false })
        .eq('customer_id', customer.id);
    }

    const { error } = await supabase.from('addresses').insert({
      customer_id: customer.id,
      label: address.label,
      recipient_name: address.recipientName,
      phone: address.phone,
      street_line: address.streetLine,
      landmark: address.landmark,
      city: address.city,
      region: address.region,
      ghana_post_gps: address.ghanaPostGps,
      is_default: address.isDefault,
    });

    if (error) throw new Error(error.message);
    return fetchAddresses(customer.id);
  }

  return saveDemoAddress(address);
}

/**
 * Keeps the user's "Home" saved address in sync with their Profile "Place of Residence".
 * Updates an existing "Home" address if present, or creates one if missing.
 */
export async function syncHomeAddressFromResidence(
  customer: { id: string; email: string; fullName: string; phone: string },
  residence: string,
): Promise<SavedAddress[]> {
  const trimmed = residence.trim();
  if (!trimmed) return fetchAddresses(customer.id);

  const existing = await fetchAddresses(customer.id);
  const homeAddr = existing.find((a) => a.label.trim().toLowerCase() === 'home');

  if (isSupabaseConfigured && supabase) {
    await supabase.from('customers').upsert(
      {
        id: customer.id,
        email: customer.email,
        full_name: customer.fullName || 'Customer',
        phone: customer.phone || '',
      },
      { onConflict: 'id' },
    );

    if (homeAddr) {
      const { error } = await supabase
        .from('addresses')
        .update({
          street_line: trimmed,
          recipient_name: customer.fullName || homeAddr.recipientName,
          phone: customer.phone || homeAddr.phone,
        })
        .eq('id', homeAddr.id)
        .eq('customer_id', customer.id);
      if (error) throw new Error(error.message);
      return fetchAddresses(customer.id);
    }

    return addAddress(customer, {
      label: 'Home',
      recipientName: customer.fullName || 'Customer',
      phone: customer.phone || '0240000000',
      streetLine: trimmed,
      landmark: '',
      city: 'Accra',
      region: 'Greater Accra',
      ghanaPostGps: '',
      isDefault: existing.length === 0,
    });
  }

  // Demo mode
  if (homeAddr) {
    const next = existing.map((a) =>
      a.id === homeAddr.id
        ? {
            ...a,
            streetLine: trimmed,
            recipientName: customer.fullName || a.recipientName,
            phone: customer.phone || a.phone,
          }
        : a,
    );
    try {
      localStorage.setItem(DEMO_ADDRESSES_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
    return next;
  }

  return saveDemoAddress({
    label: 'Home',
    recipientName: customer.fullName || 'Customer',
    phone: customer.phone || '0240000000',
    streetLine: trimmed,
    landmark: '',
    city: 'Accra',
    region: 'Greater Accra',
    ghanaPostGps: '',
    isDefault: existing.length === 0,
  });
}

export async function deleteAddress(customerId: string, addressId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('addresses')
      .delete()
      .eq('id', addressId)
      .eq('customer_id', customerId);
    if (error) throw new Error(error.message);
    return;
  }

  const next = getDemoAddresses().filter((a) => a.id !== addressId);
  try {
    localStorage.setItem(DEMO_ADDRESSES_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
}

export async function deleteMyAccount(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) {
      throw new Error('Your session has expired. Please sign in again.');
    }

    const { data, error } = await supabase.functions.invoke('delete-account', {
      body: { confirm: 'DELETE' },
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (error) {
      let message = error.message || 'Unable to delete your account.';
      const ctx = (error as { context?: Response }).context;
      if (ctx) {
        try {
          const parsed = (await ctx.json()) as { error?: string };
          if (parsed.error) message = parsed.error;
        } catch {
          // Ignore non-JSON error body
        }
      }
      throw new Error(message);
    }

    const payload = data as { error?: string; deleted?: boolean } | null;
    if (payload?.error) {
      throw new Error(payload.error);
    }
    return;
  }

  // Demo mode cleanup
  try {
    localStorage.removeItem(DEMO_ADDRESSES_KEY);
  } catch {
    // Ignore
  }
}

export function getDemoAddresses(): SavedAddress[] {
  try {
    const raw = localStorage.getItem(DEMO_ADDRESSES_KEY);
    if (raw) return JSON.parse(raw) as SavedAddress[];
  } catch {
    // Ignore
  }
  return [
    {
      id: 'addr-demo-1',
      label: 'Home (East Legon)',
      recipientName: 'Ama Mensah',
      phone: '0244123456',
      streetLine: '14 Boundary Road, East Legon',
      landmark: 'Near A&C Mall',
      city: 'Accra',
      region: 'Greater Accra',
      ghanaPostGps: 'GD-042-8190',
      isDefault: true,
    },
  ];
}

export function saveDemoAddress(address: Omit<SavedAddress, 'id'>): SavedAddress[] {
  const existing = getDemoAddresses();
  const created: SavedAddress = { ...address, id: `addr-${Date.now()}` };
  const next = address.isDefault
    ? [created, ...existing.map((a) => ({ ...a, isDefault: false }))]
    : [...existing, created];
  try {
    localStorage.setItem(DEMO_ADDRESSES_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

// ---------------------------------------------------------------------------
// Site Control Settings (public.site_settings) + Admin Accounts (manage-admins)
// ---------------------------------------------------------------------------

const DEMO_SITE_SETTINGS_KEY = 'de_sistas_demo_site_settings_v1';
const DEMO_ADMINS_KEY = 'de_sistas_demo_admins_v1';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 'default',
  store_name: SHOP_CONFIG.brandName,
  announcement_text: '',
  hero_title: '',
  hero_subtitle: '',
  contact_phone: SHOP_CONFIG.contact.phone,
  whatsapp_digits: SHOP_CONFIG.contact.whatsappDigits,
  contact_email: 'ghowusuboss@gmail.com',
  pickup_address: SHOP_CONFIG.contact.location,
  opening_hours: SHOP_CONFIG.contact.hours,
  maintenance_mode: false,
  maintenance_message:
    'We are currently restocking fresh German goods. Please check back shortly or message us on WhatsApp.',
  delivery_enabled: true,
  pickup_enabled: true,
  momo_mtn_enabled: true,
  momo_telecel_enabled: true,
  momo_airteltigo_enabled: true,
  whatsapp_button_enabled: true,
  language_switcher_enabled: true,
};

function readDemoSiteSettings(): SiteSettings {
  try {
    const raw = localStorage.getItem(DEMO_SITE_SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SITE_SETTINGS, ...(JSON.parse(raw) as Partial<SiteSettings>) };
  } catch {
    // Ignore
  }
  return DEFAULT_SITE_SETTINGS;
}

export async function fetchSiteSettings(): Promise<SiteSettings> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('site_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (!error && data) {
      return { ...DEFAULT_SITE_SETTINGS, ...(data as Partial<SiteSettings>) };
    }
  }
  return readDemoSiteSettings();
}

export async function updateSiteSettingsAdmin(
  patch: Partial<Omit<SiteSettings, 'id'>>,
): Promise<SiteSettings> {
  const next: SiteSettings = {
    ...readDemoSiteSettings(),
    ...patch,
    id: 'default',
    updated_at: new Date().toISOString(),
  };

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('site_settings')
      .upsert(next, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) {
      throw new Error(error.message || 'Could not save site settings');
    }
    return { ...DEFAULT_SITE_SETTINGS, ...(data as Partial<SiteSettings>) };
  }

  try {
    localStorage.setItem(DEMO_SITE_SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

function readDemoAdmins(): AdminAccount[] {
  try {
    const raw = localStorage.getItem(DEMO_ADMINS_KEY);
    if (raw) return JSON.parse(raw) as AdminAccount[];
  } catch {
    // Ignore
  }
  return [
    {
      user_id: 'demo-admin-1',
      role: 'admin',
      email: 'owner@desistas.example',
      full_name: "De Sista's Owner",
      created_at: new Date().toISOString(),
      last_sign_in_at: new Date().toISOString(),
      is_self: true,
    },
  ];
}

function writeDemoAdmins(admins: AdminAccount[]) {
  try {
    localStorage.setItem(DEMO_ADMINS_KEY, JSON.stringify(admins));
  } catch {
    // Ignore
  }
}

async function invokeManageAdmins<T>(body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Supabase client unavailable');
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    throw new Error('Your admin session expired. Please sign in again.');
  }

  const { data, error } = await supabase.functions.invoke('manage-admins', {
    body,
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (error) {
    throw new Error(error.message || 'Admin management request failed');
  }
  const payload = data as { error?: string } & T;
  if (payload?.error) {
    throw new Error(payload.error);
  }
  return payload;
}

export async function listAdminAccounts(): Promise<{
  admins: AdminAccount[];
  callerRole: AdminRole;
}> {
  if (isSupabaseConfigured && supabase) {
    return invokeManageAdmins<{ admins: AdminAccount[]; callerRole: AdminRole }>({
      action: 'list',
    });
  }
  return { admins: readDemoAdmins(), callerRole: 'admin' };
}

export async function createAdminAccount(input: {
  email: string;
  fullName: string;
  password: string;
  role: AdminRole;
}): Promise<{ admins: AdminAccount[]; message: string }> {
  if (isSupabaseConfigured && supabase) {
    return invokeManageAdmins<{ admins: AdminAccount[]; message: string }>({
      action: 'create',
      ...input,
    });
  }
  const current = readDemoAdmins();
  const created: AdminAccount = {
    user_id: `demo-admin-${Date.now()}`,
    role: input.role,
    email: input.email.toLowerCase(),
    full_name: input.fullName,
    created_at: new Date().toISOString(),
    last_sign_in_at: null,
    is_self: false,
  };
  const next = [...current.filter((a) => a.email !== created.email), created];
  writeDemoAdmins(next);
  return { admins: next, message: `Created admin account for ${created.email}.` };
}

export async function updateAdminRole(
  userId: string,
  role: AdminRole,
): Promise<{ admins: AdminAccount[]; message: string }> {
  if (isSupabaseConfigured && supabase) {
    return invokeManageAdmins<{ admins: AdminAccount[]; message: string }>({
      action: 'update_role',
      userId,
      role,
    });
  }
  const next = readDemoAdmins().map((a) => (a.user_id === userId ? { ...a, role } : a));
  writeDemoAdmins(next);
  return { admins: next, message: 'Admin role updated.' };
}

export async function removeAdminAccount(
  userId: string,
): Promise<{ admins: AdminAccount[]; message: string }> {
  if (isSupabaseConfigured && supabase) {
    return invokeManageAdmins<{ admins: AdminAccount[]; message: string }>({
      action: 'remove',
      userId,
    });
  }
  const next = readDemoAdmins().filter((a) => a.user_id !== userId);
  writeDemoAdmins(next);
  return { admins: next, message: 'Admin access revoked.' };
}

export async function resetAdminPassword(
  userId: string,
  newPassword: string,
): Promise<{ message: string }> {
  if (isSupabaseConfigured && supabase) {
    return invokeManageAdmins<{ message: string }>({
      action: 'reset_password',
      userId,
      newPassword,
    });
  }
  return { message: 'Demo admin password updated.' };
}

// ---------------------------------------------------------------------------
// Inventory Movements & Walk-in Shop Sales (public.inventory_movements)
// ---------------------------------------------------------------------------

const DEMO_INVENTORY_MOVEMENTS_KEY = 'de_sistas_demo_inventory_movements_v1';

function readDemoInventoryMovements(): InventoryMovement[] {
  try {
    const raw = localStorage.getItem(DEMO_INVENTORY_MOVEMENTS_KEY);
    if (raw) return JSON.parse(raw) as InventoryMovement[];
  } catch {
    // Ignore
  }
  return [];
}

function writeDemoInventoryMovements(rows: InventoryMovement[]) {
  try {
    localStorage.setItem(DEMO_INVENTORY_MOVEMENTS_KEY, JSON.stringify(rows));
  } catch {
    // Ignore
  }
}

export async function fetchInventoryMovements(): Promise<InventoryMovement[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('inventory_movements')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500);

    if (!error && data) {
      return data as InventoryMovement[];
    }
  }
  return readDemoInventoryMovements();
}

export interface RecordInventoryMovementInput {
  productId: string;
  movementType: InventoryMovementType;
  quantity: number;
  unitPricePesewas?: number;
  paymentMethod?: InventoryPaymentMethod;
  buyerName?: string;
  notes?: string;
}

export async function recordInventoryMovement(
  input: RecordInventoryMovementInput,
): Promise<{ movement: InventoryMovement; nextStock: number }> {
  const qty = Math.floor(Math.abs(input.quantity));
  if (!Number.isFinite(qty) || qty < 1) {
    throw new Error('Quantity must be at least 1.');
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('record_inventory_movement', {
      p_product_id: input.productId,
      p_movement_type: input.movementType,
      p_quantity: qty,
      p_unit_price_pesewas: input.unitPricePesewas ?? null,
      p_payment_method: input.paymentMethod ?? 'cash',
      p_buyer_name: input.buyerName ?? '',
      p_notes: input.notes ?? '',
    });
    if (error) throw new Error(error.message || 'Could not update product stock.');

    const result = data as { movement: InventoryMovement; next_stock: number };
    return { movement: result.movement, nextStock: result.next_stock };
  }

  // Demo / offline fallback
  const quantityDelta = input.movementType === 'restock' ? qty : -qty;
  const demoProducts = readDemoProducts();
  const product = demoProducts.find((p) => p.id === input.productId);
  if (!product) throw new Error('Selected product could not be found.');

  const nextStock = product.stock + quantityDelta;
  if (nextStock < 0) {
    throw new Error(
      `Cannot subtract ${qty} units — only ${product.stock} currently in stock for ${product.name}.`,
    );
  }

  const unitPrice =
    input.movementType === 'walk_in_sale'
      ? Math.max(0, Math.round(input.unitPricePesewas ?? product.price_pesewas))
      : 0;
  const totalPesewas = input.movementType === 'walk_in_sale' ? unitPrice * qty : 0;

  writeDemoProducts(
    demoProducts.map((p) => (p.id === product.id ? { ...p, stock: nextStock } : p)),
  );

  const movement: InventoryMovement = {
    id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    product_id: product.id,
    product_name: product.name,
    movement_type: input.movementType,
    quantity_delta: quantityDelta,
    unit_price_pesewas: unitPrice,
    total_pesewas: totalPesewas,
    payment_method:
      input.movementType === 'walk_in_sale' ? (input.paymentMethod ?? 'cash') : 'none',
    buyer_name:
      input.movementType === 'walk_in_sale' ? input.buyerName?.trim() || 'Walk-in Buyer' : '',
    notes: input.notes?.trim() ?? '',
    recorded_by: null,
    recorded_by_name: 'Admin',
    created_at: new Date().toISOString(),
  };

  writeDemoInventoryMovements([movement, ...readDemoInventoryMovements()]);
  return { movement, nextStock };
}

export async function revertInventoryMovement(movement: InventoryMovement): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.rpc('undo_inventory_movement', {
      p_movement_id: movement.id,
    });
    if (error) throw new Error(error.message || 'Could not undo inventory entry.');
    return;
  }

  writeDemoInventoryMovements(
    readDemoInventoryMovements().filter((row) => row.id !== movement.id),
  );
  if (movement.product_id) {
    writeDemoProducts(
      readDemoProducts().map((p) =>
        p.id === movement.product_id
          ? { ...p, stock: Math.max(0, p.stock - movement.quantity_delta) }
          : p,
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Activity log. The database writes every entry itself, so the browser can only read it.
// ---------------------------------------------------------------------------

export async function fetchAdminAuditLogs(): Promise<AdminAuditLog[]> {
  if (!isSupabaseConfigured || !supabase) return [];

  const { data, error } = await supabase
    .from('admin_audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(300);
  if (error) throw new Error(error.message);
  return data as AdminAuditLog[];
}

// ---------------------------------------------------------------------------
// Flash Sales (landing page deals + admin management)
// ---------------------------------------------------------------------------

const DEMO_FLASH_SALES_KEY = 'de_sistas_demo_flash_sales_v1';

export const DEFAULT_FLASH_SALE_DATA: FlashSaleData = {
  config: {
    id: 'default',
    is_visible: false,
    title: 'Flash Sales',
    starts_at: new Date().toISOString(),
    ends_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  },
  items: [],
};

function readDemoFlashSales(): FlashSaleData {
  try {
    const raw = localStorage.getItem(DEMO_FLASH_SALES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FlashSaleData;
      if (parsed?.config && Array.isArray(parsed.items)) return parsed;
    }
  } catch {
    // Fallback to default
  }
  return DEFAULT_FLASH_SALE_DATA;
}

function writeDemoFlashSales(data: FlashSaleData) {
  try {
    localStorage.setItem(DEMO_FLASH_SALES_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchFlashSales(): Promise<FlashSaleData> {
  if (isSupabaseConfigured && supabase) {
    const [configRes, itemsRes] = await Promise.all([
      supabase.from('flash_sale_config').select('*').eq('id', 'default').maybeSingle(),
      supabase
        .from('flash_sale_items')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
    ]);

    if (configRes.error && itemsRes.error) {
      return DEFAULT_FLASH_SALE_DATA;
    }

    const config: FlashSaleConfig = configRes.data
      ? (configRes.data as FlashSaleConfig)
      : DEFAULT_FLASH_SALE_DATA.config;

    const items: FlashSaleItem[] = Array.isArray(itemsRes.data)
      ? (itemsRes.data as FlashSaleItem[])
      : [];

    return { config, items };
  }

  return readDemoFlashSales();
}

export async function updateFlashSaleConfigAdmin(
  patch: Partial<Pick<FlashSaleConfig, 'is_visible' | 'title' | 'starts_at' | 'ends_at'>>,
): Promise<FlashSaleConfig> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('flash_sale_config')
      .upsert(
        {
          id: 'default',
          ...patch,
        },
        { onConflict: 'id' },
      )
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Could not save Flash Sales settings.');
    }
    return data as FlashSaleConfig;
  }

  const current = readDemoFlashSales();
  const nextConfig: FlashSaleConfig = {
    ...current.config,
    ...patch,
    updated_at: new Date().toISOString(),
  };
  writeDemoFlashSales({ ...current, config: nextConfig });
  return nextConfig;
}

export async function upsertFlashSaleItemAdmin(
  productId: string,
  salePricePesewas: number,
  sortOrder = 0,
): Promise<FlashSaleItem> {
  const cleanPrice = Math.round(salePricePesewas);
  if (!Number.isFinite(cleanPrice) || cleanPrice <= 0) {
    throw new Error('Flash sale price must be greater than GH₵0.00.');
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('flash_sale_items')
      .upsert(
        {
          product_id: productId,
          sale_price_pesewas: cleanPrice,
          sort_order: sortOrder,
        },
        { onConflict: 'product_id' },
      )
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Could not save Flash Sale item.');
    }
    return data as FlashSaleItem;
  }

  const current = readDemoFlashSales();
  const existing = current.items.find((i) => i.product_id === productId);
  const now = new Date().toISOString();
  const nextItem: FlashSaleItem = existing
    ? { ...existing, sale_price_pesewas: cleanPrice, sort_order: sortOrder, updated_at: now }
    : {
        id: `fs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product_id: productId,
        sale_price_pesewas: cleanPrice,
        sort_order: sortOrder,
        created_at: now,
        updated_at: now,
      };
  const nextItems = existing
    ? current.items.map((i) => (i.product_id === productId ? nextItem : i))
    : [...current.items, nextItem];
  writeDemoFlashSales({ ...current, items: nextItems });
  return nextItem;
}

export async function removeFlashSaleItemAdmin(productId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('flash_sale_items')
      .delete()
      .eq('product_id', productId);
    if (error) throw new Error(error.message);
    return;
  }

  const current = readDemoFlashSales();
  writeDemoFlashSales({
    ...current,
    items: current.items.filter((i) => i.product_id !== productId),
  });
}

// ---------------------------------------------------------------------------
// Customer Order Status Notifications
// ---------------------------------------------------------------------------

export async function fetchCustomerNotifications(
  customerId?: string,
): Promise<CustomerNotification[]> {
  if (!customerId || !isSupabaseConfigured || !supabase) return [];

  const { data, error } = await supabase
    .from('customer_notifications')
    .select('*')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false })
    .limit(30);

  if (error || !data) return [];
  return data as CustomerNotification[];
}

export async function markNotificationsRead(
  customerId: string,
  notificationId?: string,
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;

  let query = supabase
    .from('customer_notifications')
    .update({ is_read: true })
    .eq('customer_id', customerId);

  if (notificationId) {
    query = query.eq('id', notificationId);
  } else {
    query = query.eq('is_read', false);
  }

  await query;
}

// ---------------------------------------------------------------------------
// Fresh Arrivals Newsletter Subscribers & Broadcast
// ---------------------------------------------------------------------------

const DEMO_NEWSLETTER_KEY = 'de_sistas_demo_newsletter_v1';

function readDemoSubscribers(): NewsletterSubscriber[] {
  try {
    const raw = localStorage.getItem(DEMO_NEWSLETTER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as NewsletterSubscriber[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeDemoSubscribers(list: NewsletterSubscriber[]) {
  try {
    localStorage.setItem(DEMO_NEWSLETTER_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export async function subscribeNewsletter(
  email: string,
): Promise<{ subscribed: boolean; alreadySubscribed: boolean; welcomeSent?: boolean }> {
  const clean = email.trim().toLowerCase();
  if (!clean || !clean.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.functions.invoke('newsletter', {
      body: { action: 'subscribe', email: clean },
    });
    if (error) {
      throw new Error(error.message || 'Could not subscribe right now.');
    }
    const payload = data as {
      error?: string;
      subscribed?: boolean;
      alreadySubscribed?: boolean;
      welcomeSent?: boolean;
    };
    if (payload?.error) throw new Error(payload.error);
    return {
      subscribed: Boolean(payload?.subscribed ?? true),
      alreadySubscribed: Boolean(payload?.alreadySubscribed),
      welcomeSent: Boolean(payload?.welcomeSent),
    };
  }

  const current = readDemoSubscribers();
  if (current.some((s) => s.email === clean)) {
    return { subscribed: true, alreadySubscribed: true };
  }
  const created: NewsletterSubscriber = {
    id: `sub-${Date.now()}`,
    email: clean,
    created_at: new Date().toISOString(),
  };
  writeDemoSubscribers([created, ...current]);
  return { subscribed: true, alreadySubscribed: false };
}

export async function fetchNewsletterSubscribers(): Promise<NewsletterSubscriber[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('newsletter_subscribers')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as NewsletterSubscriber[];
  }
  return readDemoSubscribers();
}

export async function removeNewsletterSubscriberAdmin(subscriberId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('newsletter_subscribers')
      .delete()
      .eq('id', subscriberId);
    if (error) throw new Error(error.message);
    return;
  }
  writeDemoSubscribers(readDemoSubscribers().filter((s) => s.id !== subscriberId));
}

export async function sendNewsletterBroadcastAdmin(input: {
  subject: string;
  message: string;
  ctaLabel?: string;
  ctaPath?: string;
}): Promise<{ sentCount: number; totalCount: number; skipped?: boolean }> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.functions.invoke('newsletter', {
      body: { action: 'broadcast', ...input },
    });
    if (error) throw new Error(error.message || 'Could not send newsletter update.');
    const payload = data as {
      error?: string;
      sentCount?: number;
      totalCount?: number;
      skipped?: boolean;
    };
    if (payload?.error) throw new Error(payload.error);
    return {
      sentCount: payload?.sentCount ?? 0,
      totalCount: payload?.totalCount ?? 0,
      skipped: payload?.skipped,
    };
  }

  const total = readDemoSubscribers().length;
  return { sentCount: total, totalCount: total };
}
