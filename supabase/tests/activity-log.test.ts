// @vitest-environment node
// Staff act here as they do through the Data API: signed in, with Row Level Security on.
import type { PGlite, Results } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestClient, createTestDb } from './testDb';

const OWNER = '00000000-0000-4000-8000-0000000000aa';
const MANAGER = '00000000-0000-4000-8000-0000000000bb';
const CUSTOMER = '00000000-0000-4000-8000-0000000000cc';

type Row = Record<string, unknown>;

let db: PGlite;
let productId: string;

async function as(user: string, sql: string, params: unknown[] = []): Promise<Results<Row>> {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role authenticated; set local request.jwt.claim.sub = '${user}'`);
    return tx.query<Row>(sql, params);
  });
}

const log = async () =>
  (
    await db.query<Row>(
      'select actor_name, actor_email, actor_role, action, target_name, summary from public.admin_audit_logs order by created_at, id',
    )
  ).rows;

const stock = async () =>
  (
    await db.query<{ stock: number }>('select stock from public.products where id = $1', [
      productId,
    ])
  ).rows[0]!.stock;

const move = (type: string, quantity: number, user = MANAGER) =>
  as(user, 'select public.record_inventory_movement($1, $2, $3) as result', [
    productId,
    type,
    quantity,
  ]);

async function insertOrder(status = 'cod_due') {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.orders (order_number, guest_email, guest_name, guest_phone, shipping_zone_id,
       shipping_address, payment_method, payment_status, subtotal_pesewas, shipping_pesewas,
       total_pesewas, stock_status)
     values ('DS-1', 'a@example.com', 'Ama', '0244123456', 'accra-pickup', '{}', 'cash_on_delivery',
       $1, 19500, 0, 19500, 'held') returning id`,
    [status],
  );
  await db.query(
    `insert into public.order_items (order_id, product_id, product_name, product_slug, unit_label,
       quantity, unit_price_pesewas, line_total_pesewas)
     values ($1, $2, 'Filter Coffee', 'coffee', '500g', 1, 19500, 19500)`,
    [rows[0]!.id, productId],
  );
  return rows[0]!.id;
}

beforeAll(async () => {
  db = await createTestDb();
  await db.exec(`
    insert into auth.users values ('${OWNER}', 'owner@example.com'), ('${MANAGER}', 'manager@example.com'),
      ('${CUSTOMER}', 'customer@example.com');
    insert into public.admin_users (user_id, role) values ('${OWNER}', 'admin'), ('${MANAGER}', 'manager');
    insert into public.customers (id, full_name, email) values ('${MANAGER}', 'Test Manager', 'manager@example.com');
  `);
}, 60_000);

afterAll(() => db?.close());

beforeEach(async () => {
  await db.exec(`delete from public.orders; delete from public.products;
    delete from public.inventory_movements; delete from public.admin_audit_logs;`);
  const { rows } = await db.query<{ id: string }>(`
    insert into public.products (slug, name, description, category_id, brand, price_pesewas, unit_label, stock)
    select 'coffee', 'Filter Coffee', '', id, 'Test', 19500, '500g', 10
    from public.categories limit 1 returning id`);
  productId = rows[0]!.id;
});

describe('activity log entries', () => {
  it('names the signed-in person, from the database', async () => {
    await as(MANAGER, 'update public.products set price_pesewas = 21000, brand = $1', ['New']);
    expect(await log()).toEqual([
      {
        actor_name: 'Test Manager',
        actor_email: 'manager@example.com',
        actor_role: 'manager',
        action: 'product_updated',
        target_name: 'Filter Coffee',
        summary: 'Updated price ₵195.00 → ₵210.00, brand',
      },
    ]);
  });

  it('cannot be written, changed or removed by staff', async () => {
    await move('restock', 1);
    for (const sql of [
      `insert into public.admin_audit_logs (actor_id, actor_name, action, target_type, target_name, summary)
         values ('${OWNER}', 'Someone Else', 'product_deleted', 'product', 'x', 'x')`,
      `update public.admin_audit_logs set actor_name = 'Someone Else'`,
      'delete from public.admin_audit_logs',
      `select public.log_staff_action('${MANAGER}', 'product_deleted', 'product', 'x', 'x', 'x')`,
    ]) {
      await expect(as(OWNER, sql)).rejects.toThrow(/permission denied/);
    }
    expect((await as(OWNER, 'select * from public.admin_audit_logs')).rows).toHaveLength(1);
    expect((await as(CUSTOMER, 'select * from public.admin_audit_logs')).rows).toHaveLength(0);
  });

  it('covers each kind of product change with one entry', async () => {
    await as(OWNER, 'update public.products set is_active = false');
    await as(OWNER, `update public.products set images = '{a.jpg}'`);
    await as(OWNER, 'update public.products set stock = 12');
    await as(OWNER, 'update public.products set stock = 12');
    await as(OWNER, 'delete from public.products');
    expect((await log()).map((entry) => entry.action)).toEqual([
      'product_visibility_toggled',
      'product_photo_updated',
      'stock_added',
      'product_deleted',
    ]);
  });

  it('covers settings, and skips a save that changes nothing', async () => {
    await as(
      OWNER,
      `update public.site_settings set opening_hours = 'Always', maintenance_mode = true`,
    );
    await as(OWNER, 'update public.site_settings set maintenance_mode = true');
    expect((await log()).map((entry) => entry.summary)).toEqual([
      'Changed maintenance mode, opening hours',
    ]);
  });

  it('covers order status once, including the stock it returns', async () => {
    const id = await insertOrder();
    await as(MANAGER, `update public.orders set order_status = 'cancelled' where id = $1`, [id]);
    expect(await stock()).toBe(11);
    expect(await log()).toMatchObject([
      {
        action: 'order_status_changed',
        target_name: 'DS-1',
        summary: 'Order status pending → cancelled. Items returned to stock.',
      },
    ]);
  });

  it('covers cash payments, and refuses one without a staff member', async () => {
    const id = await insertOrder();
    const client = createTestClient(db);
    const refused = await client.rpc('record_cash_payment', {
      p_order_id: id,
      p_staff_id: CUSTOMER,
    });
    expect(refused.error?.message).toMatch(/Only staff/);

    const paid = await client.rpc('record_cash_payment', { p_order_id: id, p_staff_id: MANAGER });
    expect(paid.error).toBeNull();
    expect(await log()).toMatchObject([
      {
        action: 'cash_payment_recorded',
        actor_name: 'Test Manager',
        summary: 'Received ₵195.00 in cash',
      },
    ]);
  });

  it('cannot be sidestepped by marking an order paid directly', async () => {
    const id = await insertOrder();
    for (const sql of [
      `update public.orders set payment_status = 'paid' where id = '${id}'`,
      `update public.payments set status = 'succeeded'`,
    ]) {
      await expect(as(OWNER, sql)).rejects.toThrow(/permission denied/);
    }
  });

  it('leaves out changes made by checkout, which no staff member made', async () => {
    await db.query('update public.products set stock = 9');
    expect(await log()).toEqual([]);
  });
});

