import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Save,
  Search,
  Trash2,
  Zap,
} from 'lucide-react';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { useFlashSales } from '@/hooks/useCatalog';
import {
  removeFlashSaleItemAdmin,
  updateFlashSaleConfigAdmin,
  upsertFlashSaleItemAdmin,
} from '@/lib/dataService';
import { cn, formatDateTime, formatMoney } from '@/lib/utils';
import type { Product } from '@/types/database';

interface AdminFlashSalesPanelProps {
  products: Product[];
  onToast: (message: string) => void;
}

function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminFlashSalesPanel({ products, onToast }: AdminFlashSalesPanelProps) {
  const queryClient = useQueryClient();
  const { data: flashSales } = useFlashSales();
  const config = flashSales.config;
  const items = flashSales.items;

  // Config form state
  const [isVisible, setIsVisible] = useState(config.is_visible);
  const [title, setTitle] = useState(config.title || 'Flash Sales');
  const [endsAtLocal, setEndsAtLocal] = useState(() => toDatetimeLocalValue(config.ends_at));
  const [savingConfig, setSavingConfig] = useState(false);

  // Add item form state
  const [productSearch, setProductSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [salePriceGhs, setSalePriceGhs] = useState('');
  const [addingItem, setAddingItem] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Inline edit state for existing flash sale items
  const [editingPrices, setEditingPrices] = useState<Record<string, string>>({});
  const [busyProductId, setBusyProductId] = useState<string | null>(null);

  useEffect(() => {
    setIsVisible(config.is_visible);
    setTitle(config.title || 'Flash Sales');
    setEndsAtLocal(toDatetimeLocalValue(config.ends_at));
  }, [config.is_visible, config.title, config.ends_at]);

  const productById = useMemo(
    () => new Map<string, Product>(products.map((p) => [p.id, p])),
    [products],
  );

  const itemProductIds = useMemo(
    () => new Set(items.map((item) => item.product_id)),
    [items],
  );

  const availableProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (itemProductIds.has(p.id)) return false;
      if (!q) return true;
      return `${p.name} ${p.brand} ${p.category_slug}`.toLowerCase().includes(q);
    });
  }, [products, itemProductIds, productSearch]);

  useEffect(() => {
    if (!selectedProductId || !availableProducts.some((p) => p.id === selectedProductId)) {
      const first = availableProducts[0];
      setSelectedProductId(first?.id ?? '');
      if (first) {
        setSalePriceGhs(((first.price_pesewas * 0.8) / 100).toFixed(2));
      } else {
        setSalePriceGhs('');
      }
    }
  }, [availableProducts, selectedProductId]);

  const selectedProduct = selectedProductId ? productById.get(selectedProductId) ?? null : null;

  const endsMs = new Date(config.ends_at).getTime();
  const isExpired = !Number.isFinite(endsMs) || endsMs <= Date.now();
  const isLiveNow = config.is_visible && !isExpired && items.length > 0;

  async function invalidateFlashSales() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['flash-sales'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] }),
    ]);
  }

  async function handleToggleVisibility() {
    setSavingConfig(true);
    setFormError(null);
    try {
      const nextVisible = !isVisible;
      await updateFlashSaleConfigAdmin({ is_visible: nextVisible });
      setIsVisible(nextVisible);
      await invalidateFlashSales();
      onToast(
        nextVisible
          ? 'Flash Sales section is now visible on the landing page'
          : 'Flash Sales section is now hidden from the landing page',
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update visibility');
    } finally {
      setSavingConfig(false);
    }
  }

  async function applyQuickDuration(hours: number) {
    const now = new Date();
    const end = new Date(now.getTime() + hours * 60 * 60 * 1000);
    setEndsAtLocal(toDatetimeLocalValue(end.toISOString()));
    setSavingConfig(true);
    setFormError(null);
    try {
      await updateFlashSaleConfigAdmin({
        starts_at: now.toISOString(),
        ends_at: end.toISOString(),
      });
      await invalidateFlashSales();
      onToast(`Flash Sales duration set to ${hours >= 24 ? `${hours / 24} day(s)` : `${hours} hours`}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update duration');
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsedEnd = new Date(endsAtLocal);
    if (!endsAtLocal || Number.isNaN(parsedEnd.getTime())) {
      setFormError('Choose a valid end date and time for the Flash Sale.');
      return;
    }

    setSavingConfig(true);
    try {
      await updateFlashSaleConfigAdmin({
        is_visible: isVisible,
        title: title.trim() || 'Flash Sales',
        starts_at: new Date().toISOString(),
        ends_at: parsedEnd.toISOString(),
      });
      await invalidateFlashSales();
      onToast('Saved Flash Sales settings & countdown');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save Flash Sales settings');
    } finally {
      setSavingConfig(false);
    }
  }

  function applyPercentDiscount(pct: number) {
    if (!selectedProduct) return;
    const discounted = Math.max(50, Math.round(selectedProduct.price_pesewas * (1 - pct / 100)));
    setSalePriceGhs((discounted / 100).toFixed(2));
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!selectedProduct) {
      setFormError('Select a product to add to Flash Sales.');
      return;
    }

    const numericGhs = Number(salePriceGhs);
    const salePricePesewas = Math.round(numericGhs * 100);
    if (!Number.isFinite(numericGhs) || salePricePesewas <= 0) {
      setFormError('Enter a valid discounted Flash Sale price in GHS.');
      return;
    }
    if (salePricePesewas >= selectedProduct.price_pesewas) {
      setFormError(
        `Flash Sale price must be lower than the regular price (${formatMoney(selectedProduct.price_pesewas)}).`,
      );
      return;
    }

    setAddingItem(true);
    try {
      await upsertFlashSaleItemAdmin(selectedProduct.id, salePricePesewas, items.length);
      await invalidateFlashSales();
      onToast(`Added "${selectedProduct.name}" to Flash Sales at ${formatMoney(salePricePesewas)}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add item to Flash Sales');
    } finally {
      setAddingItem(false);
    }
  }

  async function handleUpdateItemPrice(product: Product) {
    const raw = editingPrices[product.id];
    const numericGhs = Number(raw);
    const salePricePesewas = Math.round(numericGhs * 100);
    if (!Number.isFinite(numericGhs) || salePricePesewas <= 0) {
      setFormError('Enter a valid discounted price in GHS.');
      return;
    }
    if (salePricePesewas >= product.price_pesewas) {
      setFormError(
        `Flash Sale price for "${product.name}" must be below ${formatMoney(product.price_pesewas)}.`,
      );
      return;
    }

    setBusyProductId(product.id);
    setFormError(null);
    try {
      await upsertFlashSaleItemAdmin(product.id, salePricePesewas);
      await invalidateFlashSales();
      setEditingPrices((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
      onToast(`Updated Flash Sale price for "${product.name}" to ${formatMoney(salePricePesewas)}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update Flash Sale price');
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleRemoveItem(productId: string, productName: string) {
    setBusyProductId(productId);
    setFormError(null);
    try {
      await removeFlashSaleItemAdmin(productId);
      await invalidateFlashSales();
      onToast(`Removed "${productName}" from Flash Sales`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not remove item');
    } finally {
      setBusyProductId(null);
    }
  }

  const previewSalePesewas = Math.round(Number(salePriceGhs || 0) * 100);
  const previewDiscountPct =
    selectedProduct && previewSalePesewas > 0 && previewSalePesewas < selectedProduct.price_pesewas
      ? Math.max(
          1,
          Math.round(
            ((selectedProduct.price_pesewas - previewSalePesewas) / selectedProduct.price_pesewas) *
              100,
          ),
        )
      : null;

  return (
    <div className="mt-6 space-y-6">
      {formError && (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-[#FCA5A5] bg-[var(--color-danger-bg)] px-4 py-3 text-xs font-medium text-[var(--color-danger)]"
        >
          {formError}
        </div>
      )}

      {/* 1. Visibility & Duration Controls */}
      <form
        onSubmit={(e) => void handleSaveConfig(e)}
        className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-card)] sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] pb-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <Zap className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif-editorial text-lg font-bold text-[var(--color-heading)]">
                  Flash Sales Visibility &amp; Countdown
                </h2>
                <Badge tone={isLiveNow ? 'success' : isVisible && isExpired ? 'warning' : 'neutral'}>
                  {isLiveNow
                    ? 'Live on Landing Page'
                    : isVisible && isExpired
                      ? 'Ended — Extend Duration'
                      : isVisible
                        ? 'Visible (Add items below)'
                        : 'Hidden on Landing Page'}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                Control whether the Flash Sales banner shows on the homepage and how long the
                countdown runs. Customers are automatically charged the Flash Sale price at checkout
                while it is live.
              </p>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            variant={isVisible ? 'primary' : 'outline'}
            disabled={savingConfig}
            onClick={() => void handleToggleVisibility()}
          >
            {isVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            {isVisible ? 'Showing on Landing Page' : 'Hidden — Click to Show'}
          </Button>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div>
            <label htmlFor="fs-title" className="text-xs font-semibold text-[var(--color-heading)]">
              Section Title
            </label>
            <Input
              id="fs-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Flash Sales"
              className="mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="fs-ends-at" className="text-xs font-semibold text-[var(--color-heading)]">
              Sale Ends At (Exact Date &amp; Time)
            </label>
            <Input
              id="fs-ends-at"
              type="datetime-local"
              value={endsAtLocal}
              onChange={(e) => setEndsAtLocal(e.target.value)}
              className="mt-1.5"
            />
            {config.ends_at && (
              <p className="mt-1 text-[11px] text-[var(--color-muted)]">
                Current end time: <strong>{formatDateTime(config.ends_at)}</strong>
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)]/70 pt-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-muted)]">
              <Clock className="h-3.5 w-3.5" />
              Quick Duration:
            </span>
            {[
              { label: '6 hrs', hours: 6 },
              { label: '12 hrs', hours: 12 },
              { label: '24 hrs', hours: 24 },
              { label: '48 hrs', hours: 48 },
              { label: '7 days', hours: 168 },
            ].map((preset) => (
              <button
                key={preset.hours}
                type="button"
                disabled={savingConfig}
                onClick={() => void applyQuickDuration(preset.hours)}
                className="cursor-pointer rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1 text-xs font-semibold text-[var(--color-heading)] transition-colors hover:border-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-primary)] disabled:opacity-50"
              >
                +{preset.label}
              </button>
            ))}
          </div>

          <Button type="submit" size="sm" disabled={savingConfig}>
            {savingConfig ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save Settings
          </Button>
        </div>
      </form>

      {/* 2. Add Item to Flash Sales + 3. Active Items List */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Add Product Form */}
        <form
          onSubmit={(e) => void handleAddItem(e)}
          className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-card)] lg:col-span-5"
        >
          <h3 className="font-serif-editorial text-base font-bold text-[var(--color-heading)]">
            Add Product to Flash Sales
          </h3>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
            Search any item from your catalog and set its discounted Flash Sale price in GHS.
          </p>

          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="fs-search" className="text-xs font-semibold text-[var(--color-heading)]">
                Search Catalog
              </label>
              <div className="relative mt-1">
                <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[var(--color-muted)]" />
                <Input
                  id="fs-search"
                  type="search"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search by product name or brand…"
                  className="pl-9"
                />
              </div>
            </div>

            <div>
              <label htmlFor="fs-product" className="text-xs font-semibold text-[var(--color-heading)]">
                Select Product *
              </label>
              <select
                id="fs-product"
                value={selectedProductId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedProductId(id);
                  const nextProd = productById.get(id);
                  if (nextProd) {
                    setSalePriceGhs(((nextProd.price_pesewas * 0.8) / 100).toFixed(2));
                  }
                }}
                className="mt-1 h-11 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
              >
                {availableProducts.length === 0 ? (
                  <option value="">No matching products available</option>
                ) : (
                  availableProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatMoney(p.price_pesewas)} ({p.stock} in stock)
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="fs-price" className="text-xs font-semibold text-[var(--color-heading)]">
                  Flash Sale Price (GHS ₵) *
                </label>
                {selectedProduct && (
                  <span className="text-[11px] text-[var(--color-muted)]">
                    Regular: <strong>{formatMoney(selectedProduct.price_pesewas)}</strong>
                  </span>
                )}
              </div>
              <Input
                id="fs-price"
                type="number"
                step="0.50"
                min="0.50"
                value={salePriceGhs}
                onChange={(e) => setSalePriceGhs(e.target.value)}
                placeholder="e.g. 65.00"
                className="mt-1"
              />

              {selectedProduct && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[10, 20, 30, 40, 50].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => applyPercentDiscount(pct)}
                      className="cursor-pointer rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-primary)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary-soft)]"
                    >
                      -{pct}%
                    </button>
                  ))}
                </div>
              )}
            </div>

            {selectedProduct && previewDiscountPct !== null && (
              <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[#86EFAC] bg-[#F0FDF4] px-3.5 py-2.5 text-xs">
                <span className="text-[var(--color-muted)]">
                  <span className="line-through">{formatMoney(selectedProduct.price_pesewas)}</span>{' '}
                  → <strong className="text-sm text-[#14532D]">{formatMoney(previewSalePesewas)}</strong>
                </span>
                <span className="rounded-md bg-[#16A34A] px-2 py-0.5 text-[11px] font-bold text-white">
                  -{previewDiscountPct}% OFF
                </span>
              </div>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={addingItem || !selectedProduct}
            >
              {addingItem ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Add to Flash Sales
            </Button>
          </div>
        </form>

        {/* Active Flash Sale Items */}
        <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-card)] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-serif-editorial text-base font-bold text-[var(--color-heading)]">
                Flash Sale Items ({items.length})
              </h3>
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                Adjust discounted prices or remove items from the landing page carousel anytime.
              </p>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="mt-5 rounded-[var(--radius-md)] border border-dashed border-[var(--color-border)] bg-[var(--color-bg)] p-8 text-center text-sm text-[var(--color-muted)]">
              No products in Flash Sales yet. Pick a product on the left and set a discounted price
              to launch your Flash Sale.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {items.map((item) => {
                const product = productById.get(item.product_id);
                if (!product) return null;

                const discountPct =
                  item.sale_price_pesewas < product.price_pesewas
                    ? Math.max(
                        1,
                        Math.round(
                          ((product.price_pesewas - item.sale_price_pesewas) /
                            product.price_pesewas) *
                            100,
                        ),
                      )
                    : 0;
                const editVal =
                  editingPrices[product.id] ?? (item.sale_price_pesewas / 100).toFixed(2);
                const isDirty =
                  Math.round(Number(editVal || 0) * 100) !== item.sale_price_pesewas;
                const isBusy = busyProductId === product.id;

                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-3.5 sm:flex-row sm:items-center sm:justify-between',
                      !product.is_active && 'opacity-70',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={product.images[0] ?? '/images/cat-food.jpg'}
                        alt={product.name}
                        className="h-14 w-14 shrink-0 rounded-[var(--radius-sm)] object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[var(--color-heading)]">
                          {product.name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-[#14532D]">
                            {formatMoney(item.sale_price_pesewas)}
                          </span>
                          <span className="text-[var(--color-muted)] line-through">
                            {formatMoney(product.price_pesewas)}
                          </span>
                          {discountPct > 0 && (
                            <span className="rounded bg-[#16A34A] px-1.5 py-0.5 text-[10px] font-bold text-white">
                              -{discountPct}%
                            </span>
                          )}
                          <span className="text-[11px] text-[var(--color-muted)]">
                            · {product.stock} in stock
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Input
                        type="number"
                        step="0.50"
                        min="0.50"
                        aria-label={`Flash sale price for ${product.name}`}
                        value={editVal}
                        onChange={(e) =>
                          setEditingPrices((prev) => ({ ...prev, [product.id]: e.target.value }))
                        }
                        className="h-9 w-24 text-xs"
                      />
                      {isDirty && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleUpdateItemPrice(product)}
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Save className="h-3.5 w-3.5" />
                          )}
                          Save
                        </Button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRemoveItem(product.id, product.name)}
                        title={`Remove ${product.name} from Flash Sales`}
                        aria-label={`Remove ${product.name} from Flash Sales`}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-muted)] transition-colors hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger)] disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" />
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
  );
}
