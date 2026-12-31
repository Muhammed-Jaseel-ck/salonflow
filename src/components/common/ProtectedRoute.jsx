import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useShop } from '../../context/ShopContext';

function resolveRoleHome(user) {
  if (!user) return '/owner/login';
  if (user.role === 'super_admin') return '/admin';
  if (user.role === 'salon_owner') return '/owner/dashboard';
  if (user.role === 'staff') return '/staff';
  return '/';
}

export default function ProtectedRoute({ children, roles = null, loginPath = '/owner/login' }) {
  const { user, authLoading, ownerMembership, staffMembership } = useShop();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-ivory flex flex-col items-center justify-center gap-3 text-forest">
        <Loader2 className="h-7 w-7 animate-spin text-gold" />
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-forest/70">
          Verifying session...
        </p>
      </div>
    );
  }

  if (!user) {
    const wantsConsole =
      Array.isArray(roles) &&
      roles.some((r) => r === 'salon_owner' || r === 'super_admin' || r === 'staff');
    const targetLogin = loginPath || (wantsConsole ? '/owner/login' : '/login');
    const nextPath = `${location.pathname}${location.search}`;
    return (
      <Navigate
        to={`${targetLogin}?next=${encodeURIComponent(nextPath)}`}
        state={{ from: nextPath }}
        replace
      />
    );
  }

  if (Array.isArray(roles) && roles.length > 0) {
    const hasDirectRole = roles.includes(user.role);
    const hasOwnerMember = roles.includes('salon_owner') && Boolean(ownerMembership);
    const hasStaffMember = roles.includes('staff') && Boolean(staffMembership);

    if (!hasDirectRole && !hasOwnerMember && !hasStaffMember) {
      return <Navigate to={resolveRoleHome(user)} replace />;
    }
  }

  return children;
}
