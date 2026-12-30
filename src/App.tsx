import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { CartDrawer } from '@/components/shop/CartDrawer';
import { CookieConsent } from '@/components/shop/CookieConsent';
import { ErrorBoundary } from '@/components/shop/ErrorBoundary';
import { Footer } from '@/components/shop/Footer';
import { Header } from '@/components/shop/Header';
import { SessionTimeoutGuard } from '@/components/shop/SessionTimeoutGuard';
import { WhatsAppButton } from '@/components/shop/WhatsAppButton';
import { HomePage } from '@/pages/Home';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';

const AccountPage = lazy(() =>
  import('@/pages/account/Account').then((m) => ({ default: m.AccountPage })),
);
const AdminPage = lazy(() =>
  import('@/pages/admin/Admin').then((m) => ({ default: m.AdminPage })),
);
const CartPage = lazy(() => import('@/pages/Cart').then((m) => ({ default: m.CartPage })));
const CategoryPage = lazy(() =>
  import('@/pages/Category').then((m) => ({ default: m.CategoryPage })),
);
const CheckoutPage = lazy(() =>
  import('@/pages/Checkout').then((m) => ({ default: m.CheckoutPage })),
);
const DeliverLaunchPage = lazy(() =>
  import('@/pages/DeliverLaunch').then((m) => ({ default: m.DeliverLaunchPage })),
);
const FlashSalesPage = lazy(() =>
  import('@/pages/FlashSales').then((m) => ({ default: m.FlashSalesPage })),
);
const LegalPage = lazy(() => import('@/pages/Legal').then((m) => ({ default: m.LegalPage })));
const NotFoundPage = lazy(() =>
  import('@/pages/NotFound').then((m) => ({ default: m.NotFoundPage })),
);
const PickupConfirmPage = lazy(() =>
  import('@/pages/PickupConfirm').then((m) => ({ default: m.PickupConfirmPage })),
);
const ProductPage = lazy(() =>
  import('@/pages/Product').then((m) => ({ default: m.ProductPage })),
);

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-[45vh] items-center justify-center text-sm text-[var(--color-muted)]">
      <Loader2 className="mr-2 h-5 w-5 animate-spin text-[var(--color-primary)]" />
      Loading…
    </div>
  );
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);

  if (!initialized) {
    return <RouteLoadingFallback />;
  }

  // In live Supabase mode, redirect unauthenticated visitors straight to /login
  if (isSupabaseConfigured && !user) {
    return <Navigate to="/login?redirect=/admin" replace />;
  }

  return <>{children}</>;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

function AppShell() {
  const initAuth = useAuthStore((s) => s.initAuth);
  const location = useLocation();

  useEffect(() => {
    void initAuth();
  }, [initAuth]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg)] text-[var(--color-ink)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[var(--color-primary)] focus:px-4 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to content
      </a>
      <ScrollToTop />
      <Header />
      <main id="main-content" className="flex-1">
        <ErrorBoundary>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <Suspense fallback={<RouteLoadingFallback />}>
                <Routes location={location}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/flash-sales" element={<FlashSalesPage />} />
                  <Route path="/shop" element={<CategoryPage />} />
                  <Route path="/category/:slug" element={<CategoryPage />} />
                  <Route path="/product/:slug" element={<ProductPage />} />
                  <Route path="/cart" element={<CartPage />} />
                  <Route path="/checkout" element={<CheckoutPage />} />
                  <Route path="/deliver/:platform" element={<DeliverLaunchPage />} />
                  <Route path="/pickup" element={<PickupConfirmPage />} />
                  <Route path="/pickup/:orderNumber" element={<PickupConfirmPage />} />
                  <Route path="/login" element={<AccountPage defaultMode="login" />} />
                  <Route path="/signup" element={<AccountPage defaultMode="signup" />} />
                  <Route path="/account" element={<AccountPage />} />
                  <Route
                    path="/admin"
                    element={
                      <RequireAdmin>
                        <AdminPage />
                      </RequireAdmin>
                    }
                  />
                  <Route path="/legal/:page" element={<LegalPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </ErrorBoundary>
      </main>
      <Footer />
      <CartDrawer />
      <SessionTimeoutGuard />
      <CookieConsent />
      <WhatsAppButton />
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
