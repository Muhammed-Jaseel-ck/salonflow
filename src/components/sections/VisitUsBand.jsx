import React from 'react';
import { MapPin, Phone, Clock, ArrowRight } from 'lucide-react';
import Button from '../common/Button';
import { useShop } from '../../context/ShopContext';

export default function VisitUsBand() {
  const { shop } = useShop();

  return (
    <section className="py-14 sm:py-24 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
        <div className="rounded-[32px] bg-ivory border border-forest/12 overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-[0_18px_50px_rgba(7,59,50,0.06)]">
          {/* Interior Wide Photo */}
          <div className="lg:col-span-6 relative min-h-[280px] sm:min-h-[360px] lg:min-h-full bg-forest">
            <img
              src={shop.images.loungeWide}
              alt={shop.images.loungeWideAlt}
              className="absolute inset-0 h-full w-full object-cover"
              loading="lazy"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-forest/60 via-transparent to-transparent"
              aria-hidden="true"
            />
            <span className="absolute bottom-5 left-5 inline-flex items-center gap-2 rounded-full bg-forest/85 backdrop-blur-md border border-gold/40 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-ivory">
              <MapPin className="h-3.5 w-3.5 text-gold" />
              {shop.contact.addressLine2}
            </span>
          </div>

          {/* Location & Hours Details */}
          <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-between gap-8">
            <div>
              <div className="inline-flex items-center gap-3 mb-3">
                <span className="h-px w-8 bg-gold" aria-hidden="true" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-forest/75">
                  Visit The Shop
                </span>
              </div>
              <h2 className="font-editorial text-3xl sm:text-4xl lg:text-[2.75rem] font-medium text-forest leading-[1.08]">
                Your next chair is waiting on Mercer Avenue.
              </h2>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm text-charcoal/78">
                <div className="space-y-2">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">
                    <MapPin className="h-3.5 w-3.5 text-gold" />
                    Address
                  </p>
                  <p className="leading-relaxed">
                    {shop.contact.addressLine1}
                    <br />
                    {shop.contact.cityStateZip}
                  </p>
                  <p className="text-xs text-charcoal/58">{shop.contact.directionsNote}</p>
                </div>

                <div className="space-y-1.5">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-forest mb-1">
                    <Clock className="h-3.5 w-3.5 text-gold" />
                    Hours
                  </p>
                  <p className="tabular-nums">Mon – Tue: 9:00 AM – 7:30 PM</p>
                  <p className="tabular-nums">Wed – Thu: 9:00 AM – 8:00 PM</p>
                  <p className="tabular-nums">Fri: 9:00 AM – 8:30 PM</p>
                  <p className="tabular-nums">Sat: 8:30 AM – 7:00 PM</p>
                  <p className="tabular-nums">Sun: 10:00 AM – 5:00 PM</p>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-forest/12 flex flex-wrap items-center gap-3.5">
              <Button to="/book" variant="primary" size="lg">
                <span>Book Your Chair</span>
                <ArrowRight className="h-4 w-4 text-gold" />
              </Button>
              <a
                href={shop.contact.phoneHref}
                className="inline-flex items-center gap-2 rounded-full border border-forest/25 px-6 py-3.5 text-sm font-medium text-forest hover:bg-forest hover:text-ivory transition-colors tabular-nums"
              >
                <Phone className="h-4 w-4" />
                {shop.contact.phone}
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
