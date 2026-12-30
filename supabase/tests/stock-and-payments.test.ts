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
const CUSTOMER = '00000000-0000-4000-8000-0000000000bb';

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
    insert into auth.users values ('${ADMIN}'), ('${CUSTOMER}');
    insert into public.admin_users (user_id) values ('${ADMIN}');
  `);
  await loadFunction('create-order');
  await loadFunction('verify-payment');
  await loadFunction('payment-webhook');
  await loadFunction('record-cash-payment');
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

  await db.exec(
    'delete from public.api_rate_limits; delete from public.orders; delete from public.products;',
  );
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

async function checkout(
  buyer = 'ama',
  items = [{ productId, quantity: 1 }],
  overrides: Record<string, unknown> = {},
) {
  const res = await post('create-order', {
    guestName: 'Test Buyer',
    guestEmail: `${buyer}@example.com`,
    guestPhone: '0244123456',
    shippingZoneId: 'accra-pickup',
    address: {},
    paymentMethod: 'momo_mtn',
    momoNumber: '0244123456',
    items,
    ...overrides,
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

describe('cash at pickup', () => {
  const cash = { paymentMethod: 'cash_on_delivery', momoNumber: '' };
  const cashCheckout = (buyer = 'ama', overrides = {}) =>
    checkout(buyer, undefined, { ...cash, ...overrides });
  const recordCash = (orderId: string, token: string | null = ADMIN) =>
    post('record-cash-payment', { orderId }, token ? { Authorization: `Bearer ${token}` } : {});

  async function payments(orderId: string) {
    const { rows } = await db.query(
      'select provider, status from public.payments where order_id = $1 order by provider',
      [orderId],
    );
    return rows;
  }

  it('reserves the items for 48 hours without Paystack, and tells buyer and owner', async () => {
    delete env.PAYSTACK_SECRET_KEY;
    const order = await cashCheckout();
    expect(order.status).toBe(201);
    expect(paystackCalls).toBe(0);
    expect(await stock()).toBe(0);
    expect(await orderState(order.id)).toEqual({
      order_status: 'pending',
      payment_status: 'cod_due',
      stock_status: 'held',
    });
    const { rows } = await db.query<{ hours: number }>(
      `select extract(epoch from hold_expires_at - created_at)::integer / 3600 as hours
       from public.orders where id = $1`,
      [order.id],
    );
    expect(rows[0]!.hours).toBe(48);
    expect(emails.map((e) => e.to[0]).sort()).toEqual(['ama@example.com', 'owner@example.com']);
  });

  it('is refused for delivery', async () => {
    const res = await cashCheckout('ama', { shippingZoneId: 'greater-accra-delivery' });
    expect(res.status).toBe(400);
    expect(await stock()).toBe(1);
  });

  it('allows one open cash order per phone, in either number format', async () => {
    await db.query('update public.products set stock = 5');
    const first = await cashCheckout();
    expect((await cashCheckout('kofi', { guestPhone: '+233244123456' })).status).toBe(409);
    expect((await cashCheckout('esi', { guestPhone: '0200000000' })).status).toBe(201);

    await recordCash(first.id);
    expect((await cashCheckout()).status).toBe(201);
  });

  it('is not released when the same buyer checks out again', async () => {
    await db.query('update public.products set stock = 2');
    const first = await cashCheckout();
    expect((await checkout()).status).toBe(201);
    expect((await orderState(first.id)).stock_status).toBe('held');
  });

  it('is marked paid by staff, keeps the stock, and can then be released', async () => {
    const order = await cashCheckout();
    await expect(setStatusAsAdmin(order.id, 'delivered')).rejects.toThrow(/not been paid/);
    emails = [];

    expect((await recordCash(order.id)).status).toBe(200);
    expect(await orderState(order.id)).toEqual({
      order_status: 'confirmed',
      payment_status: 'paid',
      stock_status: 'committed',
    });
    expect(await payments(order.id)).toEqual([{ provider: 'cash', status: 'succeeded' }]);
    expect(emails).toHaveLength(0);
    expect((await recordCash(order.id)).status).toBe(409);

    await setStatusAsAdmin(order.id, 'delivered');
    expect(await stock()).toBe(0);
  });

  it('can only be recorded by staff', async () => {
    const order = await cashCheckout();
    expect((await recordCash(order.id, null)).status).toBe(401);
    expect((await recordCash(order.id, 'anon-key')).status).toBe(401);
    expect((await recordCash(order.id, CUSTOMER)).status).toBe(403);
    expect((await orderState(order.id)).payment_status).toBe('cod_due');
  });

  it('goes back on sale when the hold ends, but can still be paid if the item is there', async () => {
    const order = await cashCheckout();
    await expireHold(order.id);
    await db.query('select public.release_stock_holds()');
    expect(await stock()).toBe(1);
    expect(await orderState(order.id)).toMatchObject({
      payment_status: 'cod_due',
      stock_status: 'released',
    });

    expect((await recordCash(order.id)).status).toBe(200);
    expect(await stock()).toBe(0);
  });

  it('takes no cash when the hold ended and the item sold out', async () => {
    const late = await cashCheckout();
    await expireHold(late.id);
    await webhook((await checkout('kofi')).reference);

    const res = await recordCash(late.id);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Not enough stock for Filter Coffee' });
    expect((await orderState(late.id)).payment_status).toBe('cod_due');
    expect(await payments(late.id)).toEqual([{ provider: 'cash', status: 'pending' }]);
  });

  it('is refused for cancelled and delivery orders', async () => {
    const order = await cashCheckout();
    await setStatusAsAdmin(order.id, 'cancelled');
    expect((await recordCash(order.id)).status).toBe(409);

    const delivery = await checkout('kofi', undefined, {
      shippingZoneId: 'greater-accra-delivery',
    });
    expect((await recordCash(delivery.id)).status).toBe(409);
  });

  it('covers a MoMo order paid in cash, and alerts the owner if the MoMo payment lands too', async () => {
    const order = await checkout();
    expect((await recordCash(order.id)).status).toBe(200);
    expect(emails).toHaveLength(0);

    await webhook(order.reference);
    await webhook(order.reference);
    expect(emails.map((e) => e.to[0])).toEqual(['owner@example.com']);
    expect(emails[0]!.subject).toContain('Action needed');
    expect(await payments(order.id)).toEqual([
      { provider: 'cash', status: 'succeeded' },
      { provider: 'paystack', status: 'succeeded' },
    ]);
    expect(await stock()).toBe(0);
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
    await expect(
      db.transaction(async (tx) => {
        await tx.exec(`set local role ${role}`);
        await tx.query(`select public.record_cash_payment('${ADMIN}', '${ADMIN}')`);
      }),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.transaction(async (tx) => {
        await tx.exec(`set local role ${role}`);
        await tx.query(`select public.check_rate_limit('test', 5, 60)`);
      }),
    ).rejects.toThrow(/permission denied/);
  }
});

it('rate limits rapid checkout bursts with HTTP 429 and Retry-After', async () => {
  await db.query('update public.products set stock = 20');
  for (let i = 0; i < 10; i += 1) {
    const res = await checkout(`buyer${i}`);
    expect(res.status).toBe(201);
  }
  const blocked = await post('create-order', {
    guestName: 'Burst Buyer',
    guestEmail: 'burst@example.com',
    guestPhone: '0244123456',
    shippingZoneId: 'accra-pickup',
    address: { streetLine: 'Spintex' },
    paymentMethod: 'momo_mtn',
    momoNumber: '0244123456',
    items: [{ productId, quantity: 1 }],
  });
  expect(blocked.status).toBe(429);
  expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThan(0);
});
