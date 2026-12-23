// @vitest-environment node
import { createHmac } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestClient, createTestDb } from './testDb';

type Handler = (req: Request) => Promise<Response>;
interface StockOrder {
  order_status: string;
  payment_status: string;
  stock_status: string;
}

const SECRET = 'sk_test_example';
const ADMIN = '00000000-0000-4000-8000-0000000000aa';

let db: PGlite;
let env: Record<string, string>;
let emails: Array<{ to: string[]; subject: string }>;
let paystackCalls: number;
let paystackDown: boolean;
const handlers: Record<string, Handler> = {};

vi.mock('@supabase/supabase-js', () => ({ createClient: () => createTestClient(db) }));

async function loadFunction(name: string) {
  let handler: Handler | undefined;
  vi.stubGlobal('Deno', {
    env: { get: (key: string) => env[key] },
    serve: (fn: Handler) => {
      handler = fn;
    },
  });
  await import(`../functions/${name}/index.ts`);
  handlers[name] = handler!;
}

beforeAll(async () => {
  db = await createTestDb();
  await db.exec(`
    insert into auth.users values ('${ADMIN}');
    insert into public.admin_users (user_id) values ('${ADMIN}');
  `);
  await loadFunction('create-order');
  await loadFunction('verify-payment');
  await loadFunction('payment-webhook');
}, 60_000);

let productId: string;

