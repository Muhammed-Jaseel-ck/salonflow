import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  MapPin,
  Bell,
  Search,
  SlidersHorizontal,
  ChevronRight,
  ChevronDown,
  Star,
  X,
  Phone,
  Clock,
  LockKeyhole,
  Info,
} from 'lucide-react';
import {
  useShop,
  getUpcomingDates,
} from '../../context/ShopContext';
import {
  SHOP_TIMEZONE,
  formatTimeInIST,
} from '../../services/availabilityService';

/**
 * Native app-style mobile homepage experience (< lg) modeled after the
 * reference dark-glass barbershop UI, strictly themed with SalonFlow's
 * official colors:
 *   - Deep Forest Green #073B32
 *   - Ivory #EDEFE5
 *   - Champagne Gold #D6B66E
 *   - White #FFFFFF
 *   - Charcoal #252A27
 */
export default function MobileHomeApp() {
  const {
    shop,
    nowMs,
    getSlotAvailabilityFor,
    setSelectedServiceIds,
    formatMoney,
    ownerSession,
  } = useShop();
  const navigate = useNavigate();
  const slotsScrollRef = useRef(null);

  const upcomingDates = useMemo(
    () => getUpcomingDates(shop.booking.daysAhead, nowMs),
    [shop.booking.daysAhead, nowMs]
  );

  const [selectedDate, setSelectedDate] = useState(upcomingDates[0]?.iso || '');
  const [selectedTime, setSelectedTime] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [activeCategory, setActiveCategory] = useState('all');
  const [showInfoSheet, setShowInfoSheet] = useState(false);

  const activeMonthLabel = useMemo(() => {
    const iso = selectedDate || upcomingDates[0]?.iso;
    if (!iso) return 'Schedule';
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 6, 0, 0));
    return new Intl.DateTimeFormat('en-US', {
      timeZone: SHOP_TIMEZONE,
      month: 'long',
    }).format(dt);
  }, [selectedDate, upcomingDates]);

  const activeServices = useMemo(
    () => shop.services.filter((s) => s.active !== false),
    [shop.services]
  );

  // Auto-select & scroll directly to the first available IST slot on load/date change
  // so users see glowing gold open slots above the fold instead of crossed-out past slots.
  const firstOpenSlot = useMemo(() => {
    return (
      shop.booking.timeSlots.find(
        (slot) =>
          getSlotAvailabilityFor({
            dateISO: selectedDate,
            startTimeLabel: slot,
            durationMinutes: 30,
            barberId: 'any',
          }).isAvailable
      ) || ''
    );
  }, [selectedDate, shop.booking.timeSlots, getSlotAvailabilityFor]);

  const lastAutoDateRef = useRef(null);

  useEffect(() => {
    if (!firstOpenSlot || lastAutoDateRef.current === selectedDate) return;
    lastAutoDateRef.current = selectedDate;
    setSelectedTime(firstOpenSlot);
    const container = slotsScrollRef.current;
    if (!container) return;
    const targetBtn = container.querySelector(`[data-slot="${firstOpenSlot}"]`);
    if (targetBtn) {
      container.scrollTo({ left: Math.max(0, targetBtn.offsetLeft - 8), behavior: 'auto' });
    }
  }, [selectedDate, firstOpenSlot]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeServices
      .filter((s) => activeCategory === 'all' || s.category === activeCategory)
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.shortDescription.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q)
        );
      });
  }, [activeServices, activeCategory, searchQuery]);

  const handleBookService = (serviceId) => {
    setSelectedServiceIds([serviceId]);
    const params = new URLSearchParams();
    params.set('service', String(serviceId));
    if (selectedDate) params.set('date', selectedDate);
    if (selectedTime) params.set('time', selectedTime);
    navigate(`/shop/${shop.slug || 'urban-cuts'}/book?${params.toString()}`, {
      state: { serviceId },
    });
  };

  const scrollSlotsRight = () => {
    if (!slotsScrollRef.current) return;
    slotsScrollRef.current.scrollBy({ left: 180, behavior: 'smooth' });
  };

  const founder = shop.barbers[0];

  return (
    <div className="lg:hidden relative min-h-screen text-ivory bg-charcoal overflow-x-clip pb-28">
      {/* Atmospheric Deep Forest Green Glow Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'linear-gradient(180deg, var(--color-forest) 0%, var(--color-charcoal) 46%, var(--color-charcoal) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 w-[120%] h-72 rounded-full bg-forest opacity-90 blur-3xl z-0"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-28 right-0 w-56 h-56 rounded-full bg-gold/12 blur-3xl z-0"
      />

      <div className="relative z-10 px-4 pt-5 space-y-5">
        {/* Top Native App Header */}
        <header className="flex items-center justify-between gap-3">
          <Link
            to="/about"
            className="h-11 w-11 rounded-full overflow-hidden border border-gold/55 bg-forest shrink-0 shadow-md"
            aria-label={`About ${shop.name}`}
          >
            <img
              src={founder.image}
              alt={founder.name}
              className="h-full w-full object-cover object-top"
            />
          </Link>

          <button
            type="button"
            onClick={() => setShowInfoSheet(true)}
            className="flex flex-col items-center text-center min-w-0"
            aria-label="Open shop location and hours"
          >
            <span className="text-[11px] font-medium text-ivory/60 tracking-wide leading-none">
              Your Barbershop
            </span>
            <span className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-white max-w-full">
              <MapPin className="h-3.5 w-3.5 text-gold shrink-0" />
              <span className="truncate">{shop.shortName}</span>
              <ChevronDown className="h-3.5 w-3.5 text-ivory/65 shrink-0" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowInfoSheet(true)}
            aria-label="Shop info and notifications"
            className="relative h-11 w-11 rounded-full bg-white/10 backdrop-blur-md border border-ivory/16 flex items-center justify-center text-ivory hover:border-gold transition-colors shrink-0"
          >
            <Bell className="h-[18px] w-[18px] stroke-[1.8]" />
            <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-gold" />
          </button>
        </header>

        {/* Pill Search Bar + Circular Filter Button */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="flex-1 min-w-0 relative">
              <Search className="h-4 w-4 text-ivory/65 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
              <label htmlFor="mobile-service-search" className="sr-only">
                Search services
              </label>
              <input
                id="mobile-service-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search services..."
                className="w-full h-12 rounded-full bg-white/10 backdrop-blur-md border border-ivory/15 pl-11 pr-9 text-sm text-white placeholder:text-ivory/50 focus:border-gold/70 focus:outline-none focus:ring-2 focus:ring-gold/25 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-10 text-ivory/60 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((prev) => !prev)}
              aria-label="Toggle service category filters"
              aria-expanded={showFilters}
              className={`h-12 w-12 shrink-0 rounded-full flex items-center justify-center border transition-all ${
                showFilters || activeCategory !== 'all'
                  ? 'bg-gold text-forest border-gold shadow-[0_6px_20px_rgba(214,182,110,0.35)]'
                  : 'bg-white/10 backdrop-blur-md text-ivory border-ivory/15'
              }`}
            >
              <SlidersHorizontal className="h-[18px] w-[18px]" />
            </button>
          </div>

          {/* Expandable Category Filter Chips */}
          {showFilters && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5 animate-fade-in">
              {shop.serviceCategories.map((cat) => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold border transition-all ${
                      active
                        ? 'bg-gold text-forest border-gold'
                        : 'bg-white/8 text-ivory/82 border-ivory/16'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Month + Horizontal Calendar Date Strip */}
        <section aria-label="Select date" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[1.15rem] font-semibold text-white tracking-tight">
              {activeMonthLabel}
            </h2>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ivory/62 tabular-nums">
              <span className="h-1.5 w-1.5 rounded-full bg-gold animate-pulse" />
              IST {formatTimeInIST(nowMs)}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 pb-1">
            {upcomingDates.slice(0, 7).map((d) => {
              const active = selectedDate === d.iso;
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => {
                    setSelectedDate(d.iso);
                    setSelectedTime('');
                  }}
                  className={`min-w-0 rounded-[14px] border py-2.5 px-1 flex flex-col items-center justify-center gap-1 transition-all duration-200 ${
                    active
                      ? 'bg-gold text-forest border-gold shadow-[0_8px_22px_rgba(214,182,110,0.35)]'
                      : 'bg-white/[0.04] text-ivory border-ivory/18 hover:border-ivory/35'
                  }`}
                >
                  <span
                    className={`text-[9px] min-[375px]:text-[10px] font-medium leading-none ${
                      active ? 'text-forest/80' : 'text-ivory/65'
                    }`}
                  >
                    {d.dayShort === 'Today' ? 'Tod' : d.dayShort === 'Tmrw' ? 'Tmr' : d.dayShort}
                  </span>
                  <span className="text-[14px] min-[375px]:text-[15px] font-bold tabular-nums leading-none">
                    {String(d.dayNum).padStart(2, '0')}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Available Time Slots Row */}
        <section aria-label="Available slot" className="space-y-3">
          <h2 className="text-[1.1rem] font-semibold text-white tracking-tight">
            Available slot
          </h2>

          <div className="flex items-center gap-2">
            <div
              ref={slotsScrollRef}
              className="flex-1 min-w-0 flex gap-2 overflow-x-auto no-scrollbar pb-0.5"
            >
              {shop.booking.timeSlots.map((slot) => {
                const status = getSlotAvailabilityFor({
                  dateISO: selectedDate,
                  startTimeLabel: slot,
                  durationMinutes: 30,
                  barberId: 'any',
                });
                const active = selectedTime === slot && status.isAvailable;
                return (
                  <button
                    key={slot}
                    data-slot={slot}
                    type="button"
                    disabled={!status.isAvailable}
                    onClick={() => setSelectedTime(active ? '' : slot)}
                    className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold tabular-nums transition-all ${
                      !status.isAvailable
                        ? 'border-ivory/10 bg-white/[0.03] text-ivory/32 line-through cursor-not-allowed'
                        : active
                        ? 'bg-gold text-forest border-gold shadow-[0_6px_18px_rgba(214,182,110,0.35)]'
                        : 'border-ivory/22 bg-white/[0.05] text-ivory/90 hover:border-gold/60'
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={scrollSlotsRight}
              aria-label="Scroll more time slots"
              className="h-9 w-9 shrink-0 rounded-full border border-ivory/22 bg-white/[0.06] flex items-center justify-center text-gold hover:border-gold transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* Signature Services Cards — Frosted Glass Overlay Matching Screenshot */}
        <section aria-label="Services" className="space-y-3.5 pt-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[1.15rem] font-semibold text-white tracking-tight">
              Urban Cuts Services
            </h2>
            <Link
              to="/services"
              className="text-xs font-medium text-gold underline underline-offset-4 hover:text-ivory transition-colors"
            >
              See All
            </Link>
          </div>

          {filteredServices.length === 0 ? (
            <div className="rounded-[22px] bg-white/[0.06] border border-ivory/14 p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-white">No services found</p>
              <p className="text-xs text-ivory/65">
                Try clearing your search or switching category filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('all');
                }}
                className="mt-1 inline-flex rounded-full bg-gold px-4 py-1.5 text-xs font-semibold text-forest"
              >
                Reset
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredServices.map((service) => (
                <article
                  key={service.id}
                  className="rounded-[20px] bg-white/[0.07] backdrop-blur-xl border border-ivory/15 px-4 py-3.5 flex items-center justify-between gap-3 shadow-[0_10px_28px_rgba(0,0,0,0.22)] hover:border-gold/50 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[1rem] font-semibold text-white leading-tight">
                        {service.name}
                      </h3>
                      {service.popular && (
                        <span className="rounded-full bg-gold/20 border border-gold/45 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-gold whitespace-nowrap">
                          Popular
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-ivory/72 tabular-nums">
                      {service.durationLabel || service.duration} &middot; {shop.shortName}
                    </p>
                    <div className="inline-flex items-center gap-1 text-[11px] text-ivory/85 tabular-nums whitespace-nowrap">
                      <Star className="h-3 w-3 fill-gold text-gold shrink-0" />
                      <span className="font-semibold">4.9</span>
                      <span className="text-ivory/58">(640)</span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <p className="text-white leading-none tabular-nums">
                      <span className="text-base font-bold">{formatMoney(service.price)}</span>
                      <span className="text-[10px] text-ivory/65">/visit</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => handleBookService(service.id)}
                      className="min-h-[38px] rounded-full bg-gold px-4 py-1.5 text-xs font-bold text-forest hover:bg-ivory transition-colors shadow-[0_6px_18px_rgba(214,182,110,0.3)] whitespace-nowrap"
                    >
                      Book Now
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Master Barbers Compact Horizontal Strip */}
        <section aria-label="Our Barbers" className="space-y-3 pt-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[1.1rem] font-semibold text-white tracking-tight">
              Master Barbers
            </h2>
            <Link
              to="/about"
              className="text-xs font-medium text-gold underline underline-offset-4"
            >
              About Shop
            </Link>
          </div>

          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {shop.barbers.map((barber) => (
              <Link
                key={barber.id}
                to={`/shop/urban-cuts/book?barber=${barber.id}${
                  selectedDate ? `&date=${selectedDate}` : ''
                }${selectedTime ? `&time=${encodeURIComponent(selectedTime)}` : ''}`}
                className="shrink-0 w-[198px] rounded-[20px] bg-white/[0.06] border border-ivory/14 p-3 flex items-center gap-2.5 hover:border-gold/55 transition-colors"
              >
                <img
                  src={barber.image}
                  alt={barber.name}
                  className="h-11 w-11 rounded-full object-cover object-top border border-gold/50 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    {barber.name}
                  </p>
                  <p className="text-[10px] text-ivory/65 truncate">{barber.role}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Subtle Mobile Footer Strip */}
        <footer className="pt-4 pb-2 border-t border-ivory/10 text-center space-y-2 text-[11px] text-ivory/58">
          <p className="inline-flex items-center justify-center gap-1.5 text-ivory/75">
            <MapPin className="h-3 w-3 text-gold" />
            {shop.contact.addressLine1}, {shop.contact.cityStateZip}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a href={shop.contact.phoneHref} className="text-gold hover:text-ivory tabular-nums">
              {shop.contact.phone}
            </a>
            <Link to="/about" className="hover:text-ivory">
              About
            </Link>
            <Link
              to={ownerSession ? '/owner/dashboard' : '/owner/login'}
              className="hover:text-ivory"
            >
              {ownerSession ? 'Dashboard' : 'Owner'}
            </Link>
          </div>
          <p className="text-[10px] text-ivory/45">
            {shop.name} &middot; Powered by{' '}
            <strong className="text-gold/85">{shop.platformName}</strong>
          </p>
        </footer>
      </div>

      {/* Shop Info Modal Sheet (opened via header location or bell button) */}
      {showInfoSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Shop details and hours"
        >
          <div
            className="absolute inset-0 bg-charcoal/70 backdrop-blur-[2px] animate-fade-in"
            onClick={() => setShowInfoSheet(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-[26px] bg-forest text-ivory border border-gold/35 p-5 shadow-2xl space-y-4 animate-fade-up">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                  Shop Details
                </p>
                <h3 className="font-editorial text-2xl font-medium text-white leading-tight">
                  {shop.name}
                </h3>
                <p className="text-xs text-ivory/72">Professional men&rsquo;s grooming</p>
              </div>
              <button
                type="button"
                onClick={() => setShowInfoSheet(false)}
                aria-label="Close shop details"
                className="h-9 w-9 rounded-full border border-ivory/20 flex items-center justify-center text-ivory"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-ivory/82 bg-white/8 rounded-2xl p-3.5 border border-ivory/10">
              <p className="flex items-start gap-2">
                <MapPin className="h-3.5 w-3.5 text-gold shrink-0 mt-0.5" />
                <span>
                  {shop.contact.addressLine1}, {shop.contact.cityStateZip}
                </span>
              </p>
              <a
                href={shop.contact.phoneHref}
                className="flex items-center gap-2 tabular-nums text-gold font-medium"
              >
                <Phone className="h-3.5 w-3.5 shrink-0" />
                {shop.contact.phone}
              </a>
            </div>

            <div className="space-y-1.5 text-xs">
              <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-gold mb-1">
                <Clock className="h-3.5 w-3.5" />
                Opening Hours
              </p>
              {shop.openingHours.map((row) => (
                <div
                  key={row.day}
                  className="flex items-center justify-between border-b border-ivory/10 pb-1 text-[11px]"
                >
                  <span className="text-ivory/82">{row.day}</span>
                  <span className="tabular-nums text-ivory/68">
                    {row.closed ? 'Closed' : row.hours}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Link
                to="/about"
                onClick={() => setShowInfoSheet(false)}
                className="min-h-[42px] rounded-full border border-ivory/25 flex items-center justify-center gap-1.5 text-xs font-semibold text-ivory"
              >
                <Info className="h-3.5 w-3.5 text-gold" />
                About Us
              </Link>
              <Link
                to={ownerSession ? '/owner/dashboard' : '/owner/login'}
                onClick={() => setShowInfoSheet(false)}
                className="min-h-[42px] rounded-full bg-gold flex items-center justify-center gap-1.5 text-xs font-bold text-forest"
              >
                <LockKeyhole className="h-3.5 w-3.5" />
                Owner Portal
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
