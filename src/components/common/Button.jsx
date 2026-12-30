import React from 'react';
import { Link } from 'react-router-dom';

const VARIANTS = {
  primary:
    'bg-forest text-ivory border border-forest hover:bg-charcoal hover:border-charcoal focus-visible:ring-forest/40',
  gold:
    'bg-gold text-forest border border-gold hover:bg-ivory hover:border-ivory focus-visible:ring-gold/50',
  outline:
    'bg-transparent text-forest border border-forest/30 hover:border-forest hover:bg-forest hover:text-ivory focus-visible:ring-forest/30',
  outlineLight:
    'bg-transparent text-ivory border border-ivory/35 hover:border-gold hover:text-gold focus-visible:ring-gold/40',
  ghost:
    'bg-transparent text-forest border border-transparent hover:bg-forest/5 focus-visible:ring-forest/30',
  ivory:
    'bg-ivory text-forest border border-ivory hover:bg-white hover:border-white focus-visible:ring-ivory/50',
};

const SIZES = {
  sm: 'px-4 py-2 text-xs tracking-[0.08em]',
  md: 'px-5 py-2.5 text-[13px] tracking-[0.06em]',
  lg: 'px-7 py-3.5 text-sm tracking-[0.06em]',
};

export default function Button({
  variant = 'primary',
  size = 'md',
  to,
  href,
  className = '',
  children,
  type = 'button',
  ...props
}) {
  const classes = [
    'inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition-all duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed',
    VARIANTS[variant] || VARIANTS.primary,
    SIZES[size] || SIZES.md,
    className,
  ].join(' ');

  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    );
  }

  if (href) {
    return (
      <a href={href} className={classes} {...props}>
        {children}
      </a>
    );
  }

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}
