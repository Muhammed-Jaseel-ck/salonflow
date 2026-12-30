import React, { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import ThemeProvider from './config/ThemeProvider';
import { ShopProvider, useShop } from './context/ShopContext';
import { shopConfig } from './config/shopConfig';
import SiteLayout from './components/layout/SiteLayout';
import ProtectedRoute from './components/common/ProtectedRoute';

import HomePage from './pages/HomePage';
import AboutPage from './pages/AboutPage';
import ServicesPage from './pages/ServicesPage';
import BookingPage from './pages/BookingPage';
import BookingSuccessPage from './pages/BookingSuccessPage';
import VerifyTokenPage from './pages/VerifyTokenPage';
import AuthPage from './pages/AuthPage';
import MyBookingsPage from './pages/MyBookingsPage';
import RegisterSalonPage from './pages/RegisterSalonPage';
import OwnerLoginPage from './pages/OwnerLoginPage';
import OwnerDashboardPage from './pages/OwnerDashboardPage';
import OwnerProfitLossPage from './pages/OwnerProfitLossPage';
import StaffPortalPage from './pages/StaffPortalPage';
import StaffAttendanceCheckInPage from './pages/StaffAttendanceCheckInPage';
import SuperAdminPage from './pages/SuperAdminPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

/**
 * Syncs the active salon slug when navigating to tenant routes like /s/:slug
 * or /shop/:shopSlug/book.
 */
function TenantSalonSync({ children }) {
  const params = useParams();
  const { setActiveSalonSlug } = useShop();
  const targetSlug = params.slug || params.shopSlug;

  useEffect(() => {
    if (targetSlug) {
      setActiveSalonSlug(targetSlug);
    }
  }, [targetSlug, setActiveSalonSlug]);

  return children;
}

export default function App() {
  return (
    <ThemeProvider theme={shopConfig.theme}>
      <ShopProvider config={shopConfig}>
        <ScrollToTop />
        <Routes>
          {/* Public Customer-Facing Shop & Multi-Tenant Routes */}
          <Route element={<SiteLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/services" element={<ServicesPage />} />
            <Route path="/book" element={<BookingPage />} />
            <Route
              path="/s/:slug"
              element={
                <TenantSalonSync>
                  <HomePage />
                </TenantSalonSync>
              }
            />
            <Route
              path="/s/:slug/book"
              element={
                <TenantSalonSync>
                  <BookingPage />
                </TenantSalonSync>
              }
            />
            <Route
              path="/shop/:shopSlug/book"
              element={
                <TenantSalonSync>
                  <BookingPage />
                </TenantSalonSync>
              }
            />
            <Route
              path="/shop/:shopSlug/verify"
              element={
                <TenantSalonSync>
                  <VerifyTokenPage />
                </TenantSalonSync>
              }
            />
            <Route path="/verify/:token" element={<VerifyTokenPage />} />
            <Route path="/booking-success" element={<BookingSuccessPage />} />
            <Route path="/register-salon" element={<RegisterSalonPage />} />
            <Route
              path="/my-bookings"
              element={
                <ProtectedRoute loginPath="/login">
                  <MyBookingsPage />
                </ProtectedRoute>
              }
            />
          </Route>

          {/* Unified Auth Routes */}
          <Route path="/login" element={<AuthPage defaultMode="login" />} />
          <Route path="/register" element={<AuthPage defaultMode="register" />} />

          {/* Shop Owner Portal */}
          <Route path="/owner/login" element={<OwnerLoginPage />} />
          <Route
            path="/owner/dashboard"
            element={
              <ProtectedRoute roles={['salon_owner', 'super_admin']} loginPath="/owner/login">
                <OwnerDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/owner/profit-loss"
            element={
              <ProtectedRoute roles={['salon_owner', 'super_admin']} loginPath="/owner/login">
                <OwnerProfitLossPage />
              </ProtectedRoute>
            }
          />

          {/* Staff Portal & Attendance QR Check-In */}
          <Route
            path="/staff"
            element={
              <ProtectedRoute roles={['staff', 'salon_owner', 'super_admin']} loginPath="/owner/login">
                <StaffPortalPage />
              </ProtectedRoute>
            }
          />
          <Route path="/staff/attendance-checkin" element={<StaffAttendanceCheckInPage />} />

          {/* Platform Super Admin Portal */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute roles={['super_admin']} loginPath="/owner/login">
                <SuperAdminPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ShopProvider>
    </ThemeProvider>
  );
}
