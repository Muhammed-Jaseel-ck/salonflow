import React from 'react';

export default function SectionHeading({
  eyebrow,
  title,
  subtitle,
  align = 'left',
  tone = 'dark',
  as = 'h2',
  className = '',
}) {
  const isLight = tone === 'light';
  const isCenter = align === 'center';
  const HeadingTag = as;

  return (
    <div className={`${isCenter ? 'mx-auto text-center max-w-2xl' : 'max-w-2xl'} ${className}`}>
      {eyebrow && (
        <div
          className={`mb-4 inline-flex items-center gap-3 ${isCenter ? 'justify-center' : ''}`}
        >
          <span
            className={`h-px w-8 ${isLight ? 'bg-gold' : 'bg-gold'}`}
            aria-hidden="true"
          />
          <span
            className={`text-[11px] font-semibold uppercase tracking-[0.22em] ${
              isLight ? 'text-gold' : 'text-forest/80'
            }`}
          >
            {eyebrow}
          </span>
          {isCenter && (
            <span className="h-px w-8 bg-gold" aria-hidden="true" />
          )}
        </div>
      )}

      <HeadingTag
        className={`font-editorial text-[2.35rem] leading-[1.06] sm:text-5xl lg:text-[3.35rem] font-medium tracking-[-0.015em] ${
          isLight ? 'text-ivory' : 'text-forest'
        }`}
      >
        {title}
      </HeadingTag>

      {subtitle && (
        <p
          className={`mt-4 text-[15px] sm:text-base leading-relaxed font-normal ${
            isLight ? 'text-ivory/75' : 'text-charcoal/75'
          } ${isCenter ? 'mx-auto max-w-xl' : 'max-w-xl'}`}
        >
          {subtitle}
        </p>
      )}
    </div>
  );
}
