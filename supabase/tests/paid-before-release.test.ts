// @vitest-environment node
// Runs the real migrations in an in-process Postgres (PGlite) and calls the real
// confirm-pickup handler, so the "no release before payment" rule is tested on the server side.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../migrations');
const ADMIN_ID = '00000000-0000-0000-0000-00000000000a';
const UNPAID_STATUSES = ['pending', 'awaiting_momo', 'cod_due', 'failed', 'refunded'];
const UNPAID_ERROR = /has not been paid/;

// The parts of a Supabase project that the migrations expect to exist already
const SUPABASE_STUB = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (id uuid, bucket_id text);
`;

let db: PGlite;

async function insertOrder(paymentStatus: string, orderStatus = 'pending', confirmed = false) {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.orders (order_number, guest_email, guest_name, guest_phone,
       shipping_zone_id, shipping_address, payment_method, payment_status, order_status,
       subtotal_pesewas, shipping_pesewas, total_pesewas, pickup_confirmed)
     values ('DS-' || gen_random_uuid(), 'a@example.com', 'Ama', '0551234987', 'accra-pickup',
       '{}', 'momo_mtn', $1, $2, 100, 0, 100, $3) returning id`,
    [paymentStatus, orderStatus, confirmed],
  );
  return rows[0]!.id;
}

async function setStatus(id: string, status: string) {
  const { rows } = await db.query<{ order_status: string }>(
    'update public.orders set order_status = $2 where id = $1 returning order_status',
    [id, status],
  );
  return rows[0]?.order_status;
}

beforeAll(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(SUPABASE_STUB);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) {
    await db.exec(readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
  }
  await db.exec(`insert into auth.users values ('${ADMIN_ID}');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');`);
}, 60_000);

afterAll(() => db?.close());

describe('orders table: paid before release', () => {
  beforeEach(() => db.exec('reset role'));

  it.each(UNPAID_STATUSES)('rejects every release step for a %s order', async (paymentStatus) => {
    const id = await insertOrder(paymentStatus);
    await expect(setStatus(id, 'out_for_delivery')).rejects.toThrow(UNPAID_ERROR);
    await expect(setStatus(id, 'delivered')).rejects.toThrow(UNPAID_ERROR);
    await expect(
      db.query('update public.orders set pickup_confirmed = true where id = $1', [id]),
    ).rejects.toThrow(UNPAID_ERROR);
  });

  it('rejects an unpaid order inserted as already released', async () => {
    await expect(insertOrder('pending', 'delivered')).rejects.toThrow(UNPAID_ERROR);
    await expect(insertOrder('pending', 'pending', true)).rejects.toThrow(UNPAID_ERROR);
  });

  it('holds a signed-in admin calling the Data API directly to the rule', async () => {
    const unpaid = await insertOrder('awaiting_momo');
    const paid = await insertOrder('paid');
    await db.exec(`set request.jwt.claim.sub = '${ADMIN_ID}'; set role authenticated;`);

    await expect(setStatus(unpaid, 'delivered')).rejects.toThrow(UNPAID_ERROR);
    expect(await setStatus(paid, 'delivered')).toBe('delivered');
    // Admins cannot get round the rule by marking the order paid themselves
    await expect(
      db.query(`update public.orders set payment_status = 'paid' where id = $1`, [unpaid]),
    ).rejects.toThrow(/permission denied/);
  });

  it('still lets staff prepare or cancel an unpaid order', async () => {
    const id = await insertOrder('awaiting_momo');
    for (const status of ['confirmed', 'packed', 'cancelled']) {
      expect(await setStatus(id, status)).toBe(status);
    }
  });

  it('allows release once paid, and a refund after delivery', async () => {
    const id = await insertOrder('awaiting_momo');
    await db.query(`update public.orders set payment_status = 'paid' where id = $1`, [id]);
    await db.query('update public.orders set pickup_confirmed = true where id = $1', [id]);
    expect(await setStatus(id, 'delivered')).toBe('delivered');
    await db.query(`update public.orders set payment_status = 'refunded' where id = $1`, [id]);
  });
});

describe('confirm-pickup Edge Function', () => {
  type Row = Record<string, unknown>;
  let handler: (req: Request) => Promise<Response>;
  let order: Row;
  let updates: Row[];
  let beforeUpdate: () => void;

  // Minimal stand-in for the supabase-js calls the function makes
  const client = {
    auth: { getUser: async () => ({ data: { user: null } }) },
    from: () => {
      let patch: Row | null = null;
      const filters: Array<[string, unknown]> = [];
      const query = {
        select: () => query,
        update: (values: Row) => ((patch = values), query),
        eq: (column: string, value: unknown) => (filters.push([column, value]), query),
        maybeSingle: async () => {
          if (patch) beforeUpdate();
          if (!filters.every(([c, v]) => order[c] === v)) return { data: null, error: null };
          if (patch) {
            updates.push(patch);
            Object.assign(order, patch);
          }
          return { data: { ...order }, error: null };
        },
      };
      return query;
    },
  };

  beforeAll(async () => {
    vi.doMock('https://esm.sh/@supabase/supabase-js@2.95.3', () => ({
      createClient: () => client,
    }));
    vi.doMock('https://esm.sh/zod@3.24.2', () => import('zod'));
    vi.stubGlobal('Deno', {
      env: { get: () => 'test' },
      serve: (fn: typeof handler) => (handler = fn),
    });
    await import('../functions/confirm-pickup/index.ts');
  });

  afterAll(() => vi.unstubAllGlobals());

  beforeEach(() => {
    updates = [];
    beforeUpdate = () => {};
    order = {
      id: 'o1',
      order_number: 'DS-2026-ABC123',
      customer_id: null,
      guest_phone: '0551234987',
      payment_status: 'paid',
      pickup_confirmed: false,
      pickup_confirmed_at: null,
    };
  });

  const call = (phone = '0551234987') =>
    handler(
      new Request('http://localhost/confirm-pickup', {
        method: 'POST',
        body: JSON.stringify({ orderNumber: 'ds-2026-abc123', phone }),
      }),
    );

  it.each(UNPAID_STATUSES)('refuses a %s order without touching it', async (status) => {
    order.payment_status = status;
    const res = await call();
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/has not been received/);
    expect(updates).toEqual([]);
  });

  it('refuses an unpaid order that was confirmed before this rule existed', async () => {
    Object.assign(order, { payment_status: 'awaiting_momo', pickup_confirmed: true });
    expect((await call()).status).toBe(409);
  });

  it('refuses when the payment is reversed between the check and the update', async () => {
    beforeUpdate = () => (order.payment_status = 'refunded');
    expect((await call()).status).toBe(409);
    expect(updates).toEqual([]);
  });

  it('does not reveal payment status to someone with the wrong phone', async () => {
    order.payment_status = 'awaiting_momo';
    expect((await call('0200000000')).status).toBe(403);
  });

  it('confirms a paid order', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ pickup_confirmed: true });
    expect(updates).toHaveLength(1);
  });
});
