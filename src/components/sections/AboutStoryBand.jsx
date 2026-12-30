import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import SectionHeading from '../common/SectionHeading';
import { useShop } from '../../context/ShopContext';

export default function AboutStoryBand({ showLearnMore = true }) {
  const { shop } = useShop();

  return (
    <section className="py-14 sm:py-24 lg:py-28 bg-ivory">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-12 lg:gap-16 items-center">
          {/* Editorial Stacked Photography */}
          <div className="lg:col-span-6 relative">
            <div className="rounded-[26px] overflow-hidden aspect-[4/3] bg-forest shadow-[0_24px_60px_rgba(7,59,50,0.14)] border border-forest/10">
              <img
                src={shop.images.fadeAction}
                alt={shop.images.fadeActionAlt}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            </div>

            <div className="hidden sm:block absolute -bottom-8 -right-6 w-[48%] rounded-[20px] overflow-hidden aspect-[4/3] bg-forest border-4 border-ivory shadow-[0_20px_48px_rgba(7,59,50,0.18)]">
              <img
                src={shop.images.apothecaryLounge}
                alt={shop.images.apothecaryLoungeAlt}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            </div>
          </div>

          {/* Story Content */}
          <div className="lg:col-span-6 space-y-6 lg:pl-4 sm:pt-6 lg:pt-0">
            <SectionHeading
              eyebrow={shop.about.eyebrow}
              title={shop.about.title}
              subtitle={shop.about.lead}
            />

            <p className="text-[15px] leading-[1.7] text-charcoal/74">
              {shop.about.paragraphs[0]}
            </p>

            {/* Key Metrics Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 pt-6 border-t border-forest/12">
              {shop.about.stats.map((stat) => (
                <div key={stat.label}>
                  <p className="font-editorial text-3xl sm:text-[2.15rem] font-semibold text-forest tabular-nums leading-none">
                    {stat.value}
                  </p>
                  <p className="mt-1.5 text-[11px] uppercase tracking-[0.14em] text-charcoal/62 font-medium">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>

            {showLearnMore && (
              <div className="pt-2">
                <Link
                  to="/about"
                  className="group inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-forest border-b border-gold pb-1.5 hover:text-charcoal transition-colors"
                >
                  <span>Read Our Full Story</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
