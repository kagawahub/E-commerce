export type CategorySlug = 'food' | 'wine' | 'laundry' | 'body-essentials' | 'gadgets';

export type CategoryAccentToken = 'food' | 'wine' | 'laundry' | 'body' | 'gadgets';

export interface Category {
  id: string;
  slug: CategorySlug;
  name: string;
  subtitle: string;
  description: string;
  accent_token: CategoryAccentToken;
  image_url: string;
  parent_id: string | null;
  sort_order: number;
}

export interface FoodAttributes {
  kind: 'food';
  origin: string;
  ingredients: string;
  allergens: string[];
  dietary: Array<'vegan' | 'vegetarian' | 'gluten-free'>;
  nutritionPer100g: {
    energy: string;
    fat: string;
    carbs: string;
    fibre: string;
    protein: string;
    salt: string;
  };
}

export interface WineAttributes {
  kind: 'wine';
  vintage: number;
  grape: string;
  region: string;
  abv: string;
  volumeMl: number;
  sweetness: 'trocken' | 'halbtrocken' | 'lieblich';
  tastingNotes: string[];
  pairings: string[];
  allergens: string[];
}

export interface LaundryAttributes {
  kind: 'laundry';
  washes: number;
  scent: string;
  ecoFriendly: boolean;
  sensitiveSkin: boolean;
  usageNotes: string;
  keyIngredients: string;
}

export interface BodyAttributes {
  kind: 'body';
  skinType: string;
  scent: string;
  dermatologicallyTested: boolean;
  vegan: boolean;
  keyIngredients: string;
}

export interface GadgetAttributes {
  kind: 'gadgets';
  powerSpec: string;
  warranty: string;
  keyFeatures: string[];
  whatsInBox: string;
}

export type ProductAttributes =
  | FoodAttributes
  | WineAttributes
  | LaundryAttributes
  | BodyAttributes
  | GadgetAttributes;

export interface Product {
  id: string;
  slug: string;
  name: string;
  short_description: string;
  description: string;
  category_id: string;
  category_slug: CategorySlug;
  brand: string;
  /** Price in integer pesewas (100 pesewas = ₵1.00 GHS) */
  price_pesewas: number;
  /** Optional regular discount price in pesewas (separate from Flash Sales) */
  discount_price_pesewas?: number | null;
  currency: 'GHS';
  unit_label: string;
  unit_price_pesewas: number | null;
  unit_price_basis: string | null;
  stock: number;
  images: string[];
  tags: string[];
  attributes: ProductAttributes;
  is_active: boolean;
  is_featured: boolean;
  created_at: string;
}

export type PaymentMethodId =
  | 'momo_mtn'
  | 'momo_telecel'
  | 'momo_airteltigo'
  | 'cash_on_delivery';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'packed'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus =
  | 'pending'
  | 'awaiting_momo'
  | 'paid'
  | 'cod_due'
  | 'failed'
  | 'refunded';

export interface ShippingAddress {
  streetLine: string;
  landmark: string;
  city: string;
  region: string;
  ghanaPostGps: string;
}

export interface SavedAddress extends ShippingAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  isDefault: boolean;
}

export interface OrderItem {
  id: string;
  product_id: string | null;
  product_name: string;
  product_slug: string;
  unit_label: string;
  quantity: number;
  unit_price_pesewas: number;
  line_total_pesewas: number;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string | null;
  guest_email: string;
  guest_name: string;
  guest_phone: string;
  shipping_zone_id: string;
  shipping_address: ShippingAddress;
  payment_method: PaymentMethodId;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  contains_alcohol: boolean;
  age_verified_18_plus: boolean;
  pickup_confirmed?: boolean;
  pickup_confirmed_at?: string | null;
  pickup_code?: string | null;
  /** Absent until the stock-hold migration is applied. 'short' = paid, but the item had sold out. */
  stock_status?: 'none' | 'held' | 'committed' | 'released' | 'short';
  subtotal_pesewas: number;
  shipping_pesewas: number;
  total_pesewas: number;
  currency: 'GHS';
  notes: string;
  momo_phone_masked?: string | null;
  items: OrderItem[];
  created_at: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  avatarUrl?: string;
  residence?: string;
  isAdmin: boolean;
  adminRole?: AdminRole;
  isDemo?: boolean;
}

export type AdminRole = 'admin' | 'manager';

export interface AdminAccount {
  user_id: string;
  role: AdminRole;
  email: string;
  full_name: string;
  created_at: string;
  last_sign_in_at: string | null;
  is_self?: boolean;
}

export interface SiteSettings {
  id: 'default';
  store_name: string;
  announcement_text: string;
  hero_title: string;
  hero_subtitle: string;
  contact_phone: string;
  whatsapp_digits: string;
  contact_email: string;
  pickup_address: string;
  opening_hours: string;
  maintenance_mode: boolean;
  maintenance_message: string;
  delivery_enabled: boolean;
  pickup_enabled: boolean;
  momo_mtn_enabled: boolean;
  momo_telecel_enabled: boolean;
  momo_airteltigo_enabled: boolean;
  whatsapp_button_enabled: boolean;
  language_switcher_enabled: boolean;
  updated_at?: string;
}

export type InventoryMovementType = 'walk_in_sale' | 'restock' | 'adjustment_out';

export type InventoryPaymentMethod =
  | 'cash'
  | 'momo_mtn'
  | 'momo_telecel'
  | 'momo_airteltigo'
  | 'card'
  | 'none';

export interface InventoryMovement {
  id: string;
  product_id: string | null;
  product_name: string;
  movement_type: InventoryMovementType;
  quantity_delta: number;
  unit_price_pesewas: number;
  total_pesewas: number;
  payment_method: InventoryPaymentMethod;
  buyer_name: string;
  notes: string;
  recorded_by: string | null;
  recorded_by_name: string;
  created_at: string;
}

export type AdminAuditAction =
  | 'product_created'
  | 'product_updated'
  | 'product_deleted'
  | 'product_visibility_toggled'
  | 'product_photo_updated'
  | 'stock_added'
  | 'stock_subtracted'
  | 'walk_in_sale_logged'
  | 'inventory_movement_undone'
  | 'order_status_changed'
  | 'cash_payment_recorded'
  | 'settings_updated'
  | 'staff_added'
  | 'staff_role_changed'
  | 'staff_removed'
  | 'staff_password_reset';

export interface AdminAuditLog {
  id: string;
  actor_id: string | null;
  actor_name: string;
  actor_email: string;
  actor_role: AdminRole;
  action: AdminAuditAction;
  target_type: 'product' | 'inventory' | 'order' | 'settings' | 'staff';
  target_id: string | null;
  target_name: string;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface FlashSaleConfig {
  id: 'default';
  is_visible: boolean;
  title: string;
  starts_at: string;
  ends_at: string;
  updated_at?: string;
}

export interface FlashSaleItem {
  id: string;
  product_id: string;
  sale_price_pesewas: number;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface FlashSaleData {
  config: FlashSaleConfig;
  items: FlashSaleItem[];
}

export interface CustomerNotification {
  id: string;
  customer_id: string;
  order_id: string | null;
  order_number: string;
  order_status: OrderStatus;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  created_at: string;
}
