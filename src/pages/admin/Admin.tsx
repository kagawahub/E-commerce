import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Store,
  Tag,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import { AdminAccountsPanel } from '@/components/shop/AdminAccountsPanel';
import { AdminAuditLogPanel } from '@/components/shop/AdminAuditLogPanel';
import { AdminFlashSalesPanel } from '@/components/shop/AdminFlashSalesPanel';
import { AdminInventoryPanel } from '@/components/shop/AdminInventoryPanel';
import { AdminProductModal } from '@/components/shop/AdminProductModal';
import { AdminSubscribersPanel } from '@/components/shop/AdminSubscribersPanel';
import { CashPaymentButton } from '@/components/shop/CashPaymentButton';
import { AdminSettingsPanel } from '@/components/shop/AdminSettingsPanel';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { getPaymentMethod } from '@/config/shop';
import { useAdminAuditLogs, useOrders, useProducts } from '@/hooks/useCatalog';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import {
  deleteProductAdmin,
  updateOrderStatusAdmin,
  updateProductAdmin,
  uploadProductImage,
} from '@/lib/dataService';
import { canTakeCash, isOrderPaid, isReleaseStatus, PAYMENT_STATUS_LABELS } from '@/lib/orderPayment';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { cn, formatDateTime, formatMoney, formatShortDate } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import type { CategorySlug, OrderStatus, Product } from '@/types/database';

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
  const updateOwnPassword = useAuthStore((s) => s.updateOwnPassword);
  const signOut = useAuthStore((s) => s.signOut);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const isOwner = user?.adminRole === 'admin';

  const [tab, setTab] = useState<
    'products' | 'flash_sales' | 'orders' | 'inventory' | 'subscribers' | 'activity' | 'admins' | 'settings'
  >('products');
  const activeTab = !isOwner && tab === 'admins' ? 'products' : tab;

  // Change own password modal state (available to both Owner and Manager)
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [productToEdit, setProductToEdit] = useState<Product | null>(null);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Quick Discount modal state (directly on Products page)
  const [discountTarget, setDiscountTarget] = useState<Product | null>(null);
  const [discountInputGhs, setDiscountInputGhs] = useState('');
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [savingDiscount, setSavingDiscount] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState<'all' | CategorySlug>('all');

  const [uploadingPhotoForId, setUploadingPhotoForId] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const pendingPhotoProductRef = useRef<Product | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const { data: products = [] } = useProducts({ includeInactive: true });
  const { data: orders = [] } = useOrders({ allForAdmin: true, enabled: Boolean(user?.isAdmin) });
  const { data: auditLogs = [] } = useAdminAuditLogs(Boolean(user?.isAdmin));

  // Instant real-time sync across every Admin section (Orders, Products, Flash Sales,
  // Inventory, Subscribers, Activity Log, Admins, and Site Settings) via Supabase Realtime.
  useEffect(() => {
    const client = supabase;
    if (!user?.isAdmin || !isSupabaseConfigured || !client) return;

    const channel = client
      .channel('admin-portal-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['orders', 'admin'] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['products'] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'flash_sale_config' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['flash-sales'] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'flash_sale_items' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['flash-sales'] });
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'inventory_movements' },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['inventory-movements'] });
          void queryClient.invalidateQueries({ queryKey: ['products'] });
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'newsletter_subscribers' },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['newsletter-subscribers'] });
        },
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_audit_logs' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_users' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['admin-accounts'] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['site-settings'] });
      })
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [user?.isAdmin, queryClient]);

  // Count of non-cancelled orders shown on the Orders tab label
  const nonCancelledOrdersCount = useMemo(
    () => orders.filter((o) => o.order_status !== 'cancelled').length,
    [orders],
  );

  // Count of actionable new orders (Paid or Cash-at-Pickup orders still Pending/Confirmed).
  // Abandoned unpaid Paystack attempts and cancelled orders do not trigger the badge.
  const newOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          (o.order_status === 'pending' || o.order_status === 'confirmed') &&
          (isOrderPaid(o) || o.payment_status === 'cod_due'),
      ).length,
    [orders],
  );

  // Latest audit entry per product id so every product row shows who last modified it and when
  const latestAuditByProductId = useMemo(() => {
    const map = new Map<string, (typeof auditLogs)[number]>();
    for (const log of auditLogs) {
      if (log.target_id && !map.has(log.target_id)) {
        map.set(log.target_id, log);
      }
    }
    return map;
  }, [auditLogs]);

  /** The database logs each product change, so both lists go stale together. */
  async function refreshProducts() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['products'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] }),
    ]);
  }

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (deptFilter !== 'all' && p.category_slug !== deptFilter) return false;
      if (!q) return true;
      return `${p.name} ${p.brand} ${p.unit_label}`.toLowerCase().includes(q);
    });
  }, [products, searchQuery, deptFilter]);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  }

  function openCreateModal() {
    setProductToEdit(null);
    setModalOpen(true);
  }

  function openEditModal(product: Product) {
    setProductToEdit(product);
    setModalOpen(true);
  }

  function openDiscountModal(product: Product) {
    setDiscountTarget(product);
    setDiscountInputGhs(
      typeof product.discount_price_pesewas === 'number' && product.discount_price_pesewas > 0
        ? (product.discount_price_pesewas / 100).toFixed(2)
        : ((product.price_pesewas * 0.85) / 100).toFixed(2),
    );
    setDiscountError(null);
  }

  async function handleSaveQuickDiscount(clearDiscount = false) {
    if (!discountTarget) return;
    setDiscountError(null);
    let nextPesewas: number | null = null;

    if (!clearDiscount) {
      const numeric = Number(discountInputGhs);
      const pesewas = Math.round(numeric * 100);
      if (!Number.isFinite(numeric) || pesewas <= 0) {
        setDiscountError('Enter a valid discounted price in GHS.');
        return;
      }
      if (pesewas >= discountTarget.price_pesewas) {
        setDiscountError(
          `Discount price must be below ${formatMoney(discountTarget.price_pesewas)}.`,
        );
        return;
      }
      nextPesewas = pesewas;
    }

    setSavingDiscount(true);
    try {
      await updateProductAdmin(discountTarget.id, { discount_price_pesewas: nextPesewas });
      await refreshProducts();
      showToast(
        nextPesewas === null
          ? `Removed discount from "${discountTarget.name}"`
          : `Set discount on "${discountTarget.name}" to ${formatMoney(nextPesewas)}`,
      );
      setDiscountTarget(null);
    } catch (err) {
      setDiscountError(err instanceof Error ? err.message : 'Unable to save discount');
    } finally {
      setSavingDiscount(false);
    }
  }

  async function toggleActive(p: Product) {
    const nextActive = !p.is_active;
    await updateProductAdmin(p.id, { is_active: nextActive });
    await refreshProducts();
    showToast(`${p.name} is now ${nextActive ? 'visible' : 'hidden'}`);
  }

  async function confirmDeleteProduct() {
    if (!productToDelete) return;
    setDeleting(true);
    try {
      const target = productToDelete;
      await deleteProductAdmin(target.id);
      await refreshProducts();
      showToast(`Deleted "${target.name}"`);
      setProductToDelete(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete product');
    } finally {
      setDeleting(false);
    }
  }

  async function handleOrderStatus(orderId: string, nextStatus: OrderStatus) {
    try {
      await updateOrderStatusAdmin(orderId, nextStatus);
      showToast('Order status updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update order status');
    }
    await queryClient.invalidateQueries({ queryKey: ['orders'] });
  }

  async function handleCashPaid(orderNumber: string) {
    await queryClient.invalidateQueries({ queryKey: ['orders'] });
    showToast(`${orderNumber} marked as paid in cash`);
  }

  async function handleChangeOwnPassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('Passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await updateOwnPassword(newPassword);
      if (res.error) {
        setPwError(res.error);
      } else {
        setPwModalOpen(false);
        setNewPassword('');
        setConfirmNewPassword('');
        showToast(res.message ?? 'Password updated successfully.');
      }
    } finally {
      setSavingPassword(false);
    }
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
      await refreshProducts();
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
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-primary)]">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="mt-4 font-serif-editorial text-3xl font-semibold">Owner Access Required</h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          Product and order management is protected by Supabase Row Level Security (
          <code>admin_users</code> table). Sign in with an admin account to manage De Sista&apos;s.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {!user && (
            <Link to="/login?redirect=/admin">
              <Button>
                <ShieldCheck className="h-4 w-4" />
                Sign In as Admin
              </Button>
            </Link>
          )}
          {!isSupabaseConfigured && (
            <Button variant="outline" onClick={() => signInDemo('admin')}>
              <ShieldCheck className="h-4 w-4" />
              Enter Demo Owner Mode
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="space-y-5 border-b border-[var(--color-border)] pb-5">
        {/* Top Row: Portal Title + Account Actions */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">{isOwner ? 'Owner Portal' : 'Manager Portal'}</Badge>
              {isSupabaseConfigured ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#86EFAC] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#14532D]">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#22C55E]" />
                  Live Real-Time
                </span>
              ) : (
                <Badge tone="neutral">Demo Local Storage Mode</Badge>
              )}
            </div>
            <h1 className="mt-2 font-serif-editorial text-3xl font-semibold">
              De Sista&apos;s Shop Management
            </h1>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              Add, edit, upload photos, adjust GHS prices &amp; stock, delete sample goods, and
              track Ghana orders.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPwError(null);
                setNewPassword('');
                setConfirmNewPassword('');
                setPwModalOpen(true);
              }}
            >
              <KeyRound className="h-4 w-4" />
              Reset Password
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void signOut().then(() => navigate('/login', { replace: true }));
              }}
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>

        {/* Second Row: Clean Aligned Portal Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Admin sections">
          <Button
            variant={activeTab === 'products' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setTab('products')}
          >
            <Store className="h-4 w-4" />
            Products ({products.length})
          </Button>
          <Button
            variant={activeTab === 'flash_sales' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setTab('flash_sales')}
          >
            <Zap className="h-4 w-4" />
            Flash Sales
          </Button>
          <Button
            variant={activeTab === 'orders' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setTab('orders')}
            className="relative"
          >
            <Package className="h-4 w-4" />
            Orders ({nonCancelledOrdersCount})
            {newOrdersCount > 0 && (
              <span
                title={`${newOrdersCount} new ${newOrdersCount === 1 ? 'order' : 'orders'} to process`}
                aria-label={`${newOrdersCount} new orders to process`}
                className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white shadow-sm ring-2 ring-white"
              >
                {newOrdersCount > 99 ? '99+' : newOrdersCount}
              </span>
            )}
          </Button>
          <Button
            variant={activeTab === 'inventory' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setTab('inventory')}
          >
            <BarChart3 className="h-4 w-4" />
            Inventory
          </Button>
          <Button
            variant={activeTab === 'subscribers' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setTab('subscribers')}
          >
            <Mail className="h-4 w-4" />
            Subscribers
          </Button>
          <Button
            variant={activeTab === 'activity' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setTab('activity')}
          >
            <History className="h-4 w-4" />
            Activity Log
          </Button>
          {isOwner && (
            <Button
              variant={activeTab === 'admins' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setTab('admins')}
            >
              <Users className="h-4 w-4" />
              Admins
            </Button>
          )}
          <Button
            variant={activeTab === 'settings' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setTab('settings')}
          >
            <Sliders className="h-4 w-4" />
            Site Settings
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

      {/* Create / Full Edit Modal */}
      <AdminProductModal
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) setProductToEdit(null);
        }}
        productToEdit={productToEdit}
        onSaved={(saved, mode) => {
          void refreshProducts();
          showToast(
            mode === 'edit'
              ? `Saved changes to "${saved.name}"`
              : `Published "${saved.name}" to your live catalog`,
          );
        }}
      />

      {/* Self-Service Password Reset Modal (for Manager & Owner) */}
      <Dialog.Root open={pwModalOpen} onOpenChange={setPwModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[var(--color-ink)]/45 backdrop-blur-[2px]" />
          <Dialog.Content
            aria-describedby="change-own-pw-desc"
            className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-2xl focus:outline-none"
          >
            <Dialog.Title className="font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
              Reset Your Password
            </Dialog.Title>
            <p id="change-own-pw-desc" className="mt-1 text-xs text-[var(--color-muted)]">
              Set a new password for <strong>{user.email}</strong> (minimum 8 characters).
            </p>

            <form onSubmit={(e) => void handleChangeOwnPassword(e)} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                  New Password *
                </label>
                <div className="relative">
                  <Input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="pr-10"
                    minLength={8}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-[var(--color-muted)]"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                  Confirm New Password *
                </label>
                <Input
                  type={showNewPassword ? 'text' : 'password'}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  minLength={8}
                  required
                />
              </div>

              {pwError && (
                <p className="rounded-[var(--radius-sm)] bg-[var(--color-danger-bg)] px-3 py-2 text-xs text-[var(--color-danger)]">
                  {pwError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPwModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={savingPassword}>
                  {savingPassword ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Updating…
                    </>
                  ) : (
                    'Update Password'
                  )}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Quick Item Discount Dialog */}
      <Dialog.Root
        open={Boolean(discountTarget)}
        onOpenChange={(open) => {
          if (!open && !savingDiscount) setDiscountTarget(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[var(--color-ink)]/45 backdrop-blur-[2px]" />
          <Dialog.Content
            aria-describedby="quick-discount-desc"
            className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-2xl focus:outline-none"
          >
            <Dialog.Title className="flex items-center gap-2 font-serif-editorial text-xl font-semibold text-[var(--color-heading)]">
              <Tag className="h-5 w-5 text-[var(--color-primary)]" />
              Item Discount
            </Dialog.Title>
            <p id="quick-discount-desc" className="mt-1 text-xs text-[var(--color-muted)]">
              Set a regular discount for <strong>{discountTarget?.name}</strong> (Regular price:{' '}
              <strong>{discountTarget ? formatMoney(discountTarget.price_pesewas) : ''}</strong>).
              This shows directly on the item across the shop without a separate banner.
            </p>

            {discountTarget && (
              <div className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="quick-discount-input"
                    className="text-xs font-semibold text-[var(--color-heading)]"
                  >
                    Discounted Price (GHS ₵)
                  </label>
                  <Input
                    id="quick-discount-input"
                    type="number"
                    step="0.50"
                    min="0.50"
                    value={discountInputGhs}
                    onChange={(e) => setDiscountInputGhs(e.target.value)}
                    placeholder="e.g. 65.00"
                    className="mt-1"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[10, 15, 20, 30, 50].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() =>
                        setDiscountInputGhs(
                          (
                            Math.max(50, Math.round(discountTarget.price_pesewas * (1 - pct / 100))) /
                            100
                          ).toFixed(2),
                        )
                      }
                      className="cursor-pointer rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1 text-xs font-semibold text-[var(--color-primary)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary-soft)]"
                    >
                      -{pct}%
                    </button>
                  ))}
                </div>

                {Number(discountInputGhs) > 0 &&
                  Math.round(Number(discountInputGhs) * 100) < discountTarget.price_pesewas && (
                    <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[#86EFAC] bg-[#F0FDF4] px-3.5 py-2 text-xs">
                      <span>
                        <span className="text-[var(--color-muted)] line-through">
                          {formatMoney(discountTarget.price_pesewas)}
                        </span>{' '}
                        →{' '}
                        <strong className="text-sm text-[#14532D]">
                          {formatMoney(Math.round(Number(discountInputGhs) * 100))}
                        </strong>
                      </span>
                      <span className="rounded bg-[#16A34A] px-1.5 py-0.5 text-[11px] font-bold text-white">
                        -
                        {Math.max(
                          1,
                          Math.round(
                            ((discountTarget.price_pesewas -
                              Math.round(Number(discountInputGhs) * 100)) /
                              discountTarget.price_pesewas) *
                              100,
                          ),
                        )}
                        %
                      </span>
                    </div>
                  )}

                {discountError && (
                  <p className="rounded-[var(--radius-sm)] bg-[var(--color-danger-bg)] px-3 py-2 text-xs text-[var(--color-danger)]">
                    {discountError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  {typeof discountTarget.discount_price_pesewas === 'number' &&
                  discountTarget.discount_price_pesewas > 0 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={savingDiscount}
                      onClick={() => void handleSaveQuickDiscount(true)}
                    >
                      Remove Discount
                    </Button>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={savingDiscount}
                      onClick={() => setDiscountTarget(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingDiscount}
                      onClick={() => void handleSaveQuickDiscount(false)}
                    >
                      {savingDiscount ? 'Saving…' : 'Apply Discount'}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Delete Confirmation Dialog */}
      <Dialog.Root
        open={Boolean(productToDelete)}
        onOpenChange={(open) => (!open ? setProductToDelete(null) : undefined)}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[var(--color-ink)]/45 backdrop-blur-[2px]" />
          <Dialog.Content
            aria-describedby="delete-product-desc"
            className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-2xl focus:outline-none"
          >
            <Dialog.Title className="font-serif-editorial text-xl font-semibold text-[var(--color-ink)]">
              Delete Product?
            </Dialog.Title>
            <p id="delete-product-desc" className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
              Are you sure you want to permanently remove{' '}
              <strong className="text-[var(--color-ink)]">{productToDelete?.name}</strong> from your
              store? Past customer orders remain safely preserved.
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setProductToDelete(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-[#DC2626] text-white hover:bg-[#B91C1C]"
                disabled={deleting}
                onClick={() => void confirmDeleteProduct()}
              >
                {deleting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Deleting…
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Permanently
                  </>
                )}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {toast && (
        <div
          role="status"
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--color-success-bg)] px-4 py-2 text-xs font-medium text-[var(--color-success)]"
        >
          <Check className="h-3.5 w-3.5" />
          {toast}
        </div>
      )}

      {activeTab === 'products' && (
        <div className="mt-6 space-y-4">
          {/* Search, Department Filter & Add Product CTA */}
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[var(--color-muted)]" />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search products or brands…"
                  className="pl-9"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'food', label: 'Food' },
                    { id: 'wine', label: 'Drinks' },
                    { id: 'laundry', label: 'Laundry' },
                    { id: 'body-essentials', label: 'Body' },
                    { id: 'gadgets', label: 'Gadgets' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDeptFilter(item.id)}
                    className={cn(
                      'cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                      deptFilter === item.id
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-primary)]',
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <Button
              size="sm"
              variant="accent"
              onClick={openCreateModal}
              className="shrink-0 rounded-full px-5"
            >
              <Plus className="h-4 w-4" />
              Add Product
            </Button>
          </div>

          {/* Mobile product cards (phones & small tablets) */}
          <div className="space-y-3 md:hidden">
            {filteredProducts.length === 0 ? (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center text-sm text-[var(--color-muted)]">
                No matching products found.
              </div>
            ) : (
              filteredProducts.map((p) => (
                <div
                  key={p.id}
                  className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => triggerPhotoUpload(p)}
                      aria-label={`Upload new photo for ${p.name}`}
                      className="relative h-16 w-14 shrink-0 cursor-pointer overflow-hidden rounded-md bg-[var(--color-surface-subtle)]"
                    >
                      <img src={p.images[0]} alt="" className="h-full w-full object-cover" />
                      <span className="absolute inset-x-0 bottom-0 flex items-center justify-center bg-[var(--color-ink)]/55 py-0.5 text-white">
                        {uploadingPhotoForId === p.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Camera className="h-3 w-3" />
                        )}
                      </span>
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold text-[var(--color-ink)]">{p.name}</p>
                      <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                        {p.brand}
                        {p.unit_label ? ` · ${p.unit_label}` : ''}
                      </p>
                      <p className="mt-0.5 text-xs capitalize text-[var(--color-muted)]">
                        {p.category_slug.replace('-', ' ')}
                      </p>
                      {latestAuditByProductId.get(p.id) && (
                        <p className="mt-1 text-[11px] text-[var(--color-muted)]">
                          Last change: <strong>{latestAuditByProductId.get(p.id)!.actor_name}</strong> ·{' '}
                          {formatDateTime(latestAuditByProductId.get(p.id)!.created_at)}
                        </p>
                      )}
                    </div>
                    <Badge tone={p.is_active ? 'success' : 'neutral'}>
                      {p.is_active ? 'Active' : 'Hidden'}
                    </Badge>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-[var(--color-border)] pt-3">
                    <div>
                      {typeof p.discount_price_pesewas === 'number' &&
                      p.discount_price_pesewas > 0 &&
                      p.discount_price_pesewas < p.price_pesewas ? (
                        <div>
                          <p className="text-base font-bold text-[var(--color-primary)]">
                            {formatMoney(p.discount_price_pesewas)}
                          </p>
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <span className="text-[var(--color-muted)] line-through">
                              {formatMoney(p.price_pesewas)}
                            </span>
                            <span className="rounded bg-[#16A34A] px-1 py-0.5 text-[10px] font-bold text-white">
                              -
                              {Math.max(
                                1,
                                Math.round(
                                  ((p.price_pesewas - p.discount_price_pesewas) / p.price_pesewas) *
                                    100,
                                ),
                              )}
                              %
                            </span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-base font-bold text-[var(--color-primary)]">
                          {formatMoney(p.price_pesewas)}
                        </p>
                      )}
                      <p className="text-xs text-[var(--color-muted)]">{p.stock} in stock</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => openDiscountModal(p)}>
                        <Tag className="h-3.5 w-3.5" />
                        Discount
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => openEditModal(p)}>
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void toggleActive(p)}>
                        {p.is_active ? 'Hide' : 'Publish'}
                      </Button>
                      <button
                        type="button"
                        onClick={() => setProductToDelete(p)}
                        aria-label={`Delete ${p.name}`}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-muted)] hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Product Table (tablet & desktop) */}
          <div className="hidden overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] md:block">
            <table className="w-full min-w-[740px] text-left text-sm">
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
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-[var(--color-muted)]">
                      No matching products found.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-[var(--color-bg)]/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => triggerPhotoUpload(p)}
                            title="Click to replace photo via Supabase Storage"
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
                              {p.brand}
                              {p.unit_label ? ` · ${p.unit_label}` : ''}
                            </p>
                            {latestAuditByProductId.get(p.id) && (
                              <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                                Last change:{' '}
                                <strong className="text-[var(--color-ink)]">
                                  {latestAuditByProductId.get(p.id)!.actor_name}
                                </strong>{' '}
                                · {formatDateTime(latestAuditByProductId.get(p.id)!.created_at)}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs capitalize text-[var(--color-muted)]">
                        {p.category_slug.replace('-', ' ')}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {typeof p.discount_price_pesewas === 'number' &&
                        p.discount_price_pesewas > 0 &&
                        p.discount_price_pesewas < p.price_pesewas ? (
                          <div>
                            <span className="font-bold text-[var(--color-primary)]">
                              {formatMoney(p.discount_price_pesewas)}
                            </span>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                              <span className="text-[var(--color-muted)] line-through">
                                {formatMoney(p.price_pesewas)}
                              </span>
                              <span className="rounded bg-[#16A34A] px-1 py-0.5 text-[10px] font-bold text-white">
                                -
                                {Math.max(
                                  1,
                                  Math.round(
                                    ((p.price_pesewas - p.discount_price_pesewas) /
                                      p.price_pesewas) *
                                      100,
                                  ),
                                )}
                                %
                              </span>
                            </div>
                          </div>
                        ) : (
                          formatMoney(p.price_pesewas)
                        )}
                      </td>
                      <td className="px-4 py-3">{p.stock}</td>
                      <td className="px-4 py-3">
                        <Badge tone={p.is_active ? 'success' : 'neutral'}>
                          {p.is_active ? 'Active' : 'Hidden'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => openDiscountModal(p)}>
                            <Tag className="h-3.5 w-3.5" />
                            Discount
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => openEditModal(p)}>
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void toggleActive(p)}
                          >
                            {p.is_active ? 'Hide' : 'Publish'}
                          </Button>
                          <button
                            type="button"
                            onClick={() => setProductToDelete(p)}
                            title={`Delete ${p.name}`}
                            aria-label={`Delete ${p.name}`}
                            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-muted)] transition-colors hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger)]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--color-muted)]">
              Check payment and live buyer pickup confirmations before releasing parcels at Agblezaa, Spintex.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void queryClient.invalidateQueries({ queryKey: ['orders'] })}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Orders
            </Button>
          </div>
          {orders.length === 0 ? (
            <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-10 text-center text-sm text-[var(--color-muted)]">
              No orders placed yet. Complete a test checkout with MoMo or Cash on Delivery to see it
              appear here immediately.
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className={cn(
                  'min-w-0 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5',
                  order.order_status === 'cancelled' && 'opacity-70',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 break-words">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-base font-semibold text-[var(--color-ink)]">
                        {order.order_number} · {order.guest_name}
                      </p>
                      {order.order_status === 'cancelled' && !isOrderPaid(order) ? (
                        <Badge tone="neutral">Cancelled</Badge>
                      ) : (
                        <Badge tone={isOrderPaid(order) ? 'success' : 'warning'}>
                          {PAYMENT_STATUS_LABELS[order.payment_status]}
                        </Badge>
                      )}
                      {!isOrderPaid(order) &&
                        order.stock_status === 'released' &&
                        order.order_status !== 'cancelled' && (
                          <Badge tone="warning">
                            <Clock className="h-3 w-3" />
                            Hold Ended, Items Back on Sale
                          </Badge>
                        )}
                      {isOrderPaid(order) && order.stock_status === 'short' && (
                        <Badge tone="warning">
                          <ShieldAlert className="h-3 w-3" />
                          Paid, but Out of Stock
                        </Badge>
                      )}
                      {order.shipping_zone_id === 'accra-pickup' &&
                        order.order_status !== 'delivered' &&
                        order.order_status !== 'cancelled' &&
                        (!isOrderPaid(order) || order.stock_status === 'short' ? (
                          <Badge tone="warning">
                            <ShieldAlert className="h-3 w-3" />
                            Do Not Release
                          </Badge>
                        ) : order.pickup_confirmed ? (
                          <Badge tone="success">
                            <CheckCircle2 className="h-3 w-3" />
                            Buyer Confirmed Pickup — Safe to Release
                          </Badge>
                        ) : (
                          <Badge tone="warning">
                            <Clock className="h-3 w-3" />
                            Awaiting Buyer Pickup Confirmation
                          </Badge>
                        ))}
                      {order.pickup_code &&
                        order.order_status !== 'delivered' &&
                        order.order_status !== 'cancelled' && (
                          <Badge tone="neutral">Code: {order.pickup_code}</Badge>
                        )}
                    </div>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">
                      {formatShortDate(order.created_at)} · {order.guest_phone} ·{' '}
                      {getPaymentMethod(order.payment_method).label}
                    </p>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">
                      {order.shipping_address.streetLine}, {order.shipping_address.city},{' '}
                      {order.shipping_address.region}
                    </p>
                    {order.notes && (
                      <p className="mt-1 text-xs font-medium text-[var(--color-primary)]">
                        Note: {order.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {canTakeCash(order) && (
                      <CashPaymentButton
                        order={order}
                        onPaid={() => void handleCashPaid(order.order_number)}
                      />
                    )}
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
                        <option
                          key={st}
                          value={st}
                          disabled={
                            isReleaseStatus(st) && !isOrderPaid(order) && st !== order.order_status
                          }
                        >
                          {st.replaceAll('_', ' ')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <ul
                  aria-label={`Items to pack for ${order.order_number}`}
                  className="mt-3 space-y-1 border-t border-[var(--color-border)] pt-3 text-sm text-[var(--color-ink)]"
                >
                  {order.items.map((item) => (
                    <li key={item.id} className="flex justify-between gap-3">
                      <span className="min-w-0 break-words">
                        <strong>{item.quantity} ×</strong> {item.product_name}
                        {item.unit_label && (
                          <span className="text-[var(--color-muted)]"> · {item.unit_label}</span>
                        )}
                      </span>
                      <span className="shrink-0 text-[var(--color-muted)]">
                        {formatMoney(item.line_total_pesewas)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'flash_sales' && (
        <AdminFlashSalesPanel products={products} onToast={showToast} />
      )}

      {activeTab === 'inventory' && (
        <AdminInventoryPanel products={products} orders={orders} onToast={showToast} />
      )}

      {activeTab === 'subscribers' && <AdminSubscribersPanel onToast={showToast} />}

      {activeTab === 'activity' && <AdminAuditLogPanel />}

      {isOwner && activeTab === 'admins' && <AdminAccountsPanel onToast={showToast} />}

      {activeTab === 'settings' && <AdminSettingsPanel onToast={showToast} />}
    </div>
  );
}
