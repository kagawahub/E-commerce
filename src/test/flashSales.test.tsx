import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_PRODUCTS } from '@/data/demoCatalog';
import { useCartStore } from '@/store/cartStore';
import type { FlashSaleData } from '@/types/database';

const mockFlashSales = vi.hoisted(() => ({
  current: {
    config: {
      id: 'default' as const,
      is_visible: true,
      title: 'Flash Sales',
      starts_at: new Date(Date.now() - 60_000).toISOString(),
      ends_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    },
    items: [
      {
        id: 'fs-1',
        product_id: 'prod-1',
        sale_price_pesewas: 5000,
        sort_order: 0,
      },
    ],
  } as FlashSaleData,
}));

vi.mock('@/hooks/useCatalog', () => ({
  useFlashSales: () => ({ data: mockFlashSales.current }),
  useProducts: () => ({
    data: [
      {
        ...DEMO_PRODUCTS[0]!,
        id: 'prod-1',
        name: 'Pure Sunflower Cooking Oil',
        price_pesewas: 10000,
        stock: 10,
        is_active: true,
      },
    ],
  }),
}));

const { FlashSalesSection } = await import('@/components/shop/FlashSalesSection');
const { ProductCard } = await import('@/components/shop/ProductCard');

function renderSection() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <FlashSalesSection />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('FlashSalesSection', () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
    mockFlashSales.current = {
      config: {
        id: 'default',
        is_visible: true,
        title: 'Flash Sales',
        starts_at: new Date(Date.now() - 60_000).toISOString(),
        ends_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      },
      items: [
        {
          id: 'fs-1',
          product_id: 'prod-1',
          sale_price_pesewas: 5000,
          sort_order: 0,
        },
      ],
    };
  });

  it('shows discounted price, original price, discount badge, stock count, and adds at sale price', () => {
    renderSection();

    expect(screen.getByText('Flash Sales')).toBeInTheDocument();
    expect(screen.getByText('Pure Sunflower Cooking Oil')).toBeInTheDocument();
    expect(screen.getByText('10 items in stock')).toBeInTheDocument();
    expect(screen.getByText('GH₵50.00')).toBeInTheDocument();
    expect(screen.getByText('GH₵100.00')).toBeInTheDocument();
    expect(screen.getByText('-50%')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Add Pure Sunflower Cooking Oil to basket at flash sale price'));
    const cartItems = useCartStore.getState().items;
    expect(cartItems).toHaveLength(1);
    expect(cartItems[0]!.pricePesewas).toBe(5000);
  });

  it('hides completely when toggled off in admin', () => {
    mockFlashSales.current.config.is_visible = false;
    const { container } = renderSection();
    expect(container.firstChild).toBeNull();
  });

  it('hides automatically once the flash sale duration expires', () => {
    mockFlashSales.current.config.ends_at = new Date(Date.now() - 5_000).toISOString();
    const { container } = renderSection();
    expect(container.firstChild).toBeNull();
  });

  it('shows Flash Sale tag and discounted price on ProductCard across catalog pages', () => {
    const prod = {
      ...DEMO_PRODUCTS[0]!,
      id: 'prod-1',
      name: 'Pure Sunflower Cooking Oil',
      price_pesewas: 10000,
      stock: 10,
      is_active: true,
    };

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <ProductCard product={prod} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Flash Sale -50%')).toBeInTheDocument();
    expect(screen.getByText('GH₵50.00')).toBeInTheDocument();
    expect(screen.getByText('GH₵100.00')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Add Pure Sunflower Cooking Oil to cart'));
    expect(useCartStore.getState().items[0]!.pricePesewas).toBe(5000);
  });

  it('shows regular product discount price and badge on ProductCard without Flash Sales', () => {
    mockFlashSales.current.config.is_visible = false;
    const prod = {
      ...DEMO_PRODUCTS[0]!,
      id: 'prod-2',
      name: 'Sardines in Vegetable Oil',
      price_pesewas: 8000,
      discount_price_pesewas: 6000,
      stock: 15,
      is_active: true,
    };

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <ProductCard product={prod} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText('-25% OFF')).toBeInTheDocument();
    expect(screen.getByText('GH₵60.00')).toBeInTheDocument();
    expect(screen.getByText('GH₵80.00')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Add Sardines in Vegetable Oil to cart'));
    expect(useCartStore.getState().items[0]!.pricePesewas).toBe(6000);
  });
});
