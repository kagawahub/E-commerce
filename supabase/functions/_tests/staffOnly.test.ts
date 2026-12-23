// @vitest-environment node
// Runs the real Edge Function handlers with Supabase, Resend and Yango replaced by fakes.
// No live service is contacted: any unexpected fetch throws.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatchOrderEmails } from '../_shared/orderEmail.ts';

type Handler = (req: Request) => Promise<Response>;

const db = vi.hoisted(() => ({
  users: {} as Record<string, string>,
  staff: {} as Record<string, string>,
  staffLookupFails: false,
  order: null as Record<string, unknown> | null,
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      getUser: async (token: string) =>
        db.users[token]
          ? { data: { user: { id: db.users[token] } }, error: null }
          : { data: { user: null }, error: { message: 'invalid token' } },
    },
    from: (table: string) => ({
      select: () => ({
        eq: (_column: string, value: string) => ({
          maybeSingle: async () => {
            if (table === 'admin_users') {
              if (db.staffLookupFails) return { data: null, error: { message: 'db down' } };
              const role = db.staff[value];
              return { data: role ? { user_id: value, role } : null, error: null };
            }
            if (table === 'orders') {
              return { data: db.order?.order_number === value ? db.order : null, error: null };
            }
            throw new Error(`Unexpected table ${table}`);
          },
        }),
      }),
    }),
  }),
}));

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

async function loadHandler(name: 'send-order-email' | 'yango-delivery'): Promise<Handler> {
  let handler: Handler | undefined;
  vi.stubGlobal('Deno', {
    env: {
      get: (key: string) =>
        ({
          SUPABASE_URL: 'http://supabase.test',
          SUPABASE_SERVICE_ROLE_KEY: 'service-role',
          RESEND_API_KEY: 'resend-key',
          OWNER_ALERT_EMAIL: 'owner@example.com',
          YANGO_DELIVERY_API_TOKEN: 'yango-token',
        })[key],
    },
    serve: (fn: Handler) => {
      handler = fn;
    },
  });
  vi.resetModules();
  if (name === 'send-order-email') await import('../send-order-email/index.ts');
  else await import('../yango-delivery/index.ts');
  return handler!;
}

function post(body: unknown, authorization?: string) {
  return new Request('http://functions.test', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authorization ? { Authorization: authorization } : {}),
    },
    body: JSON.stringify(body),
  });
}

const email = {
  orderNumber: 'DS-2026-ABC123',
  customerName: 'Ama Mensah',
  customerEmail: 'ama@example.com',
  customerPhone: '0240000000',
  paymentMethodLabel: 'MTN MoMo',
  shippingZoneName: 'Pick up',
  addressSummary: 'Accra',
  subtotalPesewas: 5000,
  shippingPesewas: 0,
  totalPesewas: 5000,
  items: [{ product_name: 'Brezeln', unit_label: '250 g', quantity: 1, line_total_pesewas: 5000 }],
};

const dropoff = { dropoffAddress: 'Osu, Accra', dropoffLat: 5.55, dropoffLng: -0.18 };
const dispatch = { action: 'dispatch', orderNumber: 'DS-2026-ABC123', ...dropoff };

const refusedCallers = [
  { who: 'no Authorization header', authorization: undefined, status: 401 },
  { who: 'the public anon key', authorization: 'Bearer anon-key', status: 401 },
  { who: 'a non-bearer header', authorization: 'Basic owner-token', status: 401 },
  { who: 'a signed-in customer', authorization: 'Bearer customer-token', status: 403 },
];

beforeEach(() => {
  db.users = {
    'customer-token': 'customer',
    'manager-token': 'manager',
    'owner-token': 'owner',
  };
  db.staff = { manager: 'manager', owner: 'admin' };
  db.staffLookupFails = false;
  db.order = {
    order_number: 'DS-2026-ABC123',
    guest_name: 'Ama Mensah',
    guest_phone: '0240000000',
    guest_email: 'ama@example.com',
    payment_status: 'paid',
    order_items: [{ product_name: 'Brezeln', quantity: 1, unit_price_pesewas: 5000 }],
  };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url) => {
    if (url === 'https://api.resend.com/emails') return Response.json({ id: 'email-1' });
    if (url.includes('/claims/create')) return Response.json({ id: 'claim-1', status: 'new' });
    if (url.includes('/check-price')) return Response.json({ price: '25.00' });
    throw new Error(`Unexpected fetch ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('send-order-email', () => {
  it.each(refusedCallers)('refuses $who and sends nothing', async ({ authorization, status }) => {
    const handler = await loadHandler('send-order-email');
    const res = await handler(post(email, authorization));
    expect(res.status).toBe(status);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses when the staff lookup fails', async () => {
    db.staffLookupFails = true;
    const handler = await loadHandler('send-order-email');
    const res = await handler(post(email, 'Bearer owner-token'));
    expect(res.status).toBe(500);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['owner-token', 'manager-token'])('sends both emails for %s', async (token) => {
    const handler = await loadHandler('send-order-email');
    const res = await handler(post(email, `Bearer ${token}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ customerSent: true, ownerSent: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('leaves the helper used by checkout and settlement free of any staff session', async () => {
    await loadHandler('send-order-email');
    fetchMock.mockClear();
    db.staff = {};
    await expect(dispatchOrderEmails(email)).resolves.toEqual({
      customerSent: true,
      ownerSent: true,
    });
    const recipients = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).to);
    expect(recipients).toEqual([['ama@example.com'], ['owner@example.com']]);
  });
});

describe('yango-delivery', () => {
  const actions = [{ action: 'status' }, { action: 'estimate', ...dropoff }, dispatch];

  it.each(refusedCallers)(
    'refuses $who for every action, even with a paid order number',
    async ({ authorization, status }) => {
      const handler = await loadHandler('yango-delivery');
      for (const body of actions) {
        const res = await handler(post(body, authorization));
        expect(res.status).toBe(status);
      }
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('refuses when the staff lookup fails', async () => {
    db.staffLookupFails = true;
    const handler = await loadHandler('yango-delivery');
    const res = await handler(post(dispatch, 'Bearer owner-token'));
    expect(res.status).toBe(500);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['owner-token', 'manager-token'])('books a paid order for %s', async (token) => {
    const handler = await loadHandler('yango-delivery');
    const res = await handler(post(dispatch, `Bearer ${token}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ claimId: 'claim-1' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('still refuses to book an unpaid order for staff', async () => {
    db.order!.payment_status = 'awaiting_momo';
    const handler = await loadHandler('yango-delivery');
    const res = await handler(post(dispatch, 'Bearer owner-token'));
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers the CORS preflight without a session', async () => {
    const handler = await loadHandler('yango-delivery');
    const res = await handler(new Request('http://functions.test', { method: 'OPTIONS' }));
    expect(res.status).toBe(200);
  });
});
