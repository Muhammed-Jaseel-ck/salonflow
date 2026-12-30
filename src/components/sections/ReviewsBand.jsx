import React from 'react';
import { Star, Quote } from 'lucide-react';
import SectionHeading from '../common/SectionHeading';
import { useShop } from '../../context/ShopContext';

export default function ReviewsBand() {
  const { shop } = useShop();

  return (
    <section className="py-14 sm:py-24 lg:py-28 bg-ivory border-y border-forest/8">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 sm:gap-6 mb-9 sm:mb-12 lg:mb-14">
          <SectionHeading
            eyebrow="Client Words"
            title="Trusted by regulars week after week."
          />
          <div className="inline-flex items-center gap-2.5 rounded-full bg-white border border-forest/10 px-5 py-2.5 self-start md:self-auto">
            <div className="flex items-center gap-0.5" aria-label="5 out of 5 stars">
              {[...Array(5)].map((_, i) => (
                <Star key={i} className="h-3.5 w-3.5 fill-gold text-gold" />
              ))}
            </div>
            <span className="text-xs font-semibold text-forest tabular-nums">
              4.9 / 5 &middot; Verified Guests
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          {shop.reviews.map((rev) => (
            <figure
              key={rev.id}
              className="flex flex-col justify-between rounded-[24px] bg-white border border-forest/10 p-7 sm:p-8 shadow-[0_6px_24px_rgba(7,59,50,0.03)]"
            >
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="flex items-center gap-0.5" aria-hidden="true">
                    {[...Array(rev.rating)].map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-gold text-gold" />
                    ))}
                  </div>
                  <Quote className="h-6 w-6 text-gold/55 stroke-[1.4]" aria-hidden="true" />
                </div>
                <blockquote className="font-editorial text-[1.45rem] leading-[1.35] text-forest">
                  &ldquo;{rev.quote}&rdquo;
                </blockquote>
              </div>
              <figcaption className="mt-6 pt-4 border-t border-forest/10">
                <p className="text-sm font-semibold text-forest">{rev.author}</p>
                <p className="text-xs text-charcoal/62 mt-0.5">{rev.service}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
