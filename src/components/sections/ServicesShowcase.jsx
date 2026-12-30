import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Clock } from 'lucide-react';
import SectionHeading from '../common/SectionHeading';
import { useShop } from '../../context/ShopContext';

export default function ServicesShowcase() {
  const { shop, formatMoney, setSelectedServiceIds } = useShop();
  const navigate = useNavigate();

  const handleBookService = (serviceId) => {
    setSelectedServiceIds([serviceId]);
    navigate('/book');
  };

  return (
    <section className="py-14 sm:py-24 lg:py-28 bg-forest text-ivory relative overflow-x-clip">
      <div className="gold-rule h-px w-full absolute top-0 inset-x-0 opacity-60" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -top-44 -right-44 h-[520px] w-[520px] rounded-full border border-gold/10"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-12 lg:gap-16 items-start">
          {/* Left Sticky Column */}
          <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-6 sm:space-y-8">
            <SectionHeading
              eyebrow="Services & Pricing"
              tone="light"
              title="Every cut, fade & ritual — clearly priced."
              subtitle="Seven focused grooming services crafted with sanitized steel, botanical washes, and warm eucalyptus towels."
            />

            <div className="relative rounded-[22px] overflow-hidden border border-gold/25 aspect-[4/3] bg-charcoal/30 shadow-2xl">
              <img
                src={shop.images.toolsStillLife}
                alt={shop.images.toolsStillLifeAlt}
                className="h-full w-full object-cover"
                loading="lazy"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-forest/90 via-forest/35 to-transparent"
                aria-hidden="true"
              />
              <p className="absolute bottom-4 left-5 right-5 text-[11px] uppercase tracking-[0.2em] text-ivory font-semibold drop-shadow-sm">
                Japanese Steel &middot; Steamed Linen &middot; Botanical Care
              </p>
            </div>

            <Link
              to="/services"
              className="group inline-flex items-center gap-2 rounded-full border border-ivory/25 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-ivory hover:bg-gold hover:text-forest hover:border-gold transition-all duration-300"
            >
              <span>Full Menu &amp; Combo Builder</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>

          {/* Right Hairline Service Ledger (All 7 Services) */}
          <div className="lg:col-span-7 border-t border-ivory/16">
            {shop.services.map((service, idx) => (
              <div
                key={service.id}
                className="group py-4 sm:py-7 border-b border-ivory/16 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 hover:bg-white/[0.03] px-2 sm:px-4 -mx-2 sm:-mx-4 rounded-xl transition-colors"
              >
                <div className="space-y-1.5 max-w-lg">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-editorial text-sm text-gold tabular-nums">
                      0{idx + 1}
                    </span>
                    <span className="h-px w-4 bg-gold/45" aria-hidden="true" />
                    <span className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.16em] text-ivory/62">
                      <Clock className="h-3 w-3 text-gold/80" />
                      {service.duration}
                    </span>
                    {service.popular && (
                      <span className="rounded-full bg-gold/20 border border-gold/40 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">
                        Popular
                      </span>
                    )}
                  </div>

                  <h3 className="font-editorial text-[1.8rem] sm:text-[2rem] leading-tight font-medium text-ivory group-hover:text-gold transition-colors">
                    {service.name}
                  </h3>
                  <p className="text-sm leading-relaxed text-ivory/72">
                    {service.shortDescription}
                  </p>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
                  <span className="font-editorial text-3xl font-medium text-gold tabular-nums leading-none">
                    {formatMoney(service.price)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleBookService(service.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-ivory/25 px-5 sm:px-4 py-2.5 sm:py-2 min-h-[40px] sm:min-h-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-ivory hover:bg-gold hover:text-forest hover:border-gold transition-all duration-300"
                  >
                    <span>Book</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
