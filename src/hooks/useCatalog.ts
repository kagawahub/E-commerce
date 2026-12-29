import { useQuery } from '@tanstack/react-query';
import {
  DEFAULT_FLASH_SALE_DATA,
  DEFAULT_SITE_SETTINGS,
  fetchAddresses,
  fetchAdminAuditLogs,
  fetchCategories,
  fetchCustomerNotifications,
  fetchFlashSales,
  fetchInventoryMovements,
  fetchNewsletterSubscribers,
  fetchOrders,
  fetchProductBySlug,
  fetchProducts,
  fetchSiteSettings,
  listAdminAccounts,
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
    refetchInterval: options?.allForAdmin ? 5_000 : false,
  });
}

export function useAddresses(customerId?: string) {
  return useQuery({
    queryKey: ['addresses', customerId ?? 'guest'],
    queryFn: () => fetchAddresses(customerId),
    enabled: Boolean(customerId),
  });
}

export function useSiteSettings() {
  return useQuery({
    queryKey: ['site-settings'],
    queryFn: fetchSiteSettings,
    initialData: DEFAULT_SITE_SETTINGS,
    initialDataUpdatedAt: 0,
    staleTime: 1000 * 60 * 2,
  });
}

export function useAdminAccounts(enabled: boolean) {
  return useQuery({
    queryKey: ['admin-accounts'],
    queryFn: listAdminAccounts,
    enabled,
  });
}

export function useInventoryMovements(enabled: boolean) {
  return useQuery({
    queryKey: ['inventory-movements'],
    queryFn: fetchInventoryMovements,
    enabled,
  });
}

export function useAdminAuditLogs(enabled: boolean) {
  return useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: fetchAdminAuditLogs,
    enabled,
  });
}

export function useFlashSales() {
  return useQuery({
    queryKey: ['flash-sales'],
    queryFn: fetchFlashSales,
    initialData: DEFAULT_FLASH_SALE_DATA,
    initialDataUpdatedAt: 0,
    staleTime: 1000 * 30,
    refetchOnMount: 'always',
  });
}

export function useCustomerNotifications(customerId?: string) {
  return useQuery({
    queryKey: ['customer-notifications', customerId ?? 'guest'],
    queryFn: () => fetchCustomerNotifications(customerId),
    enabled: Boolean(customerId),
    refetchInterval: 30_000,
  });
}

export function useNewsletterSubscribers(enabled: boolean) {
  return useQuery({
    queryKey: ['newsletter-subscribers'],
    queryFn: fetchNewsletterSubscribers,
    enabled,
  });
}
