import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';
import MobileBottomNav from './MobileBottomNav';

export default function SiteLayout() {
  const { pathname } = useLocation();
  const isHome = pathname === '/';

  return (
    <div
      className={`min-h-screen flex flex-col ${
        isHome ? 'bg-charcoal lg:bg-ivory' : 'bg-ivory'
      } text-charcoal`}
    >
      {/* Hide top marketing navbar on Mobile Home since MobileHomeApp renders its own native header */}
      <div className={isHome ? 'hidden lg:block' : 'block'}>
        <Navbar />
      </div>

      <main className={`flex-1 ${isHome ? '' : 'pb-24 lg:pb-0'}`}>
        <Outlet />
      </main>

      {/* Hide bulky desktop footer on Mobile Home (MobileHomeApp has its own compact dark footer) */}
      <div className={isHome ? 'hidden lg:block' : 'block'}>
        <Footer />
      </div>

      {/* Floating frosted-glass bottom tab dock on mobile across all customer routes */}
      <MobileBottomNav />
    </div>
  );
}
