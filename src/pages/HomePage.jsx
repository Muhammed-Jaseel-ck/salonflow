import React from 'react';
import HeroBanner from '../components/sections/HeroBanner';
import CraftRibbon from '../components/sections/CraftRibbon';
import AboutStoryBand from '../components/sections/AboutStoryBand';
import ServicesShowcase from '../components/sections/ServicesShowcase';
import TeamShowcase from '../components/sections/TeamShowcase';
import ReviewsBand from '../components/sections/ReviewsBand';
import VisitUsBand from '../components/sections/VisitUsBand';

export default function HomePage() {
  return (
    <>
      <HeroBanner />
      <CraftRibbon />
      <AboutStoryBand showLearnMore />
      <ServicesShowcase />
      <TeamShowcase surface="white" />
      <ReviewsBand />
      <VisitUsBand />
    </>
  );
}
