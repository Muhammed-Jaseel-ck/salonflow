import heroLoungeImg from '../assets/venue-the-brass-chair.jpg';
import hotTowelImg from '../assets/category-barbershop.jpg';
import apothecaryRoomImg from '../assets/venue-savile-grooming.jpg';
import craftToolsImg from '../assets/craft-still-life.jpg';
import marcusPortraitImg from '../assets/artisan-marcus.jpg';
import danielPortraitImg from '../assets/artisan-julian.jpg';
import devonPortraitImg from '../assets/artisan-devon.jpg';
import fadeActionImg from '../assets/barber-fade-action.jpg';

import {
  SHOP_TIMEZONE,
  computeAppointmentWindow,
  getISTDateISO,
} from '../services/availabilityService';

function isoOffset(daysFromToday) {
  const todayISO = getISTDateISO(new Date());
  const [y, m, d] = todayISO.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + daysFromToday, 6, 0, 0));
  return getISTDateISO(shifted);
}

function withWindow(apt) {
  const window = computeAppointmentWindow({
    dateISO: apt.date,
    startTimeLabel: apt.time,
    durationMinutes: apt.totalDuration,
  });
  return {
    ...apt,
    timezone: SHOP_TIMEZONE,
    endTime: window.endTimeLabel,
    startTimestamp: window.startTimestamp,
    endTimestamp: window.endTimestamp,
    startISO: window.startISO,
    endISO: window.endISO,
  };
}

/**
 * Single source of truth for Urban Cuts Barbershop.
 * To launch another shop on the SalonFlow platform, duplicate and swap this
 * config module without altering reusable layout, section, or page components.
 */
