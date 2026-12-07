import React, { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { HomePage } from './pages/storefront/HomePage';
import { CatalogPage } from './pages/storefront/CatalogPage';
import { ProductDetailPage } from './pages/storefront/ProductDetailPage';
import { CartPage } from './pages/storefront/CartPage';
import { WishlistPage } from './pages/storefront/WishlistPage';
import { CheckoutPage } from './pages/storefront/CheckoutPage';
import {
  OrderConfirmationPage,
  OrderLookupPage,
  PaymentFailurePage,
} from './pages/storefront/OrderConfirmationPage';
import {
  ArticleDetailPage,
  ContactSupportPage,
  DynamicPolicyPage,
  NotFoundPage,
} from './pages/storefront/ContentPages';
import { AuthPage } from './pages/auth/AuthPage';
import { AccountDashboardPage } from './pages/account/AccountDashboardPage';
import { AdminPanelPage } from './pages/admin/AdminPanelPage';
import { UnsubscribePage } from './pages/storefront/UnsubscribePage';
import { recordAnalyticsEvent } from './services/analytics';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    if (pathname.startsWith('/admin') || pathname === '/login' || pathname === '/register') return;
    const startedAt = Date.now();
    recordAnalyticsEvent({ eventType: 'view', path: pathname });
    return () => recordAnalyticsEvent({
      eventType: 'engagement',
      durationSeconds: Math.min(3600, Math.round((Date.now() - startedAt) / 1000)),
      path: pathname,
    });
  }, [pathname]);
  return null;
};

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <ScrollToTop />
        <Routes>
          {/* Storefront */}
          <Route path="/" element={<HomePage />} />
          <Route path="/sarees" element={<CatalogPage mode="catalog" />} />
          <Route path="/new-arrivals" element={<CatalogPage mode="new-arrivals" />} />
          <Route path="/category/:slug" element={<CatalogPage mode="catalog" />} />
          <Route path="/search" element={<CatalogPage mode="search" />} />
          <Route path="/product/:slug" element={<ProductDetailPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/order-confirmed/:orderNumber" element={<OrderConfirmationPage />} />
          <Route path="/orders/:orderNumber" element={<OrderConfirmationPage />} />
          <Route path="/track-order" element={<OrderLookupPage />} />
          <Route path="/payment-failure" element={<PaymentFailurePage />} />

          {/* Authentication */}
          <Route path="/login" element={<AuthPage initialMode="login" />} />
          <Route path="/register" element={<AuthPage initialMode="register" />} />
          <Route path="/otp-login" element={<AuthPage initialMode="otp" />} />
          <Route path="/forgot-password" element={<AuthPage initialMode="forgot" />} />
          <Route path="/reset-password" element={<AuthPage initialMode="reset" />} />
          <Route path="/unsubscribe" element={<UnsubscribePage />} />

          {/* Customer Account Dashboard */}
          <Route path="/account" element={<AccountDashboardPage initialSection="dashboard" />} />
          <Route path="/account/profile" element={<AccountDashboardPage initialSection="profile" />} />
          <Route path="/account/orders" element={<AccountDashboardPage initialSection="orders" />} />
          <Route path="/account/addresses" element={<AccountDashboardPage initialSection="addresses" />} />
          <Route path="/account/reviews" element={<AccountDashboardPage initialSection="reviews" />} />
          <Route path="/account/notifications" element={<AccountDashboardPage initialSection="notifications" />} />
          <Route path="/account/returns" element={<AccountDashboardPage initialSection="returns" />} />
          <Route path="/account/support" element={<AccountDashboardPage initialSection="support" />} />

          {/* CMS & Support Pages */}
          <Route path="/about-us" element={<DynamicPolicyPage slug="about-us" eyebrow="THE KEERTHANA HERITAGE" />} />
          <Route path="/faqs" element={<DynamicPolicyPage slug="faqs" eyebrow="HELP CENTER" />} />
          <Route path="/shipping-policy" element={<DynamicPolicyPage slug="shipping-policy" eyebrow="DELIVERY & CARE" />} />
          <Route path="/return-refund-policy" element={<DynamicPolicyPage slug="return-refund-policy" eyebrow="RETURNS & EXCHANGES" />} />
          <Route path="/privacy-policy" element={<DynamicPolicyPage slug="privacy-policy" eyebrow="PRIVACY & TRUST" />} />
          <Route path="/terms-and-conditions" element={<DynamicPolicyPage slug="terms-and-conditions" eyebrow="LEGAL & TERMS" />} />
          <Route path="/news/:slug" element={<ArticleDetailPage />} />
          <Route path="/contact-us" element={<ContactSupportPage />} />

          {/* Protected Admin Panel */}
          <Route path="/admin" element={<AdminPanelPage />} />
          <Route path="/admin/*" element={<AdminPanelPage />} />

          {/* 404 */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AppProvider>
    </BrowserRouter>
  );
}
