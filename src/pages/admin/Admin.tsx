import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  Check,
  Loader2,
  Package,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { AdminProductModal } from '@/components/shop/AdminProductModal';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { getPaymentMethod } from '@/config/shop';
import { useOrders, useProducts } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import {
  updateOrderStatusAdmin,
  updateProductAdmin,
  uploadProductImage,
} from '@/lib/dataService';
import { isSupabaseConfigured } from '@/lib/supabase';
import { formatMoney, formatShortDate } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import type { OrderStatus, Product } from '@/types/database';

const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'packed',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

export function AdminPage() {
  useDocumentMeta({ title: 'Owner Admin Portal' });

  const user = useAuthStore((s) => s.user);
  const signInDemo = useAuthStore((s) => s.signInDemo);
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'products' | 'orders'>('products');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [uploadingPhotoForId, setUploadingPhotoForId] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const pendingPhotoProductRef = useRef<Product | null>(null);
  const [draftPriceGhs, setDraftPriceGhs] = useState('');
  const [draftStock, setDraftStock] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const { data: products = [] } = useProducts({ includeInactive: true });
  const { data: orders = [] } = useOrders({ allForAdmin: true, enabled: Boolean(user?.isAdmin) });

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2500);
  }

  function startEdit(p: Product) {
    setEditingId(p.id);
    setDraftPriceGhs((p.price_pesewas / 100).toFixed(2));
    setDraftStock(String(p.stock));
  }

  async function saveEdit(p: Product) {
    const pricePesewas = Math.round(Number(draftPriceGhs) * 100);
    const stock = Number.parseInt(draftStock, 10);
    if (!Number.isFinite(pricePesewas) || pricePesewas < 100 || !Number.isFinite(stock) || stock < 0) {
      showToast('Enter a valid GHS price and stock count');
      return;
    }
    await updateProductAdmin(p.id, { price_pesewas: pricePesewas, stock });
    await queryClient.invalidateQueries({ queryKey: ['products'] });
    setEditingId(null);
    showToast(`Updated ${p.name}`);
  }

  async function toggleActive(p: Product) {
    await updateProductAdmin(p.id, { is_active: !p.is_active });
    await queryClient.invalidateQueries({ queryKey: ['products'] });
    showToast(`${p.name} is now ${!p.is_active ? 'visible' : 'hidden'}`);
  }

  async function handleOrderStatus(orderId: string, nextStatus: OrderStatus) {
    await updateOrderStatusAdmin(orderId, nextStatus);
    await queryClient.invalidateQueries({ queryKey: ['orders'] });
    showToast('Order status updated');
  }

  function triggerPhotoUpload(product: Product) {
    pendingPhotoProductRef.current = product;
    photoInputRef.current?.click();
  }

  async function handleRowPhotoChange(file: File | undefined) {
    const target = pendingPhotoProductRef.current;
    if (!file || !target) return;
    setUploadingPhotoForId(target.id);
    try {
      const publicUrl = await uploadProductImage(file, target.slug);
      const nextImages = [publicUrl, ...target.images.filter((img) => img !== publicUrl)];
      await updateProductAdmin(target.id, { images: nextImages });
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      showToast(`Updated photo for ${target.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Photo upload failed');
    } finally {
      setUploadingPhotoForId(null);
      pendingPhotoProductRef.current = null;
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  }

  if (!user?.isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[#7C5F17]">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="mt-4 font-serif-editorial text-3xl font-semibold">Owner Access Required</h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Product and order management is protected by Supabase Row Level Security (
          <code>admin_users</code> table). Sign in with an admin account to manage De Sista&apos;s.
        </p>
        {!isSupabaseConfigured && (
          <div className="mt-6">
            <Button onClick={() => signInDemo('admin')}>
              <ShieldCheck className="h-4 w-4" />
              Enter Demo Owner Mode
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-border)] pb-6">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone="accent">Owner Portal</Badge>
            {!isSupabaseConfigured && <Badge tone="neutral">Demo Local Storage Mode</Badge>}
          </div>
          <h1 className="mt-2 font-serif-editorial text-3xl font-semibold">
            De Sista&apos;s Shop Management
          </h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Adjust GHS prices, stock levels, product visibility, and Ghana delivery order statuses.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="accent" onClick={() => setCreateModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Product
          </Button>
          <Button
            variant={tab === 'products' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setTab('products')}
          >
            <Store className="h-4 w-4" />
            Products ({products.length})
          </Button>
          <Button
            variant={tab === 'orders' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setTab('orders')}
          >
            <Package className="h-4 w-4" />
            Orders ({orders.length})
          </Button>
        </div>
      </div>

      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={(e) => void handleRowPhotoChange(e.target.files?.[0])}
      />

      <AdminProductModal
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        onCreated={(created) => {
          void queryClient.invalidateQueries({ queryKey: ['products'] });
          showToast(`Published "${created.name}" to your live catalog`);
        }}
      />

      {toast && (
        <div
          role="status"
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--color-success-bg)] px-4 py-2 text-xs font-medium text-[var(--color-success)]"
        >
          <Check className="h-3.5 w-3.5" />
          {toast}
        </div>
      )}

      {tab === 'products' ? (
        <div className="mt-6 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)]/70 text-xs uppercase tracking-wider text-[var(--color-muted)]">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Price (GHS)</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {products.map((p) => {
                const isEditing = editingId === p.id;
                return (
                  <tr key={p.id} className="hover:bg-[var(--color-bg)]/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => triggerPhotoUpload(p)}
                          title="Upload new product photo to Supabase Storage"
                          aria-label={`Upload new photo for ${p.name}`}
                          className="group relative h-11 w-9 shrink-0 cursor-pointer overflow-hidden rounded-md bg-[var(--color-surface-subtle)]"
                        >
                          <img
                            src={p.images[0]}
                            alt=""
                            className="h-full w-full object-cover transition-opacity group-hover:opacity-60"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-[var(--color-ink)]/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
                            {uploadingPhotoForId === p.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Camera className="h-3.5 w-3.5" />
                            )}
                          </span>
                        </button>
                        <div>
                          <p className="font-medium text-[var(--color-ink)]">{p.name}</p>
                          <p className="text-xs text-[var(--color-muted)]">
                            {p.brand} · {p.unit_label}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 capitalize text-xs text-[var(--color-muted)]">
                      {p.category_slug.replace('-', ' ')}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {isEditing ? (
                        <Input
                          type="number"
                          step="0.50"
                          value={draftPriceGhs}
                          onChange={(e) => setDraftPriceGhs(e.target.value)}
                          className="h-9 w-28"
                        />
                      ) : (
                        formatMoney(p.price_pesewas)
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <Input
                          type="number"
                          value={draftStock}
                          onChange={(e) => setDraftStock(e.target.value)}
                          className="h-9 w-20"
                        />
                      ) : (
                        <span>{p.stock}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={p.is_active ? 'success' : 'neutral'}>
                        {p.is_active ? 'Active' : 'Hidden'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {isEditing ? (
                          <>
                            <Button size="sm" onClick={() => void saveEdit(p)}>
                              Save
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                              Cancel
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button size="sm" variant="outline" onClick={() => startEdit(p)}>
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void toggleActive(p)}
                            >
                              {p.is_active ? 'Hide' : 'Publish'}
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-10 text-center text-sm text-[var(--color-muted)]">
              No orders placed yet. Complete a test checkout with MoMo or Cash on Delivery to see it
              appear here immediately.
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-base text-[var(--color-ink)]">
                      {order.order_number} · {order.guest_name}
                    </p>
                    <p className="text-xs text-[var(--color-muted)]">
                      {formatShortDate(order.created_at)} · {order.guest_phone} ·{' '}
                      {getPaymentMethod(order.payment_method).label}
                    </p>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">
                      {order.shipping_address.streetLine}, {order.shipping_address.city},{' '}
                      {order.shipping_address.region}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-serif-editorial text-xl font-semibold text-[var(--color-primary)]">
                      {formatMoney(order.total_pesewas)}
                    </span>
                    <select
                      aria-label={`Order status for ${order.order_number}`}
                      value={order.order_status}
                      onChange={(e) =>
                        void handleOrderStatus(order.id, e.target.value as OrderStatus)
                      }
                      className="h-9 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-2.5 text-xs font-medium capitalize"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.replaceAll('_', ' ')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
