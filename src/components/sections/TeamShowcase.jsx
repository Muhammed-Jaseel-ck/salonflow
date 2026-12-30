import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import SectionHeading from '../common/SectionHeading';
import { useShop } from '../../context/ShopContext';

export default function TeamShowcase({ surface = 'white' }) {
  const { shop } = useShop();
  const bgClass = surface === 'ivory' ? 'bg-ivory' : 'bg-white';

  return (
    <section className={`py-14 sm:py-24 lg:py-28 ${bgClass}`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 sm:gap-6 mb-9 sm:mb-12 lg:mb-14">
          <SectionHeading
            eyebrow="The Barbers"
            title="Meet the hands behind the chair."
            subtitle="Three dedicated barbers sharing one standard of calm precision, clean fades, and warm hospitality."
          />
          <Link
            to="/book"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-forest border-b border-gold pb-1 hover:text-charcoal transition-colors self-start md:self-auto shrink-0"
          >
            Choose Your Barber
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          {shop.barbers.map((barber) => (
            <article
              key={barber.id}
              className="group flex flex-col rounded-[24px] bg-ivory/50 border border-forest/10 overflow-hidden shadow-[0_6px_24px_rgba(7,59,50,0.04)] hover:shadow-[0_18px_46px_rgba(7,59,50,0.10)] transition-all duration-500"
            >
              <div className="relative aspect-[3/4] overflow-hidden bg-forest">
                {barber.image ? (
                  <img
                    src={barber.image}
                    alt={`${barber.name} — ${barber.role} at ${shop.name}`}
                    className="h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    loading="lazy"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center bg-forest text-gold font-editorial text-5xl italic">
                    {barber.initials}
                  </div>
                )}
                <div
                  className="absolute inset-0 bg-gradient-to-t from-forest/85 via-transparent to-transparent"
                  aria-hidden="true"
                />
                <div className="absolute bottom-5 left-5 right-5 text-ivory">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                    {barber.experience}
                  </p>
                  <h3 className="font-editorial text-[2rem] leading-tight font-medium mt-0.5">
                    {barber.name}
                  </h3>
                  <p className="text-xs text-ivory/82">{barber.role}</p>
                </div>
              </div>

              <div className="p-5 sm:p-6 flex flex-col flex-1 bg-white">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/75">
                  Specialty: {barber.specialty}
                </p>
                <p className="mt-2.5 text-[13.5px] leading-relaxed text-charcoal/74 flex-1">
                  {barber.bio}
                </p>
                <div className="mt-5 pt-4 border-t border-forest/10 flex justify-end">
                  <Link
                    to={`/book?barber=${barber.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-forest px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ivory hover:bg-charcoal transition-colors"
                  >
                    <span>Book with {barber.name.split(' ')[0]}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-gold" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
