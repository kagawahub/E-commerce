import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  BarChart3,
  Boxes,
  Calendar,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  Store,
  TrendingUp,
} from 'lucide-react';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { useInventoryMovements } from '@/hooks/useCatalog';
import {
  logAdminAudit,
  recordInventoryMovement,
  revertInventoryMovement,
} from '@/lib/dataService';
import { isOrderPaid } from '@/lib/orderPayment';
import { cn, formatDateTime, formatMoney } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import type {
  InventoryMovement,
  InventoryPaymentMethod,
  Order,
  Product,
} from '@/types/database';

type PeriodKey = 'week' | 'month' | 'year' | 'all';

interface AdminInventoryPanelProps {
  products: Product[];
  orders: Order[];
  onToast: (message: string) => void;
}

const PAYMENT_METHOD_LABELS: Record<InventoryPaymentMethod, string> = {
  cash: 'Cash',
  momo_mtn: 'MTN MoMo',
  momo_telecel: 'Telecel Cash',
  momo_airteltigo: 'AT Money',
  card: 'Card',
  none: '—',
};

function getPeriodStart(period: PeriodKey): Date | null {
  const now = new Date();
  if (period === 'week') {
    const start = new Date(now);
    start.setDate(now.getDate() - 7);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  if (period === 'month') {
    return new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  }
  if (period === 'year') {
    return new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
  }
  return null;
}

export function AdminInventoryPanel({ products, orders, onToast }: AdminInventoryPanelProps) {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const { data: movements = [], isLoading: movementsLoading } = useInventoryMovements(true);

  const [period, setPeriod] = useState<PeriodKey>('month');
  const [actionMode, setActionMode] = useState<'walk_in' | 'stock_adjust'>('walk_in');
  const [tableView, setTableView] = useState<'sold' | 'all_stock'>('sold');

  // Walk-in sale form state
  const [productSearch, setProductSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id ?? '');
  const [saleQty, setSaleQty] = useState('1');
  const [customUnitGhs, setCustomUnitGhs] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<InventoryPaymentMethod>('cash');
  const [buyerName, setBuyerName] = useState('');
  const [saleNote, setSaleNote] = useState('');

  // Manual stock adjust form state
  const [adjustDirection, setAdjustDirection] = useState<'restock' | 'adjustment_out'>('restock');
  const [adjustQty, setAdjustQty] = useState('5');
  const [adjustNote, setAdjustNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [quickBusyId, setQuickBusyId] = useState<string | null>(null);
  const [undoBusyId, setUndoBusyId] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      `${p.name} ${p.brand} ${p.category_slug} ${p.unit_label}`.toLowerCase().includes(q),
    );
  }, [products, productSearch]);

  const activeProductId = filteredProducts.some((p) => p.id === selectedProductId)
    ? selectedProductId
    : (filteredProducts[0]?.id ?? '');
  const selectedProduct = products.find((p) => p.id === activeProductId) ?? null;

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  // Period filtering & analytics aggregation
  const analytics = useMemo(() => {
    const startDate = getPeriodStart(period);
    const inPeriod = (iso: string) => {
      if (!startDate) return true;
      const d = new Date(iso);
      return !Number.isNaN(d.getTime()) && d >= startDate;
    };

    const validOrders = orders.filter(
      (o) => isOrderPaid(o) && o.order_status !== 'cancelled' && inPeriod(o.created_at),
    );
    const periodMovements = movements.filter((m) => inPeriod(m.created_at));
    const walkInSales = periodMovements.filter((m) => m.movement_type === 'walk_in_sale');

    let onlineRevenuePesewas = 0;
    let onlineUnitsSold = 0;
    let walkInRevenuePesewas = 0;
    let walkInUnitsSold = 0;

    interface AggregatedItem {
      key: string;
      productId: string | null;
      productName: string;
      onlineQty: number;
      walkInQty: number;
      totalQty: number;
      revenuePesewas: number;
      currentStock: number | null;
    }

    const byItem = new Map<string, AggregatedItem>();

    function getOrCreate(productId: string | null, productName: string): AggregatedItem {
      const key = productId ?? `name:${productName.toLowerCase()}`;
      const existing = byItem.get(key);
      if (existing) return existing;
      const liveProd = productId ? productMap.get(productId) : undefined;
      const created: AggregatedItem = {
        key,
        productId,
        productName: liveProd?.name ?? productName,
        onlineQty: 0,
        walkInQty: 0,
        totalQty: 0,
        revenuePesewas: 0,
        currentStock: liveProd ? liveProd.stock : null,
      };
      byItem.set(key, created);
      return created;
    }

    for (const order of validOrders) {
      onlineRevenuePesewas += order.total_pesewas;
      for (const item of order.items ?? []) {
        onlineUnitsSold += item.quantity;
        const agg = getOrCreate(item.product_id, item.product_name);
        agg.onlineQty += item.quantity;
        agg.totalQty += item.quantity;
        agg.revenuePesewas += item.line_total_pesewas;
      }
    }

    for (const sale of walkInSales) {
      const qty = Math.abs(sale.quantity_delta);
      walkInUnitsSold += qty;
      walkInRevenuePesewas += sale.total_pesewas;
      const agg = getOrCreate(sale.product_id, sale.product_name);
      agg.walkInQty += qty;
      agg.totalQty += qty;
      agg.revenuePesewas += sale.total_pesewas;
    }

    const soldItems = Array.from(byItem.values()).sort(
      (a, b) => b.revenuePesewas - a.revenuePesewas || b.totalQty - a.totalQty,
    );

    const totalStockUnits = products.reduce((sum, p) => sum + Math.max(0, p.stock), 0);
    const lowStockCount = products.filter((p) => p.stock > 0 && p.stock <= 5).length;
    const outOfStockCount = products.filter((p) => p.stock <= 0).length;

    return {
      onlineRevenuePesewas,
      walkInRevenuePesewas,
      totalRevenuePesewas: onlineRevenuePesewas + walkInRevenuePesewas,
      onlineUnitsSold,
      walkInUnitsSold,
      totalUnitsSold: onlineUnitsSold + walkInUnitsSold,
      walkInSaleCount: walkInSales.length,
      onlineOrderCount: validOrders.length,
      soldItems,
      periodMovements,
      totalStockUnits,
      lowStockCount,
      outOfStockCount,
    };
  }, [orders, movements, period, products, productMap]);

  const parsedSaleQty = Math.max(1, Math.floor(Number(saleQty) || 0));
  const effectiveUnitPricePesewas =
    customUnitGhs.trim() !== '' && Number.isFinite(Number(customUnitGhs))
      ? Math.max(0, Math.round(Number(customUnitGhs) * 100))
      : (selectedProduct?.price_pesewas ?? 0);
  const estimatedSaleTotal = effectiveUnitPricePesewas * parsedSaleQty;
  const parsedAdjustQty = Math.max(1, Math.floor(Number(adjustQty) || 0));

  async function refreshInventoryCaches() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['products'] }),
      queryClient.invalidateQueries({ queryKey: ['inventory-movements'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] }),
    ]);
  }

  async function handleWalkInSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!selectedProduct) {
      setFormError('Select a product first.');
      return;
    }
    if (parsedSaleQty > selectedProduct.stock) {
      setFormError(`Only ${selectedProduct.stock} units currently in stock.`);
      return;
    }

    setSubmitting(true);
    try {
      const { nextStock } = await recordInventoryMovement({
        productId: selectedProduct.id,
        movementType: 'walk_in_sale',
        quantity: parsedSaleQty,
        unitPricePesewas: effectiveUnitPricePesewas,
        paymentMethod,
        buyerName: buyerName.trim() || 'Walk-in Buyer',
        notes: saleNote.trim(),
        recordedBy: user?.id ?? null,
        recordedByName: user?.fullName || user?.email || 'Admin',
      });
      await logAdminAudit({
        actorId: user?.id ?? null,
        actorName: user?.fullName || user?.email || 'Admin',
        actorEmail: user?.email ?? '',
        actorRole: user?.adminRole === 'manager' ? 'manager' : 'admin',
        action: 'walk_in_sale_logged',
        targetType: 'inventory',
        targetId: selectedProduct.id,
        targetName: selectedProduct.name,
        summary: `Walk-in sale: -${parsedSaleQty} units (${formatMoney(estimatedSaleTotal)} via ${PAYMENT_METHOD_LABELS[paymentMethod]}). Stock ${selectedProduct.stock} → ${nextStock}.`,
        metadata: { quantity: parsedSaleQty, total_pesewas: estimatedSaleTotal, next_stock: nextStock },
      });
      await refreshInventoryCaches();
      setSaleQty('1');
      setCustomUnitGhs('');
      setBuyerName('');
      setSaleNote('');
      onToast(
        `Logged walk-in sale: ${parsedSaleQty} × ${selectedProduct.name} (${formatMoney(estimatedSaleTotal)}). Remaining stock: ${nextStock}.`,
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to log walk-in sale');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStockAdjustSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!selectedProduct) {
      setFormError('Select a product first.');
      return;
    }
    if (adjustDirection === 'adjustment_out' && parsedAdjustQty > selectedProduct.stock) {
      setFormError(`Only ${selectedProduct.stock} units currently in stock.`);
      return;
    }

    setSubmitting(true);
    try {
      const { nextStock } = await recordInventoryMovement({
        productId: selectedProduct.id,
        movementType: adjustDirection,
        quantity: parsedAdjustQty,
        notes:
          adjustNote.trim() ||
          (adjustDirection === 'restock' ? 'Manual restock added' : 'Manual stock deduction'),
        recordedBy: user?.id ?? null,
        recordedByName: user?.fullName || user?.email || 'Admin',
      });
      await logAdminAudit({
        actorId: user?.id ?? null,
        actorName: user?.fullName || user?.email || 'Admin',
        actorEmail: user?.email ?? '',
        actorRole: user?.adminRole === 'manager' ? 'manager' : 'admin',
        action: adjustDirection === 'restock' ? 'stock_added' : 'stock_subtracted',
        targetType: 'inventory',
        targetId: selectedProduct.id,
        targetName: selectedProduct.name,
        summary: `${adjustDirection === 'restock' ? `Added +${parsedAdjustQty}` : `Subtracted -${parsedAdjustQty}`} units (stock ${selectedProduct.stock} → ${nextStock})${adjustNote.trim() ? ` · ${adjustNote.trim()}` : ''}`,
        metadata: {
          delta: adjustDirection === 'restock' ? parsedAdjustQty : -parsedAdjustQty,
          next_stock: nextStock,
        },
      });
      await refreshInventoryCaches();
      setAdjustQty('5');
      setAdjustNote('');
      onToast(
        `${adjustDirection === 'restock' ? 'Added' : 'Subtracted'} ${parsedAdjustQty} units for ${selectedProduct.name}. New stock: ${nextStock}.`,
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to adjust stock');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickDelta(product: Product, delta: 1 | -1) {
    if (delta < 0 && product.stock <= 0) {
      onToast(`${product.name} is already at 0 stock.`);
      return;
    }
    setQuickBusyId(product.id);
    try {
      const { nextStock } = await recordInventoryMovement({
        productId: product.id,
        movementType: delta > 0 ? 'restock' : 'adjustment_out',
        quantity: 1,
        notes: delta > 0 ? 'Quick +1 restock' : 'Quick -1 stock adjustment',
        recordedBy: user?.id ?? null,
        recordedByName: user?.fullName || user?.email || 'Admin',
      });
      await logAdminAudit({
        actorId: user?.id ?? null,
        actorName: user?.fullName || user?.email || 'Admin',
        actorEmail: user?.email ?? '',
        actorRole: user?.adminRole === 'manager' ? 'manager' : 'admin',
        action: delta > 0 ? 'stock_added' : 'stock_subtracted',
        targetType: 'inventory',
        targetId: product.id,
        targetName: product.name,
        summary: `Quick ${delta > 0 ? '+1 restock' : '-1 stock deduction'} (stock ${product.stock} → ${nextStock})`,
        metadata: { delta, next_stock: nextStock },
      });
      await refreshInventoryCaches();
      onToast(`${product.name} stock updated to ${nextStock}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Stock update failed');
    } finally {
      setQuickBusyId(null);
    }
  }

  async function handleUndoMovement(movement: InventoryMovement) {
    setUndoBusyId(movement.id);
    try {
      await revertInventoryMovement(movement);
      await logAdminAudit({
        actorId: user?.id ?? null,
        actorName: user?.fullName || user?.email || 'Admin',
        actorEmail: user?.email ?? '',
        actorRole: user?.adminRole === 'manager' ? 'manager' : 'admin',
        action: 'inventory_movement_undone',
        targetType: 'inventory',
        targetId: movement.product_id,
        targetName: movement.product_name,
        summary: `Reversed ${movement.movement_type.replaceAll('_', ' ')} (${movement.quantity_delta > 0 ? `+${movement.quantity_delta}` : movement.quantity_delta} units, originally logged by ${movement.recorded_by_name || 'Admin'})`,
        metadata: { reversed_movement_id: movement.id, quantity_delta: movement.quantity_delta },
      });
      await refreshInventoryCaches();
      onToast(`Reversed entry for ${movement.product_name} and restored stock.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to reverse entry');
    } finally {
      setUndoBusyId(null);
    }
  }

  const periodLabels: Record<PeriodKey, string> = {
    week: 'This Week (7 Days)',
    month: 'This Month',
    year: 'This Year',
    all: 'All Time',
  };

  return (
    <div className="mt-6 space-y-6">
      {/* Period Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)] sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <Calendar className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-serif-editorial text-base font-bold text-[var(--color-heading)]">
              Sales &amp; Inventory Performance
            </h2>
            <p className="text-xs text-[var(--color-muted)]">
              Filter items bought &amp; total GHS made by week, month, or year.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Sales period filter">
          {(['week', 'month', 'year', 'all'] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={period === key}
              onClick={() => setPeriod(key)}
              className={cn(
                'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all',
                period === key
                  ? 'bg-[var(--color-primary)] text-white shadow-xs'
                  : 'border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink)] hover:border-[var(--color-accent)]',
              )}
            >
              {periodLabels[key]}
            </button>
          ))}
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
              Total Amount Made
            </span>
            <TrendingUp className="h-4 w-4 text-[var(--color-accent)]" />
          </div>
          <p className="mt-2 font-serif-editorial text-2xl font-bold text-[var(--color-heading)]">
            {formatMoney(analytics.totalRevenuePesewas)}
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-muted)]">
            Online {formatMoney(analytics.onlineRevenuePesewas)} · Walk-in{' '}
            {formatMoney(analytics.walkInRevenuePesewas)}
          </p>
        </div>

        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
              Items Bought
            </span>
            <ShoppingBag className="h-4 w-4 text-[var(--color-primary)]" />
          </div>
          <p className="mt-2 font-serif-editorial text-2xl font-bold text-[var(--color-heading)]">
            {analytics.totalUnitsSold} units
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-muted)]">
            Online {analytics.onlineUnitsSold} · Walk-in {analytics.walkInUnitsSold}
          </p>
        </div>

        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
              Walk-in Sales Logged
            </span>
            <Store className="h-4 w-4 text-[var(--color-primary)]" />
          </div>
          <p className="mt-2 font-serif-editorial text-2xl font-bold text-[var(--color-heading)]">
            {analytics.walkInSaleCount} sales
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-muted)]">
            {formatMoney(analytics.walkInRevenuePesewas)} in-store · {analytics.onlineOrderCount}{' '}
            paid online orders
          </p>
        </div>

        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
              Current Stock on Shelf
            </span>
            <Boxes className="h-4 w-4 text-[var(--color-primary)]" />
          </div>
          <p className="mt-2 font-serif-editorial text-2xl font-bold text-[var(--color-heading)]">
            {analytics.totalStockUnits} units
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
            {analytics.outOfStockCount > 0 && (
              <span className="font-semibold text-[var(--color-danger)]">
                {analytics.outOfStockCount} out of stock
              </span>
            )}
            {analytics.lowStockCount > 0 && (
              <span className="font-semibold text-[var(--color-warning)]">
                {analytics.lowStockCount} low stock
              </span>
            )}
            {analytics.outOfStockCount === 0 && analytics.lowStockCount === 0 && (
              <span className="text-[var(--color-success)]">All items stocked</span>
            )}
          </div>
        </div>
      </div>

      {/* Main Split: Left = Log Walk-in Sale / Adjust Stock | Right = Items Bought & Stock Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Walk-in POS & Manual Stock Adjustment Card */}
        <div className="min-w-0 lg:col-span-5">
          <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-card)]">
            <div className="grid grid-cols-2 gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] p-1">
              <button
                type="button"
                onClick={() => {
                  setActionMode('walk_in');
                  setFormError(null);
                }}
                className={cn(
                  'cursor-pointer rounded-full py-2 text-xs font-semibold transition-all',
                  actionMode === 'walk_in'
                    ? 'bg-[var(--color-primary)] text-white shadow-xs'
                    : 'text-[var(--color-ink)] hover:text-[var(--color-primary)]',
                )}
              >
                Log Walk-in Sale
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionMode('stock_adjust');
                  setFormError(null);
                }}
                className={cn(
                  'cursor-pointer rounded-full py-2 text-xs font-semibold transition-all',
                  actionMode === 'stock_adjust'
                    ? 'bg-[var(--color-primary)] text-white shadow-xs'
                    : 'text-[var(--color-ink)] hover:text-[var(--color-primary)]',
                )}
              >
                Add / Subtract Stock
              </button>
            </div>

            {actionMode === 'walk_in' ? (
              <form onSubmit={(e) => void handleWalkInSubmit(e)} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Item Bought *
                  </label>
                  <div className="relative mb-2">
                    <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[var(--color-muted)]" />
                    <Input
                      type="search"
                      aria-label="Search items for walk-in sale"
                      value={productSearch}
                      onChange={(e) => {
                        setProductSearch(e.target.value);
                        setFormError(null);
                      }}
                      placeholder="Search item by name or brand…"
                      className="pl-9"
                    />
                  </div>
                  <select
                    aria-label="Walk-in product"
                    value={activeProductId}
                    onChange={(e) => {
                      setSelectedProductId(e.target.value);
                      setCustomUnitGhs('');
                      setFormError(null);
                    }}
                    className="h-11 w-full rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-white px-3 text-sm text-[var(--color-ink)]"
                  >
                    {filteredProducts.length === 0 && (
                      <option value="">No matching items</option>
                    )}
                    {filteredProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatMoney(p.price_pesewas)} ({p.stock} in stock)
                      </option>
                    ))}
                  </select>
                  {productSearch.trim() && (
                    <p className="mt-1 text-[11px] text-[var(--color-muted)]">
                      {filteredProducts.length} of {products.length} items match "{productSearch.trim()}"
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                      Quantity Sold *
                    </label>
                    <Input
                      type="number"
                      min={1}
                      max={selectedProduct ? Math.max(1, selectedProduct.stock) : 99}
                      value={saleQty}
                      onChange={(e) => setSaleQty(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                      Unit Price (GHS)
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={customUnitGhs}
                      onChange={(e) => setCustomUnitGhs(e.target.value)}
                      placeholder={
                        selectedProduct
                          ? (selectedProduct.price_pesewas / 100).toFixed(2)
                          : '0.00'
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                      Payment Method
                    </label>
                    <select
                      aria-label="Walk-in payment method"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as InventoryPaymentMethod)}
                      className="h-11 w-full rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-white px-3 text-sm text-[var(--color-ink)]"
                    >
                      <option value="cash">Cash</option>
                      <option value="momo_mtn">MTN MoMo</option>
                      <option value="momo_telecel">Telecel Cash</option>
                      <option value="momo_airteltigo">AT Money</option>
                      <option value="card">Card</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                      Buyer Name (optional)
                    </label>
                    <Input
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Walk-in Buyer"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Note (optional)
                  </label>
                  <Input
                    value={saleNote}
                    onChange={(e) => setSaleNote(e.target.value)}
                    placeholder="e.g. Paid at Spintex counter"
                  />
                </div>

                {selectedProduct && (
                  <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-xs">
                    <span className="text-[var(--color-muted)]">
                      Stock:{' '}
                      <strong className="text-[var(--color-ink)]">
                        {selectedProduct.stock} →{' '}
                        {Math.max(0, selectedProduct.stock - parsedSaleQty)}
                      </strong>
                    </span>
                    <span className="font-bold text-[var(--color-primary)]">
                      Total: {formatMoney(estimatedSaleTotal)}
                    </span>
                  </div>
                )}

                {formError && (
                  <p className="rounded-[var(--radius-sm)] bg-[var(--color-danger-bg)] px-3 py-2 text-xs text-[var(--color-danger)]">
                    {formError}
                  </p>
                )}

                <Button type="submit" className="w-full rounded-full" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Recording Sale…
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-4 w-4" />
                      Log Walk-in Sale &amp; Deduct Stock
                    </>
                  )}
                </Button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleStockAdjustSubmit(e)} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Select Product *
                  </label>
                  <div className="relative mb-2">
                    <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[var(--color-muted)]" />
                    <Input
                      type="search"
                      aria-label="Search items for stock adjustment"
                      value={productSearch}
                      onChange={(e) => {
                        setProductSearch(e.target.value);
                        setFormError(null);
                      }}
                      placeholder="Search item by name or brand…"
                      className="pl-9"
                    />
                  </div>
                  <select
                    aria-label="Stock adjustment product"
                    value={activeProductId}
                    onChange={(e) => {
                      setSelectedProductId(e.target.value);
                      setFormError(null);
                    }}
                    className="h-11 w-full rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-white px-3 text-sm text-[var(--color-ink)]"
                  >
                    {filteredProducts.length === 0 && (
                      <option value="">No matching items</option>
                    )}
                    {filteredProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.stock} currently in stock)
                      </option>
                    ))}
                  </select>
                  {productSearch.trim() && (
                    <p className="mt-1 text-[11px] text-[var(--color-muted)]">
                      {filteredProducts.length} of {products.length} items match "{productSearch.trim()}"
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAdjustDirection('restock')}
                    className={cn(
                      'flex cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-md)] border py-3 text-xs font-bold transition-all',
                      adjustDirection === 'restock'
                        ? 'border-[#16A34A] bg-[#DCFCE7] text-[#14532D]'
                        : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-muted)]',
                    )}
                  >
                    <ArrowUpCircle className="h-4 w-4 text-[#16A34A]" />
                    Add Stock (+)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustDirection('adjustment_out')}
                    className={cn(
                      'flex cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-md)] border py-3 text-xs font-bold transition-all',
                      adjustDirection === 'adjustment_out'
                        ? 'border-[#DC2626] bg-[#FEE2E2] text-[#991B1B]'
                        : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-muted)]',
                    )}
                  >
                    <ArrowDownCircle className="h-4 w-4 text-[#DC2626]" />
                    Subtract Stock (−)
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Quantity *
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={9999}
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Reason / Note
                  </label>
                  <Input
                    value={adjustNote}
                    onChange={(e) => setAdjustNote(e.target.value)}
                    placeholder={
                      adjustDirection === 'restock'
                        ? 'e.g. New shipment arrived from Germany'
                        : 'e.g. Damaged bottle or store sample'
                    }
                  />
                </div>

                {selectedProduct && (
                  <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-xs">
                    <span className="text-[var(--color-muted)]">Stock preview</span>
                    <strong className="text-[var(--color-heading)]">
                      {selectedProduct.stock} →{' '}
                      {adjustDirection === 'restock'
                        ? selectedProduct.stock + parsedAdjustQty
                        : Math.max(0, selectedProduct.stock - parsedAdjustQty)}{' '}
                      units
                    </strong>
                  </div>
                )}

                {formError && (
                  <p className="rounded-[var(--radius-sm)] bg-[var(--color-danger-bg)] px-3 py-2 text-xs text-[var(--color-danger)]">
                    {formError}
                  </p>
                )}

                <Button
                  type="submit"
                  variant={adjustDirection === 'restock' ? 'accent' : 'primary'}
                  className="w-full rounded-full"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Updating Stock…
                    </>
                  ) : adjustDirection === 'restock' ? (
                    <>
                      <Plus className="h-4 w-4" />
                      Add +{parsedAdjustQty} to Stock
                    </>
                  ) : (
                    <>
                      <Minus className="h-4 w-4" />
                      Subtract −{parsedAdjustQty} from Stock
                    </>
                  )}
                </Button>
              </form>
            )}
          </div>
        </div>

        {/* Right: Items Bought Breakdown + Quick Stock Controls */}
        <div className="min-w-0 lg:col-span-7">
          <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-card)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--color-primary)]" />
                <h3 className="font-serif-editorial text-lg font-bold text-[var(--color-heading)]">
                  {tableView === 'sold'
                    ? `Items Bought — ${periodLabels[period]}`
                    : `All Stock Levels (${products.length})`}
                </h3>
              </div>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setTableView('sold')}
                  className={cn(
                    'cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                    tableView === 'sold'
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink)]',
                  )}
                >
                  Items Bought ({analytics.soldItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTableView('all_stock')}
                  className={cn(
                    'cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                    tableView === 'all_stock'
                      ? 'bg-[var(--color-primary)] text-white'
                      : 'border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-ink)]',
                  )}
                >
                  Quick Stock (+/-)
                </button>
              </div>
            </div>

            {tableView === 'sold' ? (
              analytics.soldItems.length === 0 ? (
                <p className="mt-6 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-8 text-center text-sm text-[var(--color-muted)]">
                  No items sold in <strong>{periodLabels[period]}</strong> yet. Log a walk-in sale
                  on the left or switch the period filter above.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[var(--color-border)] text-[11px] uppercase tracking-wider text-[var(--color-muted)]">
                      <tr>
                        <th className="py-2.5 pr-3">Item</th>
                        <th className="px-2 py-2.5 text-center">Online</th>
                        <th className="px-2 py-2.5 text-center">Walk-in</th>
                        <th className="px-2 py-2.5 text-center">Total Sold</th>
                        <th className="px-2 py-2.5 text-right">Amount Made</th>
                        <th className="pl-2 py-2.5 text-right">In Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {analytics.soldItems.map((row) => (
                        <tr key={row.key}>
                          <td className="py-3 pr-3 font-semibold text-[var(--color-heading)]">
                            {row.productName}
                          </td>
                          <td className="px-2 py-3 text-center text-xs text-[var(--color-muted)]">
                            {row.onlineQty}
                          </td>
                          <td className="px-2 py-3 text-center text-xs text-[var(--color-muted)]">
                            {row.walkInQty}
                          </td>
                          <td className="px-2 py-3 text-center font-bold text-[var(--color-ink)]">
                            {row.totalQty}
                          </td>
                          <td className="px-2 py-3 text-right font-bold text-[var(--color-primary)]">
                            {formatMoney(row.revenuePesewas)}
                          </td>
                          <td className="pl-2 py-3 text-right">
                            {row.currentStock === null ? (
                              <span className="text-xs text-[var(--color-muted)]">—</span>
                            ) : (
                              <Badge
                                tone={
                                  row.currentStock <= 0
                                    ? 'warning'
                                    : row.currentStock <= 5
                                      ? 'warning'
                                      : 'success'
                                }
                              >
                                {row.currentStock} left
                              </Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              <div className="mt-4 max-h-[420px] overflow-y-auto divide-y divide-[var(--color-border)]">
                {products.map((prod) => {
                  const busy = quickBusyId === prod.id;
                  return (
                    <div
                      key={prod.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--color-heading)]">
                          {prod.name}
                        </p>
                        <p className="text-xs text-[var(--color-muted)]">
                          {prod.brand || prod.category_slug} · {formatMoney(prod.price_pesewas)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <Badge
                          tone={
                            prod.stock <= 0
                              ? 'warning'
                              : prod.stock <= 5
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {prod.stock} in stock
                        </Badge>
                        <button
                          type="button"
                          disabled={busy || prod.stock <= 0}
                          onClick={() => void handleQuickDelta(prod, -1)}
                          aria-label={`Subtract 1 from ${prod.name}`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--color-border-strong)] bg-white text-[var(--color-ink)] hover:border-[#DC2626] hover:text-[#DC2626] disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleQuickDelta(prod, 1)}
                          aria-label={`Add 1 to ${prod.name}`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--color-border-strong)] bg-white text-[var(--color-primary)] hover:border-[#22C55E] hover:bg-[#DCFCE7] disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Walk-in Sales & Stock Movement Audit Log */}
      <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif-editorial text-lg font-bold text-[var(--color-heading)]">
              Walk-in Sales &amp; Stock Ledger ({analytics.periodMovements.length})
            </h3>
            <p className="text-xs text-[var(--color-muted)]">
              Every walk-in sale, restock, and manual deduction recorded in {periodLabels[period]}.
            </p>
          </div>
        </div>

        {movementsLoading ? (
          <div className="mt-6 flex items-center justify-center py-8 text-sm text-[var(--color-muted)]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading inventory ledger…
          </div>
        ) : analytics.periodMovements.length === 0 ? (
          <p className="mt-5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-6 text-center text-xs text-[var(--color-muted)]">
            No walk-in sales or manual stock changes logged in this period yet.
          </p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {analytics.periodMovements.map((m) => {
              const isRestock = m.movement_type === 'restock';
              const isWalkIn = m.movement_type === 'walk_in_sale';
              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)]/65 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={isRestock ? 'success' : isWalkIn ? 'primary' : 'warning'}>
                        {m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                      </Badge>
                      <span className="text-sm font-semibold text-[var(--color-heading)]">
                        {m.product_name}
                      </span>
                      <span className="text-xs text-[var(--color-muted)]">
                        {isWalkIn
                          ? `Walk-in Sale · ${PAYMENT_METHOD_LABELS[m.payment_method]}`
                          : isRestock
                            ? 'Restock Added'
                            : 'Stock Deducted'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">
                      {formatDateTime(m.created_at)} · Action by{' '}
                      <strong className="text-[var(--color-ink)]">
                        {m.recorded_by_name || 'Admin'}
                      </strong>
                      {m.buyer_name ? ` · Buyer: ${m.buyer_name}` : ''}
                      {m.notes ? ` · ${m.notes}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    {isWalkIn && (
                      <span className="font-serif-editorial text-base font-bold text-[var(--color-primary)]">
                        {formatMoney(m.total_pesewas)}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={undoBusyId === m.id}
                      onClick={() => void handleUndoMovement(m)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--color-border-strong)] bg-white px-3 py-1 text-[11px] font-semibold text-[var(--color-ink)] hover:border-[#DC2626] hover:text-[#DC2626] disabled:opacity-50"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Undo
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
