import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Home, Compass, Calendar, User } from 'lucide-react';
import { useShop } from '../../context/ShopContext';

/**
 * Floating frosted-glass bottom navigation dock for mobile screens (< lg).
 * Uses the official SalonFlow palette: Charcoal glass, Ivory icons, Champagne Gold active state.
 */
export default function MobileBottomNav() {
  const { user } = useShop();
  const location = useLocation();

  const accountTo = !user
    ? '/my-bookings'
    : user.role === 'super_admin'
    ? '/admin'
    : user.role === 'salon_owner'
    ? '/owner/dashboard'
    : user.role === 'staff'
    ? '/staff'
    : '/my-bookings';

  const items = [
    {
      label: 'Home',
      to: '/',
      Icon: Home,
      isActive: location.pathname === '/',
    },
    {
      label: 'Services',
      to: '/services',
      Icon: Compass,
      isActive: location.pathname === '/services',
    },
    {
      label: 'Book',
      to: '/book',
      Icon: Calendar,
      isActive:
        location.pathname === '/book' ||
        (location.pathname.includes('/shop/') && location.pathname.endsWith('/book')) ||
        location.pathname.endsWith('/book') ||
        location.pathname === '/booking-success',
    },
    {
      label: user && ['super_admin', 'salon_owner', 'staff'].includes(user.role) ? 'Portal' : 'My Booking',
      to: accountTo,
      Icon: User,
      isActive:
        location.pathname.startsWith('/owner') ||
        location.pathname.startsWith('/my-bookings') ||
        location.pathname.startsWith('/staff') ||
        location.pathname.startsWith('/admin'),
    },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed bottom-3.5 inset-x-3.5 z-40 mx-auto max-w-md rounded-full bg-charcoal/88 backdrop-blur-xl border border-ivory/16 shadow-[0_18px_46px_rgba(7,59,50,0.48)] px-3 py-2 print:hidden"
    >
      <div className="grid grid-cols-4 items-center gap-1">
        {items.map(({ label, to, Icon, isActive }) => (
          <NavLink
            key={label}
            to={to}
            aria-label={label}
            className="flex flex-col items-center justify-center min-h-[44px] rounded-full transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50"
          >
            <span
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition-all duration-200 ${
                isActive
                  ? 'bg-gold text-forest shadow-[0_4px_18px_rgba(214,182,110,0.45)]'
                  : 'text-ivory/80 hover:text-ivory hover:bg-white/10'
              }`}
            >
              <Icon
                className={`h-[19px] w-[19px] ${
                  isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'
                }`}
              />
            </span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
