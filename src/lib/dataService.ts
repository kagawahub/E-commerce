import { DEMO_CATEGORIES, DEMO_PRODUCTS } from '@/data/demoCatalog';
import { calculateShippingPesewas } from '@/config/shop';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { maskPhoneNumber } from '@/lib/utils';
import type { CheckoutPayload } from '@/lib/validators';
import type {
  Category,
  CategorySlug,
  Order,
  OrderStatus,
  Product,
  SavedAddress,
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

export async function submitOrder(input: CreateOrderInput): Promise<Order> {
  const { checkout, items, customerId } = input;

  if (isSupabaseConfigured && supabase) {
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
        momoNumber: checkout.momoNumber,
        ageVerified18Plus: checkout.ageVerified18Plus,
        notes: checkout.notes,
        items: items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
      },
    });

    if (error) {
      throw new Error(
        error.message?.includes('404') || error.message?.includes('Failed to send')
          ? 'Checkout Edge Function (create-order) is not deployed to Supabase yet. Deploy supabase/functions/create-order or set VITE_DEMO_MODE=true in .env to test locally.'
          : error.message || 'Unable to create order via server',
      );
    }

    const created = (data as { order: Order }).order;
    return created;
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
    payment_status: checkout.paymentMethod === 'cash_on_delivery' ? 'cod_due' : 'awaiting_momo',
    order_status: checkout.paymentMethod === 'cash_on_delivery' ? 'confirmed' : 'pending',
    contains_alcohol: checkout.containsAlcohol,
    age_verified_18_plus: checkout.ageVerified18Plus,
    subtotal_pesewas: subtotalPesewas,
    shipping_pesewas: shippingPesewas,
    total_pesewas: totalPesewas,
    currency: 'GHS',
    notes: checkout.notes,
    momo_phone_masked: checkout.momoNumber ? maskPhoneNumber(checkout.momoNumber) : null,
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

  return order;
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

export async function updateProductAdmin(
  productId: string,
  patch: Partial<Pick<Product, 'name' | 'brand' | 'price_pesewas' | 'stock' | 'unit_label' | 'is_active'>>,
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
    return;
  }

  const orders = readDemoOrders();
  const next = orders.map((o) =>
    o.id === orderId
      ? {
          ...o,
          order_status: orderStatus,
          payment_status: orderStatus === 'delivered' ? ('paid' as const) : o.payment_status,
        }
      : o,
  );
  writeDemoOrders(next);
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
