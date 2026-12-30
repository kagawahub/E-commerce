import type { FlashSaleConfig, FlashSaleData, Product } from '@/types/database';

export interface ActiveFlashDeal {
  salePricePesewas: number;
  discountPct: number;
  endsAt: string;
}

export interface EffectiveProductDeal {
  kind: 'flash' | 'discount';
  salePricePesewas: number;
  discountPct: number;
  endsAt?: string;
}

export function isFlashSaleLive(config?: FlashSaleConfig | null, nowMs = Date.now()): boolean {
  if (!config?.is_visible) return false;
  const endsMs = new Date(config.ends_at).getTime();
  return Number.isFinite(endsMs) && nowMs < endsMs;
}

export function getActiveFlashDeal(
  flashSales: FlashSaleData | undefined,
  productId: string,
  regularPricePesewas: number,
  nowMs = Date.now(),
): ActiveFlashDeal | null {
  if (!flashSales || !isFlashSaleLive(flashSales.config, nowMs)) return null;
  const match = flashSales.items.find((item) => item.product_id === productId);
  if (!match || match.sale_price_pesewas <= 0 || match.sale_price_pesewas >= regularPricePesewas) {
    return null;
  }
  const discountPct = Math.max(
    1,
    Math.round(((regularPricePesewas - match.sale_price_pesewas) / regularPricePesewas) * 100),
  );
  return {
    salePricePesewas: match.sale_price_pesewas,
    discountPct,
    endsAt: flashSales.config.ends_at,
  };
}

/**
 * Returns the active deal for a product:
 * 1. Active Flash Sale price (highest priority while live)
 * 2. Regular product discount price (`discount_price_pesewas`)
 * 3. `null` if no discount applies
 */
export function getEffectiveProductDeal(
  product: Pick<Product, 'id' | 'price_pesewas' | 'discount_price_pesewas'>,
  flashSales: FlashSaleData | undefined,
  nowMs = Date.now(),
): EffectiveProductDeal | null {
  const flashDeal = getActiveFlashDeal(flashSales, product.id, product.price_pesewas, nowMs);
  if (flashDeal) {
    return {
      kind: 'flash',
      salePricePesewas: flashDeal.salePricePesewas,
      discountPct: flashDeal.discountPct,
      endsAt: flashDeal.endsAt,
    };
  }

  const dp = product.discount_price_pesewas;
  if (typeof dp === 'number' && dp > 0 && dp < product.price_pesewas) {
    const discountPct = Math.max(
      1,
      Math.round(((product.price_pesewas - dp) / product.price_pesewas) * 100),
    );
    return {
      kind: 'discount',
      salePricePesewas: dp,
      discountPct,
    };
  }

  return null;
}

/**
 * Resolves the authoritative live unit price (in pesewas) for a cart line item
 * using the latest catalog product + active Flash Sales, falling back to the
 * stored cart snapshot if the catalog is still loading.
 */
export function resolveLiveUnitPrice(
  productId: string,
  fallbackPricePesewas: number,
  productById: Map<string, Product>,
  flashSales: FlashSaleData | undefined,
): number {
  const live = productById.get(productId);
  if (!live) return fallbackPricePesewas;
  const deal = getEffectiveProductDeal(live, flashSales);
  return deal ? deal.salePricePesewas : live.price_pesewas;
}
