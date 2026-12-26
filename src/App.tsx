import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { CartDrawer } from '@/components/shop/CartDrawer';
import { CookieConsent } from '@/components/shop/CookieConsent';
import { ErrorBoundary } from '@/components/shop/ErrorBoundary';
import { Footer } from '@/components/shop/Footer';
import { Header } from '@/components/shop/Header';
import { SessionTimeoutGuard } from '@/components/shop/SessionTimeoutGuard';
import { WhatsAppButton } from '@/components/shop/WhatsAppButton';
import { AccountPage } from '@/pages/account/Account';
import { AdminPage } from '@/pages/admin/Admin';
import { CartPage } from '@/pages/Cart';
import { CategoryPage } from '@/pages/Category';
import { CheckoutPage } from '@/pages/Checkout';
import { DeliverLaunchPage } from '@/pages/DeliverLaunch';
import { FlashSalesPage } from '@/pages/FlashSales';
import { HomePage } from '@/pages/Home';
import { LegalPage } from '@/pages/Legal';
import { NotFoundPage } from '@/pages/NotFound';
import { PickupConfirmPage } from '@/pages/PickupConfirm';
import { ProductPage } from '@/pages/Product';
import { useAuthStore } from '@/store/authStore';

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
                <Route path="/admin" element={<AdminPage />} />
                <Route path="/legal/:page" element={<LegalPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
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
