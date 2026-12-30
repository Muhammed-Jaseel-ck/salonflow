import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LogOut,
  ExternalLink,
  Search,
  Plus,
  Check,
  X,
  Trash2,
  CalendarClock,
  RotateCcw,
  CalendarCheck2,
  Clock,
  Users,
  UserCheck,
  QrCode,
  ScanLine,
  History,
  Copy,
  CheckCheck,
  LayoutList,
  Scissors,
  TrendingUp,
} from 'lucide-react';
import ShopLogo from '../components/common/ShopLogo';
import Button from '../components/common/Button';
import ShopQrCode from '../components/qr/ShopQrCode';
import BookingQrScanner from '../components/qr/BookingQrScanner';
import {
  useShop,
  getTodayISO,
  getUpcomingDates,
  formatReadableDate,
} from '../context/ShopContext';
import { buildShopBookingUrl } from '../services/qrService';

const DASHBOARD_TABS = [
  { id: 'appointments', label: 'Appointments', Icon: LayoutList },
  { id: 'scanner', label: 'Scan QR', Icon: ScanLine },
  { id: 'shop-qr', label: 'Shop QR', Icon: QrCode },
  { id: 'services', label: 'Services', Icon: Scissors },
  { id: 'history', label: 'History', Icon: History },
];

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'checked_in', label: 'Checked In' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

const STATUS_STYLES = {
  pending: 'bg-gold/25 text-forest border-gold/55',
  confirmed: 'bg-forest text-ivory border-forest',
  checked_in: 'bg-gold text-forest border-gold',
  completed: 'bg-ivory text-forest border-forest/25',
  cancelled: 'bg-white text-charcoal/55 border-charcoal/20 line-through',
};

