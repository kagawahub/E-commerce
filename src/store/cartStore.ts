import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { CategorySlug, Product } from '@/types/database';

export interface CartItemSnapshot {
  productId: string;
  slug: string;
  name: string;
  brand: string;
  categorySlug: CategorySlug;
  pricePesewas: number;
  unitLabel: string;
  image: string;
  stock: number;
  quantity: number;
}

interface CartState {
  items: CartItemSnapshot[];
  isOpen: boolean;
  lastAddedName: string | null;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
  addItem: (product: Product, quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  syncToSupabase: (userId: string) => Promise<void>;
}

async function persistCartItemToSupabase(userId: string, productId: string, quantity: number) {
  if (!isSupabaseConfigured || !supabase) return;
  if (quantity <= 0) {
    await supabase.from('cart_items').delete().eq('user_id', userId).eq('product_id', productId);
  } else {
    await supabase
      .from('cart_items')
      .upsert({ user_id: userId, product_id: productId, quantity }, { onConflict: 'user_id,product_id' });
  }
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      lastAddedName: null,

      openCart: () => set({ isOpen: true }),
      closeCart: () => set({ isOpen: false }),
      toggleCart: () => set((s) => ({ isOpen: !s.isOpen })),

      addItem: (product, quantity = 1) => {
        const safeQty = Math.max(1, Math.min(quantity, product.stock || 99));
        set((state) => {
          const existing = state.items.find((i) => i.productId === product.id);
          if (existing) {
            const nextQty = Math.min(existing.quantity + safeQty, product.stock || 99);
            return {
              items: state.items.map((i) =>
                i.productId === product.id ? { ...i, quantity: nextQty } : i,
              ),
              isOpen: true,
              lastAddedName: product.name,
            };
          }
          const snapshot: CartItemSnapshot = {
            productId: product.id,
            slug: product.slug,
            name: product.name,
            brand: product.brand,
            categorySlug: product.category_slug,
            pricePesewas: product.price_pesewas,
            unitLabel: product.unit_label,
            image: product.images[0] ?? '/images/cat-food.jpg',
            stock: product.stock,
            quantity: safeQty,
          };
          return {
            items: [...state.items, snapshot],
            isOpen: true,
            lastAddedName: product.name,
          };
        });
      },

      updateQuantity: (productId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(productId);
          return;
        }
        set((state) => ({
          items: state.items.map((item) =>
            item.productId === productId
              ? { ...item, quantity: Math.min(quantity, item.stock || 99) }
              : item,
          ),
        }));
      },

      removeItem: (productId) => {
        set((state) => ({
          items: state.items.filter((i) => i.productId !== productId),
        }));
      },

      clearCart: () => set({ items: [], lastAddedName: null }),

      syncToSupabase: async (userId: string) => {
        const items = get().items;
        await Promise.all(
          items.map((item) => persistCartItemToSupabase(userId, item.productId, item.quantity)),
        );
      },
    }),
    {
      name: 'de-sistas-cart-v1',
      partialize: (state) => ({ items: state.items }),
    },
  ),
);

export function selectCartSubtotal(items: CartItemSnapshot[]): number {
  return items.reduce((sum, item) => sum + item.pricePesewas * item.quantity, 0);
}

export function selectCartCount(items: CartItemSnapshot[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function selectCartHasWine(items: CartItemSnapshot[]): boolean {
  return items.some((item) => item.categorySlug === 'wine');
}
