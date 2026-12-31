import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { confirmOrderPickup, fetchOrders, updateOrderStatusAdmin } from '@/lib/dataService';
import { AdminPage } from '@/pages/admin/Admin';
import { useAuthStore } from '@/store/authStore';
import type { Order } from '@/types/database';

function makeOrder(patch: Partial<Order>): Order {
  return {
    id: 'o-paid',
    order_number: 'DS-2026-PAID01',
    customer_id: null,
    guest_email: 'buyer@example.com',
    guest_name: 'Ama Mensah',
    guest_phone: '0551234987',
    shipping_zone_id: 'accra-pickup',
    shipping_address: { streetLine: 'Spintex', landmark: '', city: 'Accra', region: 'GA', ghanaPostGps: '' },
    payment_method: 'momo_mtn',
    payment_status: 'paid',
    order_status: 'confirmed',
    contains_alcohol: false,
    age_verified_18_plus: true,
    pickup_confirmed: true,
    pickup_confirmed_at: null,
    pickup_code: null,
    subtotal_pesewas: 10000,
    shipping_pesewas: 0,
    total_pesewas: 10000,
    currency: 'GHS',
    notes: '',
    items: [
      {
        id: 'i1',
        product_id: null,
        product_name: 'Filter Coffee',
        product_slug: 'filter-coffee',
        unit_label: '500g',
        quantity: 2,
        unit_price_pesewas: 5000,
        line_total_pesewas: 10000,
      },
    ],
    created_at: new Date().toISOString(),
    ...patch,
  };
}

const paid = makeOrder({});
const unpaid = makeOrder({
  id: 'o-unpaid',
  order_number: 'DS-2026-OWED01',
  payment_status: 'awaiting_momo',
  total_pesewas: 70000,
  items: [{ ...paid.items[0]!, product_name: 'Riesling', quantity: 7, line_total_pesewas: 70000 }],
});

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('de_sistas_demo_orders_v1', JSON.stringify([paid, unpaid]));
  useAuthStore.setState({
    user: { id: 'a1', email: 'o@example.com', fullName: 'Owner', phone: '', isAdmin: true, adminRole: 'admin' },
  });
});

function renderAdmin() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Admin orders: payment status and release', { timeout: 15_000 }, () => {
  it('shows payment status and items, and only calls a paid order safe to release', async () => {
    renderAdmin();
    await userEvent.click(
      await screen.findByRole('button', { name: /Orders \(2\)/ }, { timeout: 5000 }),
    );

    expect(screen.getByText('Paid')).toBeInTheDocument();
    expect(screen.getByText('Not Paid — Awaiting MoMo')).toBeInTheDocument();
    expect(screen.getAllByText(/Safe to Release/)).toHaveLength(1);
    expect(screen.getAllByText('Do Not Release')).toHaveLength(1);

    const items = screen.getByRole('list', { name: 'Items to pack for DS-2026-OWED01' });
    expect(items).toHaveTextContent('7 × Riesling');

    const option = (order: string, name: string) =>
      within(screen.getByLabelText(`Order status for ${order}`)).getByRole('option', { name });
    expect(option('DS-2026-OWED01', 'delivered')).toBeDisabled();
    expect(option('DS-2026-OWED01', 'packed')).toBeEnabled();
    expect(option('DS-2026-PAID01', 'delivered')).toBeEnabled();
  });

  it('lets staff mark an unpaid pickup order as paid in cash after confirming the amount', async () => {
    renderAdmin();
    await userEvent.click(
      await screen.findByRole('button', { name: /Orders \(2\)/ }, { timeout: 5000 }),
    );
    // Only the unpaid order offers it
    await userEvent.click(screen.getByRole('button', { name: 'Mark as Paid in Cash' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Received GH₵700.00 in cash?');
    expect((await fetchOrders()).find((o) => o.id === unpaid.id)!.payment_status).not.toBe('paid');

    await userEvent.click(screen.getByRole('button', { name: 'Yes, Cash Received' }));
    await waitFor(() => expect(screen.getAllByText('Paid')).toHaveLength(2));
    expect(screen.queryByText('Do Not Release')).not.toBeInTheDocument();
  });

  it('does not call a paid order safe to release when its stock ran out', async () => {
    localStorage.setItem(
      'de_sistas_demo_orders_v1',
      JSON.stringify([{ ...paid, stock_status: 'short' }]),
    );
    renderAdmin();
    await userEvent.click(await screen.findByRole('button', { name: /Orders \(1\)/ }));
    expect(screen.getByText('Paid, but Out of Stock')).toBeInTheDocument();
    expect(screen.queryByText(/Safe to Release/)).not.toBeInTheDocument();
  });

  it('leaves unpaid orders out of revenue and units sold', async () => {
    renderAdmin();
    await screen.findByRole('button', { name: /Orders \(2\)/ });
    await userEvent.click(screen.getByRole('button', { name: 'Inventory' }));

    await waitFor(() => expect(screen.getByText(/1 paid online orders/)).toBeInTheDocument());
    expect(screen.getByText('2 units')).toBeInTheDocument();
    expect(screen.getByText('Filter Coffee')).toBeInTheDocument();
    expect(screen.queryByText('Riesling')).not.toBeInTheDocument();
    expect(screen.queryByText(/800\.00|700\.00/)).not.toBeInTheDocument();
  });

  it('applies the same rule in demo mode and never marks an order paid by delivering it', async () => {
    await expect(updateOrderStatusAdmin(unpaid.id, 'delivered')).rejects.toThrow(/not been paid/);
    await expect(confirmOrderPickup(unpaid.order_number)).rejects.toThrow(/not been paid/);
    await updateOrderStatusAdmin(paid.id, 'delivered');
    const orders = await fetchOrders({ allForAdmin: true });
    expect(orders.find((o) => o.id === unpaid.id)).toMatchObject({
      payment_status: 'awaiting_momo',
      order_status: 'confirmed',
    });
  });
});
