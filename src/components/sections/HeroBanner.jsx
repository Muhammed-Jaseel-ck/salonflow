import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarCheck2, Clock3, Star } from 'lucide-react';
import Button from '../common/Button';
import { useShop } from '../../context/ShopContext';

export default function HeroBanner() {
  const { shop, setSelectedServiceIds } = useShop();

  const handleFeaturedClick = () => {
    setSelectedServiceIds(['haircut-and-beard']);
  };

  return (
    <section className="relative bg-ivory pt-24 pb-12 sm:pt-32 sm:pb-16 lg:pt-36 lg:pb-24 overflow-x-clip">
      {/* Architectural Deep Forest Right Backdrop on Desktop */}
      <div
        className="pointer-events-none hidden lg:block absolute top-0 right-0 w-[41%] h-[92%] bg-forest rounded-bl-[64px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none hidden lg:block absolute top-24 right-[40.2%] w-px h-[64%] bg-gold/55"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-12 lg:gap-10 items-center">
          {/* Left Copy Column */}
          <div className="lg:col-span-7 animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-forest/15 bg-white/85 backdrop-blur-sm px-3.5 py-1.5 mb-4 sm:mb-6 max-w-full">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold" aria-hidden="true" />
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] sm:tracking-[0.2em] text-forest truncate">
                {shop.name} &middot; {shop.hero.eyebrow}
              </span>
            </div>

            <h1 className="font-editorial text-[2.45rem] leading-[1.0] min-[375px]:text-[2.85rem] sm:text-[4.3rem] lg:text-[5rem] xl:text-[5.5rem] font-medium tracking-[-0.02em] text-forest max-w-2xl">
              {shop.hero.headlineStart}{' '}
              <span className="italic font-normal text-charcoal">
                {shop.hero.headlineItalic}
              </span>{' '}
              {shop.hero.headlineEnd}
            </h1>

            <p className="mt-4 sm:mt-6 text-[15px] sm:text-[17px] leading-[1.62] sm:leading-[1.68] text-charcoal/76 max-w-xl">
              {shop.hero.subtitle}
            </p>

            {/* Primary CTAs */}
            <div className="mt-6 sm:mt-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-3.5 animate-fade-up-delay-1">
              <Button to="/book" variant="primary" size="lg" className="px-6 sm:px-8 min-h-[48px]">
                <CalendarCheck2 className="h-4 w-4 text-gold" />
                <span>{shop.hero.primaryCta}</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button to="/services" variant="outline" size="lg" className="px-6 sm:px-8 min-h-[48px]">
                {shop.hero.secondaryCta}
              </Button>
            </div>

            {/* Trust Micro Row */}
            <div className="mt-7 pt-5 sm:mt-10 sm:pt-7 border-t border-forest/12 grid grid-cols-3 gap-2.5 sm:gap-8 max-w-xl animate-fade-up-delay-2">
              {shop.hero.trustPoints.map((pt, idx) => (
                <div key={pt.label} className="space-y-0.5 sm:space-y-1">
                  <div className="inline-flex items-center gap-1 sm:gap-1.5 text-forest">
                    {idx === 0 && <Star className="h-3 w-3 sm:h-3.5 sm:w-3.5 fill-gold text-gold shrink-0" />}
                    {idx === 2 && <Clock3 className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-gold shrink-0" />}
                    <span className="text-[11px] sm:text-sm font-semibold tabular-nums leading-tight">
                      {pt.value}
                    </span>
                  </div>
                  <p className="text-[10px] sm:text-xs text-charcoal/65 leading-snug">
                    {pt.label}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Right Arched Barbershop Portrait */}
          <div className="lg:col-span-5 relative animate-fade-up-delay-1">
            <div className="relative mx-auto max-w-md lg:max-w-none">
              <div
                className="pointer-events-none hidden sm:block absolute -top-3.5 -right-3.5 bottom-5 left-5 rounded-t-[180px] rounded-b-[24px] border border-gold/55"
                aria-hidden="true"
              />

              <div className="relative aspect-[4/4] sm:aspect-[3/4] rounded-t-[130px] sm:rounded-t-[180px] rounded-b-[20px] sm:rounded-b-[24px] overflow-hidden bg-forest shadow-[0_24px_60px_rgba(7,59,50,0.25)] border border-ivory/15">
                <img
                  src={shop.hero.image}
                  alt={shop.hero.imageAlt}
                  className="h-full w-full object-cover object-top"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-forest/60 via-transparent to-transparent"
                  aria-hidden="true"
                />
              </div>

              {/* Unclipped Status Pill Overlapping Arch Rim */}
              <span className="hidden sm:inline-flex items-center gap-2 absolute top-6 -right-3 z-20 rounded-full bg-forest border border-gold/55 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-gold shadow-lg">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold animate-pulse" />
                {shop.hero.badgeLabel}
              </span>

              {/* Floating Signature Package Card */}
              <Link
                to="/book"
                onClick={handleFeaturedClick}
                className="group absolute -bottom-4 left-2.5 right-2.5 sm:-bottom-5 sm:-left-10 sm:right-auto sm:w-[295px] rounded-2xl bg-white/96 backdrop-blur-md border border-forest/12 p-3.5 sm:p-4 shadow-[0_20px_50px_rgba(7,59,50,0.18)] hover:border-gold transition-all duration-300"
              >
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-forest/65 mb-1">
                  Most Booked Ritual
                </p>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-editorial text-xl font-medium text-forest leading-tight">
                      {shop.hero.featuredCardTitle}
                    </p>
                    <p className="text-xs text-charcoal/68 mt-0.5 tabular-nums">
                      {shop.hero.featuredCardMeta}
                    </p>
                  </div>
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest text-gold group-hover:translate-x-0.5 transition-transform">
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