describe('stock changes by staff', () => {
  it('records a sale with one log entry and the real name', async () => {
    const { rows } = await move('walk_in_sale', 2);
    expect(rows[0]!.result).toMatchObject({
      next_stock: 8,
      movement: {
        quantity_delta: -2,
        total_pesewas: 39000,
        recorded_by: MANAGER,
        recorded_by_name: 'Test Manager',
      },
    });
    expect(await log()).toMatchObject([
      {
        action: 'walk_in_sale_logged',
        summary: 'Walk-in sale: 2 units for ₵390.00 (cash). Stock 10 → 8.',
      },
    ]);
  });

  it('refuses to go below zero and saves nothing', async () => {
    await expect(move('adjustment_out', 11)).rejects.toThrow(
      'Only 10 of Filter Coffee left in stock',
    );
    expect(await stock()).toBe(10);
    expect(await log()).toEqual([]);
  });

  it('undoes an entry once, on top of later sales', async () => {
    await move('walk_in_sale', 2);
    await db.query('update public.products set stock = stock - 1');
    const { rows } = await db.query<{ id: string }>('select id from public.inventory_movements');
    const undo = () => as(OWNER, 'select public.undo_inventory_movement($1)', [rows[0]!.id]);
    await undo();
    await expect(undo()).rejects.toThrow('already been undone');
    expect(await stock()).toBe(9);
    expect((await log()).map((entry) => entry.action)).toEqual([
      'walk_in_sale_logged',
      'inventory_movement_undone',
    ]);
  });

  it('refuses to undo a restock whose units were sold', async () => {
    await move('restock', 5);
    await db.query('update public.products set stock = 3');
    const { rows } = await db.query<{ id: string }>('select id from public.inventory_movements');
    await expect(
      as(OWNER, 'select public.undo_inventory_movement($1)', [rows[0]!.id]),
    ).rejects.toThrow('already been sold');
    expect(await stock()).toBe(3);
    expect((await db.query('select 1 from public.inventory_movements')).rows).toHaveLength(1);
  });

  it('is refused for shoppers', async () => {
    await expect(move('walk_in_sale', 1, CUSTOMER)).rejects.toThrow('could not be found');
    expect(await stock()).toBe(10);
  });
});

describe('manage-admins', () => {
  it('logs who removed a staff member', async () => {
    const base = createTestClient(db);
    const rpc = vi.fn(base.rpc);
    vi.doMock('@supabase/supabase-js', () => ({
      createClient: () => ({
        rpc,
        auth: {
          getUser: async () => ({ data: { user: { id: OWNER } }, error: null }),
          admin: {
            getUserById: async () => ({ data: { user: { email: 'manager@example.com' } } }),
          },
        },
        from: () => {
          const query = {
            select: () => query,
            delete: () => query,
            eq: () => query,
            in: async () => ({ data: [] }),
            order: async () => ({ data: [], error: null }),
            maybeSingle: async () => ({ data: { user_id: OWNER, role: 'admin' } }),
            count: 2,
            error: null,
          };
          return query;
        },
      }),
    }));
    let handler!: (req: Request) => Promise<Response>;
    vi.stubGlobal('Deno', {
      env: { get: () => 'x' },
      serve: (fn: typeof handler) => (handler = fn),
    });
    await import('../functions/manage-admins/index.ts');

    const res = await handler(
      new Request('http://localhost', {
        method: 'POST',
        headers: { Authorization: 'Bearer x' },
        body: JSON.stringify({ action: 'remove', userId: MANAGER }),
      }),
    );
    expect(res.status).toBe(200);
    expect(await log()).toMatchObject([
      {
        actor_email: 'owner@example.com',
        action: 'staff_removed',
        target_name: 'manager@example.com',
      },
    ]);
  });
});