beforeEach(async () => {
  env = {
    PAYSTACK_SECRET_KEY: SECRET,
    RESEND_API_KEY: 're_test',
    OWNER_ALERT_EMAIL: 'owner@example.com',
  };
  emails = [];
  paystackCalls = 0;
  paystackDown = false;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (url: string, init: { body?: string }) => {
    if (url === 'https://api.resend.com/emails') {
      emails.push(JSON.parse(init.body!));
      return Response.json({ id: 'email' });
    }
    if (url === 'https://api.paystack.co/transaction/initialize') {
      paystackCalls += 1;
      if (paystackDown) return Response.json({ status: false, message: 'Down' }, { status: 502 });
      return Response.json({ status: true, data: { authorization_url: 'https://pay.example' } });
    }
    const reference = url.split('/verify/')[1]!;
    return Response.json({
      status: true,
      data: { status: 'success', currency: 'GHS', amount: await amountOf(reference), reference },
    });
  });

  await db.exec('delete from public.orders; delete from public.products;');
  const { rows } = await db.query<{ id: string }>(`
    insert into public.products (slug, name, description, category_id, brand, price_pesewas, unit_label, stock)
    select 'coffee', 'Filter Coffee', '', id, 'Test', 19500, '500g', 1
    from public.categories limit 1
    returning id
  `);
  productId = rows[0]!.id;
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function amountOf(reference: string) {
  const { rows } = await db.query<{ amount_pesewas: number }>(
    'select amount_pesewas from public.payments where provider_reference = $1',
    [reference],
  );
  return rows[0]!.amount_pesewas;
}

function post(name: string, body: unknown, headers: Record<string, string> = {}) {
  return handlers[name]!(
    new Request('http://localhost', { method: 'POST', body: JSON.stringify(body), headers }),
  );
}

async function checkout(buyer = 'ama', items = [{ productId, quantity: 1 }]) {
  const res = await post('create-order', {
    guestName: 'Test Buyer',
    guestEmail: `${buyer}@example.com`,
    guestPhone: '0244123456',
    shippingZoneId: 'accra-pickup',
    address: {},
    paymentMethod: 'momo_mtn',
    momoNumber: '0244123456',
    items,
  });
  const body = (await res.json()) as {
    error?: string;
    order?: { id: string; order_number: string };
  };
  return {
    status: res.status,
    error: body.error,
    id: body.order?.id ?? '',
    reference: `PAY-${body.order?.order_number}`,
  };
}

async function webhook(reference: string, event = 'charge.success') {
  const body = {
    event,
    data: { reference, status: 'success', currency: 'GHS', amount: await amountOf(reference) },
  };
  const signature = createHmac('sha512', SECRET).update(JSON.stringify(body)).digest('hex');
  return post('payment-webhook', body, { 'x-paystack-signature': signature });
}

const verify = (reference: string) => post('verify-payment', { reference });

async function stock() {
  const { rows } = await db.query<{ stock: number }>(
    'select stock from public.products where id = $1',
    [productId],
  );
  return rows[0]!.stock;
}

async function orderState(id: string) {
  const { rows } = await db.query<StockOrder>(
    'select order_status, payment_status, stock_status from public.orders where id = $1',
    [id],
  );
  return rows[0]!;
}

/** What the admin page does: a signed-in admin updates order_status directly. */
function setStatusAsAdmin(id: string, status: string) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role authenticated; set local request.jwt.claim.sub = '${ADMIN}'`);
    await tx.query('update public.orders set order_status = $1 where id = $2', [status, id]);
  });
}

const expireHold = (id: string) =>
  db.query(`update public.orders set hold_expires_at = now() - interval '1 second' where id = $1`, [
    id,
  ]);

describe('two buyers for the last item', () => {
  it('holds the item for the first buyer and turns the second away before payment', async () => {
    const results = await Promise.all([checkout('ama'), checkout('kofi')]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409)!.error).toBe('Not enough stock for Filter Coffee');
    expect(paystackCalls).toBe(1);
    expect(await stock()).toBe(0);
    const { rows } = await db.query('select id from public.orders');
    expect(rows).toHaveLength(1);
  });

  it('adds up repeated lines for the same product', async () => {
    const line = { productId, quantity: 1 };
    expect((await checkout('ama', [line, line])).status).toBe(409);
    expect(await stock()).toBe(1);
  });

  it('lets the same buyer go back and check out again', async () => {
    const first = await checkout('ama');
    expect((await checkout('ama')).status).toBe(201);
    expect((await orderState(first.id)).stock_status).toBe('released');
    expect(await stock()).toBe(0);
  });
});

describe('payment confirmation', () => {
  it('settles once and emails once when the webhook and the redirect arrive together', async () => {
    const order = await checkout();
    const [hook, redirect] = await Promise.all([webhook(order.reference), verify(order.reference)]);
    expect([hook.status, redirect.status]).toEqual([200, 200]);
    await webhook(order.reference);

    expect(emails.map((e) => e.to[0]).sort()).toEqual(['ama@example.com', 'owner@example.com']);
    expect(await stock()).toBe(0);
    expect(await orderState(order.id)).toEqual({
      order_status: 'confirmed',
      payment_status: 'paid',
      stock_status: 'committed',
    });
  });

  it('ignores a failure that arrives after success', async () => {
    const order = await checkout();
    await webhook(order.reference);
    await webhook(order.reference, 'charge.failed');
    await webhook(order.reference);

    expect((await orderState(order.id)).payment_status).toBe('paid');
    expect(emails).toHaveLength(2);
  });

  it('accepts a retry that succeeds after a failure', async () => {
    const order = await checkout();
    await webhook(order.reference, 'charge.failed');
    expect((await orderState(order.id)).stock_status).toBe('held');
    await webhook(order.reference);
    expect((await orderState(order.id)).order_status).toBe('confirmed');
  });
});

describe('expired holds', () => {
  it('lasts 30 minutes and then goes to the next buyer', async () => {
    const first = await checkout('ama');
    const { rows } = await db.query<{ minutes: number }>(
      `select extract(epoch from hold_expires_at - created_at)::integer / 60 as minutes
       from public.orders where id = $1`,
      [first.id],
    );
    expect(rows[0]!.minutes).toBe(30);

    await expireHold(first.id);
    expect((await checkout('kofi')).status).toBe(201);
    expect(await stock()).toBe(0);
  });

  it('still confirms a late payment when the item is available', async () => {
    const order = await checkout();
    await expireHold(order.id);
    await db.query('select public.release_stock_holds()');
    expect(await stock()).toBe(1);

    await webhook(order.reference);
    expect(await stock()).toBe(0);
    expect((await orderState(order.id)).stock_status).toBe('committed');
  });

  it('flags a late payment for a sold-out item to the owner instead of confirming it', async () => {
    const late = await checkout('ama');
    await expireHold(late.id);
    await webhook((await checkout('kofi')).reference);
    emails = [];

    expect((await verify(late.reference)).status).toBe(200);
    expect(await orderState(late.id)).toEqual({
      order_status: 'pending',
      payment_status: 'paid',
      stock_status: 'short',
    });
    expect(await stock()).toBe(0);
    expect(emails).toHaveLength(1);
    expect(emails[0]!.to).toEqual(['owner@example.com']);
    expect(emails[0]!.subject).toContain('Action needed');

    await expect(setStatusAsAdmin(late.id, 'confirmed')).rejects.toThrow(
      'Not enough stock for Filter Coffee',
    );
  });
});

describe('cancellation', () => {
  it('returns the stock of an unpaid order once', async () => {
    const order = await checkout();
    await setStatusAsAdmin(order.id, 'cancelled');
    expect(await stock()).toBe(1);
    await setStatusAsAdmin(order.id, 'cancelled');
    await db.query('select public.release_stock_holds()');
    expect(await stock()).toBe(1);
  });

  it('returns the stock of a paid order, and takes it again if the order is reopened', async () => {
    const order = await checkout();
    await webhook(order.reference);
    await setStatusAsAdmin(order.id, 'cancelled');
    expect(await stock()).toBe(1);
    await setStatusAsAdmin(order.id, 'confirmed');
    expect(await stock()).toBe(0);
  });

  it('does not return goods that were already delivered', async () => {
    const order = await checkout();
    await webhook(order.reference);
    await setStatusAsAdmin(order.id, 'delivered');
    await setStatusAsAdmin(order.id, 'cancelled');
    expect(await stock()).toBe(0);
  });

  it('alerts the owner when a cancelled order is paid', async () => {
    const order = await checkout();
    await setStatusAsAdmin(order.id, 'cancelled');
    await webhook(order.reference);

    expect(await orderState(order.id)).toMatchObject({
      order_status: 'cancelled',
      payment_status: 'paid',
    });
    expect(await stock()).toBe(1);
    expect(emails.map((e) => e.to[0])).toEqual(['owner@example.com']);
  });
});

describe('checkout without a working payment provider', () => {
  it('refuses the order when the Paystack key is missing', async () => {
    delete env.PAYSTACK_SECRET_KEY;
    const res = await checkout();
    expect(res.status).toBe(503);
    expect(res.error).toMatch(/payment is not available/i);
    const { rows } = await db.query('select id from public.orders');
    expect(rows).toHaveLength(0);
    expect(await stock()).toBe(1);
    expect(emails).toHaveLength(0);
  });

  it('returns the stock when Paystack cannot start the payment', async () => {
    paystackDown = true;
    expect((await checkout()).status).toBe(500);
    expect(await stock()).toBe(1);
  });
});

it('keeps the database functions away from shoppers and admins', async () => {
  for (const role of ['anon', 'authenticated']) {
    await expect(
      db.transaction(async (tx) => {
        await tx.exec(`set local role ${role}`);
        await tx.query(`select public.settle_order_payment('PAY-X')`);
      }),
    ).rejects.toThrow(/permission denied/);
  }
});
