import React, { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import ThemeProvider from './config/ThemeProvider';
import { ShopProvider } from './context/ShopContext';
import { shopConfig } from './config/shopConfig';
import SiteLayout from './components/layout/SiteLayout';
import ProtectedRoute from './components/common/ProtectedRoute';

import HomePage from './pages/HomePage';
import AboutPage from './pages/AboutPage';
import ServicesPage from './pages/ServicesPage';
import BookingPage from './pages/BookingPage';
import BookingSuccessPage from './pages/BookingSuccessPage';
import VerifyTokenPage from './pages/VerifyTokenPage';
import OwnerLoginPage from './pages/OwnerLoginPage';
import OwnerDashboardPage from './pages/OwnerDashboardPage';
import OwnerProfitLossPage from './pages/OwnerProfitLossPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <ThemeProvider theme={shopConfig.theme}>
      <ShopProvider config={shopConfig}>
        <ScrollToTop />
        <Routes>
          {/* Public Customer-Facing Shop Website */}
          <Route element={<SiteLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/services" element={<ServicesPage />} />
            <Route path="/book" element={<BookingPage />} />
            <Route path="/shop/:shopSlug/book" element={<BookingPage />} />
            <Route path="/shop/:shopSlug/verify" element={<VerifyTokenPage />} />
            <Route path="/booking-success" element={<BookingSuccessPage />} />
          </Route>

          {/* Shop Owner Portal */}
          <Route path="/owner/login" element={<OwnerLoginPage />} />
          <Route
            path="/owner/dashboard"
            element={
              <ProtectedRoute>
                <OwnerDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/owner/profit-loss"
            element={
              <ProtectedRoute>
                <OwnerProfitLossPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ShopProvider>
    </ThemeProvider>
  );
}
