import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  Clock,
  Calendar,
  User,
  Scissors,
  ArrowRight,
  AlertCircle,
  ShieldCheck,
  MapPin,
  Phone,
  Loader2,
  RefreshCw,
  LogIn,
  UserPlus,
} from 'lucide-react';
import SectionHeading from '../components/common/SectionHeading';
import Button from '../components/common/Button';
import {
  useShop,
  getUpcomingDates,
  formatReadableDate,
} from '../context/ShopContext';
import { api } from '../services/apiClient';
import {
  fetchLiveAvailability,
  format24hTo12h,
  formatTimeInIST,
} from '../services/availabilityService';

export default function BookingPage() {
  const {
    shop,
    user,
    isAuthenticated,
    login,
    register,
    dailySummary,
    setLastBooking,
    nowMs,
    formatMoney,
    salonLoading,
  } = useShop();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const appliedParamRef = useRef(null);
  const isShopQrEntry = location.pathname.includes('/shop/') || location.pathname.startsWith('/s/');

  const activeServices = useMemo(
    () => (shop.services || []).filter((s) => s.active !== false),
    [shop.services]
  );

  const bookableBarbers = useMemo(
    () => (shop.barbers || []).filter((b) => b.is_active !== false && b.booking_eligible !== false),
    [shop.barbers]
  );

  const upcomingDates = useMemo(
    () => getUpcomingDates(shop.booking?.daysAhead || 10, nowMs),
    [shop.booking?.daysAhead, nowMs]
  );

  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [barberId, setBarberId] = useState('any');
  const [selectedDate, setSelectedDate] = useState(upcomingDates[0]?.iso || '');
  const [selectedSlot, setSelectedSlot] = useState(null);

  const [slots, setSlots] = useState([]);
  const [availNotes, setAvailNotes] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState('');

  // Guest / Account contact details
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');

  // Inline quick auth when booking while signed out
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync user profile into contact inputs whenever user logs in
  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.name || '');
      setCustomerPhone((prev) => prev || user.phone || '');
      setCustomerEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  // Apply ?service= / state service pre-selection cleanly (StrictMode-safe!)
  useEffect(() => {
    if (activeServices.length === 0) return;
    const paramService = searchParams.get('service') || location.state?.serviceId;
    const paramKey = paramService ? `${shop.slug}:${paramService}` : '';

    if (paramService) {
      const found = activeServices.find(
        (s) => String(s.id) === String(paramService) || s.slug === String(paramService)
      );
      if (found) {
        if (appliedParamRef.current !== paramKey) {
          appliedParamRef.current = paramKey;
          setSelectedServiceId(found.id);
        }
        return;
      }
      // Wait for backend catalog to load if numeric ID doesn't match fallback strings yet
      if (salonLoading) return;
    }

    if (!selectedServiceId || !activeServices.some((s) => String(s.id) === String(selectedServiceId))) {
      setSelectedServiceId(activeServices[0].id);
    }
  }, [activeServices, searchParams, location.state, shop.slug, selectedServiceId, salonLoading]);

  // Apply ?barber= & ?date= URL params once
  useEffect(() => {
    const paramBarber = searchParams.get('barber');
    if (paramBarber && bookableBarbers.some((b) => String(b.id) === String(paramBarber))) {
      setBarberId(paramBarber);
    }
    const paramDate = searchParams.get('date');
    if (paramDate && upcomingDates.some((d) => d.iso === paramDate)) {
      setSelectedDate(paramDate);
    }
  }, [searchParams, bookableBarbers, upcomingDates]);

  const chosenService = useMemo(
    () => activeServices.find((s) => String(s.id) === String(selectedServiceId)) || null,
    [activeServices, selectedServiceId]
  );

  const chosenBarber = useMemo(
    () =>
      barberId === 'any'
        ? null
        : bookableBarbers.find((b) => String(b.id) === String(barberId)) || null,
    [barberId, bookableBarbers]
  );

  // Check salon ID is a real numeric backend ID before calling live API
  const hasBackendSalon = Number.isInteger(Number(shop.id)) && Number(shop.id) > 0;
  const hasBackendService =
    chosenService && Number.isInteger(Number(chosenService.id)) && Number(chosenService.id) > 0;

  const loadAvailability = useCallback(async () => {
    if (!hasBackendSalon || !hasBackendService || !selectedDate) return;
    setLoadingSlots(true);
    setSlotsError('');
    try {
      const data = await fetchLiveAvailability({
        salonId: shop.id,
        serviceId: chosenService.id,
        staffId: barberId === 'any' ? undefined : barberId,
        date: selectedDate,
      });
      const rawSlots = Array.isArray(data?.slots) ? data.slots : [];
      setSlots(rawSlots);
      setAvailNotes(Array.isArray(data?.notes) ? data.notes : []);

      // Keep selectedSlot if it is still available; otherwise try ?time= match once
      setSelectedSlot((prev) => {
        if (prev) {
          const stillOpen = rawSlots.find(
            (s) =>
              s.start_at === prev.start_at &&
              (barberId === 'any' || String(s.staff_id) === String(prev.staff_id))
          );
          if (stillOpen) return stillOpen;
          return null;
        }
        const paramTime = searchParams.get('time');
        if (paramTime) {
          const match = rawSlots.find(
            (s) => format24hTo12h(s.start).toLowerCase() === paramTime.toLowerCase()
          );
          if (match) return match;
        }
        return null;
      });
    } catch (err) {
      setSlots([]);
      setSlotsError(err?.detail || 'Could not load live availability.');
    } finally {
      setLoadingSlots(false);
    }
  }, [hasBackendSalon, hasBackendService, shop.id, chosenService, barberId, selectedDate, searchParams]);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  // Refresh availability on window focus and every 30s
  useEffect(() => {
    const timer = window.setInterval(loadAvailability, 30000);
    const onFocus = () => loadAvailability();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadAvailability]);

  // Group slots by start_at so "Any Available" shows one clean button per time with count
  const displaySlots = useMemo(() => {
    if (barberId !== 'any') {
      return slots.map((s) => ({ ...s, freeCount: 1 }));
    }
    const grouped = new Map();
    slots.forEach((s) => {
      const existing = grouped.get(s.start_at);
      if (existing) {
        existing.freeCount += 1;
      } else {
        grouped.set(s.start_at, { ...s, freeCount: 1 });
      }
    });
    return Array.from(grouped.values());
  }, [slots, barberId]);

  const handleInlineAuth = async () => {
    setAuthError('');
    if (!customerEmail.trim() || !authPassword) {
      setAuthError('Please enter your email address and password.');
      return;
    }
    if (authMode === 'register' && !customerName.trim()) {
      setAuthError('Please enter your full name to create an account.');
      return;
    }
    if (authMode === 'register' && authPassword.length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }
    setAuthBusy(true);
    try {
      const res =
        authMode === 'login'
          ? await login(customerEmail, authPassword)
          : await register({
              name: customerName.trim(),
              email: customerEmail.trim(),
              phone: customerPhone.trim(),
              password: authPassword,
              role: 'customer',
            });
      if (!res.ok) {
        setAuthError(res.error || 'Authentication failed.');
      } else {
        setAuthPassword('');
        setFormError('');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!chosenService) {
      setFormError('Please select a service.');
      return;
    }
    if (!selectedSlot) {
      setFormError('Please pick an available time slot.');
      return;
    }
    if (!isAuthenticated) {
      setFormError('Please sign in or create an account in Step 04 to confirm your booking.');
      return;
    }
    if (!customerName.trim()) {
      setFormError('Please enter your full name.');
      return;
    }
    if (customerPhone.replace(/\D/g, '').length < 7) {
      setFormError('Please enter a valid mobile or phone number (at least 7 digits).');
      return;
    }

    setFormError('');
    setIsSubmitting(true);

    try {
      const booking = await api.createAppointment({
        salon_id: Number(shop.id),
        service_id: Number(chosenService.id),
        staff_id: barberId === 'any' ? null : Number(barberId),
        start_at: selectedSlot.start_at,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_email: customerEmail.trim(),
        notes: notes.trim(),
      });

      setLastBooking(booking);
      navigate('/booking-success', { state: { booking } });
    } catch (err) {
      setIsSubmitting(false);
      if (err?.status === 409 || err?.code === 'slot_unavailable') {
        setFormError(
          err?.detail || 'That slot was just booked by someone else. Availability has been refreshed.'
        );
        setSelectedSlot(null);
        await loadAvailability();
      } else {
        setFormError(err?.detail || 'Could not confirm your booking. Please try again.');
      }
    }
  };

  const currentQueryNext = encodeURIComponent(`${location.pathname}${location.search}`);

  return (
    <>
      {/* Header */}
      <section className="pt-24 pb-8 sm:pt-36 sm:pb-12 bg-forest text-ivory">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
          {isShopQrEntry && (
            <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-gold/20 border border-gold/45 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
              Direct Shop Booking &middot; {shop.name}
            </span>
          )}
          <SectionHeading
            eyebrow="Live Online Reservation"
            tone="light"
            title="Book your chair."
            subtitle={`Reserve directly at ${shop.name}. Slots are checked live against staff schedules, breaks, and approved leaves, then locked atomically.`}
          />

          {/* Shop Info + Live Status Strip */}
          <div className="mt-7 pt-6 border-t border-ivory/15 flex flex-wrap items-center gap-x-8 gap-y-2.5 text-xs text-ivory/78">
            <span className="inline-flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-gold shrink-0" />
              {shop.contact.addressLine1}
            </span>
            <a
              href={shop.contact.phoneHref}
              className="inline-flex items-center gap-2 tabular-nums hover:text-gold transition-colors"
            >
              <Phone className="h-3.5 w-3.5 text-gold shrink-0" />
              {shop.contact.phone}
            </a>
            {dailySummary && (
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-gold/35 px-3 py-1 text-[11px] text-ivory">
                <span
                  className={`h-2 w-2 rounded-full ${
                    dailySummary.salon_status === 'open' ? 'bg-emerald-400' : 'bg-gold'
                  }`}
                />
                {dailySummary.salon_status === 'open' ? 'Open Now' : 'Currently Closed'} &middot;{' '}
                {dailySummary.waiting_customers} waiting &middot; {dailySummary.barbers_available}/
                {dailySummary.barbers_on_duty} barbers free
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Main Booking Form + Sticky Summary */}
      <section className="py-8 sm:py-16 lg:py-20 bg-ivory">
        {salonLoading && activeServices.length === 0 ? (
          <div className="py-20 flex flex-col items-center gap-3 text-forest">
            <Loader2 className="h-7 w-7 animate-spin text-gold" />
            <p className="text-xs uppercase tracking-[0.18em]">Loading live catalog...</p>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 items-start"
          >
            {/* Left Steps Column */}
            <div className="lg:col-span-8 space-y-8">
              {/* Step 1: Select Service */}
              <div className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-7 shadow-[0_6px_22px_rgba(7,59,50,0.03)]">
                <div className="flex items-center justify-between gap-3 mb-5">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest text-gold text-xs font-semibold tabular-nums">
                      01
                    </span>
                    <div>
                      <h2 className="font-editorial text-2xl font-medium text-forest leading-tight">
                        Select Service
                      </h2>
                      <p className="text-xs text-charcoal/60">
                        Choose your grooming service to calculate live slot durations.
                      </p>
                    </div>
                  </div>
                  <Scissors className="h-5 w-5 text-gold shrink-0" />
                </div>

                {activeServices.length === 0 ? (
                  <p className="text-sm text-charcoal/65">No active services available for this salon.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeServices.map((service) => {
                      const active = String(selectedServiceId) === String(service.id);
                      return (
                        <button
                          key={service.id}
                          type="button"
                          onClick={() => {
                            setSelectedServiceId(service.id);
                            setSelectedSlot(null);
                            setFormError('');
                          }}
                          className={`flex items-start justify-between gap-3 rounded-2xl border p-4 text-left transition-all duration-200 ${
                            active
                              ? 'bg-forest text-ivory border-forest shadow-sm'
                              : 'bg-ivory/40 text-charcoal border-forest/12 hover:border-forest/35 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span
                              className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                active
                                  ? 'bg-gold border-gold text-forest'
                                  : 'border-forest/30 bg-white text-transparent'
                              }`}
                            >
                              <Check className="h-3 w-3 stroke-[2.8]" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold leading-snug">{service.name}</p>
                              <p
                                className={`text-xs mt-1 inline-flex items-center gap-1 tabular-nums ${
                                  active ? 'text-ivory/75' : 'text-charcoal/60'
                                }`}
                              >
                                <Clock className="h-3 w-3" />
                                {service.duration}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 font-semibold text-sm tabular-nums ${
                              active ? 'text-gold' : 'text-forest'
                            }`}
                          >
                            {formatMoney(service.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Step 2: Select Barber */}
              <div className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-7 shadow-[0_6px_22px_rgba(7,59,50,0.03)]">
                <div className="flex items-center justify-between gap-3 mb-5">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest text-gold text-xs font-semibold tabular-nums">
                      02
                    </span>
                    <div>
                      <h2 className="font-editorial text-2xl font-medium text-forest leading-tight">
                        Choose Your Barber
                      </h2>
                      <p className="text-xs text-charcoal/60">
                        Pick a preferred artisan or first available chair.
                      </p>
                    </div>
                  </div>
                  <User className="h-5 w-5 text-gold shrink-0" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setBarberId('any');
                      setSelectedSlot(null);
                    }}
                    className={`flex flex-col items-center text-center rounded-2xl border p-4 transition-all ${
                      barberId === 'any'
                        ? 'bg-forest text-ivory border-forest shadow-sm'
                        : 'bg-ivory/40 text-charcoal border-forest/12 hover:border-forest/35'
                    }`}
                  >
                    <span
                      className={`h-14 w-14 rounded-full flex items-center justify-center text-sm font-editorial font-semibold border mb-3 ${
                        barberId === 'any'
                          ? 'bg-gold/20 border-gold text-gold'
                          : 'bg-white border-forest/20 text-forest'
                      }`}
                    >
                      ANY
                    </span>
                    <p className="text-sm font-semibold">Any Available</p>
                    <p
                      className={`text-[11px] mt-0.5 ${
                        barberId === 'any' ? 'text-ivory/72' : 'text-charcoal/60'
                      }`}
                    >
                      Fastest slot
                    </p>
                  </button>

                  {bookableBarbers.map((barber) => {
                    const active = String(barberId) === String(barber.id);
                    return (
                      <button
                        key={barber.id}
                        type="button"
                        onClick={() => {
                          setBarberId(String(barber.id));
                          setSelectedSlot(null);
                        }}
                        className={`flex flex-col items-center text-center rounded-2xl border p-4 transition-all ${
                          active
                            ? 'bg-forest text-ivory border-forest shadow-sm'
                            : 'bg-ivory/40 text-charcoal border-forest/12 hover:border-forest/35'
                        }`}
                      >
                        <div
                          className={`h-14 w-14 rounded-full overflow-hidden mb-3 border-2 ${
                            active ? 'border-gold' : 'border-white'
                          }`}
                        >
                          <img
                            src={barber.image}
                            alt={barber.name}
                            className="h-full w-full object-cover object-top"
                          />
                        </div>
                        <p className="text-sm font-semibold">{barber.name}</p>
                        <p
                          className={`text-[11px] mt-0.5 line-clamp-1 ${
                            active ? 'text-gold' : 'text-charcoal/60'
                          }`}
                        >
                          {barber.role}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Live Date & Time Slots from Django */}
              <div className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-7 shadow-[0_6px_22px_rgba(7,59,50,0.03)] space-y-6">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest text-gold text-xs font-semibold tabular-nums">
                      03
                    </span>
                    <div>
                      <h2 className="font-editorial text-2xl font-medium text-forest leading-tight">
                        Date &amp; Live Time Slot
                      </h2>
                      <p className="text-xs text-charcoal/60">
                        Calculated live from server schedules &amp; existing bookings.
                      </p>
                    </div>
                  </div>
                  <Calendar className="h-5 w-5 text-gold shrink-0" />
                </div>

                {/* Date Strip */}
                <div className="flex gap-2.5 overflow-x-auto pb-2 no-scrollbar">
                  {upcomingDates.map((d) => {
                    const active = selectedDate === d.iso;
                    return (
                      <button
                        key={d.iso}
                        type="button"
                        onClick={() => {
                          setSelectedDate(d.iso);
                          setSelectedSlot(null);
                        }}
                        className={`shrink-0 w-[76px] rounded-2xl border py-3 px-2 text-center transition-all ${
                          active
                            ? 'bg-forest text-ivory border-forest shadow-sm'
                            : 'bg-ivory/45 text-charcoal border-forest/12 hover:border-forest/35'
                        }`}
                      >
                        <span
                          className={`block text-[10px] font-semibold uppercase tracking-[0.14em] ${
                            active ? 'text-gold' : 'text-charcoal/60'
                          }`}
                        >
                          {d.dayShort}
                        </span>
                        <span className="block font-editorial text-2xl font-semibold tabular-nums leading-tight mt-0.5">
                          {d.dayNum}
                        </span>
                        <span
                          className={`block text-[10px] ${
                            active ? 'text-ivory/75' : 'text-charcoal/58'
                          }`}
                        >
                          {d.monthShort}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Time Slots */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest/75">
                      Available Slots &middot; {formatReadableDate(selectedDate, nowMs)}
                    </span>
                    <div className="inline-flex items-center gap-2 text-[11px] text-charcoal/65 tabular-nums">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-ivory px-2.5 py-1 border border-forest/10">
                        <span className="h-1.5 w-1.5 rounded-full bg-gold animate-pulse" />
                        IST {formatTimeInIST(nowMs)}
                      </span>
                      <button
                        type="button"
                        onClick={loadAvailability}
                        className="inline-flex items-center gap-1 rounded-full border border-forest/15 bg-white px-2.5 py-1 text-forest hover:bg-ivory transition-colors"
                      >
                        <RefreshCw className={`h-3 w-3 text-gold ${loadingSlots ? 'animate-spin' : ''}`} />
                        Refresh
                      </button>
                    </div>
                  </div>

                  {availNotes.map((note, idx) => (
                    <div
                      key={idx}
                      className="mb-3 rounded-xl bg-gold/18 border border-gold/45 px-3.5 py-2 text-xs text-forest"
                    >
                      {note}
                    </div>
                  ))}

                  {selectedSlot && (
                    <div className="mb-3.5 rounded-xl bg-forest text-ivory px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span>
                        Start:{' '}
                        <strong className="text-gold tabular-nums whitespace-nowrap">
                          {format24hTo12h(selectedSlot.start)}
                        </strong>
                        {' · '}End:{' '}
                        <strong className="text-gold tabular-nums whitespace-nowrap">
                          {format24hTo12h(selectedSlot.end)}
                        </strong>
                        {' · '}Duration:{' '}
                        <strong className="tabular-nums">{chosenService?.durationMinutes} min</strong>
                      </span>
                      <span className="text-[10px] uppercase tracking-[0.16em] text-ivory/75">
                        {barberId === 'any' ? 'Auto-assigns free chair' : selectedSlot.staff_name}
                      </span>
                    </div>
                  )}

                  {loadingSlots ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-sm text-forest">
                      <Loader2 className="h-5 w-5 animate-spin text-gold" />
                      <span>Checking live slot availability...</span>
                    </div>
                  ) : slotsError ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs text-amber-950 flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{slotsError}</span>
                    </div>
                  ) : displaySlots.length === 0 ? (
                    <div className="rounded-2xl bg-ivory/60 border border-dashed border-forest/20 p-8 text-center text-sm text-charcoal/65">
                      No open slots remain on {formatReadableDate(selectedDate, nowMs)}. Try picking another date or barber above.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 min-[400px]:grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-2.5">
                      {displaySlots.map((slot) => {
                        const active = selectedSlot?.start_at === slot.start_at;
                        return (
                          <button
                            key={`${slot.start_at}-${slot.staff_id}`}
                            type="button"
                            onClick={() => {
                              setSelectedSlot(slot);
                              setFormError('');
                            }}
                            className={`rounded-xl border py-2.5 px-2 text-center transition-all ${
                              active
                                ? 'bg-forest border-forest text-ivory shadow-sm'
                                : 'bg-white border-forest/18 text-forest hover:border-forest hover:bg-ivory/50'
                            }`}
                          >
                            <span className="block text-xs font-semibold tabular-nums">
                              {format24hTo12h(slot.start)}
                            </span>
                            <span
                              className={`block text-[9px] uppercase tracking-[0.1em] mt-0.5 ${
                                active ? 'text-gold' : 'text-forest/55'
                              }`}
                            >
                              {barberId === 'any'
                                ? `${slot.freeCount} open`
                                : `→ ${format24hTo12h(slot.end).replace(' ', '')}`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <p className="mt-2.5 text-[11px] text-charcoal/58">
                    Timezone: <strong className="text-forest">{shop.timezone || 'Asia/Kolkata'}</strong>{' '}
                    &middot; Conflict-free locking enforced server-side.
                  </p>
                </div>
              </div>

              {/* Step 4: Account & Contact Details */}
              <div className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-7 shadow-[0_6px_22px_rgba(7,59,50,0.03)] space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest text-gold text-xs font-semibold tabular-nums">
                      04
                    </span>
                    <div>
                      <h2 className="font-editorial text-2xl font-medium text-forest leading-tight">
                        {isAuthenticated ? 'Your Contact Details' : 'Sign In & Confirm Details'}
                      </h2>
                      <p className="text-xs text-charcoal/60">
                        {isAuthenticated
                          ? `Signed in as ${user.email}`
                          : 'Sign in or create a quick customer account to lock your chair.'}
                      </p>
                    </div>
                  </div>
                  {!isAuthenticated && (
                    <div className="inline-flex rounded-full border border-forest/15 bg-ivory/60 p-1 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('login');
                          setAuthError('');
                        }}
                        className={`rounded-full px-3 py-1 transition-colors ${
                          authMode === 'login' ? 'bg-forest text-ivory' : 'text-forest'
                        }`}
                      >
                        Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('register');
                          setAuthError('');
                        }}
                        className={`rounded-full px-3 py-1 transition-colors ${
                          authMode === 'register' ? 'bg-forest text-ivory' : 'text-forest'
                        }`}
                      >
                        New Account
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(isAuthenticated || authMode === 'register') && (
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="booking-name"
                        className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1.5"
                      >
                        Full Name *
                      </label>
                      <input
                        id="booking-name"
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Arjun Patel"
                        className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-3 text-sm text-charcoal focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
                      />
                    </div>
                  )}

                  {(isAuthenticated || authMode === 'register') && (
                    <div>
                      <label
                        htmlFor="booking-phone"
                        className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1.5"
                      >
                        Phone Number *
                      </label>
                      <input
                        id="booking-phone"
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+91-98111-11001"
                        className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-3 text-sm text-charcoal focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="booking-email"
                      className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1.5"
                    >
                      Email Address {!isAuthenticated ? '*' : '(Optional)'}
                    </label>
                    <input
                      id="booking-email"
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-3 text-sm text-charcoal focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
                    />
                  </div>

                  {!isAuthenticated && (
                    <div>
                      <label
                        htmlFor="booking-password"
                        className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1.5"
                      >
                        Password *
                      </label>
                      <input
                        id="booking-password"
                        type="password"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        placeholder={authMode === 'register' ? 'Min 8 characters' : 'Your password'}
                        className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-3 text-sm text-charcoal focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
                      />
                    </div>
                  )}

                  {!isAuthenticated && (
                    <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={handleInlineAuth}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-forest px-5 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-ivory hover:bg-charcoal transition-colors disabled:opacity-60"
                      >
                        {authBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin text-gold" />
                        ) : authMode === 'login' ? (
                          <LogIn className="h-4 w-4 text-gold" />
                        ) : (
                          <UserPlus className="h-4 w-4 text-gold" />
                        )}
                        {authMode === 'login' ? 'Sign In & Continue' : 'Create Account & Continue'}
                      </button>
                      <Link
                        to={`/login?next=${currentQueryNext}`}
                        className="text-xs font-medium text-forest underline underline-offset-2"
                      >
                        Open full sign-in page
                      </Link>
                    </div>
                  )}

                  {authError && (
                    <div className="sm:col-span-2 flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs text-amber-950">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{authError}</span>
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="booking-notes"
                      className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1.5"
                    >
                      Style Notes (Optional)
                    </label>
                    <textarea
                      id="booking-notes"
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Preferred guard number, fade height, or notes for your barber..."
                      className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-3 text-sm text-charcoal focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30 resize-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right Sticky Summary Column */}
            <aside className="lg:col-span-4 lg:sticky lg:top-28 space-y-5">
              <div className="rounded-[26px] bg-forest text-ivory p-6 sm:p-7 shadow-[0_24px_60px_rgba(7,59,50,0.22)] border border-gold/25 space-y-6">
                <div className="pb-4 border-b border-ivory/15">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold">
                    {shop.name}
                  </p>
                  <h2 className="font-editorial text-3xl font-medium mt-1">
                    Booking Summary
                  </h2>
                </div>

                <div className="space-y-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ivory/58">
                    Selected Service
                  </p>
                  {chosenService ? (
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-ivory/90 font-medium">{chosenService.name}</span>
                      <span className="tabular-nums text-gold font-semibold">
                        {formatMoney(chosenService.price)}
                      </span>
                    </div>
                  ) : (
                    <p className="text-sm text-ivory/65 italic">Select a service from step 01.</p>
                  )}
                </div>

                <div className="py-4 border-y border-ivory/15 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ivory/62">Barber</span>
                    <span className="font-medium text-ivory">
                      {chosenBarber ? chosenBarber.name : 'Any Available'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ivory/62">Date</span>
                    <span className="font-medium text-ivory text-right">
                      {formatReadableDate(selectedDate, nowMs)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ivory/62">Time</span>
                    <span className="font-medium text-ivory tabular-nums text-right">
                      {selectedSlot
                        ? `${format24hTo12h(selectedSlot.start)} – ${format24hTo12h(selectedSlot.end)}`
                        : 'Not selected'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ivory/62">Duration</span>
                    <span className="font-medium text-ivory tabular-nums">
                      {chosenService ? `${chosenService.durationMinutes} min` : '—'}
                    </span>
                  </div>
                </div>

                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-ivory/72">
                    Total (Pay in Shop)
                  </span>
                  <span className="font-editorial text-4xl font-medium text-gold tabular-nums leading-none">
                    {formatMoney(chosenService?.price || 0)}
                  </span>
                </div>

                {formError && (
                  <div className="flex items-start gap-2.5 rounded-xl bg-gold/20 border border-gold/50 px-3.5 py-3 text-xs text-ivory">
                    <AlertCircle className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  variant="gold"
                  size="lg"
                  disabled={isSubmitting}
                  className="w-full min-h-[50px]"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Confirming Booking...</span>
                    </>
                  ) : (
                    <>
                      <span>Confirm Booking</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>

                <p className="flex items-center justify-center gap-1.5 text-[11px] text-ivory/60 text-center">
                  <ShieldCheck className="h-3.5 w-3.5 text-gold shrink-0" />
                  Atomic conflict protection &middot; Pay in shop
                </p>
              </div>

              {/* Shop Information Card */}
              <div className="rounded-[22px] bg-white border border-forest/12 p-5 shadow-[0_6px_22px_rgba(7,59,50,0.04)] space-y-3.5 text-xs">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                    Shop Information
                  </p>
                  <h3 className="font-editorial text-xl font-medium text-forest mt-0.5">
                    {shop.name}
                  </h3>
                  <p className="text-charcoal/65">Professional grooming &amp; styling</p>
                </div>

                <div className="pt-2.5 border-t border-forest/10 space-y-1.5 text-charcoal/78">
                  <p className="inline-flex items-start gap-2">
                    <MapPin className="h-3.5 w-3.5 text-gold shrink-0 mt-0.5" />
                    <span>{shop.contact.addressLine1}</span>
                  </p>
                  <p className="inline-flex items-center gap-2 tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-gold shrink-0" />
                    {shop.contact.phone}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-forest/10 space-y-1">
                  <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-forest mb-1">
                    <Clock className="h-3 w-3 text-gold" />
                    Opening Hours
                  </p>
                  {shop.openingHours.map((row) => (
                    <div key={row.day} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-charcoal/72">{row.day}</span>
                      <span className="tabular-nums font-medium text-forest">
                        {row.closed ? 'Closed' : row.hours}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          </form>
        )}
      </section>
    </>
  );
}
