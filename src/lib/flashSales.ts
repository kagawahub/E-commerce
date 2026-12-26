import type { FlashSaleConfig, FlashSaleData } from '@/types/database';

export interface ActiveFlashDeal {
  salePricePesewas: number;
  discountPct: number;
  endsAt: string;
}

export function isFlashSaleLive(config?: FlashSaleConfig | null, nowMs = Date.now()): boolean {
  if (!config?.is_visible) return false;
  const startsMs = new Date(config.starts_at).getTime();
  const endsMs = new Date(config.ends_at).getTime();
  return Number.isFinite(startsMs) && Number.isFinite(endsMs) && nowMs >= startsMs && nowMs < endsMs;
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
