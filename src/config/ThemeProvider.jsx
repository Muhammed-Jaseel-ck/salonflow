import React, { useEffect } from 'react';

/**
 * Applies a shop's theme tokens as CSS custom properties on :root.
 * Swap shopConfig.theme to re-skin the entire SalonFlow shop template
 * for another registered barbershop or salon without touching components.
 */
export default function ThemeProvider({ theme, children }) {
  useEffect(() => {
    if (!theme) return;
    const root = document.documentElement;
    if (theme.forest) root.style.setProperty('--color-forest', theme.forest);
    if (theme.ivory) root.style.setProperty('--color-ivory', theme.ivory);
    if (theme.gold) root.style.setProperty('--color-gold', theme.gold);
    if (theme.white) root.style.setProperty('--color-white', theme.white);
    if (theme.charcoal) root.style.setProperty('--color-charcoal', theme.charcoal);
  }, [theme]);

  return children;
}
