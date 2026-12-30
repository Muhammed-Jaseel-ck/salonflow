import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarCheck2, Phone, Clock, ShieldCheck } from 'lucide-react';
import SectionHeading from '../components/common/SectionHeading';
import ServiceCard from '../components/common/ServiceCard';
import Button from '../components/common/Button';
import { useShop } from '../context/ShopContext';

export default function ServicesPage() {
  const { shop, setSelectedServiceIds } = useShop();
  const [activeCategory, setActiveCategory] = useState('all');
  const navigate = useNavigate();

  const activeCatalog = shop.services.filter((s) => s.active !== false);
  const visibleServices =
    activeCategory === 'all'
      ? activeCatalog
      : activeCatalog.filter((s) => s.category === activeCategory);

  const handleBookService = (service) => {
    setSelectedServiceIds([service.id]);
    navigate(`/book?service=${encodeURIComponent(service.id)}`, {
      state: { serviceId: service.id },
    });
  };

  // On "All Services", give Haircut + Beard a full-width spotlight row between
  // two balanced 3-card rows so all 7 services have zero orphan gaps.
  const useSpotlightLayout =
    activeCategory === 'all' && visibleServices.length === 7;
  const topRow = useSpotlightLayout ? visibleServices.slice(0, 3) : [];
  const spotlightService = useSpotlightLayout ? visibleServices[3] : null;
  const bottomRow = useSpotlightLayout ? visibleServices.slice(4) : [];

  return (
    <>
      {/* Editorial Page Header */}
      <section className="pt-24 pb-10 sm:pt-36 sm:pb-14 lg:pt-40 bg-forest text-ivory relative overflow-x-clip">
        <div
          className="pointer-events-none absolute -top-36 -right-36 h-[440px] w-[440px] rounded-full border border-gold/12"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <SectionHeading
              eyebrow={`${shop.name} · Pricing Menu`}
              tone="light"
              as="h1"
              title="Our Services"
              subtitle="Professional grooming. Exceptional style."
            />

            {/* Category Filters */}
            <div
              className="inline-flex flex-wrap gap-1.5 rounded-2xl sm:rounded-full bg-white/8 border border-ivory/18 p-1.5 self-start lg:self-auto"
              role="tablist"
              aria-label="Filter services by category"
            >
              {shop.serviceCategories.map((cat) => {
                const active = activeCategory === cat.id;
                const count =
                  cat.id === 'all'
                    ? activeCatalog.length
                    : activeCatalog.filter((s) => s.category === cat.id).length;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveCategory(cat.id)}
                    className={`rounded-full px-4 py-2 text-xs font-semibold tracking-[0.04em] transition-all inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-gold text-forest shadow-sm'
                        : 'text-ivory/80 hover:text-ivory'
                    }`}
                  >
                    <span>{cat.label}</span>
                    <span
                      className={`text-[10px] tabular-nums ${
                        active ? 'text-forest/75' : 'text-gold'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Subtle reassurance bar */}
          <div className="mt-8 pt-6 border-t border-ivory/12 flex flex-wrap items-center gap-x-8 gap-y-2.5 text-xs text-ivory/72">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-gold shrink-0" />
              Upfront, transparent pricing
            </span>
            <span className="inline-flex items-center gap-2">
              <Clock className="h-4 w-4 text-gold shrink-0" />
              Unhurried appointment slots
            </span>
            <span className="inline-flex items-center gap-2 tabular-nums">
              <CalendarCheck2 className="h-4 w-4 text-gold shrink-0" />
              {visibleServices.length} {visibleServices.length === 1 ? 'service' : 'services'} shown
            </span>
          </div>
        </div>
      </section>

      {/* Responsive Services Grid */}
      <section className="py-10 sm:py-20 lg:py-24 bg-ivory">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
          {useSpotlightLayout ? (
            <div className="space-y-7 lg:space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-7">
                {topRow.map((service) => (
                  <ServiceCard
                    key={service.id}
                    service={service}
                    currencySymbol={shop.currencySymbol}
                    onBook={handleBookService}
                  />
                ))}
              </div>

              {spotlightService && (
                <ServiceCard
                  service={spotlightService}
                  currencySymbol={shop.currencySymbol}
                  onBook={handleBookService}
                  featured
                />
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-7">
                {bottomRow.map((service) => (
                  <ServiceCard
                    key={service.id}
                    service={service}
                    currencySymbol={shop.currencySymbol}
                    onBook={handleBookService}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 md:grid-cols-2 ${
                visibleServices.length === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3'
              } gap-6 lg:gap-7`}
            >
              {visibleServices.map((service) => (
                <ServiceCard
                  key={service.id}
                  service={service}
                  currencySymbol={shop.currencySymbol}
                  onBook={handleBookService}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Booking CTA Section */}
      <section className="py-16 sm:py-20 bg-white border-t border-forest/10">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="rounded-[30px] bg-forest text-ivory p-8 sm:p-12 lg:p-14 border border-gold/25 shadow-[0_24px_60px_rgba(7,59,50,0.16)] flex flex-col lg:flex-row lg:items-center justify-between gap-8 relative overflow-hidden">
            <div
              className="pointer-events-none absolute -right-24 -bottom-24 h-72 w-72 rounded-full border border-gold/15"
              aria-hidden="true"
            />

            <div className="relative space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-3">
                <span className="h-px w-8 bg-gold" aria-hidden="true" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
                  Reserve Your Chair
                </span>
              </div>
              <h2 className="font-editorial text-3xl sm:text-5xl font-medium leading-[1.06] text-ivory">
                Not sure which service to choose?
              </h2>
              <p className="text-sm sm:text-[15.5px] leading-relaxed text-ivory/78 max-w-xl">
                Every appointment begins with a quick consultation. Combine a haircut, beard trim, head massage, or wash directly on our booking page — zero advance payment required.
              </p>
            </div>

            <div className="relative flex flex-wrap items-center gap-3.5 shrink-0">
              <Button to="/book" variant="gold" size="lg" className="px-8">
                <span>Book Appointment</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
              <a
                href={shop.contact.phoneHref}
                className="inline-flex items-center gap-2 rounded-full border border-ivory/30 px-6 py-3.5 text-sm font-medium text-ivory hover:border-gold hover:text-gold transition-colors tabular-nums"
              >
                <Phone className="h-4 w-4" />
                <span>{shop.contact.phone}</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
