import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ChevronDown,
  Menu,
  Search,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { BrandLogo, Button } from '@/components/ui/Primitives';
import { useCategories, useProducts } from '@/hooks/useCatalog';
import { cn, formatMoney } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { selectCartCount, useCartStore } from '@/store/cartStore';

const SHORT_NAV_LABELS: Record<string, string> = {
  food: 'Food',
  wine: 'Wine',
  laundry: 'Laundry',
  'body-essentials': 'Body',
};

export function Header() {
  const { data: categories = [] } = useCategories();
  const { data: products = [] } = useProducts();
  const items = useCartStore((s) => s.items);
  const openCart = useCartStore((s) => s.openCart);
  const user = useAuthStore((s) => s.user);

  const [megaOpen, setMegaOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const cartCount = selectCartCount(items);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.filter((p) => p.is_featured).slice(0, 5);
    return products
      .filter((p) => {
        const haystack = [
          p.name,
          p.brand,
          p.short_description,
          p.category_slug,
          ...p.tags,
          p.attributes.kind === 'wine' ? `${p.attributes.grape} ${p.attributes.region}` : '',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .slice(0, 8);
  }, [products, query]);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[var(--color-bg)]/92 backdrop-blur-md">
      {/* Top quiet trust strip */}
      <div className="bg-[var(--color-primary)] px-4 py-2 text-center text-xs text-[var(--color-bg)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span>Authentic German Imports</span>
          <span className="hidden opacity-40 sm:inline">•</span>
          <span>Free Greater Accra delivery over ₵600</span>
          <span className="hidden opacity-40 md:inline">•</span>
          <span className="hidden md:inline">Pay with MTN MoMo, Telecel Cash, AT Money or Cash</span>
        </div>
      </div>

      {/* Main bar */}
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link to="/" className="focus-visible:rounded-lg">
            <BrandLogo />
          </Link>
        </div>

        {/* Desktop Nav with Category Mega-Menu */}
        <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
          <div
            className="relative"
            onMouseEnter={() => setMegaOpen(true)}
            onMouseLeave={() => setMegaOpen(false)}
          >
            <button
              type="button"
              aria-expanded={megaOpen}
              onClick={() => setMegaOpen((o) => !o)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-subtle)]"
            >
              Departments
              <ChevronDown
                className={cn('h-4 w-4 transition-transform duration-200', megaOpen && 'rotate-180')}
              />
            </button>

            {megaOpen && (
              <div className="absolute left-1/2 top-full w-[680px] -translate-x-1/2 pt-3">
                <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card-hover)]">
                  {categories.map((cat) => (
                    <Link
                      key={cat.id}
                      to={`/category/${cat.slug}`}
                      onClick={() => setMegaOpen(false)}
                      className="group flex items-center gap-3.5 rounded-[var(--radius-md)] p-2.5 transition-colors hover:bg-[var(--color-bg)]"
                    >
                      <img
                        src={cat.image_url}
                        alt={cat.name}
                        className="h-16 w-16 shrink-0 rounded-[var(--radius-sm)] object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="min-w-0">
                        <p className="font-serif-editorial text-base font-semibold text-[var(--color-ink)] group-hover:text-[var(--color-primary)]">
                          {cat.name}
                        </p>
                        <p className="text-xs font-medium text-[var(--color-accent)]">
                          {cat.subtitle}
                        </p>
                        <p className="mt-0.5 line-clamp-1 text-xs text-[var(--color-muted)]">
                          {cat.description}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {categories.map((cat) => (
            <NavLink
              key={cat.id}
              to={`/category/${cat.slug}`}
              className={({ isActive }) =>
                cn(
                  'shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--color-ink)]/85 hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]',
                )
              }
            >
              {SHORT_NAV_LABELS[cat.slug] ?? cat.name}
            </NavLink>
          ))}

          <NavLink
            to="/shop"
            className={({ isActive }) =>
              cn(
                'shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                  : 'text-[var(--color-ink)]/85 hover:bg-[var(--color-surface-subtle)]',
              )
            }
          >
            All Goods
          </NavLink>
        </nav>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search products"
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-muted)] transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-ink)] sm:px-3.5"
          >
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Search…</span>
            <kbd className="hidden rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-muted)] xl:inline">
              Ctrl K
            </kbd>
          </button>

          {user?.isAdmin && (
            <Link
              to="/admin"
              title="Owner Admin"
              className="hidden h-10 items-center gap-1.5 rounded-full border border-[var(--color-accent)]/50 bg-[var(--color-accent-soft)] px-3 text-xs font-semibold text-[#7C5F17] transition-colors hover:bg-[#efe2be] sm:inline-flex"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Admin
            </Link>
          )}

          <Link
            to="/account"
            aria-label={user ? 'My account' : 'Sign in'}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
          >
            <User className="h-4 w-4" aria-hidden="true" />
          </Link>

          <button
            type="button"
            onClick={openCart}
            aria-label={`Open shopping basket with ${cartCount} items`}
            className="relative inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[var(--color-primary)] px-3.5 text-sm font-medium text-white transition-colors hover:bg-[var(--color-primary-hover)] sm:px-4"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Basket</span>
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-accent)] px-1.5 text-[11px] font-bold text-[var(--color-ink)]">
              {cartCount}
            </span>
          </button>
        </div>
      </div>

      {/* Instant Search Dialog */}
      <Dialog.Root open={searchOpen} onOpenChange={setSearchOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[var(--color-ink)]/45 backdrop-blur-[2px]" />
          <Dialog.Content
            aria-describedby="search-dialog-desc"
            className="fixed left-1/2 top-[12vh] z-50 w-[92vw] max-w-xl -translate-x-1/2 overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl focus:outline-none"
          >
            <Dialog.Title className="sr-only">Search De Sista&apos;s catalog</Dialog.Title>
            <p id="search-dialog-desc" className="sr-only">
              Type to search German food, wine, laundry, and body essentials.
            </p>
            <div className="flex items-center gap-3 border-b border-[var(--color-border)] px-4 py-3.5">
              <Search className="h-5 w-5 text-[var(--color-muted)]" aria-hidden="true" />
              <input
                autoFocus
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Riesling, rye bread, Persil, Weleda…"
                className="w-full bg-transparent text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:outline-none"
              />
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close search"
                  className="cursor-pointer rounded-full p-1 text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-3">
              <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                {query.trim() ? `Matches (${searchResults.length})` : 'Popular at De Sista’s'}
              </p>

              {searchResults.length === 0 ? (
                <div className="py-10 text-center text-sm text-[var(--color-muted)]">
                  No goods found for &ldquo;{query}&rdquo;. Try searching for Riesling, coffee,
                  Persil, or soap.
                </div>
              ) : (
                <ul className="space-y-1">
                  {searchResults.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setQuery('');
                          navigate(`/product/${p.slug}`);
                        }}
                        className="flex w-full cursor-pointer items-center gap-3 rounded-[var(--radius-md)] p-2 text-left transition-colors hover:bg-[var(--color-bg)]"
                      >
                        <img
                          src={p.images[0]}
                          alt={p.name}
                          className="h-12 w-10 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-[var(--color-ink)]">
                            {p.name}
                          </p>
                          <p className="text-xs text-[var(--color-muted)]">
                            {p.brand} · {p.unit_label}
                          </p>
                        </div>
                        <span className="text-sm font-semibold text-[var(--color-primary)]">
                          {formatMoney(p.price_pesewas)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Mobile Navigation Drawer */}
      <Dialog.Root open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[var(--color-ink)]/40 backdrop-blur-[2px]" />
          <Dialog.Content
            aria-describedby="mobile-nav-desc"
            className="fixed inset-y-0 left-0 z-50 flex w-[84vw] max-w-xs flex-col bg-[var(--color-bg)] p-5 shadow-2xl focus:outline-none"
          >
            <Dialog.Title className="sr-only">Mobile Navigation</Dialog.Title>
            <p id="mobile-nav-desc" className="sr-only">
              Navigate between departments, account, and legal pages.
            </p>
            <div className="flex items-center justify-between pb-4 border-b border-[var(--color-border)]">
              <BrandLogo compact />
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  className="cursor-pointer rounded-full p-2 text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </Dialog.Close>
            </div>

            <nav className="mt-5 flex flex-col gap-1.5">
              <Link
                to="/shop"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-[var(--radius-md)] px-3 py-2.5 text-base font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
              >
                All German Goods
              </Link>
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/category/${cat.slug}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-between rounded-[var(--radius-md)] px-3 py-2.5 text-base font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
                >
                  <span>{cat.name}</span>
                  <span className="text-xs text-[var(--color-muted)]">{cat.subtitle}</span>
                </Link>
              ))}
            </nav>

            <div className="mt-auto space-y-2 border-t border-[var(--color-border)] pt-4">
              <Link to="/account" onClick={() => setMobileMenuOpen(false)} className="block">
                <Button variant="secondary" className="w-full justify-start">
                  <User className="h-4 w-4" />
                  {user ? `Account (${user.fullName || user.email})` : 'Sign In / Orders'}
                </Button>
              </Link>
              <Link to="/admin" onClick={() => setMobileMenuOpen(false)} className="block">
                <Button variant="outline" className="w-full justify-start">
                  <ShieldCheck className="h-4 w-4" />
                  Owner Admin Panel
                </Button>
              </Link>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </header>
  );
}
