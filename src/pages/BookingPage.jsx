import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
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
} from 'lucide-react';
import SectionHeading from '../components/common/SectionHeading';
import Button from '../components/common/Button';
import {
  useShop,
  getUpcomingDates,
  formatReadableDate,
} from '../context/ShopContext';
import {
  computeAppointmentWindow,
  formatTimeInIST,
} from '../services/availabilityService';

export default function BookingPage() {
  const {
    shop,
    selectedServiceIds,
    setSelectedServiceIds,
    toggleServiceId,
    clearServiceSelection,
    calculateTotals,
    getSlotAvailabilityFor,
    nowMs,
    refreshAvailabilityNow,
    createAppointment,
    formatMoney,
  } = useShop();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const appliedParamRef = useRef(null);
  const isShopQrEntry = location.pathname.includes('/shop/');

  // Sync service passed via URL (?service=skin-fade) or router state once per
  // unique key so direct links and page refreshes populate the booking summary
  // without overwriting extra services the customer toggles afterwards.
  useEffect(() => {
    const paramServiceId = searchParams.get('service') || location.state?.serviceId;
    if (!paramServiceId || appliedParamRef.current === paramServiceId) return;
    const exists = shop.services.some((s) => s.id === paramServiceId);
    if (exists) {
      appliedParamRef.current = paramServiceId;
      setSelectedServiceIds([paramServiceId]);
    }
  }, [searchParams, location.state, shop.services, setSelectedServiceIds]);

  const upcomingDates = useMemo(
    () => getUpcomingDates(shop.booking.daysAhead, nowMs),
    [shop.booking.daysAhead, nowMs]
  );

  const initialBarberParam = searchParams.get('barber');
  const validInitialBarber = shop.barbers.some((b) => b.id === initialBarberParam)
    ? initialBarberParam
    : 'any';

  const initialDateParam = searchParams.get('date');
  const validInitialDate = upcomingDates.some((d) => d.iso === initialDateParam)
    ? initialDateParam
    : upcomingDates[0]?.iso || '';

  const initialTimeParam = searchParams.get('time');
  const validInitialTime = shop.booking.timeSlots.includes(initialTimeParam)
    ? initialTimeParam
    : '';

  const [barberId, setBarberId] = useState(validInitialBarber);
  const [selectedDate, setSelectedDate] = useState(validInitialDate);
  const [selectedTime, setSelectedTime] = useState(validInitialTime);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const totals = calculateTotals(selectedServiceIds);
  const chosenServices = shop.services.filter((s) => selectedServiceIds.includes(s.id));
  const chosenBarber =
    barberId === 'any'
      ? null
      : shop.barbers.find((b) => b.id === barberId) || null;

  const selectedWindow = useMemo(() => {
    if (!selectedDate || !selectedTime || totals.duration <= 0) return null;
    return computeAppointmentWindow({
      dateISO: selectedDate,
      startTimeLabel: selectedTime,
      durationMinutes: totals.duration,
    });
  }, [selectedDate, selectedTime, totals.duration]);

  // Clear currently selected time if live refresh, duration change, or
  // cross-tab cancellation/booking causes it to overlap or pass IST current time.
  useEffect(() => {
    if (!selectedTime || !selectedDate) return;
    const status = getSlotAvailabilityFor({
      dateISO: selectedDate,
      startTimeLabel: selectedTime,
      durationMinutes: totals.duration,
      barberId,
    });
    if (!status.isAvailable) {
      setSelectedTime('');
      setFormError(
        `Your previous slot (${selectedTime}) is no longer available: ${status.reason}`
      );
    }
  }, [nowMs, selectedDate, selectedTime, totals.duration, barberId, getSlotAvailabilityFor]);

  const handleDateChange = (iso) => {
    setSelectedDate(iso);
    if (selectedTime) {
      const check = getSlotAvailabilityFor({
        dateISO: iso,
        startTimeLabel: selectedTime,
        durationMinutes: totals.duration,
        barberId,
      });
      if (!check.isAvailable) setSelectedTime('');
    }
  };

  const handleBarberChange = (nextBarberId) => {
    setBarberId(nextBarberId);
    if (selectedTime) {
      const check = getSlotAvailabilityFor({
        dateISO: selectedDate,
        startTimeLabel: selectedTime,
        durationMinutes: totals.duration,
        barberId: nextBarberId,
      });
      if (!check.isAvailable) setSelectedTime('');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (selectedServiceIds.length === 0) {
      setFormError('Please select at least one service to book.');
      window.scrollTo({ top: 180, behavior: 'smooth' });
      return;
    }
    if (!selectedDate) {
      setFormError('Please choose an appointment date.');
      return;
    }
    if (!selectedTime) {
      setFormError('Please pick an available time slot.');
      return;
    }
    // Re-check full-duration availability against live clock before confirming
    const liveCheck = getSlotAvailabilityFor({
      dateISO: selectedDate,
      startTimeLabel: selectedTime,
      durationMinutes: totals.duration,
      barberId,
      atTimeMs: Date.now(),
    });
    if (!liveCheck.isAvailable) {
      setFormError(
        `This slot cannot be booked: ${liveCheck.reason} Please select another time.`
      );
      setSelectedTime('');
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
    if (customerEmail.trim() && !customerEmail.includes('@')) {
      setFormError('Please enter a valid email address or leave email blank.');
      return;
    }

    setFormError('');
    setIsSubmitting(true);

    try {
      const record = createAppointment({
        customerName,
        customerPhone,
        customerEmail,
        serviceIds: selectedServiceIds,
        barberId,
        date: selectedDate,
        time: selectedTime,
        notes,
        source: isShopQrEntry ? 'QR Booking' : 'Online',
        status: 'pending',
      });

      clearServiceSelection();
      setTimeout(() => {
        navigate('/booking-success', { state: { booking: record } });
      }, 220);
    } catch (err) {
      setIsSubmitting(false);
      setFormError(
        err?.message || 'Could not save your demo booking. Please try again.'
      );
    }
  };

  return (
    <>
      {/* Header */}
      <section className="pt-24 pb-8 sm:pt-36 sm:pb-12 bg-forest text-ivory">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10">
          {isShopQrEntry && (
            <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-gold/20 border border-gold/45 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
              Direct Shop QR Booking &middot; {shop.name}
            </span>
          )}
          <SectionHeading
            eyebrow="Online Reservation"
            tone="light"
            title="Book your chair."
            subtitle={`Professional men's grooming at ${shop.name}. Select your service, pick a date and time, enter your name and phone, and receive your booking token QR.`}
          />

          {/* Compact Shop Location & Hours Strip */}
          <div className="mt-7 pt-6 border-t border-ivory/15 flex flex-wrap items-center gap-x-8 gap-y-2.5 text-xs text-ivory/78">
            <span className="inline-flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-gold shrink-0" />
              {shop.contact.addressLine1}, {shop.contact.cityStateZip}
            </span>
            <span className="inline-flex items-center gap-2 tabular-nums">
              <Clock className="h-3.5 w-3.5 text-gold shrink-0" />
              Open 7 Days &middot; Full hours below
            </span>
            <a
              href={shop.contact.phoneHref}
              className="inline-flex items-center gap-2 tabular-nums hover:text-gold transition-colors"
            >
              <Phone className="h-3.5 w-3.5 text-gold shrink-0" />
              {shop.contact.phone}
            </a>
          </div>
        </div>
      </section>

      {/* Main Booking Form + Sticky Summary */}
      <section className="py-8 sm:py-16 lg:py-20 bg-ivory">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 items-start"
        >
          {/* Left Steps Column */}
          <div className="lg:col-span-8 space-y-8">
            {/* Step 1: Select Services */}
            <div className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-7 shadow-[0_6px_22px_rgba(7,59,50,0.03)]">
              <div className="flex items-center justify-between gap-3 mb-5">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-forest text-gold text-xs font-semibold tabular-nums">
                    01
                  </span>
                  <div>
                    <h2 className="font-editorial text-2xl font-medium text-forest leading-tight">
                      Select Services
                    </h2>
                    <p className="text-xs text-charcoal/60">
                      Pick one or combine multiple grooming services.
                    </p>
                  </div>
                </div>
                <Scissors className="h-5 w-5 text-gold shrink-0" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {shop.services
                  .filter((s) => s.active !== false)
                  .map((service) => {
                    const active = selectedServiceIds.includes(service.id);
                    return (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => {
                          toggleServiceId(service.id);
                          if (formError) setFormError('');
                        }}
                        className={`flex items-start justify-between gap-3 rounded-2xl border p-4 text-left transition-all duration-200 ${active
                          ? 'bg-forest text-ivory border-forest shadow-sm'
                          : 'bg-ivory/40 text-charcoal border-forest/12 hover:border-forest/35 hover:bg-white'
                          }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span
                            className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${active
                              ? 'bg-gold border-gold text-forest'
                              : 'border-forest/30 bg-white text-transparent'
                              }`}
                          >
                            <Check className="h-3.5 w-3.5 stroke-[2.6]" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold leading-snug">
                              {service.name}
                            </p>
                            <p
                              className={`text-xs mt-1 inline-flex items-center gap-1 tabular-nums ${active ? 'text-ivory/75' : 'text-charcoal/60'
                                }`}
                            >
                              <Clock className="h-3 w-3" />
                              {service.duration}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 font-semibold text-sm tabular-nums ${active ? 'text-gold' : 'text-forest'
                            }`}
                        >
                          {formatMoney(service.price)}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Step 2: Select Barber */}
            <div className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-7 shadow-[0_6px_22px_rgba(7,59,50,0.03)]">
              <div className="flex items-center justify-between gap-3 mb-5">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-forest text-gold text-xs font-semibold tabular-nums">
                    02
                  </span>
                  <div>
                    <h2 className="font-editorial text-2xl font-medium text-forest leading-tight">
                      Choose Your Barber
                    </h2>
                    <p className="text-xs text-charcoal/60">
                      Pick a preferred barber or first available chair.
                    </p>
                  </div>
                </div>
                <User className="h-5 w-5 text-gold shrink-0" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => handleBarberChange('any')}
                  className={`flex flex-col items-center text-center rounded-2xl border p-4 transition-all ${barberId === 'any'
                    ? 'bg-forest text-ivory border-forest shadow-sm'
                    : 'bg-ivory/40 text-charcoal border-forest/12 hover:border-forest/35'
                    }`}
                >
                  <span
                    className={`h-14 w-14 rounded-full flex items-center justify-center text-sm font-editorial font-semibold border mb-3 ${barberId === 'any'
                      ? 'bg-gold/20 border-gold text-gold'
                      : 'bg-white border-forest/20 text-forest'
                      }`}
                  >
                    ANY
                  </span>
                  <p className="text-sm font-semibold">Any Available</p>
                  <p
                    className={`text-[11px] mt-0.5 ${barberId === 'any' ? 'text-ivory/72' : 'text-charcoal/60'
                      }`}
                  >
                    Fastest slot
                  </p>
                </button>

                {shop.barbers.map((barber) => {
                  const active = barberId === barber.id;
                  return (
                    <button
                      key={barber.id}
                      type="button"
                      onClick={() => handleBarberChange(barber.id)}
                      className={`flex flex-col items-center text-center rounded-2xl border p-4 transition-all ${active
                        ? 'bg-forest text-ivory border-forest shadow-sm'
                        : 'bg-ivory/40 text-charcoal border-forest/12 hover:border-forest/35'
                        }`}
                    >
                      <div
                        className={`h-14 w-14 rounded-full overflow-hidden mb-3 border-2 ${active ? 'border-gold' : 'border-white'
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
                        className={`text-[11px] mt-0.5 line-clamp-1 ${active ? 'text-gold' : 'text-charcoal/60'
                          }`}
                      >
                        {barber.role}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Date & Demo Time Slot */}
            <div className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-7 shadow-[0_6px_22px_rgba(7,59,50,0.03)] space-y-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-forest text-gold text-xs font-semibold tabular-nums">
                    03
                  </span>
                  <div>
                    <h2 className="font-editorial text-2xl font-medium text-forest leading-tight">
                      Date &amp; Time Slot
                    </h2>
                    <p className="text-xs text-charcoal/60">
                      Live availability reflects existing demo bookings.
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
                      onClick={() => handleDateChange(d.iso)}
                      className={`shrink-0 w-[76px] rounded-2xl border py-3 px-2 text-center transition-all ${active
                        ? 'bg-forest text-ivory border-forest shadow-sm'
                        : 'bg-ivory/45 text-charcoal border-forest/12 hover:border-forest/35'
                        }`}
                    >
                      <span
                        className={`block text-[10px] font-semibold uppercase tracking-[0.14em] ${active ? 'text-gold' : 'text-charcoal/60'
                          }`}
                      >
                        {d.dayShort}
                      </span>
                      <span className="block font-editorial text-2xl font-semibold tabular-nums leading-tight mt-0.5">
                        {d.dayNum}
                      </span>
                      <span
                        className={`block text-[10px] ${active ? 'text-ivory/75' : 'text-charcoal/58'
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
                      onClick={refreshAvailabilityNow}
                      title="Refresh live availability"
                      className="inline-flex items-center gap-1 rounded-full border border-forest/15 bg-white px-2.5 py-1 text-forest hover:bg-ivory transition-colors"
                    >
                      <RefreshCw className="h-3 w-3 text-gold" />
                      Refresh
                    </button>
                  </div>
                </div>

                {/* Live End-Time Calculation Readout */}
                {selectedWindow && (
                  <div className="mb-3.5 rounded-xl bg-forest text-ivory px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      Start:{' '}
                      <strong className="text-gold tabular-nums whitespace-nowrap">
                        {selectedWindow.startTimeLabel}
                      </strong>
                      {' · '}Duration:{' '}
                      <strong className="tabular-nums whitespace-nowrap">
                        {selectedWindow.durationMinutes} min
                      </strong>
                      {' · '}End:{' '}
                      <strong className="text-gold tabular-nums whitespace-nowrap">
                        {selectedWindow.endTimeLabel} IST
                      </strong>
                    </span>
                    <span className="text-[10px] uppercase tracking-[0.16em] text-ivory/75">
                      Auto-releases after {selectedWindow.endTimeLabel}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 min-[400px]:grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-2.5">
                  {shop.booking.timeSlots.map((slot) => {
                    const info = getSlotAvailabilityFor({
                      dateISO: selectedDate,
                      startTimeLabel: slot,
                      durationMinutes: totals.duration,
                      barberId,
                    });
                    const unavailable = !info.isAvailable;
                    const active = selectedTime === slot && info.isAvailable;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={unavailable}
                        title={info.reason}
                        onClick={() => {
                          setSelectedTime(slot);
                          if (formError) setFormError('');
                        }}
                        className={`rounded-xl border py-2.5 px-2 text-center transition-all ${unavailable
                          ? 'bg-ivory/55 border-forest/8 text-charcoal/35 cursor-not-allowed'
                          : active
                            ? 'bg-forest border-forest text-ivory shadow-sm'
                            : 'bg-white border-forest/18 text-forest hover:border-forest hover:bg-ivory/50'
                          }`}
                      >
                        <span
                          className={`block text-xs font-semibold tabular-nums ${unavailable ? 'line-through' : ''
                            }`}
                        >
                          {slot}
                        </span>
                        <span
                          className={`block text-[9px] uppercase tracking-[0.12em] mt-0.5 ${active
                            ? 'text-gold'
                            : info.status === 'past'
                              ? 'text-charcoal/40'
                              : info.status === 'occupied'
                                ? 'text-charcoal/45'
                                : info.hasReleasedHistory
                                  ? 'text-forest/75 font-semibold'
                                  : 'text-forest/50'
                            }`}
                        >
                          {info.status === 'past'
                            ? 'Past'
                            : info.status === 'occupied'
                              ? 'Booked'
                              : info.hasReleasedHistory
                                ? 'Released'
                                : totals.duration > 0 && info.window
                                  ? `→ ${info.window.endTimeLabel.replace(' ', '')}`
                                  : 'Open'}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2.5 text-[11px] text-charcoal/58">
                  Timezone: <strong className="text-forest">Asia/Kolkata (IST)</strong> &middot; Availability auto-refreshes every 15s and on window focus. Cancelled or ended appointments release automatically.
                </p>
              </div>
            </div>

            {/* Step 4: Contact Details */}
            <div className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-7 shadow-[0_6px_22px_rgba(7,59,50,0.03)] space-y-5">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-forest text-gold text-xs font-semibold tabular-nums">
                  04
                </span>
                <div>
                  <h2 className="font-editorial text-2xl font-medium text-forest leading-tight">
                    Your Contact Details
                  </h2>
                  <p className="text-xs text-charcoal/60">
                    Used only for your demo appointment confirmation.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                    placeholder="e.g. James Harrison"
                    className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-3 text-sm text-charcoal placeholder:text-charcoal/42 focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
                  />
                </div>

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
                    placeholder="(212) 555-0190"
                    className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-3 text-sm text-charcoal placeholder:text-charcoal/42 focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
                  />
                </div>

                <div>
                  <label
                    htmlFor="booking-email"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1.5"
                  >
                    Email Address (Optional)
                  </label>
                  <input
                    id="booking-email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-3 text-sm text-charcoal placeholder:text-charcoal/42 focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
                  />
                </div>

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
                    placeholder="Preferred guard number, fade height, hair direction, or notes for your barber..."
                    className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-3 text-sm text-charcoal placeholder:text-charcoal/42 focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30 resize-none"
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

              {/* Chosen Services */}
              <div className="space-y-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ivory/58">
                  Selected Services ({chosenServices.length})
                </p>
                {chosenServices.length === 0 ? (
                  <p className="text-sm text-ivory/65 italic">
                    No services chosen yet. Select one or more from step 01.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {chosenServices.map((s) => (
                      <li
                        key={s.id}
                        className="flex items-center justify-between gap-3 text-sm"
                      >
                        <span className="text-ivory/90">{s.name}</span>
                        <span className="tabular-nums text-gold font-medium">
                          {formatMoney(s.price)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Metadata */}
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
                    {formatReadableDate(selectedDate)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ivory/62">Time (IST)</span>
                  <span className="font-medium text-ivory tabular-nums text-right">
                    {selectedWindow
                      ? `${selectedWindow.startTimeLabel} – ${selectedWindow.endTimeLabel}`
                      : selectedTime || 'Not selected'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ivory/62">Est. Duration</span>
                  <span className="font-medium text-ivory tabular-nums">
                    {totals.duration > 0 ? `${totals.duration} min` : '—'}
                  </span>
                </div>
              </div>

              {/* Total */}
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-ivory/72">
                  Total (Pay in Shop)
                </span>
                <span className="font-editorial text-4xl font-medium text-gold tabular-nums leading-none">
                  {formatMoney(totals.price)}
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
                Demo booking saved locally &middot; No payment required
              </p>
            </div>

            {/* Shop Information Card (Location & Opening Hours) */}
            <div className="rounded-[22px] bg-white border border-forest/12 p-5 shadow-[0_6px_22px_rgba(7,59,50,0.04)] space-y-3.5 text-xs">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                  Shop Information
                </p>
                <h3 className="font-editorial text-xl font-medium text-forest mt-0.5">
                  {shop.name}
                </h3>
                <p className="text-charcoal/65">Professional men&rsquo;s grooming</p>
              </div>

              <div className="pt-2.5 border-t border-forest/10 space-y-1.5 text-charcoal/78">
                <p className="inline-flex items-start gap-2">
                  <MapPin className="h-3.5 w-3.5 text-gold shrink-0 mt-0.5" />
                  <span>
                    {shop.contact.addressLine1}, {shop.contact.cityStateZip}
                  </span>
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
                  <div
                    key={row.day}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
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
      </section>
    </>
  );
}
