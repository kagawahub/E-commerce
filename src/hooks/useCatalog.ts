import { useQuery } from '@tanstack/react-query';
import {
  fetchAddresses,
  fetchCategories,
  fetchOrders,
  fetchProductBySlug,
  fetchProducts,
} from '@/lib/dataService';
import type { CategorySlug } from '@/types/database';

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: fetchCategories,
    staleTime: 1000 * 60 * 10,
  });
}

export function useProducts(options?: { categorySlug?: CategorySlug; includeInactive?: boolean }) {
  return useQuery({
    queryKey: ['products', options?.categorySlug ?? 'all', options?.includeInactive ?? false],
    queryFn: () => fetchProducts(options),
    staleTime: 1000 * 60 * 2,
  });
}

export function useProduct(slug: string | undefined) {
  return useQuery({
    queryKey: ['product', slug],
    queryFn: () => (slug ? fetchProductBySlug(slug) : Promise.resolve(null)),
    enabled: Boolean(slug),
    staleTime: 1000 * 60 * 2,
  });
}

export function useOrders(options?: { customerId?: string; allForAdmin?: boolean; enabled?: boolean }) {
  return useQuery({
    queryKey: ['orders', options?.allForAdmin ? 'admin' : options?.customerId ?? 'guest'],
    queryFn: () =>
      fetchOrders({
        customerId: options?.customerId,
        allForAdmin: options?.allForAdmin,
      }),
    enabled: options?.enabled ?? true,
  });
}

export function useAddresses(customerId?: string) {
  return useQuery({
    queryKey: ['addresses', customerId ?? 'guest'],
    queryFn: () => fetchAddresses(customerId),
    enabled: Boolean(customerId),
  });
}
