import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ImagePlus, Loader2, Save, Trash2, Upload, X } from 'lucide-react';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import {
  createProductAdmin,
  StockChangedError,
  updateFullProductAdmin,
  uploadProductImage,
} from '@/lib/dataService';
import { cn, formatMoney } from '@/lib/utils';
import { createProductSchema } from '@/lib/validators';
import type { CategorySlug, Product } from '@/types/database';

interface AdminProductModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productToEdit?: Product | null;
  onSaved: (product: Product, mode: 'create' | 'edit') => void;
}

export function AdminProductModal({
  open,
  onOpenChange,
  productToEdit = null,
  onSaved,
}: AdminProductModalProps) {
  const isEditing = Boolean(productToEdit);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [categorySlug, setCategorySlug] = useState<CategorySlug>('food');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [priceGhs, setPriceGhs] = useState('');
  const [discountPriceGhs, setDiscountPriceGhs] = useState('');
  const [unitLabel, setUnitLabel] = useState('');
  const [unitPriceGhs, setUnitPriceGhs] = useState('');
  const [unitPriceBasis, setUnitPriceBasis] = useState('');
  const [stock, setStock] = useState('20');
  const [loadedStock, setLoadedStock] = useState(0);
  const [shortDesc, setShortDesc] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('New');
  const [isFeatured, setIsFeatured] = useState(true);
  const [isActive, setIsActive] = useState(true);

  // Category-specific fields
  const [foodOrigin, setFoodOrigin] = useState('Germany');
  const [foodIngredients, setFoodIngredients] = useState('');
  const [foodAllergens, setFoodAllergens] = useState('');
  const [foodDietary, setFoodDietary] = useState<Array<'vegan' | 'vegetarian' | 'gluten-free'>>([]);

  const [wineVintage, setWineVintage] = useState('2023');
  const [wineGrape, setWineGrape] = useState('Riesling');
  const [wineRegion, setWineRegion] = useState('Mosel');
  const [wineAbv, setWineAbv] = useState('11.5% vol.');
  const [wineSweetness, setWineSweetness] = useState<'trocken' | 'halbtrocken' | 'lieblich'>('trocken');

  const [laundryWashes, setLaundryWashes] = useState('20');
  const [laundryScent, setLaundryScent] = useState('Fresh Linen');
  const [laundryEco, setLaundryEco] = useState(false);
  const [laundrySensitive, setLaundrySensitive] = useState(false);
  const [laundryUsage, setLaundryUsage] = useState('');

  const [bodySkinType, setBodySkinType] = useState('All skin types');
  const [bodyScent, setBodyScent] = useState('Natural Botanical');
  const [bodyVegan, setBodyVegan] = useState(false);
  const [bodyIngredients, setBodyIngredients] = useState('');

  const [gadgetPower, setGadgetPower] = useState('220–240V (Ghana compatible)');
  const [gadgetWarranty, setGadgetWarranty] = useState('12-month store warranty');
  const [gadgetFeatures, setGadgetFeatures] = useState('');
  const [gadgetBox, setGadgetBox] = useState('');

  // Uploaded images
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (productToEdit) {
      setCategorySlug(productToEdit.category_slug);
      setName(productToEdit.name);
      setBrand(productToEdit.brand);
      setPriceGhs((productToEdit.price_pesewas / 100).toFixed(2));
      setDiscountPriceGhs(
        typeof productToEdit.discount_price_pesewas === 'number' &&
          productToEdit.discount_price_pesewas > 0
          ? (productToEdit.discount_price_pesewas / 100).toFixed(2)
          : '',
      );
      setUnitLabel(productToEdit.unit_label);
      setUnitPriceGhs(
        productToEdit.unit_price_pesewas !== null
          ? (productToEdit.unit_price_pesewas / 100).toFixed(2)
          : '',
      );
      setUnitPriceBasis(productToEdit.unit_price_basis ?? '');
      setStock(String(productToEdit.stock));
      setLoadedStock(productToEdit.stock);
      setShortDesc(productToEdit.short_description);
      setDescription(productToEdit.description);
      setTags(productToEdit.tags.join(', '));
      setIsFeatured(productToEdit.is_featured);
      setIsActive(productToEdit.is_active);
      setImages(productToEdit.images);

      const attr = productToEdit.attributes;
      if (attr.kind === 'food') {
        setFoodOrigin(attr.origin);
        setFoodIngredients(attr.ingredients);
        setFoodAllergens(attr.allergens.join(', '));
        setFoodDietary(attr.dietary);
      } else if (attr.kind === 'wine') {
        setWineVintage(String(attr.vintage));
        setWineGrape(attr.grape);
        setWineRegion(attr.region);
        setWineAbv(attr.abv);
        setWineSweetness(attr.sweetness);
      } else if (attr.kind === 'laundry') {
        setLaundryWashes(String(attr.washes));
        setLaundryScent(attr.scent);
        setLaundryEco(attr.ecoFriendly);
        setLaundrySensitive(attr.sensitiveSkin);
        setLaundryUsage(attr.usageNotes);
      } else if (attr.kind === 'body') {
        setBodySkinType(attr.skinType);
        setBodyScent(attr.scent);
        setBodyVegan(attr.vegan);
        setBodyIngredients(attr.keyIngredients);
      } else if (attr.kind === 'gadgets') {
        setGadgetPower(attr.powerSpec);
        setGadgetWarranty(attr.warranty);
        setGadgetFeatures(attr.keyFeatures.join(', '));
        setGadgetBox(attr.whatsInBox);
      }
      setErrors({});
      setUploadError(null);
      setSubmitError(null);
    } else {
      resetForm();
    }
  }, [open, productToEdit]);

  function resetForm() {
    setName('');
    setBrand('');
    setPriceGhs('');
    setDiscountPriceGhs('');
    setUnitLabel('');
    setUnitPriceGhs('');
    setUnitPriceBasis('');
    setStock('20');
    setShortDesc('');
    setDescription('');
    setTags('New');
    setIsFeatured(true);
    setIsActive(true);
    setFoodIngredients('');
    setFoodAllergens('');
    setFoodDietary([]);
    setImages([]);
    setErrors({});
    setUploadError(null);
    setSubmitError(null);
  }

  function toggleDietary(flag: 'vegan' | 'vegetarian' | 'gluten-free') {
    setFoodDietary((prev) =>
      prev.includes(flag) ? prev.filter((item) => item !== flag) : [...prev, flag],
    );
  }

  async function handleFileSelect(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadError(null);
    setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files).slice(0, 4)) {
        const slugHint = brand.trim() || name.trim() ? `${brand}-${name}` : file.name;
        const url = await uploadProductImage(file, slugHint);
        uploaded.push(url);
      }
      setImages((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setSubmitError(null);

    const parsed = createProductSchema.safeParse({
      name,
      brand,
      categorySlug,
      short_description: shortDesc,
      description,
      priceGhs,
      discountPriceGhs: discountPriceGhs.trim() === '' ? '' : discountPriceGhs,
      unit_label: unitLabel,
      unitPriceGhs: unitPriceGhs.trim() === '' ? '' : unitPriceGhs,
      unitPriceBasis,
      stock,
      tags,
      is_featured: isFeatured,
      is_active: isActive,
      foodOrigin,
      foodIngredients,
      foodAllergens,
      foodDietary,
      wineVintage,
      wineGrape,
      wineRegion,
      wineAbv,
      wineSweetness,
      laundryWashes,
      laundryScent,
      laundryEco,
      laundrySensitive,
      laundryUsage,
      bodySkinType,
      bodyScent,
      bodyVegan,
      bodyIngredients,
      gadgetPower,
      gadgetWarranty,
      gadgetFeatures,
      gadgetBox,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    setSubmitting(true);
    try {
      if (productToEdit) {
        const updated = await updateFullProductAdmin(
          productToEdit.id,
          parsed.data,
          images,
          loadedStock,
          productToEdit.attributes,
        );
        onSaved(updated, 'edit');
      } else {
        const created = await createProductAdmin(parsed.data, images);
        onSaved(created, 'create');
      }
      resetForm();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof StockChangedError) setLoadedStock(err.currentStock);
      setSubmitError(err instanceof Error ? err.message : 'Unable to save product');
    } finally {
      setSubmitting(false);
    }
  }

  const previewPrice = Number(priceGhs) > 0 ? formatMoney(Math.round(Number(priceGhs) * 100)) : null;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[var(--color-ink)]/45 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby="add-product-desc"
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[90vh] w-[94vw] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg)] shadow-2xl focus:outline-none"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-4">
            <div>
              <Dialog.Title className="font-serif-editorial text-2xl font-semibold text-[var(--color-ink)]">
                {isEditing ? 'Edit Product' : 'Add New Product'}
              </Dialog.Title>
              <p id="add-product-desc" className="mt-0.5 text-xs text-[var(--color-muted)]">
                {isEditing
                  ? 'Update details, GHS pricing, stock, or photos directly in Supabase.'
                  : 'Only Product Name and Price (GHS) are required — everything else is optional.'}
              </p>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close add product modal"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          {/* Scrollable Form */}
          <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 space-y-6 overflow-y-auto p-6">
            {/* Department */}
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                Department *
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {(
                  [
                    { slug: 'food', label: 'Food & Groceries' },
                    { slug: 'wine', label: 'Drinks & Cellar' },
                    { slug: 'laundry', label: 'Laundry' },
                    { slug: 'body-essentials', label: 'Body' },
                    { slug: 'gadgets', label: 'Gadgets' },
                  ] as const
                ).map((dept) => (
                  <button
                    key={dept.slug}
                    type="button"
                    onClick={() => setCategorySlug(dept.slug)}
                    className={cn(
                      'cursor-pointer rounded-[var(--radius-sm)] border px-3 py-2 text-xs font-medium transition-colors',
                      categorySlug === dept.slug
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-primary)]',
                    )}
                  >
                    {dept.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Supabase Storage Image Uploader */}
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                  Product Photos (Supabase Storage)
                </span>
                <span className="text-[11px] text-[var(--color-muted)]">JPG, PNG, WebP · max 5 MB</span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-3">
                {images.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="group relative h-24 w-20 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)]"
                  >
                    <img src={url} alt={`Product preview ${idx + 1}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      aria-label="Remove image"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute right-1 top-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[var(--color-ink)]/75 text-white opacity-90 hover:bg-[var(--color-danger)]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 rounded bg-[var(--color-primary)]/90 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                        Main
                      </span>
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-24 w-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs font-medium text-[var(--color-primary)] transition-colors hover:border-[var(--color-primary)] hover:bg-[var(--color-primary-soft)]/40 disabled:opacity-60"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span>Uploading…</span>
                    </>
                  ) : (
                    <>
                      <ImagePlus className="h-5 w-5" />
                      <span>Upload Photo</span>
                    </>
                  )}
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleFileSelect(e.target.files)}
                />
              </div>
              {uploadError && (
                <p className="mt-1.5 text-xs text-[var(--color-danger)]">{uploadError}</p>
              )}
            </div>

            {/* Core fields — only Name & Price are required */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prod-name" className="text-xs font-medium">
                  Product Name *
                </label>
                <Input
                  id="prod-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Whole Hazelnut Milk Chocolate"
                  className="mt-1"
                />
                {errors.name && <p className="mt-1 text-xs text-[var(--color-danger)]">{errors.name}</p>}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="prod-price" className="text-xs font-medium">
                    Price (GHS ₵) *
                  </label>
                  {previewPrice && <Badge tone="primary">{previewPrice}</Badge>}
                </div>
                <Input
                  id="prod-price"
                  type="number"
                  step="0.50"
                  min="0.50"
                  value={priceGhs}
                  onChange={(e) => setPriceGhs(e.target.value)}
                  placeholder="145.00"
                  className="mt-1"
                />
                {errors.priceGhs && (
                  <p className="mt-1 text-xs text-[var(--color-danger)]">{errors.priceGhs}</p>
                )}
              </div>

              <div className="sm:col-span-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="prod-discount-price" className="text-xs font-semibold text-[var(--color-heading)]">
                    Discount Price (GHS ₵) — optional
                  </label>
                  {Number(priceGhs) > 0 &&
                    Number(discountPriceGhs) > 0 &&
                    Number(discountPriceGhs) < Number(priceGhs) && (
                      <span className="rounded-md bg-[#16A34A] px-2 py-0.5 text-[11px] font-bold text-white">
                        -
                        {Math.max(
                          1,
                          Math.round(
                            ((Number(priceGhs) - Number(discountPriceGhs)) / Number(priceGhs)) * 100,
                          ),
                        )}
                        % OFF
                      </span>
                    )}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Input
                    id="prod-discount-price"
                    type="number"
                    step="0.50"
                    min="0.50"
                    value={discountPriceGhs}
                    onChange={(e) => setDiscountPriceGhs(e.target.value)}
                    placeholder="Leave blank for no discount"
                    className="max-w-[220px]"
                  />
                  {Number(priceGhs) > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[10, 20, 30].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() =>
                            setDiscountPriceGhs(
                              Math.max(0.5, Number(priceGhs) * (1 - pct / 100)).toFixed(2),
                            )
                          }
                          className="cursor-pointer rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-primary)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary-soft)]"
                        >
                          -{pct}%
                        </button>
                      ))}
                      {discountPriceGhs && (
                        <button
                          type="button"
                          onClick={() => setDiscountPriceGhs('')}
                          className="cursor-pointer rounded-full border border-[var(--color-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-muted)] hover:border-[var(--color-danger)] hover:text-[var(--color-danger)]"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {errors.discountPriceGhs && (
                  <p className="mt-1 text-xs text-[var(--color-danger)]">
                    {errors.discountPriceGhs}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="prod-brand" className="text-xs font-medium">
                  Brand (optional)
                </label>
                <Input
                  id="prod-brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. Ritter Sport, Dr. Loosen, Persil"
                  className="mt-1"
                />
              </div>

              <div>
                <label htmlFor="prod-unit" className="text-xs font-medium">
                  Size / Weight (optional)
                </label>
                <Input
                  id="prod-unit"
                  value={unitLabel}
                  onChange={(e) => setUnitLabel(e.target.value)}
                  placeholder="e.g. 500 g, 750 ml, 1.5 L · 22 washes"
                  className="mt-1"
                />
              </div>

              <div>
                <label htmlFor="prod-stock" className="text-xs font-medium">
                  Stock (optional)
                </label>
                <Input
                  id="prod-stock"
                  type="number"
                  min="0"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="mt-1"
                />
              </div>

              <div>
                <label htmlFor="prod-tags" className="text-xs font-medium">
                  Badges / Tags (optional)
                </label>
                <Input
                  id="prod-tags"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="New, Bestseller, Vegan"
                  className="mt-1"
                />
              </div>

              <div>
                <label htmlFor="prod-unit-price" className="text-xs font-medium">
                  Unit Price GHS (optional)
                </label>
                <Input
                  id="prod-unit-price"
                  type="number"
                  step="0.50"
                  value={unitPriceGhs}
                  onChange={(e) => setUnitPriceGhs(e.target.value)}
                  placeholder="e.g. 290.00"
                  className="mt-1"
                />
              </div>

              <div>
                <label htmlFor="prod-unit-basis" className="text-xs font-medium">
                  Unit Price Basis (optional)
                </label>
                <Input
                  id="prod-unit-basis"
                  value={unitPriceBasis}
                  onChange={(e) => setUnitPriceBasis(e.target.value)}
                  placeholder="per kg / per L / per 100 ml"
                  className="mt-1"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="prod-short" className="text-xs font-medium">
                  Short Summary (optional)
                </label>
                <Input
                  id="prod-short"
                  value={shortDesc}
                  onChange={(e) => setShortDesc(e.target.value)}
                  placeholder="One crisp line shown on product cards"
                  className="mt-1"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="prod-desc" className="text-xs font-medium">
                  Full Description (optional)
                </label>
                <textarea
                  id="prod-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Story, provenance, serving or usage notes…"
                  className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-3 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>
            </div>

            {/* Category-Specific Compliance & Attributes (all optional) */}
            <details className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
              <summary className="cursor-pointer select-none text-xs font-semibold uppercase tracking-wider text-[var(--color-primary)]">
                Additional Department Details (optional)
              </summary>

              <div className="mt-4 space-y-3">
              {categorySlug === 'food' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="food-ing" className="text-xs font-medium">
                      Ingredients (optional)
                    </label>
                    <Input
                      id="food-ing"
                      value={foodIngredients}
                      onChange={(e) => setFoodIngredients(e.target.value)}
                      placeholder="List full ingredients from German label…"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <label htmlFor="food-allergens" className="text-xs font-medium">
                      Allergens (comma-separated)
                    </label>
                    <Input
                      id="food-allergens"
                      value={foodAllergens}
                      onChange={(e) => setFoodAllergens(e.target.value)}
                      placeholder="Gluten, Milk, Hazelnuts"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <label htmlFor="food-origin" className="text-xs font-medium">
                      German Origin
                    </label>
                    <Input
                      id="food-origin"
                      value={foodOrigin}
                      onChange={(e) => setFoodOrigin(e.target.value)}
                      placeholder="e.g. Waldenbuch, Germany"
                      className="mt-1"
                    />
                  </div>
                  <div className="flex flex-wrap gap-3 sm:col-span-2">
                    {(['vegan', 'vegetarian', 'gluten-free'] as const).map((flag) => (
                      <label key={flag} className="inline-flex cursor-pointer items-center gap-1.5 text-xs capitalize">
                        <input
                          type="checkbox"
                          checked={foodDietary.includes(flag)}
                          onChange={() => toggleDietary(flag)}
                          className="accent-[var(--color-primary)]"
                        />
                        {flag}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {categorySlug === 'wine' && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="wine-grape" className="text-xs font-medium">
                      Grape (optional)
                    </label>
                    <Input
                      id="wine-grape"
                      value={wineGrape}
                      onChange={(e) => setWineGrape(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <label htmlFor="wine-region" className="text-xs font-medium">
                      German Region
                    </label>
                    <Input
                      id="wine-region"
                      value={wineRegion}
                      onChange={(e) => setWineRegion(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <label htmlFor="wine-vintage" className="text-xs font-medium">
                      Vintage
                    </label>
                    <Input
                      id="wine-vintage"
                      type="number"
                      value={wineVintage}
                      onChange={(e) => setWineVintage(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <label htmlFor="wine-abv" className="text-xs font-medium">
                      ABV
                    </label>
                    <Input
                      id="wine-abv"
                      value={wineAbv}
                      onChange={(e) => setWineAbv(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="wine-sweetness" className="text-xs font-medium">
                      Sweetness Style
                    </label>
                    <select
                      id="wine-sweetness"
                      value={wineSweetness}
                      onChange={(e) =>
                        setWineSweetness(e.target.value as 'trocken' | 'halbtrocken' | 'lieblich')
                      }
                      className="mt-1 h-11 w-full rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm"
                    >
                      <option value="trocken">Trocken (Dry)</option>
                      <option value="halbtrocken">Halbtrocken (Off-Dry)</option>
                      <option value="lieblich">Lieblich (Sweet)</option>
                    </select>
                  </div>
                </div>
              )}

              {categorySlug === 'laundry' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="laundry-washes" className="text-xs font-medium">
                      Number of Washes
                    </label>
                    <Input
                      id="laundry-washes"
                      type="number"
                      value={laundryWashes}
                      onChange={(e) => setLaundryWashes(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <label htmlFor="laundry-scent" className="text-xs font-medium">
                      Scent
                    </label>
                    <Input
                      id="laundry-scent"
                      value={laundryScent}
                      onChange={(e) => setLaundryScent(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="laundry-usage" className="text-xs font-medium">
                      Usage Instructions
                    </label>
                    <Input
                      id="laundry-usage"
                      value={laundryUsage}
                      onChange={(e) => setLaundryUsage(e.target.value)}
                      placeholder="e.g. 1 cap for standard 4–5 kg load"
                      className="mt-1"
                    />
                  </div>
                  <div className="flex gap-4 sm:col-span-2 text-xs">
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={laundryEco}
                        onChange={(e) => setLaundryEco(e.target.checked)}
                        className="accent-[var(--color-primary)]"
                      />
                      Eco-friendly formula
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={laundrySensitive}
                        onChange={(e) => setLaundrySensitive(e.target.checked)}
                        className="accent-[var(--color-primary)]"
                      />
                      Sensitive skin friendly
                    </label>
                  </div>
                </div>
              )}

              {categorySlug === 'body-essentials' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="body-skin" className="text-xs font-medium">
                      Skin Suitability
                    </label>
                    <Input
                      id="body-skin"
                      value={bodySkinType}
                      onChange={(e) => setBodySkinType(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <label htmlFor="body-scent" className="text-xs font-medium">
                      Scent Profile
                    </label>
                    <Input
                      id="body-scent"
                      value={bodyScent}
                      onChange={(e) => setBodyScent(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="body-ing" className="text-xs font-medium">
                      Key Ingredients
                    </label>
                    <Input
                      id="body-ing"
                      value={bodyIngredients}
                      onChange={(e) => setBodyIngredients(e.target.value)}
                      placeholder="Key oils, extracts, or INCI highlights"
                      className="mt-1"
                    />
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={bodyVegan}
                      onChange={(e) => setBodyVegan(e.target.checked)}
                      className="accent-[var(--color-primary)]"
                    />
                    Vegan formula
                  </label>
                </div>
              )}

              {categorySlug === 'gadgets' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="gadget-power" className="text-xs font-medium">
                      Power / Voltage (optional)
                    </label>
                    <Input
                      id="gadget-power"
                      value={gadgetPower}
                      onChange={(e) => setGadgetPower(e.target.value)}
                      placeholder="e.g. 2400W · 220–240V"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <label htmlFor="gadget-warranty" className="text-xs font-medium">
                      Warranty (optional)
                    </label>
                    <Input
                      id="gadget-warranty"
                      value={gadgetWarranty}
                      onChange={(e) => setGadgetWarranty(e.target.value)}
                      placeholder="e.g. 12-month store warranty"
                      className="mt-1"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="gadget-features" className="text-xs font-medium">
                      Key Features (comma-separated, optional)
                    </label>
                    <Input
                      id="gadget-features"
                      value={gadgetFeatures}
                      onChange={(e) => setGadgetFeatures(e.target.value)}
                      placeholder="Ceramic soleplate, Anti-drip, Rapid heat-up"
                      className="mt-1"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="gadget-box" className="text-xs font-medium">
                      In the Box (optional)
                    </label>
                    <Input
                      id="gadget-box"
                      value={gadgetBox}
                      onChange={(e) => setGadgetBox(e.target.value)}
                      placeholder="Appliance, UK/Ghana adapter plug, user manual"
                      className="mt-1"
                    />
                  </div>
                </div>
              )}
              </div>
            </details>

            {/* Visibility checkboxes */}
            <div className="flex flex-wrap gap-5 text-xs font-medium text-[var(--color-ink)]">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="h-4 w-4 accent-[var(--color-primary)]"
                />
                Feature on Home page
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-[var(--color-primary)]"
                />
                Publish immediately
              </label>
            </div>

            {submitError && (
              <div className="rounded-[var(--radius-sm)] bg-[var(--color-danger-bg)] p-3 text-xs text-[var(--color-danger)]">
                {submitError}
              </div>
            )}

            {/* Footer actions */}
            <div className="flex items-center justify-end gap-3 border-t border-[var(--color-border)] pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting || uploading}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {isEditing ? 'Saving…' : 'Publishing…'}
                  </>
                ) : isEditing ? (
                  <>
                    <Save className="h-4 w-4" />
                    Save Changes
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    Publish Product
                  </>
                )}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
