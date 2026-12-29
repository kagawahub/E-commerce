import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  LogOut,
  Menu,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { LanguageSwitcher } from '@/components/shop/LanguageSwitcher';
import { NotificationBell } from '@/components/shop/NotificationBell';
import { ProfileModal } from '@/components/shop/ProfileModal';
import { BrandLogo, Button } from '@/components/ui/Primitives';
import { useCategories, useFlashSales, useProducts, useSiteSettings } from '@/hooks/useCatalog';
import { translateCategory } from '@/i18n/translations';
import { useI18n } from '@/i18n/useI18n';
import { getEffectiveProductDeal } from '@/lib/flashSales';
import { cn, formatMoney } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { selectCartCount, useCartStore } from '@/store/cartStore';
import type { CategorySlug } from '@/types/database';

export function Header() {
  const { locale, t } = useI18n();
  const { data: categories = [] } = useCategories();
  const { data: products = [] } = useProducts();
  const { data: flashSales } = useFlashSales();
  const { data: siteSettings } = useSiteSettings();
  const items = useCartStore((s) => s.items);
  const openCart = useCartStore((s) => s.openCart);
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);

  const [megaOpen, setMegaOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isAdminRoute = pathname.startsWith('/admin');

  const cartCount = selectCartCount(items);

  const shortNavLabels: Record<CategorySlug, string> = {
    food: t.nav.food,
    wine: t.nav.wine,
    laundry: t.nav.laundry,
    'body-essentials': t.nav.body,
    gadgets: t.nav.gadgets,
  };

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setProfileMenuOpen(false);
      }
    }
    function onPointerDown(e: MouseEvent) {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, []);

  async function handleSignOut() {
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    await signOut();
    navigate('/', { replace: true });
  }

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
    <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-white/95 backdrop-blur-md">
      {/* Top Fresh & Friendly dark-green trust strip */}
      <div className="bg-gradient-to-r from-[#14532D] via-[#166534] to-[#14532D] px-4 py-2 text-center text-xs font-medium text-white">
        {siteSettings.announcement_text ? (
          <div className="mx-auto max-w-7xl">{siteSettings.announcement_text}</div>
        ) : (
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <span>{t.announcement.imports}</span>
            <span className="hidden text-[#22C55E] sm:inline">•</span>
            <span>{t.announcement.freeDelivery}</span>
            <span className="hidden text-[#22C55E] md:inline">•</span>
            <span className="hidden md:inline">{t.announcement.payments}</span>
          </div>
        )}
      </div>

      {siteSettings.maintenance_mode && (
        <div className="border-b border-[#FCD34D] bg-[#FEF3C7] px-4 py-2 text-center text-xs font-semibold text-[#92400E]">
          {siteSettings.maintenance_message ||
            'Storefront is temporarily in maintenance mode. Check back shortly.'}
        </div>
      )}

      {/* Main bar */}
      <div className="mx-auto flex h-18 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex shrink-0 items-center gap-2">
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

        {/* Desktop Nav: compact Departments dropdown on lg, full category links on xl+, All Goods always visible */}
        <nav aria-label="Main navigation" className="hidden shrink-0 items-center gap-1 lg:flex">
          <div
            className="relative xl:hidden"
            onMouseEnter={() => setMegaOpen(true)}
            onMouseLeave={() => setMegaOpen(false)}
          >
            <button
              type="button"
              aria-expanded={megaOpen}
              onClick={() => setMegaOpen((o) => !o)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-subtle)]"
            >
              {t.nav.departments}
              <ChevronDown
                className={cn('h-4 w-4 transition-transform duration-200', megaOpen && 'rotate-180')}
              />
            </button>

            <AnimatePresence>
              {megaOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute left-1/2 top-full w-[680px] -translate-x-1/2 pt-3"
                >
                  <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-white/98 p-4 shadow-[var(--shadow-card-hover)] backdrop-blur-md">
                    {categories.map((cat) => {
                      const localized = translateCategory(cat.slug, locale);
                      return (
                        <Link
                          key={cat.id}
                          to={`/category/${cat.slug}`}
                          onClick={() => setMegaOpen(false)}
                          className="group flex items-center gap-3.5 rounded-[var(--radius-md)] p-2.5 transition-all duration-200 hover:bg-[var(--color-primary-soft)]/35"
                        >
                          <img
                            src={cat.image_url}
                            alt={localized.name}
                            className="h-16 w-16 shrink-0 rounded-[var(--radius-sm)] object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="min-w-0">
                            <p className="font-serif-editorial text-base font-semibold text-[var(--color-ink)] transition-colors group-hover:text-[var(--color-primary)]">
                              {localized.name}
                            </p>
                            <p className="text-xs font-semibold text-[var(--color-accent)]">
                              {localized.subtitle}
                            </p>
                            <p className="mt-0.5 line-clamp-1 text-xs text-[var(--color-muted)]">
                              {localized.description}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {categories.map((cat) => (
            <NavLink
              key={cat.id}
              to={`/category/${cat.slug}`}
              className={({ isActive }) =>
                cn(
                  'hidden shrink-0 whitespace-nowrap rounded-full px-2.5 py-2 text-[13px] font-medium transition-colors xl:inline-flex 2xl:px-3 2xl:text-sm',
                  isActive
                    ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                    : 'text-[var(--color-ink)]/85 hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]',
                )
              }
            >
              {shortNavLabels[cat.slug] ?? cat.name}
            </NavLink>
          ))}

          <NavLink
            to="/shop"
            className={({ isActive }) =>
              cn(
                'inline-flex shrink-0 whitespace-nowrap rounded-full px-2.5 py-2 text-[13px] font-medium transition-colors 2xl:px-3 2xl:text-sm',
                isActive
                  ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                  : 'text-[var(--color-ink)]/85 hover:bg-[var(--color-surface-subtle)]',
              )
            }
          >
            {t.nav.allGoods}
          </NavLink>
        </nav>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {siteSettings.language_switcher_enabled && (
            <LanguageSwitcher className="hidden sm:inline-flex" />
          )}

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search products"
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-muted)] transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-ink)] xl:px-3"
          >
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden xl:inline">{t.nav.searchShort}</span>
          </button>

          {user && !isAdminRoute && !user.isAdmin && <NotificationBell />}

          {user?.isAdmin && (
            <Link
              to="/admin"
              title={user.adminRole === 'manager' ? 'Manager Portal' : 'Owner Admin'}
              className="hidden h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#86EFAC] bg-[#DCFCE7] px-3 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#BBF7D0] xl:inline-flex"
            >
              <ShieldCheck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              {user.adminRole === 'manager' ? 'Manager' : t.nav.admin}
            </Link>
          )}

          {user ? (
            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="Account menu"
                onClick={() => setProfileMenuOpen((open) => !open)}
                className={cn(
                  'inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors',
                  user.isAdmin
                    ? 'border-[#86EFAC] bg-[#F0FDF4] text-[#14532D] hover:border-[var(--color-primary)] hover:bg-[#DCFCE7]'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]',
                )}
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt=""
                    className="h-6 w-6 shrink-0 rounded-full object-cover ring-1 ring-[#86EFAC]"
                  />
                ) : user.isAdmin ? (
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
                ) : (
                  <User className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {(user.fullName || user.email).split(' ')[0]}
                </span>
                <ChevronDown
                  className={cn(
                    'h-3.5 w-3.5 text-[var(--color-muted)] transition-transform duration-200',
                    profileMenuOpen && 'rotate-180',
                  )}
                  aria-hidden="true"
                />
              </button>

              <AnimatePresence>
                {profileMenuOpen && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-1.5 shadow-[var(--shadow-card-hover)]"
                  >
                    <div className="flex items-center gap-2.5 border-b border-[var(--color-border)] px-3 py-2.5">
                      {user.avatarUrl ? (
                        <img
                          src={user.avatarUrl}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-[#86EFAC]"
                        />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                          <User className="h-4 w-4" aria-hidden="true" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--color-heading)]">
                          {user.fullName || (user.email.split('@')[0] ?? 'Account')}
                        </p>
                        <p className="truncate text-xs text-[var(--color-muted)]">{user.email}</p>
                      </div>
                    </div>

                    <div className="py-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setProfileModalOpen(true);
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-xs font-semibold text-[var(--color-ink)] transition-colors hover:bg-[var(--color-primary-soft)]/60 hover:text-[var(--color-primary)]"
                      >
                        <User className="h-4 w-4 text-[var(--color-primary)]" />
                        My Profile
                      </button>

                      {user.isAdmin ? (
                        <Link
                          to="/admin"
                          role="menuitem"
                          onClick={() => setProfileMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-xs font-semibold text-[var(--color-ink)] transition-colors hover:bg-[var(--color-primary-soft)]/60 hover:text-[var(--color-primary)]"
                        >
                          <ShieldCheck className="h-4 w-4 text-[var(--color-primary)]" />
                          {user.adminRole === 'manager' ? 'Manager Portal' : t.nav.ownerAdmin}
                        </Link>
                      ) : (
                        <>
                          <Link
                            to="/account"
                            role="menuitem"
                            onClick={() => setProfileMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-xs font-semibold text-[var(--color-ink)] transition-colors hover:bg-[var(--color-primary-soft)]/60 hover:text-[var(--color-primary)]"
                          >
                            <User className="h-4 w-4 text-[var(--color-primary)]" />
                            {locale === 'de' ? 'Mein Konto & Bestellungen' : 'My Account & Orders'}
                          </Link>
                          <Link
                            to="/pickup"
                            role="menuitem"
                            onClick={() => setProfileMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-xs font-semibold text-[var(--color-ink)] transition-colors hover:bg-[var(--color-primary-soft)]/60 hover:text-[var(--color-primary)]"
                          >
                            <Package className="h-4 w-4 text-[var(--color-primary)]" />
                            {locale === 'de' ? 'Abholung bestätigen' : 'Confirm Pickup'}
                          </Link>
                        </>
                      )}
                    </div>

                    <div className="border-t border-[var(--color-border)] pt-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleSignOut()}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-xs font-semibold text-[#DC2626] transition-colors hover:bg-[#FEE2E2]"
                      >
                        <LogOut className="h-4 w-4" />
                        {locale === 'de' ? 'Abmelden' : 'Sign Out'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <Link
              to="/login"
              aria-label="Sign in or create account"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
            >
              <User className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                {locale === 'de' ? 'Anmelden' : 'Sign In'}
              </span>
            </Link>
          )}

          {!isAdminRoute && (
            <button
              type="button"
              onClick={openCart}
              aria-label={`Open shopping basket with ${cartCount} items`}
              className="relative inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full bg-[var(--color-primary)] px-3.5 text-sm font-medium text-white transition-colors hover:bg-[var(--color-primary-hover)] sm:px-4"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">{t.nav.basket}</span>
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-accent)] px-1.5 text-[11px] font-bold text-[var(--color-ink)]">
                {cartCount}
              </span>
            </button>
          )}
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
                placeholder={t.nav.searchPlaceholder}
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
                {query.trim() ? `${t.nav.searchMatches} (${searchResults.length})` : t.nav.searchPopular}
              </p>

              {searchResults.length === 0 ? (
                <div className="py-10 text-center text-sm text-[var(--color-muted)]">
                  {t.nav.searchEmpty}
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
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-medium text-[var(--color-ink)]">
                              {p.name}
                            </p>
                            {(() => {
                              const deal = getEffectiveProductDeal(p, flashSales);
                              if (!deal) return null;
                              return (
                                <span className="shrink-0 rounded-full bg-[#14532D] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  {deal.kind === 'flash' ? 'Flash Sale' : `-${deal.discountPct}%`}
                                </span>
                              );
                            })()}
                          </div>
                          <p className="text-xs text-[var(--color-muted)]">
                            {p.brand}
                            {p.unit_label ? ` · ${p.unit_label}` : ''}
                          </p>
                        </div>
                        {(() => {
                          const deal = getEffectiveProductDeal(p, flashSales);
                          return deal ? (
                            <div className="text-right">
                              <span className="block text-sm font-semibold text-[var(--color-primary)]">
                                {formatMoney(deal.salePricePesewas)}
                              </span>
                              <span className="block text-[11px] text-[var(--color-muted)] line-through">
                                {formatMoney(p.price_pesewas)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-sm font-semibold text-[var(--color-primary)]">
                              {formatMoney(p.price_pesewas)}
                            </span>
                          );
                        })()}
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
              Navigate between departments, language setting, account, and legal pages.
            </p>
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-4">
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

            {siteSettings.language_switcher_enabled && (
              <div className="mt-4 flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
                <span className="text-xs font-medium text-[var(--color-muted)]">
                  {t.nav.languageLabel}
                </span>
                <LanguageSwitcher />
              </div>
            )}

            <nav className="mt-4 flex flex-col gap-1.5">
              <Link
                to="/shop"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-[var(--radius-md)] px-3 py-2.5 text-base font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
              >
                {t.nav.allGermanGoods}
              </Link>
              {categories.map((cat) => {
                const localized = translateCategory(cat.slug, locale);
                return (
                  <Link
                    key={cat.id}
                    to={`/category/${cat.slug}`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-between rounded-[var(--radius-md)] px-3 py-2.5 text-base font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
                  >
                    <span>{localized.name}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="mt-auto space-y-2 border-t border-[var(--color-border)] pt-4">
              {user ? (
                <>
                  <Link
                    to={user.isAdmin ? '/admin' : '/account'}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block"
                  >
                    <Button variant="secondary" className="w-full justify-start">
                      <User className="h-4 w-4" />
                      {user.fullName || user.email}
                    </Button>
                  </Link>
                  {user.isAdmin && (
                    <Link to="/admin" onClick={() => setMobileMenuOpen(false)} className="block">
                      <Button variant="outline" className="w-full justify-start">
                        <ShieldCheck className="h-4 w-4" />
                        {user.adminRole === 'manager' ? 'Manager Portal' : t.nav.ownerAdmin}
                      </Button>
                    </Link>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleSignOut()}
                    className="w-full justify-start border-[#FCA5A5] text-[#DC2626] hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                  >
                    <LogOut className="h-4 w-4" />
                    {locale === 'de' ? 'Abmelden' : 'Sign Out'}
                  </Button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/login" onClick={() => setMobileMenuOpen(false)} className="block">
                    <Button variant="primary" size="sm" className="w-full">
                      {locale === 'de' ? 'Anmelden' : 'Sign In'}
                    </Button>
                  </Link>
                  <Link to="/signup" onClick={() => setMobileMenuOpen(false)} className="block">
                    <Button variant="outline" size="sm" className="w-full">
                      {locale === 'de' ? 'Registrieren' : 'Sign Up'}
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <ProfileModal open={profileModalOpen} onOpenChange={setProfileModalOpen} />
    </header>
  );
}