export const shopConfig = {
  id: 'urban-cuts-barbershop',
  slug: 'urban-cuts',
  platformName: 'SalonFlow',
  name: 'Urban Cuts Barbershop',
  shortName: 'Urban Cuts',
  businessType: "Men's Barbershop",
  established: '2018',
  currencySymbol: '₹',
  bookingPrefix: 'UC',

  logo: {
    primaryText: 'Urban Cuts',
    accentText: 'Barbershop',
    monogram: 'UC',
  },

  theme: {
    forest: '#073B32',
    ivory: '#EDEFE5',
    gold: '#D6B66E',
    white: '#FFFFFF',
    charcoal: '#252A27',
  },

  hero: {
    eyebrow: "Men's Grooming · Est. 2018",
    headlineStart: 'Sharp craft.',
    headlineItalic: 'Unhurried',
    headlineEnd: 'ritual.',
    subtitle:
      'Precision classic haircuts, seamless skin fades, hot-towel beard work, and restorative head massages in a calm neighborhood barbershop built for modern gentlemen.',
    primaryCta: 'Book Appointment',
    secondaryCta: 'View Services & Pricing',
    badgeLabel: 'Accepting Today’s Chairs',
    trustPoints: [
      { label: '4.9 / 5 Guest Rating', value: '640+ Reviews' },
      { label: 'Walk-ins Welcome', value: 'Online Priority' },
      { label: 'Open Daily', value: '7 Days a Week' },
    ],
    image: hotTowelImg,
    imageAlt:
      'Master barber draping a steamed ivory hot towel over a client seated in a deep forest green leather chair at Urban Cuts Barbershop',
    featuredCardTitle: 'Haircut + Beard Ritual',
    featuredCardMeta: '50 min · ₹250 · Hot towel finish',
  },

  ribbonItems: [
    'Classic Haircut',
    'Skin Fade',
    'Beard Trim',
    'Haircut + Beard',
    'Hair Styling',
    'Head Massage',
    'Hair Wash',
    'Hot Towel Finish',
  ],

  images: {
    loungeWide: heroLoungeImg,
    loungeWideAlt:
      'Urban Cuts Barbershop interior with three vintage deep forest green leather chairs, herringbone oak floors, and arched brass mirrors',
    apothecaryLounge: apothecaryRoomImg,
    apothecaryLoungeAlt:
      'Private grooming chair beside deep forest green wainscoting and oak shelving stacked with crisp ivory towels',
    hotTowel: hotTowelImg,
    hotTowelAlt:
      'Steamed hot-towel grooming ritual performed by a master barber at Urban Cuts Barbershop',
    toolsStillLife: craftToolsImg,
    toolsStillLifeAlt:
      'Brushed brass barber shears, tortoiseshell comb, ceramic shaving bowl, badger brush, and folded ivory waffle towel on travertine',
    fadeAction: fadeActionImg,
    fadeActionAlt:
      'Master barber performing a crisp precision skin fade haircut with matte-black clippers at Urban Cuts Barbershop',
  },

  about: {
    eyebrow: 'Our Story',
    title: 'A modern barbershop rooted in timeless standards.',
    lead: 'Urban Cuts Barbershop was founded in 2018 with a straightforward promise: combine the precision of classic scissor tailoring with the relaxed warmth of a true neighborhood lounge.',
    paragraphs: [
      'No rushed ten-minute clippers, no harsh fluorescent glare, and no guessing what your cut will cost. Every appointment opens with a thoughtful consultation, takes place in restored deep-green leather chairs, and finishes with a crisp razor neck tidy and steamed eucalyptus towel.',
      'Whether you stop by every two weeks for a razor-tight skin fade or unwind on Friday evening with our Haircut + Beard ritual and slow head massage, you leave looking sharp and feeling genuinely reset.',
    ],
    stats: [
      { value: '7+', label: 'Years Crafting Cuts' },
      { value: '18K+', label: 'Haircuts Completed' },
      { value: '4.9', label: 'Average Rating' },
      { value: '3', label: 'Master Barbers' },
    ],
    standards: [
      {
        title: 'Sanitized Steel & Fresh Linen',
        description:
          'Every shear, clipper guard, and straight-razor holder is hospital-grade sanitized between guests. One crisp cotton cape and steamed towel per chair.',
      },
      {
        title: 'Tailored Consultations',
        description:
          'We read head shape, crown growth, and daily routine before lifting a blade — so your cut holds its silhouette cleanly weeks after leaving.',
      },
      {
        title: 'Honest, Upfront Pricing',
        description:
          'Seven clear services with transparent durations and rates. Zero surprise add-ons at the front desk.',
      },
      {
        title: 'Complimentary Hospitality',
        description:
          'Arrive ten minutes early for freshly pulled espresso, chilled sparkling water, or warm cedar-infused towels while you wait.',
      },
    ],
  },

  serviceCategories: [
    { id: 'all', label: 'All Services' },
    { id: 'cuts', label: 'Cuts & Fades' },
    { id: 'beard', label: 'Beard & Combo' },
    { id: 'care', label: 'Styling & Care' },
  ],

  services: [
    {
      id: 'classic-haircut',
      name: 'Classic Haircut',
      category: 'cuts',
      durationMinutes: 30,
      duration: '30 min',
      durationLabel: '30 minutes',
      price: 150,
      popular: false,
      image: heroLoungeImg,
      imagePosition: 'object-center',
      imageAlt: 'Classic men’s barbershop chairs and mirrors prepared for a Classic Haircut',
      shortDescription:
        'Timeless scissor-over-comb or clipper cut tailored to your natural growth, finished with a clean taper and crisp neck tidy.',
      includes: ['Style consultation', 'Precision cut & taper', 'Neck clean-up', 'Cooling tonic finish'],
    },
    {
      id: 'skin-fade',
      name: 'Skin Fade',
      category: 'cuts',
      durationMinutes: 40,
      duration: '40 min',
      durationLabel: '40 minutes',
      price: 200,
      popular: true,
      image: fadeActionImg,
      imagePosition: 'object-center',
      imageAlt: 'Master barber executing a precision men’s Skin Fade haircut with clippers and comb',
      shortDescription:
        'Seamless zero-to-crown graduation blended with pinpoint detail, sharp hairline sculpting, and textured matte styling.',
      includes: ['High, mid, or low fade', 'Razor edge lineup', 'Matte texture finish', 'Mirror 360° check'],
    },
    {
      id: 'beard-trim',
      name: 'Beard Trim',
      category: 'beard',
      durationMinutes: 20,
      duration: '20 min',
      durationLabel: '20 minutes',
      price: 100,
      popular: false,
      image: craftToolsImg,
      imagePosition: 'object-center',
      imageAlt: 'Brushed brass barber shears, tortoiseshell comb, ceramic shaving bowl, and badger brush for a Beard Trim',
      shortDescription:
        'Balanced beard shaping, crisp cheek and jawline definition, warm towel softening, and cedarwood conditioning oil.',
      includes: ['Length & symmetry sculpt', 'Crisp cheek line', 'Warm towel compress', 'Beard conditioning oil'],
    },
    {
      id: 'haircut-and-beard',
      name: 'Haircut + Beard',
      category: 'beard',
      durationMinutes: 50,
      duration: '50 min',
      durationLabel: '50 minutes',
      price: 250,
      popular: true,
      image: hotTowelImg,
      imagePosition: 'object-top',
      imageAlt: 'Master barber finishing a complete Haircut + Beard grooming session with a steamed ivory hot towel',
      shortDescription:
        'Our signature full grooming session pairing a Classic Haircut or Skin Fade with a sculpted Beard Trim and steamed towel finish.',
      includes: ['Classic cut or skin fade', 'Full beard sculpture', 'Eucalyptus hot towel', 'Refreshing finish'],
    },
    {
      id: 'hair-styling',
      name: 'Hair Styling',
      category: 'care',
      durationMinutes: 20,
      duration: '20 min',
      durationLabel: '20 minutes',
      price: 120,
      popular: false,
      image: danielPortraitImg,
      imagePosition: 'object-top',
      imageAlt: 'Refined textured men’s hairstyle finished by a senior stylist at Urban Cuts Barbershop',
      shortDescription:
        'Event-ready blow-dry direction, volume sculpting, and tailored hold using lightweight pomade, cream, or matte clay.',
      includes: ['Quick prep & mist', 'Directional blow-dry', 'Premium styling product', 'Humidity-safe hold'],
    },
    {
      id: 'head-massage',
      name: 'Head Massage',
      category: 'care',
      durationMinutes: 20,
      duration: '20 min',
      durationLabel: '20 minutes',
      price: 150,
      popular: false,
      image: apothecaryRoomImg,
      imagePosition: 'object-center',
      imageAlt: 'Calm luxury grooming lounge with rolled ivory towels and apothecary oils for a Head Massage',
      shortDescription:
        'Slow, tension-releasing acupressure massage across scalp, temples, and neck with chilled eucalyptus tonic.',
      includes: ['Eucalyptus scalp tonic', '20-min pressure ritual', 'Neck & temple release', 'Warm towel wrap'],
    },
    {
      id: 'hair-wash',
      name: 'Hair Wash',
      category: 'care',
      durationMinutes: 15,
      duration: '15 min',
      durationLabel: '15 minutes',
      price: 80,
      popular: false,
      image: marcusPortraitImg,
      imagePosition: 'object-top',
      imageAlt: 'Master barber welcoming a guest for a refreshing botanical Hair Wash service',
      shortDescription:
        'Clarifying botanical shampoo, soothing scalp scrub, warm towel infusion, and revitalizing cool rinse before or after your cut.',
      includes: ['Botanical cleanse', 'Invigorating lather scrub', 'Warm face cloth', 'Towel-dry & brush finish'],
    },
  ],

  barbers: [
    {
      id: 'marcus-hale',
      name: 'Marcus Hale',
      initials: 'MH',
      role: 'Founder & Master Barber',
      experience: '12 years experience',
      specialty: 'Classic Cuts & Hot-Towel Shaves',
      image: marcusPortraitImg,
      bio: 'Trained in traditional scissor-over-comb craft before opening Urban Cuts. Known for composed, long-lasting tapers and razor detail.',
    },
    {
      id: 'daniel-reid',
      name: 'Daniel Reid',
      initials: 'DR',
      role: 'Senior Barber & Stylist',
      experience: '8 years experience',
      specialty: 'Skin Fades & Hair Styling',
      image: danielPortraitImg,
      bio: 'Specializes in seamless drop fades, modern textured crops, and natural volume styling tailored for effortless weekday upkeep.',
    },
    {
      id: 'devon-brooks',
      name: 'Devon Brooks',
      initials: 'DB',
      role: 'Barber & Beard Specialist',
      experience: '7 years experience',
      specialty: 'Beard Architecture & Head Massage',
      image: devonPortraitImg,
      bio: 'Combines geometric beard sculpting with calm hospitality, turning every beard trim and scalp ritual into a true midweek reset.',
    },
  ],

  openingHours: [
    { day: 'Monday', hours: '9:00 AM – 7:30 PM', closed: false },
    { day: 'Tuesday', hours: '9:00 AM – 7:30 PM', closed: false },
    { day: 'Wednesday', hours: '9:00 AM – 8:00 PM', closed: false },
    { day: 'Thursday', hours: '9:00 AM – 8:00 PM', closed: false },
    { day: 'Friday', hours: '9:00 AM – 8:30 PM', closed: false },
    { day: 'Saturday', hours: '8:30 AM – 7:00 PM', closed: false },
    { day: 'Sunday', hours: '10:00 AM – 5:00 PM', closed: false },
  ],

  contact: {
    addressLine1: '214 Mercer Avenue, Suite B',
    addressLine2: 'Downtown Arts District',
    cityStateZip: 'New York, NY 10012',
    phone: '(212) 555-0194',
    phoneHref: 'tel:+12125550194',
    email: 'hello@urbancutsbarbershop.demo',
    instagram: '@urbancutsbarbershop',
    directionsNote: 'Two blocks east of Mercer Station · Street & garage parking nearby.',
  },

  booking: {
    timezone: SHOP_TIMEZONE,
    daysAhead: 10,
    autoRefreshMs: 15000,
    timeSlots: [
      '09:00 AM',
      '09:30 AM',
      '10:00 AM',
      '10:30 AM',
      '11:00 AM',
      '11:30 AM',
      '12:00 PM',
      '12:30 PM',
      '01:00 PM',
      '01:30 PM',
      '02:00 PM',
      '02:30 PM',
      '03:00 PM',
      '03:30 PM',
      '04:00 PM',
      '04:30 PM',
      '05:00 PM',
      '05:30 PM',
      '06:00 PM',
      '06:30 PM',
      '07:00 PM',
    ],
  },

  reviews: [
    {
      id: 'rev-1',
      author: 'Arjun Patel',
      service: 'Haircut + Beard',
      rating: 5,
      quote:
        'Hands down the sharpest fade and cleanest beard line I have had in years. The warm towel finish and calm music make it feel like a proper break in the week.',
    },
    {
      id: 'rev-2',
      author: 'Michael Grant',
      service: 'Classic Haircut',
      rating: 5,
      quote:
        'Marcus actually takes the time to check how my hair sits naturally before picking up the scissors. Three weeks later it still grows out remarkably clean.',
    },
    {
      id: 'rev-3',
      author: 'Ryan Torres',
      service: 'Skin Fade & Head Massage',
      rating: 5,
      quote:
        'Booking takes thirty seconds online, no waiting around past your slot, and adding the eucalyptus head massage after a long workday is unbeatable.',
    },
  ],

  ownerDemo: {
    ownerName: 'Marcus Hale',
    role: 'Shop Owner',
    email: 'owner@urbancuts.demo',
    password: 'urban2026',
  },

  initialAppointments: [
    withWindow({
      id: 'seed-1',
      reference: 'UC-482910',
      token: 'sfk_7a9c1e3b5d0284f6a1c3e5d7',
      customerName: 'Ethan Gallagher',
      customerPhone: '(212) 555-0142',
      customerEmail: 'ethan.g@example.com',
      serviceIds: ['haircut-and-beard'],
      barberId: 'marcus-hale',
      date: isoOffset(0),
      time: '09:30 AM',
      totalPrice: 250,
      totalDuration: 50,
      status: 'completed',
      checkedInAt: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
      notes: 'Regular low taper, keep length on top.',
      source: 'Online',
      createdAt: isoOffset(-1),
    }),
    withWindow({
      id: 'seed-2',
      reference: 'UC-482934',
      token: 'sfk_4e8b2d6f0a193c5e7b9d1f3a',
      customerName: 'Rohan Mehta',
      customerPhone: '(212) 555-0188',
      customerEmail: 'rohan.m@example.com',
      serviceIds: ['skin-fade', 'hair-wash'],
      barberId: 'daniel-reid',
      date: isoOffset(0),
      time: '11:00 AM',
      totalPrice: 280,
      totalDuration: 55,
      status: 'checked_in',
      checkedInAt: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
      notes: 'Mid skin fade, matte clay finish.',
      source: 'QR Booking',
      createdAt: isoOffset(-1),
    }),
    withWindow({
      id: 'seed-3',
      reference: 'UC-482961',
      token: 'sfk_9c3f1a7d2e4b6081d3f5a7c9',
      customerName: 'Oliver Bennett',
      customerPhone: '(212) 555-0163',
      customerEmail: 'oliver.b@example.com',
      serviceIds: ['beard-trim', 'head-massage'],
      barberId: 'devon-brooks',
      date: isoOffset(0),
      time: '02:00 PM',
      totalPrice: 250,
      totalDuration: 40,
      status: 'pending',
      checkedInAt: null,
      notes: 'First visit — looking to tidy cheek line naturally.',
      source: 'Online',
      createdAt: isoOffset(0),
    }),
    withWindow({
      id: 'seed-4',
      reference: 'UC-482978',
      token: 'sfk_2b5d8f1a4c7e9032b4d6f8a1',
      customerName: 'David Carter',
      customerPhone: '(212) 555-0129',
      customerEmail: 'david.c@example.com',
      serviceIds: ['classic-haircut'],
      barberId: 'marcus-hale',
      date: isoOffset(0),
      time: '04:30 PM',
      totalPrice: 150,
      totalDuration: 30,
      status: 'confirmed',
      checkedInAt: null,
      notes: 'All scissor cut on sides.',
      source: 'Walk-in',
      createdAt: isoOffset(0),
    }),
    withWindow({
      id: 'seed-5',
      reference: 'UC-483004',
      token: 'sfk_6d1f4a8c3e9b2057d6f1a4c8',
      customerName: 'Lucas Fernandez',
      customerPhone: '(212) 555-0177',
      customerEmail: 'lucas.f@example.com',
      serviceIds: ['hair-styling', 'hair-wash'],
      barberId: 'daniel-reid',
      date: isoOffset(1),
      time: '03:00 PM',
      totalPrice: 200,
      totalDuration: 35,
      status: 'confirmed',
      checkedInAt: null,
      notes: 'Evening dinner event styling.',
      source: 'QR Booking',
      createdAt: isoOffset(0),
    }),
    withWindow({
      id: 'seed-6',
      reference: 'UC-483019',
      token: 'sfk_8f2a5c9e1b4d7063f8a2c5e9',
      customerName: 'Noah Sterling',
      customerPhone: '(212) 555-0115',
      customerEmail: 'noah.s@example.com',
      serviceIds: ['skin-fade'],
      barberId: 'devon-brooks',
      date: isoOffset(1),
      time: '05:00 PM',
      totalPrice: 200,
      totalDuration: 40,
      status: 'cancelled',
      checkedInAt: null,
      notes: 'Asked to rebook next week.',
      source: 'Online',
      createdAt: isoOffset(-2),
    }),
  ],
};
