import React from 'react';

export default function ShopLogo({ logo, tone = 'dark', size = 'md' }) {
  const isLight = tone === 'light';
  const primaryColor = isLight ? '#D6B66E' : '#073B32';
  const secondaryColor = isLight ? '#EDEFE5' : '#D6B66E';
  const textClass = isLight ? 'text-ivory' : 'text-forest';
  const subClass = isLight ? 'text-gold' : 'text-charcoal/70';

  const boxSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const titleSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-[1.7rem]' : 'text-[1.35rem]';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${boxSize} shrink-0`}
        aria-hidden="true"
      >
        <rect
          x="1.5"
          y="1.5"
          width="37"
          height="37"
          rx="10"
          stroke={primaryColor}
          strokeWidth="1.4"
        />
        {/* Minimal crossed-shears & barber crest */}
        <path
          d="M12.5 27.5L27.5 12.5"
          stroke={secondaryColor}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M12.5 12.5L27.5 27.5"
          stroke={primaryColor}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle cx="13" cy="27" r="2.2" stroke={primaryColor} strokeWidth="1.3" />
        <circle cx="27" cy="27" r="2.2" stroke={secondaryColor} strokeWidth="1.3" />
        <circle cx="20" cy="11.5" r="1.4" fill={secondaryColor} />
      </svg>

      <span className="flex flex-col leading-none">
        <span className={`font-editorial ${titleSize} font-semibold tracking-[0.02em] ${textClass}`}>
          {logo.primaryText}
        </span>
        <span className={`text-[9px] font-semibold uppercase tracking-[0.26em] mt-0.5 ${subClass}`}>
          {logo.accentText}
        </span>
      </span>
    </span>
  );
}
