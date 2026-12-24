import { beforeEach, expect, it, vi } from 'vitest';
import { createProductSchema } from '@/lib/validators';

const requests = vi.hoisted(
  () => [] as Array<{ patch?: Record<string, unknown>; stock?: unknown }>,
);
const live = vi.hoisted(() => ({ stock: 14 }));

// Answers like the database does: an update filtered on an outdated stock figure matches no row
vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    from: (table: string) => {
      const request: (typeof requests)[number] = {};
      const query = {
        select: () => query,
        update: (patch: Record<string, unknown>) => {
          request.patch = patch;
          requests.push(request);
          return query;
        },
        eq: (column: string, value: unknown) => {
          if (column === 'stock') request.stock = value;
          return query;
        },
        single: async () => ({ data: { id: 'cat' }, error: null }),
        maybeSingle: async () => {
          if (table !== 'products') throw new Error(`Unexpected table ${table}`);
          if (request.stock !== undefined && request.stock !== live.stock)
            return { data: null, error: null };
          return { data: { stock: live.stock, categories: { slug: 'food' } }, error: null };
        },
      };
      return query;
    },
  },
}));

const { StockChangedError, updateFullProductAdmin } = await import('@/lib/dataService');
const form = (stock: number) =>
  createProductSchema.parse({ name: 'Coffee', categorySlug: 'food', priceGhs: 10, stock });

beforeEach(() => {
  requests.length = 0;
});

it('leaves stock alone when only other details were edited', async () => {
  await updateFullProductAdmin('p', form(15), [], 15);
  expect(requests[0]!.patch).not.toHaveProperty('stock');
});

it('refuses a stock edit based on an outdated figure, then accepts it once re-checked', async () => {
  const outdated = updateFullProductAdmin('p', form(20), [], 15);
  await expect(outdated).rejects.toBeInstanceOf(StockChangedError);
  await expect(outdated).rejects.toMatchObject({ currentStock: 14 });

  await updateFullProductAdmin('p', form(20), [], 14);
  expect(requests.at(-1)).toMatchObject({ patch: { stock: 20 }, stock: 14 });
});
