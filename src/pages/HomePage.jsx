import React from 'react';
import HeroBanner from '../components/sections/HeroBanner';
import CraftRibbon from '../components/sections/CraftRibbon';
import AboutStoryBand from '../components/sections/AboutStoryBand';
import ServicesShowcase from '../components/sections/ServicesShowcase';
import TeamShowcase from '../components/sections/TeamShowcase';
import ReviewsBand from '../components/sections/ReviewsBand';
import VisitUsBand from '../components/sections/VisitUsBand';
import MobileHomeApp from '../components/mobile/MobileHomeApp';

export default function HomePage() {
  return (
    <>
      {/* Native app-style dark-forest mobile home UI (< 1024px) */}
      <MobileHomeApp />

      {/* Existing preserved editorial desktop homepage (>= 1024px) */}
      <div className="hidden lg:block">
        <HeroBanner />
        <CraftRibbon />
        <AboutStoryBand showLearnMore />
        <ServicesShowcase />
        <TeamShowcase surface="white" />
        <ReviewsBand />
        <VisitUsBand />
      </div>
    </>
  );
}