const STATUS_LABELS = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  checked_in: 'Checked In',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export default function OwnerDashboardPage() {
  const {
    shop,
    appointments,
    ownerSession,
    logoutOwner,
    getServiceById,
    getBarberById,
    updateAppointmentStatus,
    checkInAppointment,
    rescheduleAppointment,
    deleteAppointment,
    createAppointment,
    getSlotAvailabilityFor,
    getSlotState,
    nowMs,
    updateService,
    resetServices,
    formatMoney,
  } = useShop();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('appointments');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleBarber, setRescheduleBarber] = useState('');
  const [rescheduleError, setRescheduleError] = useState('');

  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInEmail, setWalkInEmail] = useState('');
  const [walkInService, setWalkInService] = useState(shop.services[0].id);
  const [walkInBarber, setWalkInBarber] = useState(shop.barbers[0].id);
  const [walkInDate, setWalkInDate] = useState(getTodayISO());
  const [walkInTime, setWalkInTime] = useState('03:00 PM');
  const [walkInError, setWalkInError] = useState('');

  const upcomingDates = useMemo(() => getUpcomingDates(10, nowMs), [nowMs]);
  const todayISO = getTodayISO();
  const shopBookingUrl = useMemo(() => buildShopBookingUrl(shop), [shop]);

  const kpis = useMemo(() => {
    const totalCount = appointments.length;
    const todaysCount = appointments.filter(
      (a) => a.date === todayISO && a.status !== 'cancelled'
    ).length;
    const pendingCount = appointments.filter((a) => a.status === 'pending').length;
    const checkedInCount = appointments.filter(
      (a) => a.status === 'checked_in' || Boolean(a.checkedInAt && a.status !== 'completed' && a.status !== 'cancelled')
    ).length;
    const activeRevenue = appointments
      .filter((a) => a.status !== 'cancelled')
      .reduce((sum, a) => sum + Number(a.totalPrice || 0), 0);

    return { totalCount, todaysCount, pendingCount, checkedInCount, activeRevenue };
  }, [appointments, todayISO]);

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appointments
      .filter((apt) => statusFilter === 'all' || apt.status === statusFilter)
      .filter((apt) => {
        if (!q) return true;
        return (
          apt.customerName.toLowerCase().includes(q) ||
          apt.reference.toLowerCase().includes(q) ||
          apt.customerPhone.toLowerCase().includes(q) ||
          (apt.customerEmail || '').toLowerCase().includes(q) ||
          (apt.token || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date)
      );
  }, [appointments, statusFilter, searchQuery]);

  const historyAppointments = useMemo(() => {
    return [...appointments].sort((a, b) =>
      String(b.checkedInAt || b.createdAt || b.date).localeCompare(
        String(a.checkedInAt || a.createdAt || a.date)
      )
    );
  }, [appointments]);

  const handleLogout = () => {
    logoutOwner();
    navigate('/owner/login');
  };

  const handleCopyShopUrl = async () => {
    try {
      await navigator.clipboard.writeText(shopBookingUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  const openReschedule = (apt) => {
    setRescheduleTarget(apt);
    setRescheduleDate(apt.date);
    setRescheduleTime(apt.time);
    setRescheduleBarber(apt.barberId);
    setRescheduleError('');
  };

  const saveReschedule = (e) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    const res = rescheduleAppointment(
      rescheduleTarget.id,
      rescheduleDate,
      rescheduleTime,
      rescheduleBarber
    );
    if (!res?.ok) {
      setRescheduleError(res?.reason || 'Selected slot overlaps another booking.');
      return;
    }
    setRescheduleError('');
    setRescheduleTarget(null);
  };

  const handleAddWalkIn = (e) => {
    e.preventDefault();
    if (!walkInName.trim() || !walkInPhone.trim()) {
      setWalkInError('Customer name and phone are required.');
      return;
    }
    const chosenWalkInService = getServiceById(walkInService);
    const liveCheck = getSlotAvailabilityFor({
      dateISO: walkInDate,
      startTimeLabel: walkInTime,
      durationMinutes: chosenWalkInService?.durationMinutes || 30,
      barberId: walkInBarber,
      atTimeMs: Date.now(),
    });
    if (!liveCheck.isAvailable) {
      setWalkInError(`Cannot book walk-in: ${liveCheck.reason}`);
      return;
    }
    setWalkInError('');
    try {
      createAppointment({
        customerName: walkInName,
        customerPhone: walkInPhone,
        customerEmail: walkInEmail,
        serviceIds: [walkInService],
        barberId: walkInBarber,
        date: walkInDate,
        time: walkInTime,
        notes: 'Added from Owner Dashboard',
        source: 'Walk-in',
        status: 'confirmed',
      });
      setWalkInName('');
      setWalkInPhone('');
      setWalkInEmail('');
      setWalkInOpen(false);
    } catch (err) {
      setWalkInError(err?.message || 'Could not create walk-in booking.');
    }
  };

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      {/* Executive Dashboard Top Bar */}
      <header className="bg-forest text-ivory border-b border-gold/25 sticky top-0 z-30">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link to="/owner/dashboard" className="shrink-0">
              <ShopLogo logo={shop.logo} tone="light" size="sm" />
            </Link>
            <span className="hidden sm:inline-block h-6 w-px bg-ivory/20" aria-hidden="true" />
            <div className="hidden sm:block min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                Owner Dashboard
              </p>
              <p className="text-xs text-ivory/75 truncate">
                Welcome back, {ownerSession?.name || shop.ownerDemo.ownerName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              to="/owner/profit-loss"
              className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-white/8 px-3 py-2 text-xs font-semibold text-gold hover:bg-gold hover:text-forest transition-colors"
            >
              <TrendingUp className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Profit &amp; Loss</span>
            </Link>
            <Link
              to="/"
              className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-ivory/20 px-3.5 py-2 text-xs font-medium text-ivory hover:border-gold hover:text-gold transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>View Shop Site</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-full bg-gold/18 border border-gold/40 px-3 py-2 text-xs font-semibold text-gold hover:bg-gold hover:text-forest transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-10 py-8 sm:py-10 space-y-8">
        {/* Heading + Primary Actions */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-forest/70">
              {shop.name} &middot; {shop.platformName} Console
            </p>
            <h1 className="font-editorial text-4xl sm:text-5xl font-medium text-forest leading-tight mt-1">
              Bookings &amp; QR <span className="whitespace-nowrap">Check-In</span>
            </h1>
            <p className="mt-1 text-xs text-charcoal/68">
              Active booking value:{' '}
              <strong className="font-semibold text-forest tabular-nums">
                {formatMoney(kpis.activeRevenue)}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button to="/owner/profit-loss" variant="outline" size="md">
              <TrendingUp className="h-4 w-4 text-gold" />
              Profit &amp; Loss
            </Button>
            <Button variant="primary" size="md" onClick={() => setWalkInOpen(true)}>
              <Plus className="h-4 w-4 text-gold" />
              Add Walk-In
            </Button>
          </div>
        </div>

        {/* Requested 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {[
            {
              label: 'Total Bookings',
              value: kpis.totalCount,
              sub: 'All appointments',
              Icon: LayoutList,
            },
            {
              label: "Today's Bookings",
              value: kpis.todaysCount,
              sub: formatReadableDate(todayISO),
              Icon: CalendarCheck2,
            },
            {
              label: 'Pending Bookings',
              value: kpis.pendingCount,
              sub: 'Awaiting confirmation',
              Icon: Clock,
            },
            {
              label: 'Checked-In',
              value: kpis.checkedInCount,
              sub: 'Verified customers',
              Icon: UserCheck,
            },
          ].map(({ label, value, sub, Icon }) => (
            <div
              key={label}
              className="rounded-[20px] sm:rounded-[22px] bg-white border border-forest/10 p-3.5 sm:p-5 shadow-[0_6px_20px_rgba(7,59,50,0.04)] flex flex-col justify-between gap-2.5 sm:gap-3"
            >
              <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.1em] sm:tracking-[0.14em] text-charcoal/60 leading-tight">
                  {label === 'Checked-In' ? <span className="whitespace-nowrap">Checked-In</span> : label}
                </span>
                <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-ivory text-forest">
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-gold" />
                </span>
              </div>
              <div>
                <p className="font-editorial text-3xl sm:text-4xl font-semibold text-forest tabular-nums leading-none">
                  {value}
                </p>
                <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-charcoal/58 truncate">{sub}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Primary Dashboard Navigation Tabs */}
        <div
          className="grid grid-cols-2 sm:inline-flex sm:flex-wrap gap-1.5 rounded-2xl bg-white border border-forest/12 p-1.5 shadow-sm"
          role="tablist"
          aria-label="Owner dashboard sections"
        >
          {DASHBOARD_TABS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(id)}
                className={`inline-flex min-h-[42px] items-center justify-center sm:justify-start gap-2 rounded-xl px-3 sm:px-4 py-2 text-xs font-semibold tracking-[0.03em] transition-all ${
                  id === 'history' ? 'col-span-2 sm:col-span-1' : ''
                } ${
                  active
                    ? 'bg-forest text-ivory shadow-sm'
                    : 'text-charcoal/75 hover:text-forest hover:bg-ivory/70'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-gold' : 'text-forest/65'}`} />
                <span className="whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: APPOINTMENTS */}
        {activeTab === 'appointments' && (
          <div className="rounded-[26px] bg-white border border-forest/12 shadow-[0_10px_30px_rgba(7,59,50,0.05)] overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-forest/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter appointments">
                {STATUS_TABS.map((tab) => {
                  const active = statusFilter === tab.id;
                  const count =
                    tab.id === 'all'
                      ? appointments.length
                      : appointments.filter((a) => a.status === tab.id).length;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusFilter(tab.id)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                        active
                          ? 'bg-forest text-ivory'
                          : 'bg-ivory/70 text-charcoal/75 hover:text-forest'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`text-[10px] tabular-nums ${
                          active ? 'text-gold' : 'text-charcoal/50'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full lg:w-80">
                <Search className="h-4 w-4 text-forest/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="owner-search"
                  name="search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, phone, or ref..."
                  className="w-full rounded-full border border-forest/18 bg-ivory/40 pl-10 pr-4 py-2 text-xs sm:text-sm text-charcoal placeholder:text-charcoal/45 focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
                />
              </div>
            </div>

            {filteredAppointments.length === 0 ? (
              <div className="py-16 px-6 text-center space-y-2">
                <p className="font-editorial text-2xl text-forest">
                  No matching appointments.
                </p>
                <p className="text-sm text-charcoal/60">
                  Try clearing your search filter or add a walk-in booking.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-ivory/50 border-b border-forest/10 text-[10px] font-semibold uppercase tracking-[0.18em] text-forest/75">
                        <th className="py-3.5 px-5">Ref</th>
                        <th className="py-3.5 px-4">Guest</th>
                        <th className="py-3.5 px-4">Services</th>
                        <th className="py-3.5 px-4">Barber</th>
                        <th className="py-3.5 px-4">Schedule</th>
                        <th className="py-3.5 px-4">Total</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-forest/8 text-sm">
                      {filteredAppointments.map((apt) => {
                        const barber = getBarberById(apt.barberId);
                        const serviceNames = apt.serviceIds
                          .map((id) => getServiceById(id)?.name)
                          .filter(Boolean)
                          .join(', ');

                        return (
                          <tr key={apt.id} className="hover:bg-ivory/30 transition-colors">
                            <td className="py-4 px-5 align-top">
                              <span className="font-mono text-xs font-semibold text-forest whitespace-nowrap">
                                {apt.reference}
                              </span>
                              <span className="block whitespace-nowrap text-[10px] uppercase tracking-wider text-charcoal/50 mt-0.5">
                                {apt.source}
                              </span>
                            </td>
                            <td className="py-4 px-4 align-top">
                              <p className="font-semibold text-forest">{apt.customerName}</p>
                              <p className="text-xs text-charcoal/62 tabular-nums">
                                {apt.customerPhone}
                              </p>
                            </td>
                            <td className="py-4 px-4 align-top max-w-[200px]">
                              <p className="text-xs font-medium text-charcoal leading-snug">
                                {serviceNames}
                              </p>
                              <p className="text-[11px] text-charcoal/55 tabular-nums mt-0.5">
                                {apt.totalDuration} min
                              </p>
                            </td>
                            <td className="py-4 px-4 align-top text-xs font-medium text-charcoal/85">
                              {barber ? barber.name : '—'}
                            </td>
                            <td className="py-4 px-4 align-top">
                              <p className="text-xs font-semibold text-forest whitespace-nowrap">
                                {formatReadableDate(apt.date, nowMs)}
                              </p>
                              <p className="text-xs text-charcoal/65 tabular-nums whitespace-nowrap">
                                {apt.endTime ? `${apt.time} – ${apt.endTime}` : apt.time}
                              </p>
                            </td>
                            <td className="py-4 px-4 align-top font-semibold text-forest tabular-nums">
                              {formatMoney(apt.totalPrice)}
                            </td>
                            <td className="py-4 px-4 align-top">
                              <span
                                className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                                  STATUS_STYLES[apt.status] || STATUS_STYLES.pending
                                }`}
                              >
                                {STATUS_LABELS[apt.status] || apt.status}
                              </span>
                              <span className="block text-[10px] text-charcoal/55 mt-1 whitespace-nowrap">
                                {getSlotState(apt).label}
                              </span>
                            </td>
                            <td className="py-4 px-5 align-top">
                              <div className="flex items-center justify-end gap-1.5">
                                {apt.status === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => updateAppointmentStatus(apt.id, 'confirmed')}
                                    className="inline-flex h-8 shrink-0 whitespace-nowrap items-center gap-1 rounded-full bg-forest px-2.5 text-[10px] font-semibold uppercase tracking-wider text-ivory hover:bg-charcoal transition-colors"
                                  >
                                    <Check className="h-3 w-3 text-gold shrink-0" />
                                    Confirm
                                  </button>
                                )}
                                {(apt.status === 'confirmed' || apt.status === 'pending') && (
                                  <button
                                    type="button"
                                    onClick={() => checkInAppointment(apt.id)}
                                    className="inline-flex h-8 shrink-0 whitespace-nowrap items-center gap-1 rounded-full bg-gold px-2.5 text-[10px] font-semibold uppercase tracking-wider text-forest hover:bg-ivory transition-colors"
                                  >
                                    <UserCheck className="h-3 w-3 shrink-0" />
                                    Check In
                                  </button>
                                )}
                                {apt.status === 'checked_in' && (
                                  <button
                                    type="button"
                                    onClick={() => updateAppointmentStatus(apt.id, 'completed')}
                                    className="inline-flex h-8 shrink-0 whitespace-nowrap items-center gap-1 rounded-full bg-forest px-2.5 text-[10px] font-semibold uppercase tracking-wider text-ivory hover:bg-charcoal transition-colors"
                                  >
                                    <Check className="h-3 w-3 text-gold shrink-0" />
                                    Done
                                  </button>
                                )}
                                {apt.status !== 'cancelled' && apt.status !== 'completed' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openReschedule(apt)}
                                      title="Reschedule"
                                      aria-label={`Reschedule ${apt.customerName}`}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-forest/15 text-forest hover:bg-ivory transition-colors"
                                    >
                                      <CalendarClock className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => updateAppointmentStatus(apt.id, 'cancelled')}
                                      title="Cancel booking"
                                      aria-label={`Cancel ${apt.customerName}`}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-forest/15 text-charcoal/70 hover:border-charcoal hover:text-charcoal transition-colors"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => deleteAppointment(apt.id)}
                                  title="Delete record"
                                  aria-label={`Delete ${apt.customerName}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-forest/12 text-charcoal/50 hover:text-forest hover:border-forest/40 transition-colors"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="lg:hidden divide-y divide-forest/10">
                  {filteredAppointments.map((apt) => {
                    const barber = getBarberById(apt.barberId);
                    const serviceNames = apt.serviceIds
                      .map((id) => getServiceById(id)?.name)
                      .filter(Boolean)
                      .join(', ');

                    return (
                      <div key={apt.id} className="p-5 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="font-mono text-[11px] font-semibold text-forest/70">
                              {apt.reference} &middot; {apt.source}
                            </span>
                            <p className="font-semibold text-forest text-base mt-0.5">
                              {apt.customerName}
                            </p>
                            <p className="text-xs text-charcoal/65 tabular-nums">
                              {apt.customerPhone}
                            </p>
                          </div>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                              STATUS_STYLES[apt.status] || STATUS_STYLES.pending
                            }`}
                          >
                            {STATUS_LABELS[apt.status] || apt.status}
                          </span>
                        </div>

                        <div className="text-xs text-charcoal/80 bg-ivory/50 rounded-xl p-3 space-y-1">
                          <p className="font-medium text-forest">{serviceNames}</p>
                          <p className="tabular-nums">
                            {formatReadableDate(apt.date)} &middot; {apt.time} &middot;{' '}
                            {barber?.name} &middot;{' '}
                            <strong className="text-forest">{formatMoney(apt.totalPrice)}</strong>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {apt.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => updateAppointmentStatus(apt.id, 'confirmed')}
                              className="min-h-[40px] rounded-full bg-forest px-4 py-2 text-xs font-semibold text-ivory"
                            >
                              Confirm
                            </button>
                          )}
                          {(apt.status === 'confirmed' || apt.status === 'pending') && (
                            <button
                              type="button"
                              onClick={() => checkInAppointment(apt.id)}
                              className="min-h-[40px] rounded-full bg-gold px-4 py-2 text-xs font-semibold text-forest"
                            >
                              Check In
                            </button>
                          )}
                          {apt.status === 'checked_in' && (
                            <button
                              type="button"
                              onClick={() => updateAppointmentStatus(apt.id, 'completed')}
                              className="min-h-[40px] rounded-full bg-forest px-4 py-2 text-xs font-semibold text-ivory"
                            >
                              Complete
                            </button>
                          )}
                          {apt.status !== 'cancelled' && apt.status !== 'completed' && (
                            <>
                              <button
                                type="button"
                                onClick={() => openReschedule(apt)}
                                className="min-h-[40px] rounded-full border border-forest/20 px-3.5 py-2 text-xs font-medium text-forest"
                              >
                                Reschedule
                              </button>
                              <button
                                type="button"
                                onClick={() => updateAppointmentStatus(apt.id, 'cancelled')}
                                className="min-h-[40px] rounded-full border border-charcoal/20 px-3.5 py-2 text-xs font-medium text-charcoal/75"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteAppointment(apt.id)}
                            className="ml-auto min-h-[40px] px-2 text-xs text-charcoal/55 underline"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 2: SCAN BOOKING QR */}
        {activeTab === 'scanner' && (
          <BookingQrScanner
            appointments={appointments}
            getServiceById={getServiceById}
            getBarberById={getBarberById}
            formatMoney={formatMoney}
            onCheckIn={checkInAppointment}
          />
        )}

        {/* TAB 3: SHOP BOOKING QR CODE */}
        {activeTab === 'shop-qr' && (
          <div className="rounded-[28px] bg-white border border-forest/12 p-4 sm:p-10 shadow-[0_12px_36px_rgba(7,59,50,0.05)] grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-5">
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
                <span className="h-px w-8 bg-gold" aria-hidden="true" />
                Permanent Shop QR Code
              </div>
              <h2 className="font-editorial text-4xl font-medium text-forest leading-[1.08]">
                Place on your mirror, window, or front desk.
              </h2>
              <p className="text-sm leading-relaxed text-charcoal/75 max-w-lg">
                Customers who scan this QR code jump directly to <strong className="text-forest">{shop.name}&rsquo;s</strong> booking page to select a service, date, and time slot — then receive their own opaque booking token QR.
              </p>

              {/* Direct URL Display + Copy */}
              <div className="rounded-2xl bg-ivory/70 border border-forest/15 p-4 space-y-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-forest/70">
                  Direct Booking Link
                </p>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <code className="w-full sm:w-auto sm:flex-1 min-w-0 rounded-xl bg-white border border-forest/12 px-3.5 py-2.5 text-xs font-mono text-forest overflow-x-auto whitespace-nowrap no-scrollbar">
                    {shopBookingUrl}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyShopUrl}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-forest px-4 py-2.5 text-xs font-semibold text-ivory hover:bg-charcoal transition-colors"
                  >
                    {copiedUrl ? (
                      <>
                        <CheckCheck className="h-3.5 w-3.5 text-gold" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-gold" />
                        Copy URL
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <Button to="/shop/urban-cuts/book" variant="outline" size="md">
                  Open Booking Page
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="lg:col-span-6 flex justify-center">
              <div className="rounded-[24px] bg-ivory/65 border border-gold/45 p-4 sm:p-8 w-full max-w-sm">
                <ShopQrCode shop={shop} size={230} />
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: SIMPLE SERVICE MANAGEMENT */}
        {activeTab === 'services' && (
          <div className="rounded-[26px] bg-white border border-forest/12 shadow-[0_10px_30px_rgba(7,59,50,0.05)] overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-forest/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                  Quick Catalog Control
                </p>
                <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-forest leading-tight">
                  Service Management
                </h2>
                <p className="text-xs text-charcoal/65 mt-0.5">
                  Adjust prices, durations, or hide services from the booking page (saved in localStorage).
                </p>
              </div>
              <button
                type="button"
                onClick={resetServices}
                className="self-start sm:self-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-forest/20 bg-ivory/60 px-4 py-2 text-xs font-semibold text-forest hover:bg-ivory transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Defaults
              </button>
            </div>

            <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {shop.services.map((srv) => {
                const isActive = srv.active !== false;
                return (
                  <div
                    key={srv.id}
                    className={`rounded-2xl border p-4 space-y-3.5 transition-colors ${
                      isActive
                        ? 'bg-ivory/40 border-forest/12'
                        : 'bg-white border-dashed border-charcoal/25 opacity-75'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={srv.image}
                        alt={srv.name}
                        className="h-12 w-12 rounded-xl object-cover shrink-0 border border-forest/10"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-editorial text-xl font-medium text-forest leading-tight truncate">
                          {srv.name}
                        </p>
                        <p className="text-[11px] text-charcoal/60 capitalize">
                          {srv.category}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateService(srv.id, { active: !isActive })}
                        className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] border transition-colors ${
                          isActive
                            ? 'bg-forest text-ivory border-forest'
                            : 'bg-white text-charcoal/65 border-charcoal/25'
                        }`}
                      >
                        {isActive ? 'Active' : 'Hidden'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label
                          htmlFor={`srv-price-${srv.id}`}
                          className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-forest/75 mb-1"
                        >
                          Price ({shop.currencySymbol})
                        </label>
                        <input
                          id={`srv-price-${srv.id}`}
                          type="number"
                          min="0"
                          value={srv.price}
                          onChange={(e) =>
                            updateService(srv.id, { price: Number(e.target.value) })
                          }
                          className="w-full rounded-xl border border-forest/18 bg-white px-3 py-2 text-sm font-semibold text-forest tabular-nums focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/30"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`srv-dur-${srv.id}`}
                          className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-forest/75 mb-1"
                        >
                          Duration (min)
                        </label>
                        <input
                          id={`srv-dur-${srv.id}`}
                          type="number"
                          min="5"
                          max="240"
                          step="5"
                          value={srv.durationMinutes}
                          onChange={(e) =>
                            updateService(srv.id, {
                              durationMinutes: Number(e.target.value),
                            })
                          }
                          className="w-full rounded-xl border border-forest/18 bg-white px-3 py-2 text-sm font-semibold text-forest tabular-nums focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/30"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 5: APPOINTMENT HISTORY */}
        {activeTab === 'history' && (
          <div className="rounded-[26px] bg-white border border-forest/12 shadow-[0_10px_30px_rgba(7,59,50,0.05)] overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-forest/10 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                  Appointment Log
                </p>
                <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-forest leading-tight">
                  Appointment History
                </h2>
              </div>
              <span className="rounded-full bg-ivory px-3.5 py-1.5 text-xs font-semibold text-forest tabular-nums">
                {historyAppointments.length} total records
              </span>
            </div>

            {/* Mobile History Cards */}
            <div className="lg:hidden divide-y divide-forest/10">
              {historyAppointments.map((apt) => {
                const serviceNames = apt.serviceIds
                  .map((id) => getServiceById(id)?.name)
                  .filter(Boolean)
                  .join(', ');
                return (
                  <div key={apt.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-[11px] font-semibold text-forest">
                          {apt.reference} &middot; {apt.source}
                        </p>
                        <p className="font-semibold text-forest text-sm mt-0.5">
                          {apt.customerName}
                        </p>
                        <p className="text-charcoal/60 tabular-nums">{apt.customerPhone}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                            STATUS_STYLES[apt.status] || STATUS_STYLES.pending
                          }`}
                        >
                          {STATUS_LABELS[apt.status] || apt.status}
                        </span>
                        <span className="block text-[10px] text-charcoal/55 mt-1">
                          {getSlotState(apt).label}
                        </span>
                      </div>
                    </div>
                    <div className="rounded-xl bg-ivory/55 p-3 space-y-1 text-charcoal/80">
                      <p className="font-medium text-forest">{serviceNames}</p>
                      <p className="tabular-nums">
                        {formatReadableDate(apt.date, nowMs)} &middot;{' '}
                        {apt.endTime ? `${apt.time} – ${apt.endTime}` : apt.time}
                      </p>
                      <p className="text-[11px] text-charcoal/60 font-mono">
                        Token: {apt.token ? `${apt.token.slice(0, 12)}…` : '—'}
                        {apt.checkedInAt
                          ? ` · In ${new Date(apt.checkedInAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}`
                          : ''}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop History Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="bg-ivory/50 border-b border-forest/10 text-[10px] font-semibold uppercase tracking-[0.18em] text-forest/75">
                    <th className="py-3 px-5">Ref / Token</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Services</th>
                    <th className="py-3 px-4">Scheduled</th>
                    <th className="py-3 px-4">Check-In Time</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-forest/8 text-xs">
                  {historyAppointments.map((apt) => {
                    const serviceNames = apt.serviceIds
                      .map((id) => getServiceById(id)?.name)
                      .filter(Boolean)
                      .join(', ');
                    return (
                      <tr key={apt.id} className="hover:bg-ivory/25">
                        <td className="py-3.5 px-5 font-mono">
                          <span className="font-semibold text-forest block">
                            {apt.reference}
                          </span>
                          <span className="text-[10px] text-charcoal/50">
                            {apt.token ? `${apt.token.slice(0, 12)}…` : '—'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-forest">{apt.customerName}</p>
                          <p className="text-charcoal/60 tabular-nums">{apt.customerPhone}</p>
                        </td>
                        <td className="py-3.5 px-4 text-charcoal/85">{serviceNames}</td>
                        <td className="py-3.5 px-4 tabular-nums">
                          {formatReadableDate(apt.date, nowMs)} &middot;{' '}
                          {apt.endTime ? `${apt.time} – ${apt.endTime}` : apt.time}
                        </td>
                        <td className="py-3.5 px-4 tabular-nums text-charcoal/72">
                          {apt.checkedInAt
                            ? new Date(apt.checkedInAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-charcoal/72">{apt.source}</td>
                        <td className="py-3.5 px-5">
                          <span
                            className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                              STATUS_STYLES[apt.status] || STATUS_STYLES.pending
                            }`}
                          >
                            {STATUS_LABELS[apt.status] || apt.status}
                          </span>
                          <span className="block text-[10px] text-charcoal/55 mt-1 whitespace-nowrap">
                            {getSlotState(apt).label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Bottom Barber Load & Shop Info Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-[24px] bg-white border border-forest/10 p-6 space-y-4">
            <h2 className="font-editorial text-2xl font-medium text-forest inline-flex items-center gap-2">
              <Users className="h-5 w-5 text-gold" />
              Active Load by Barber
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {shop.barbers.map((barber) => {
                const count = appointments.filter(
                  (a) => a.barberId === barber.id && a.status !== 'cancelled'
                ).length;
                return (
                  <div
                    key={barber.id}
                    className="rounded-2xl bg-ivory/60 border border-forest/8 p-4 flex items-center gap-3"
                  >
                    <img
                      src={barber.image}
                      alt={barber.name}
                      className="h-12 w-12 rounded-full object-cover object-top border border-gold/50"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-forest truncate">
                        {barber.name}
                      </p>
                      <p className="text-xs text-charcoal/65 tabular-nums">
                        {count} active {count === 1 ? 'chair' : 'chairs'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-[24px] bg-forest text-ivory p-6 space-y-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
              QR Platform Architecture
            </p>
            <h2 className="font-editorial text-2xl font-medium">{shop.name}</h2>
            <p className="text-xs text-ivory/75">
              Permanent route: <span className="font-mono text-gold">/shop/{shop.slug}/book</span>
            </p>
            <p className="text-xs text-ivory/70 leading-relaxed">
              Opaque tokens &amp; local verification service are cleanly isolated in{' '}
              <span className="font-mono text-ivory/90">qrService.js</span> for drop-in backend replacement.
            </p>
          </div>
        </div>
      </main>

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Reschedule appointment"
        >
          <div
            className="absolute inset-0 bg-charcoal/55 backdrop-blur-[2px]"
            onClick={() => setRescheduleTarget(null)}
          />
          <form
            onSubmit={saveReschedule}
            className="relative z-10 w-full max-w-md rounded-[26px] bg-white p-6 sm:p-7 shadow-2xl border border-forest/15 space-y-5 animate-fade-up"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">
                  {rescheduleTarget.reference}
                </p>
                <h3 className="font-editorial text-3xl font-medium text-forest leading-tight">
                  Reschedule Guest
                </h3>
                <p className="text-xs text-charcoal/65 mt-0.5">
                  {rescheduleTarget.customerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-forest/15 text-forest"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest mb-1.5">
                  Date
                </label>
                <select
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="w-full rounded-xl border border-forest/20 bg-ivory/40 px-4 py-2.5 text-sm"
                >
                  {upcomingDates.map((d) => (
                    <option key={d.iso} value={d.iso}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest mb-1.5">
                  Time Slot
                </label>
                <select
                  value={rescheduleTime}
                  onChange={(e) => {
                    setRescheduleTime(e.target.value);
                    if (rescheduleError) setRescheduleError('');
                  }}
                  className="w-full rounded-xl border border-forest/20 bg-ivory/40 px-4 py-2.5 text-sm tabular-nums"
                >
                  {shop.booking.timeSlots.map((slot) => {
                    const check = getSlotAvailabilityFor({
                      dateISO: rescheduleDate,
                      startTimeLabel: slot,
                      durationMinutes: rescheduleTarget.totalDuration || 30,
                      barberId: rescheduleBarber,
                      excludeId: rescheduleTarget.id,
                    });
                    return (
                      <option key={slot} value={slot} disabled={!check.isAvailable}>
                        {check.isAvailable
                          ? `${slot} – ${check.window?.endTimeLabel}`
                          : `${slot} (${check.status === 'past' ? 'Past' : 'Overlap'})`}
                      </option>
                    );
                  })}
                </select>
                {rescheduleError && (
                  <p className="mt-2 text-xs font-medium text-forest bg-gold/25 rounded-lg px-3 py-2">
                    {rescheduleError}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest mb-1.5">
                  Barber
                </label>
                <select
                  value={rescheduleBarber}
                  onChange={(e) => setRescheduleBarber(e.target.value)}
                  className="w-full rounded-xl border border-forest/20 bg-ivory/40 px-4 py-2.5 text-sm"
                >
                  {shop.barbers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <Button variant="outline" size="md" onClick={() => setRescheduleTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md">
                Save Changes
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Add Walk-In Modal */}
      {walkInOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add walk-in appointment"
        >
          <div
            className="absolute inset-0 bg-charcoal/55 backdrop-blur-[2px]"
            onClick={() => setWalkInOpen(false)}
          />
          <form
            onSubmit={handleAddWalkIn}
            className="relative z-10 w-full max-w-md rounded-[26px] bg-white p-6 sm:p-7 shadow-2xl border border-forest/15 space-y-4 animate-fade-up max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">
                  Quick Chair Entry
                </p>
                <h3 className="font-editorial text-3xl font-medium text-forest leading-tight">
                  Add Walk-In Booking
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setWalkInOpen(false)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-forest/15 text-forest"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                placeholder="Customer name *"
                value={walkInName}
                onChange={(e) => setWalkInName(e.target.value)}
                className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm"
              />
              <input
                type="tel"
                placeholder="Phone number *"
                value={walkInPhone}
                onChange={(e) => setWalkInPhone(e.target.value)}
                className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm"
              />
              <input
                type="email"
                placeholder="Email (optional)"
                value={walkInEmail}
                onChange={(e) => setWalkInEmail(e.target.value)}
                className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm"
              />
              <select
                value={walkInService}
                onChange={(e) => setWalkInService(e.target.value)}
                className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm"
              >
                {shop.services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {formatMoney(s.price)} ({s.duration})
                  </option>
                ))}
              </select>
              <select
                value={walkInBarber}
                onChange={(e) => setWalkInBarber(e.target.value)}
                className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm"
              >
                {shop.barbers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={walkInDate}
                  onChange={(e) => setWalkInDate(e.target.value)}
                  className="rounded-xl border border-forest/20 bg-ivory/35 px-3 py-2.5 text-sm"
                >
                  {upcomingDates.map((d) => (
                    <option key={d.iso} value={d.iso}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <select
                  value={walkInTime}
                  onChange={(e) => {
                    setWalkInTime(e.target.value);
                    if (walkInError) setWalkInError('');
                  }}
                  className="rounded-xl border border-forest/20 bg-ivory/35 px-3 py-2.5 text-sm tabular-nums"
                >
                  {shop.booking.timeSlots.map((slot) => {
                    const srv = getServiceById(walkInService);
                    const check = getSlotAvailabilityFor({
                      dateISO: walkInDate,
                      startTimeLabel: slot,
                      durationMinutes: srv?.durationMinutes || 30,
                      barberId: walkInBarber,
                    });
                    return (
                      <option key={slot} value={slot} disabled={!check.isAvailable}>
                        {check.isAvailable
                          ? `${slot} – ${check.window?.endTimeLabel}`
                          : `${slot} (${check.status === 'past' ? 'Past' : 'Overlap'})`}
                      </option>
                    );
                  })}
                </select>
              </div>
              {walkInError && (
                <p className="text-xs font-medium text-forest bg-gold/25 rounded-lg px-3 py-2">
                  {walkInError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <Button variant="outline" size="md" onClick={() => setWalkInOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md">
                Confirm Walk-In
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
