import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  QrCode,
  RefreshCw,
  X,
  CalendarClock,
  AlertCircle,
  Loader2,
  CheckCircle2,
  LogOut,
  Plus,
} from 'lucide-react';
import SectionHeading from '../components/common/SectionHeading';
import Button from '../components/common/Button';
import BookingTokenQrCode from '../components/qr/BookingTokenQrCode';
import { useShop, formatReadableDate, getUpcomingDates } from '../context/ShopContext';
import { api } from '../services/apiClient';
import { fetchLiveAvailability, format24hTo12h } from '../services/availabilityService';

const STATUS_BADGE = {
  confirmed: 'bg-forest text-ivory border-forest',
  checked_in: 'bg-gold text-forest border-gold',
  in_progress: 'bg-emerald-700 text-white border-emerald-700',
  completed: 'bg-ivory text-forest border-forest/25',
  cancelled: 'bg-white text-charcoal/55 border-charcoal/20 line-through',
  rejected: 'bg-white text-charcoal/55 border-charcoal/20',
  no_show: 'bg-charcoal text-ivory border-charcoal',
};

export default function MyBookingsPage() {
  const { shop, user, logout, formatMoney } = useShop();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('upcoming');
  const [expandedQrId, setExpandedQrId] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlots, setRescheduleSlots] = useState([]);
  const [loadingRescheduleSlots, setLoadingRescheduleSlots] = useState(false);
  const [selectedNewSlot, setSelectedNewSlot] = useState(null);

  const upcomingDates = getUpcomingDates(10);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.listMyAppointments();
      setBookings(Array.isArray(data) ? data : data?.results || []);
    } catch (err) {
      setError(err?.detail || 'Could not load your bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const loadRescheduleSlots = useCallback(async (appt, targetDate) => {
    if (!appt || !targetDate) return;
    setLoadingRescheduleSlots(true);
    try {
      const data = await fetchLiveAvailability({
        salonId: appt.salon_id,
        serviceId: appt.service_id,
        date: targetDate,
      });
      setRescheduleSlots(data.slots || []);
      setSelectedNewSlot(null);
    } catch {
      setRescheduleSlots([]);
    } finally {
      setLoadingRescheduleSlots(false);
    }
  }, []);

  const openReschedule = (appt) => {
    const defaultDate = upcomingDates[0]?.iso || appt.local_date;
    setRescheduleTarget(appt);
    setRescheduleDate(defaultDate);
    setError('');
    loadRescheduleSlots(appt, defaultDate);
  };

  const confirmCancel = async (e) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setActionLoading(true);
    setError('');
    try {
      await api.cancelAppointment(cancelTarget.id, cancelReason);
      setFeedback(`Booking ${cancelTarget.booking_token} cancelled.`);
      setCancelTarget(null);
      setCancelReason('');
      await loadBookings();
    } catch (err) {
      setError(err?.detail || 'Could not cancel booking.');
    } finally {
      setActionLoading(false);
    }
  };

  const confirmReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleTarget || !selectedNewSlot) return;
    setActionLoading(true);
    setError('');
    try {
      await api.rescheduleAppointment(rescheduleTarget.id, {
        start_at: selectedNewSlot.start_at,
        staff_id: selectedNewSlot.staff_id,
      });
      setFeedback(`Booking ${rescheduleTarget.booking_token} rescheduled successfully.`);
      setRescheduleTarget(null);
      await loadBookings();
    } catch (err) {
      setError(err?.detail || 'Could not reschedule. Slot may have been taken.');
      await loadRescheduleSlots(rescheduleTarget, rescheduleDate);
    } finally {
      setActionLoading(false);
    }
  };

  const upcomingList = bookings.filter((b) =>
    ['confirmed', 'checked_in', 'in_progress'].includes(b.status)
  );
  const pastList = bookings.filter((b) =>
    ['completed', 'cancelled', 'rejected', 'no_show'].includes(b.status)
  );
  const visible = tab === 'upcoming' ? upcomingList : pastList;

  return (
    <>
      <section className="pt-28 pb-10 sm:pt-36 sm:pb-12 bg-forest text-ivory">
        <div className="mx-auto max-w-6xl px-4 sm:px-8 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <SectionHeading
            eyebrow={`Customer Portal · ${user?.name || ''}`}
            tone="light"
            title="My Bookings"
            subtitle="Inspect your QR check-in passes, reschedule to new live slots, or cancel upcoming appointments."
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <Button to="/book" variant="gold" size="md">
              <Plus className="h-4 w-4" />
              New Booking
            </Button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-full border border-ivory/25 px-4 py-2.5 text-xs font-semibold text-ivory hover:border-gold hover:text-gold"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </section>

      <section className="py-10 sm:py-14 bg-ivory min-h-[60vh]">
        <div className="mx-auto max-w-6xl px-4 sm:px-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex gap-1.5 rounded-2xl bg-white border border-forest/12 p-1.5">
              <button
                type="button"
                onClick={() => setTab('upcoming')}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                  tab === 'upcoming' ? 'bg-forest text-ivory' : 'text-charcoal/70 hover:text-forest'
                }`}
              >
                Upcoming ({upcomingList.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('past')}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                  tab === 'past' ? 'bg-forest text-ivory' : 'text-charcoal/70 hover:text-forest'
                }`}
              >
                Past &amp; Cancelled ({pastList.length})
              </button>
            </div>
            <button
              type="button"
              onClick={loadBookings}
              className="inline-flex items-center gap-1.5 rounded-full border border-forest/20 bg-white px-4 py-2 text-xs font-semibold text-forest hover:bg-ivory"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-gold ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {feedback && (
            <div className="flex items-center gap-2 rounded-2xl bg-forest text-ivory px-4 py-3 text-xs">
              <CheckCircle2 className="h-4 w-4 text-gold shrink-0" />
              <span>{feedback}</span>
            </div>
          )}
          {error && (
            <div className="flex items-center gap-2 rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs text-amber-950">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-forest">
              <Loader2 className="h-7 w-7 animate-spin text-gold" />
              <span className="text-xs">Loading your reservations...</span>
            </div>
          ) : visible.length === 0 ? (
            <div className="rounded-[26px] bg-white border border-forest/12 p-12 text-center space-y-4">
              <h2 className="font-editorial text-3xl text-forest">
                {tab === 'upcoming' ? 'No upcoming reservations.' : 'No past appointments yet.'}
              </h2>
              <p className="text-sm text-charcoal/65 max-w-md mx-auto">
                Reserve a duration-locked chair online and your booking pass will appear right here.
              </p>
              <Button to="/book" variant="primary" size="md">
                Book Your Chair
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {visible.map((appt) => {
                const isQrOpen = expandedQrId === appt.id;
                const canModify = appt.status === 'confirmed';
                return (
                  <article
                    key={appt.id}
                    className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-6 shadow-[0_8px_24px_rgba(7,59,50,0.04)] space-y-4"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-forest bg-ivory px-2.5 py-0.5 rounded-full border border-forest/12">
                            {appt.booking_token}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                              STATUS_BADGE[appt.status] || STATUS_BADGE.confirmed
                            }`}
                          >
                            {appt.status.replace('_', ' ')}
                          </span>
                          <span className="text-xs text-charcoal/60">{appt.salon_name}</span>
                        </div>
                        <h3 className="font-editorial text-2xl sm:text-3xl font-medium text-forest">
                          {appt.service_name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-charcoal/72 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-gold" />
                            {formatReadableDate(appt.local_date)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-gold" />
                            {format24hTo12h(appt.local_start_time)} – {format24hTo12h(appt.local_end_time)} ({appt.duration_snapshot}m)
                          </span>
                          <span>Barber: <strong className="text-forest">{appt.staff_name}</strong></span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-editorial text-2xl font-semibold text-forest tabular-nums mr-2">
                          {formatMoney(appt.price_snapshot)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpandedQrId(isQrOpen ? null : appt.id)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-forest px-4 py-2 text-xs font-semibold text-ivory hover:bg-charcoal"
                        >
                          <QrCode className="h-3.5 w-3.5 text-gold" />
                          {isQrOpen ? 'Hide QR' : 'Show QR'}
                        </button>
                        {canModify && (
                          <>
                            <button
                              type="button"
                              onClick={() => openReschedule(appt)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-forest/25 bg-ivory/60 px-3.5 py-2 text-xs font-semibold text-forest hover:bg-ivory"
                            >
                              <CalendarClock className="h-3.5 w-3.5 text-gold" />
                              Reschedule
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCancelTarget(appt);
                                setCancelReason('');
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full border border-charcoal/20 px-3.5 py-2 text-xs font-semibold text-charcoal/75 hover:border-charcoal"
                            >
                              <X className="h-3.5 w-3.5" />
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {isQrOpen && (
                      <div className="pt-4 border-t border-forest/10 flex justify-center">
                        <BookingTokenQrCode
                          shop={shop}
                          booking={appt}
                          serviceSummary={appt.service_name}
                          size={200}
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Cancel Confirmation Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-charcoal/55 backdrop-blur-[2px]" onClick={() => setCancelTarget(null)} />
          <form onSubmit={confirmCancel} className="relative z-10 w-full max-w-md rounded-[26px] bg-white p-6 shadow-2xl border border-forest/15 space-y-4">
            <h3 className="font-editorial text-3xl font-medium text-forest">Cancel Booking?</h3>
            <p className="text-xs text-charcoal/70">
              Cancel <strong>{cancelTarget.service_name}</strong> ({cancelTarget.booking_token}) on{' '}
              {formatReadableDate(cancelTarget.local_date)} at {format24hTo12h(cancelTarget.local_start_time)}.
            </p>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1">
                Reason (Optional)
              </label>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Schedule changed"
                className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="md" onClick={() => setCancelTarget(null)}>
                Keep Booking
              </Button>
              <Button type="submit" variant="primary" size="md" disabled={actionLoading}>
                {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm Cancel'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-charcoal/55 backdrop-blur-[2px]" onClick={() => setRescheduleTarget(null)} />
          <form onSubmit={confirmReschedule} className="relative z-10 w-full max-w-lg rounded-[26px] bg-white p-6 shadow-2xl border border-forest/15 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Reschedule</p>
                <h3 className="font-editorial text-3xl font-medium text-forest">
                  {rescheduleTarget.service_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="h-9 w-9 rounded-full border border-forest/15 inline-flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {upcomingDates.map((d) => (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => {
                    setRescheduleDate(d.iso);
                    loadRescheduleSlots(rescheduleTarget, d.iso);
                  }}
                  className={`shrink-0 rounded-xl border px-3 py-2 text-center text-xs ${
                    rescheduleDate === d.iso
                      ? 'bg-forest text-ivory border-forest'
                      : 'bg-ivory/50 border-forest/12 text-charcoal'
                  }`}
                >
                  <span className="block text-[10px] uppercase">{d.dayShort}</span>
                  <span className="font-bold">{d.dayNum}</span>
                </button>
              ))}
            </div>

            {loadingRescheduleSlots ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-gold" />
              </div>
            ) : rescheduleSlots.length === 0 ? (
              <p className="text-xs text-charcoal/65 text-center py-6 bg-ivory/50 rounded-xl">
                No slots open on this date. Pick another date above.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto">
                {rescheduleSlots.map((slot) => {
                  const active =
                    selectedNewSlot?.start_at === slot.start_at &&
                    selectedNewSlot?.staff_id === slot.staff_id;
                  return (
                    <button
                      key={`${slot.start_at}-${slot.staff_id}`}
                      type="button"
                      onClick={() => setSelectedNewSlot(slot)}
                      className={`rounded-xl border p-2 text-left text-xs ${
                        active
                          ? 'bg-forest text-ivory border-forest'
                          : 'bg-white border-forest/18 text-forest hover:bg-ivory/50'
                      }`}
                    >
                      <span className="block font-semibold tabular-nums">{format24hTo12h(slot.start)}</span>
                      <span className={`block text-[10px] truncate ${active ? 'text-gold' : 'text-charcoal/60'}`}>
                        {slot.staff_name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="md" onClick={() => setRescheduleTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" disabled={!selectedNewSlot || actionLoading}>
                {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm New Time'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
