import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Mail, Instagram, Clock, LockKeyhole } from 'lucide-react';
import ShopLogo from '../common/ShopLogo';
import { useShop } from '../../context/ShopContext';

export default function Footer() {
  const { shop, ownerSession } = useShop();

  return (
    <footer className="bg-forest text-ivory relative overflow-hidden">
      <div className="gold-rule h-px w-full opacity-70" aria-hidden="true" />

      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10 py-14 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-5">
            <Link to="/" className="inline-block">
              <ShopLogo logo={shop.logo} tone="light" size="lg" />
            </Link>
            <p className="text-sm leading-relaxed text-ivory/74 max-w-sm">
              {shop.about.lead}
            </p>
            <div className="flex items-center gap-3 text-xs text-ivory/70">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/30 bg-white/5 px-3 py-1">
                <span className="h-1.5 w-1.5 rounded-full bg-gold" />
                {shop.businessType} &middot; Est. {shop.established}
              </span>
            </div>
          </div>

          {/* Quick Links */}
          <div className="lg:col-span-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold mb-4">
              Explore
            </h3>
            <ul className="space-y-3 text-sm text-ivory/78">
              <li>
                <Link to="/" className="hover:text-ivory transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-ivory transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/services" className="hover:text-ivory transition-colors">
                  Services &amp; Pricing
                </Link>
              </li>
              <li>
                <Link to="/book" className="hover:text-ivory transition-colors">
                  Book Appointment
                </Link>
              </li>
              <li>
                <Link to="/register-salon" className="hover:text-ivory transition-colors">
                  Register Your Salon
                </Link>
              </li>
              <li>
                <Link
                  to="/my-bookings"
                  className="hover:text-ivory transition-colors"
                >
                  Track Booking
                </Link>
              </li>
              <li>
                <Link
                  to={ownerSession ? '/owner/dashboard' : '/owner/login'}
                  className="inline-flex items-center gap-1.5 text-gold/90 hover:text-gold transition-colors"
                >
                  <LockKeyhole className="h-3.5 w-3.5" />
                  {ownerSession ? 'Owner Dashboard' : 'Owner / Staff Login'}
                </Link>
              </li>
            </ul>
          </div>

          {/* Hours */}
          <div className="lg:col-span-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold mb-4 inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              Opening Hours
            </h3>
            <ul className="space-y-2 text-xs text-ivory/76">
              {shop.openingHours.map((row) => (
                <li
                  key={row.day}
                  className="flex items-center justify-between gap-4 border-b border-ivory/8 pb-1.5"
                >
                  <span className="text-ivory/85">{row.day}</span>
                  <span className="tabular-nums text-ivory/68">
                    {row.closed ? 'Closed' : row.hours}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div className="lg:col-span-3 space-y-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
              Visit &amp; Contact
            </h3>
            <ul className="space-y-3 text-sm text-ivory/78">
              <li className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                <span>
                  {shop.contact.addressLine1}
                  <br />
                  {shop.contact.addressLine2}, {shop.contact.cityStateZip}
                </span>
              </li>
              <li>
                <a
                  href={shop.contact.phoneHref}
                  className="inline-flex items-center gap-2.5 hover:text-gold transition-colors tabular-nums"
                >
                  <Phone className="h-4 w-4 text-gold shrink-0" />
                  {shop.contact.phone}
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${shop.contact.email}`}
                  className="inline-flex items-center gap-2.5 hover:text-gold transition-colors break-all"
                >
                  <Mail className="h-4 w-4 text-gold shrink-0" />
                  {shop.contact.email}
                </a>
              </li>
              <li className="inline-flex items-center gap-2.5 text-ivory/72">
                <Instagram className="h-4 w-4 text-gold shrink-0" />
                {shop.contact.instagram}
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal & Platform Credit */}
        <div className="mt-12 pt-6 border-t border-ivory/12 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ivory/58">
          <p>
            &copy; {new Date().getFullYear()} {shop.name}. All rights reserved.
          </p>
          <p className="inline-flex items-center gap-2">
            <span>
              Powered by <strong className="font-semibold text-gold">{shop.platformName}</strong>
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
