import React from 'react';
import { ShieldCheck, Sparkles, Scissors, Coffee } from 'lucide-react';
import SectionHeading from '../components/common/SectionHeading';
import TeamShowcase from '../components/sections/TeamShowcase';
import VisitUsBand from '../components/sections/VisitUsBand';
import Button from '../components/common/Button';
import { useShop } from '../context/ShopContext';

const STANDARD_ICONS = [ShieldCheck, Scissors, Sparkles, Coffee];

export default function AboutPage() {
  const { shop } = useShop();

  return (
    <>
      {/* Editorial Page Header */}
      <section className="pt-32 pb-16 sm:pt-36 lg:pt-40 bg-forest text-ivory relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-36 -right-36 h-[480px] w-[480px] rounded-full border border-gold/12"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-7 space-y-6 animate-fade-up">
            <SectionHeading
              eyebrow={`About ${shop.shortName}`}
              tone="light"
              title={shop.about.title}
              subtitle={shop.about.lead}
            />
            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Button to="/book" variant="gold" size="lg">
                Book Your Chair
              </Button>
              <Button to="/services" variant="outlineLight" size="lg">
                Explore Services
              </Button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-[24px] overflow-hidden aspect-[4/3] border border-gold/30 shadow-2xl">
              <img
                src={shop.images.loungeWide}
                alt={shop.images.loungeWideAlt}
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Narrative & Stats */}
      <section className="py-20 sm:py-24 bg-ivory">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-forest/75">
                Since {shop.established}
              </p>
              <h2 className="font-editorial text-3xl sm:text-5xl font-medium text-forest leading-[1.08]">
                Built for calm mornings, sharp outlines &amp; genuine craft.
              </h2>
              {shop.about.paragraphs.map((para, idx) => (
                <p key={idx} className="text-[15.5px] leading-[1.75] text-charcoal/78">
                  {para}
                </p>
              ))}
            </div>

            <div className="lg:col-span-6 grid grid-cols-2 gap-4 sm:gap-5">
              <div className="rounded-[22px] overflow-hidden aspect-[3/4] bg-forest shadow-md">
                <img
                  src={shop.images.hotTowel}
                  alt={shop.images.hotTowelAlt}
                  className="h-full w-full object-cover object-top"
                  loading="lazy"
                />
              </div>
              <div className="space-y-4 sm:space-y-5">
                <div className="rounded-[22px] overflow-hidden aspect-[4/3] bg-forest shadow-md">
                  <img
                    src={shop.images.apothecaryLounge}
                    alt={shop.images.apothecaryLoungeAlt}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </div>
                <div className="rounded-[22px] bg-white border border-forest/12 p-5 sm:p-6 grid grid-cols-2 gap-4">
                  {shop.about.stats.map((stat) => (
                    <div key={stat.label}>
                      <p className="font-editorial text-3xl font-semibold text-forest tabular-nums leading-none">
                        {stat.value}
                      </p>
                      <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-charcoal/62 font-semibold">
                        {stat.label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* House Standards */}
      <section className="py-20 sm:py-24 bg-white border-y border-forest/8">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <SectionHeading
            eyebrow="House Standards"
            align="center"
            title="What you can expect at every visit."
            subtitle="Small disciplined habits separate a quick trim from a barbershop you look forward to returning to."
          />

          <div className="mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {shop.about.standards.map((item, idx) => {
              const Icon = STANDARD_ICONS[idx % STANDARD_ICONS.length];
              return (
                <div
                  key={item.title}
                  className="rounded-[22px] bg-ivory/55 border border-forest/10 p-6 space-y-4"
                >
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-forest text-gold">
                    <Icon className="h-5 w-5 stroke-[1.7]" />
                  </span>
                  <h3 className="font-editorial text-2xl font-medium text-forest leading-tight">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-charcoal/72">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <TeamShowcase surface="ivory" />
      <VisitUsBand />
    </>
  );
}
