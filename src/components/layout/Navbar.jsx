import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X, LockKeyhole, Phone, CalendarCheck } from 'lucide-react';
import ShopLogo from '../common/ShopLogo';
import Button from '../common/Button';
import { useShop } from '../../context/ShopContext';

const PUBLIC_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'About', to: '/about' },
  { label: 'Services', to: '/services' },
  { label: 'Book Online', to: '/book' },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { shop, user } = useShop();
  const location = useLocation();

  const accountDestination = !user
    ? '/my-bookings'
    : user.role === 'super_admin'
    ? '/admin'
    : user.role === 'salon_owner'
    ? '/owner/dashboard'
    : user.role === 'staff'
    ? '/staff'
    : '/my-bookings';

  const accountLabel = !user
    ? 'My Booking'
    : user.role === 'super_admin'
    ? 'Admin'
    : user.role === 'salon_owner'
    ? 'Dashboard'
    : user.role === 'staff'
    ? 'Staff Portal'
    : 'My Booking';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  return (
    <>
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 bg-ivory ${
          scrolled
            ? 'border-b border-forest/12 shadow-[0_8px_28px_rgba(7,59,50,0.06)] py-2.5 sm:py-3'
            : 'border-b border-forest/8 py-3 sm:py-4'
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10 flex items-center justify-between gap-2 sm:gap-4">
          <Link
            to="/"
            className="min-w-0 shrink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/40 rounded-lg"
            aria-label={`${shop.name} Home`}
          >
            <ShopLogo logo={shop.logo} tone="dark" size="md" />
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-8" aria-label="Main navigation">
            {PUBLIC_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `group relative py-1 text-[13px] font-medium tracking-[0.04em] transition-colors ${
                    isActive ? 'text-forest' : 'text-charcoal/75 hover:text-forest'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {item.label}
                    <span
                      className={`absolute left-0 -bottom-0.5 h-[1.5px] bg-gold transition-all duration-300 ${
                        isActive ? 'w-full' : 'w-0 group-hover:w-full'
                      }`}
                    />
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          {/* Desktop Actions */}
          <div className="hidden lg:flex items-center gap-4 shrink-0">
            <a
              href={shop.contact.phoneHref}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-charcoal/75 hover:text-forest transition-colors tabular-nums"
            >
              <Phone className="h-3.5 w-3.5 text-forest/70" />
              {shop.contact.phone}
            </a>

            <span className="h-4 w-px bg-forest/15" aria-hidden="true" />

            <Link
              to={accountDestination}
              className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.04em] text-forest/85 hover:text-forest transition-colors"
            >
              {user ? (
                <LockKeyhole className="h-3.5 w-3.5 text-gold" />
              ) : (
                <CalendarCheck className="h-3.5 w-3.5 text-gold" />
              )}
              <span>{accountLabel}</span>
            </Link>

            <Button to="/book" variant="primary" size="sm" className="px-5 py-2.5">
              Book Appointment
            </Button>
          </div>

          {/* Mobile Controls */}
          <div className="flex lg:hidden items-center gap-2 shrink-0">
            <Button
              to="/book"
              variant="primary"
              size="sm"
              className="px-3.5 py-2 min-h-[38px] text-[11px]"
            >
              Book
            </Button>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-forest/20 bg-white/75 text-forest hover:bg-white transition-colors"
              aria-label="Open menu"
              aria-expanded={mobileOpen}
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Mobile menu">
          <div
            className="absolute inset-0 bg-charcoal/55 backdrop-blur-[2px] animate-fade-in"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute right-0 top-0 bottom-0 w-[min(86vw,350px)] bg-forest text-ivory flex flex-col justify-between p-6 shadow-2xl animate-drawer-in">
            <div>
              <div className="flex items-center justify-between pb-6 border-b border-ivory/15">
                <ShopLogo logo={shop.logo} tone="light" size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-ivory/20 text-ivory hover:border-gold hover:text-gold transition-colors"
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="mt-6 flex flex-col divide-y divide-ivory/10">
                {PUBLIC_LINKS.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="py-4 font-editorial text-2xl text-ivory hover:text-gold transition-colors flex items-center justify-between"
                  >
                    <span>{item.label}</span>
                    <span className="text-gold/70 text-sm font-sans">&rarr;</span>
                  </Link>
                ))}
                <Link
                  to={accountDestination}
                  className="py-4 font-editorial text-2xl text-gold hover:text-ivory transition-colors flex items-center justify-between"
                >
                  <span className="inline-flex items-center gap-2">
                    {user ? <LockKeyhole className="h-4 w-4" /> : <CalendarCheck className="h-4 w-4" />}
                    {accountLabel}
                  </span>
                  <span className="text-gold/70 text-sm font-sans">&rarr;</span>
                </Link>
              </nav>
            </div>

            <div className="pt-6 border-t border-ivory/15 space-y-4">
              <Button to="/book" variant="gold" size="lg" className="w-full">
                Reserve Your Chair
              </Button>
              <div className="text-center text-xs text-ivory/65 space-y-1">
                <p>{shop.contact.phone}</p>
                <p>{shop.contact.addressLine1}</p>
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
