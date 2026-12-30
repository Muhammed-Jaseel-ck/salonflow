import React from 'react';
import { ArrowRight, Check, Clock, Sparkles } from 'lucide-react';

/**
 * Reusable service card component for any SalonFlow shop website.
 * Supports both uniform grid cards (`featured = false`) and a full-width
 * horizontal spotlight card (`featured = true`).
 */
export default function ServiceCard({
  service,
  currencySymbol = '₹',
  onBook,
  featured = false,
}) {
  if (featured) {
    return (
      <article className="group grid grid-cols-1 lg:grid-cols-12 rounded-[26px] bg-forest text-ivory overflow-hidden border border-gold/35 shadow-[0_22px_54px_rgba(7,59,50,0.16)]">
        {/* Image Side — height-clamped on desktop so portrait photo never creates vertical void */}
        <div className="lg:col-span-5 relative aspect-[4/3] lg:aspect-auto lg:h-[400px] overflow-hidden bg-charcoal/40">
          <img
            src={service.image}
            alt={service.imageAlt || `${service.name} grooming service`}
            className="h-full w-full object-cover object-[50%_18%] transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            loading="lazy"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-forest/60 via-transparent to-transparent"
            aria-hidden="true"
          />
          {service.popular && (
            <span className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full bg-gold px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-forest shadow-md">
              <Sparkles className="h-3 w-3" />
              Most Popular Combo
            </span>
          )}
        </div>

        {/* Details Side */}
        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-ivory/20 px-3.5 py-1 text-xs font-medium text-ivory tabular-nums">
                <Clock className="h-3.5 w-3.5 text-gold" />
                {service.durationLabel || `${service.durationMinutes} minutes`}
              </span>
              <span className="font-editorial text-4xl sm:text-[2.85rem] font-semibold text-gold tabular-nums leading-none">
                {currencySymbol}{service.price}
              </span>
            </div>

            <div>
              <h2 className="font-editorial text-3xl sm:text-[2.6rem] leading-[1.06] font-medium text-ivory">
                {service.name}
              </h2>
              <p className="mt-2.5 text-sm sm:text-[15px] leading-relaxed text-ivory/80 max-w-xl">
                {service.shortDescription}
              </p>
            </div>

            {Array.isArray(service.includes) && service.includes.length > 0 && (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 pt-1">
                {service.includes.map((inc) => (
                  <li key={inc} className="inline-flex items-center gap-2 text-xs sm:text-[13px] text-ivory/85">
                    <Check className="h-3.5 w-3.5 text-gold shrink-0" />
                    <span>{inc}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="pt-5 border-t border-ivory/15 flex flex-wrap items-center justify-between gap-4">
            <span className="text-[11px] uppercase tracking-[0.18em] text-gold/90 font-semibold">
              Signature Full Grooming Session
            </span>

            <button
              type="button"
              onClick={() => onBook(service)}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-gold px-7 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-forest hover:bg-ivory transition-all duration-300 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              <span>Book Now</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col h-full rounded-[24px] bg-white border border-forest/12 overflow-hidden shadow-[0_6px_24px_rgba(7,59,50,0.04)] hover:shadow-[0_18px_46px_rgba(7,59,50,0.10)] hover:border-forest/24 transition-all duration-500">
      {/* Service Photography */}
      <div className="relative aspect-[4/3] overflow-hidden bg-ivory">
        <img
          src={service.image}
          alt={service.imageAlt || `${service.name} grooming service`}
          className={`h-full w-full object-cover ${service.imagePosition || 'object-center'} transition-transform duration-700 ease-out group-hover:scale-[1.05]`}
          loading="lazy"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-forest/55 via-transparent to-transparent"
          aria-hidden="true"
        />

        {/* Subtle Popular Badge Only — keeping photography clean & uncluttered */}
        {service.popular && (
          <div className="absolute top-3.5 left-3.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-gold px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-forest shadow-sm">
              <Sparkles className="h-3 w-3" />
              Popular
            </span>
          </div>
        )}
      </div>

      {/* Card Content */}
      <div className="flex flex-col flex-1 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-editorial text-[1.9rem] leading-[1.1] font-medium text-forest group-hover:text-charcoal transition-colors">
            {service.name}
          </h2>
          <span className="shrink-0 font-editorial text-[1.85rem] font-semibold text-forest tabular-nums leading-none pt-0.5">
            {currencySymbol}{service.price}
          </span>
        </div>

        <p className="mt-2.5 text-[14px] leading-relaxed text-charcoal/74 flex-1">
          {service.shortDescription}
        </p>

        {/* Bottom Duration + Book Now CTA */}
        <div className="mt-6 pt-4 border-t border-forest/10 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-charcoal/72 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-gold shrink-0" />
            {service.durationLabel || `${service.durationMinutes} minutes`}
          </span>

          <button
            type="button"
            onClick={() => onBook(service)}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-forest px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ivory hover:bg-charcoal transition-all duration-300 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/40"
          >
            <span>Book Now</span>
            <ArrowRight className="h-3.5 w-3.5 text-gold" />
          </button>
        </div>
      </div>
    </article>
  );
}
