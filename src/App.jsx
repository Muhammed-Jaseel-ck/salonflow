import React, { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import ThemeProvider from './config/ThemeProvider';
import { ShopProvider, useShop } from './context/ShopContext';
import { shopConfig } from './config/shopConfig';
import SiteLayout from './components/layout/SiteLayout';
import ProtectedRoute from './components/common/ProtectedRoute';

// Eager load primary customer landing pages for instant paint
import HomePage from './pages/HomePage';
import ServicesPage from './pages/ServicesPage';
import BookingPage from './pages/BookingPage';

// Lazy load heavy & portal routes (keeps html5-qrcode and console code out of customer loads)
const AboutPage = lazy(() => import('./pages/AboutPage'));
const BookingSuccessPage = lazy(() => import('./pages/BookingSuccessPage'));
const VerifyTokenPage = lazy(() => import('./pages/VerifyTokenPage'));
const MyBookingsPage = lazy(() => import('./pages/MyBookingsPage'));
const RegisterSalonPage = lazy(() => import('./pages/RegisterSalonPage'));
const OwnerLoginPage = lazy(() => import('./pages/OwnerLoginPage'));
const OwnerDashboardPage = lazy(() => import('./pages/OwnerDashboardPage'));
const OwnerProfitLossPage = lazy(() => import('./pages/OwnerProfitLossPage'));
const StaffPortalPage = lazy(() => import('./pages/StaffPortalPage'));
const StaffAttendanceCheckInPage = lazy(() => import('./pages/StaffAttendanceCheckInPage'));
const SuperAdminPage = lazy(() => import('./pages/SuperAdminPage'));

function RouteLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-ivory">
      <Loader2 className="h-7 w-7 animate-spin text-gold" />
    </div>
  );
}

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
        <Suspense fallback={<RouteLoader />}>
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
              <Route path="/my-bookings" element={<MyBookingsPage />} />
            </Route>

            {/* Portal Auth Routes (Owner, Staff & Admin Only — Customers Never Log In) */}
            <Route path="/login" element={<Navigate to="/owner/login" replace />} />
            <Route path="/register" element={<Navigate to="/register-salon" replace />} />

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
        </Suspense>
      </ShopProvider>
    </ThemeProvider>
  );
}
