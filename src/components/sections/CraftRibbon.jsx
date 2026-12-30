import React from 'react';
import { useShop } from '../../context/ShopContext';

export default function CraftRibbon() {
  const { shop } = useShop();
  const items = [...shop.ribbonItems, ...shop.ribbonItems];

  return (
    <div
      className="border-y border-forest/12 bg-white/75 py-4 overflow-hidden select-none"
      aria-label={`${shop.name} specialties`}
    >
      <div className="animate-marquee items-center">
        {items.map((label, idx) => (
          <span
            key={`${label}-${idx}`}
            className="inline-flex items-center shrink-0 px-7 text-[11px] sm:text-xs font-medium uppercase tracking-[0.22em] text-forest/80"
          >
            {label}
            <span className="ml-14 h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" />
          </span>
        ))}
      </div>
    </div>
  );
}
