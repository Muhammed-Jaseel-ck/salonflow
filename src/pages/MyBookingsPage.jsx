import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  QrCode,
  Search,
  X,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import SectionHeading from '../components/common/SectionHeading';
import Button from '../components/common/Button';
import BookingTokenQrCode from '../components/qr/BookingTokenQrCode';
import { useShop, formatReadableDate } from '../context/ShopContext';
import { api } from '../services/apiClient';
import { format24hTo12h } from '../services/availabilityService';

const STATUS_BADGE = {
  confirmed: 'bg-forest text-ivory border-forest',
  checked_in: 'bg-gold text-forest border-gold',
  in_progress: 'bg-emerald-700 text-white border-emerald-700',
  completed: 'bg-ivory text-forest border-forest/25',
  cancelled: 'bg-white text-charcoal/55 border-charcoal/20 line-through',
  rejected: 'bg-white text-charcoal/55 border-charcoal/20',
  no_show: 'bg-charcoal text-ivory border-charcoal',
};

/**
 * Public Guest Booking Lookup page — NO login or signup required.
 * Customers can view recent bookings saved on this device or look up / cancel
 * any booking by providing BOTH their Booking Token (SF-...) and Phone Number.
 */
export default function MyBookingsPage() {
  const { shop, guestBookings, saveGuestBooking, formatMoney } = useShop();

  const [lookupToken, setLookupToken] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookedUpBooking, setLookedUpBooking] = useState(null);

  const [expandedQrId, setExpandedQrId] = useState(null);
  const [refreshingToken, setRefreshingToken] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelPhone, setCancelPhone] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const handleRefreshBooking = async (appt) => {
    const phone = appt.customer_phone || lookupPhone.trim();
    if (!appt?.booking_token || !phone) {
      setError('Enter your token and phone number above to refresh status.');
      return;
    }
    setRefreshingToken(appt.booking_token);
    setError('');
    setFeedback('');
    try {
      const fresh = await api.guestLookupAppointment({
        booking_token: appt.booking_token,
        customer_phone: phone,
      });
      saveGuestBooking(fresh);
      if (lookedUpBooking?.booking_token === fresh.booking_token) {
        setLookedUpBooking(fresh);
      }
      setFeedback(`Updated status for ${fresh.booking_token}: ${String(fresh.status).replace('_', ' ')}.`);
    } catch (err) {
      setError(err?.detail || 'Could not refresh booking status.');
    } finally {
      setRefreshingToken('');
    }
  };

  const handleLookup = async (e) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    if (!lookupToken.trim() || lookupPhone.replace(/\D/g, '').length < 7) {
      setError('Enter both your booking token (e.g. SF-XXXXXXXX) and phone number.');
      return;
    }
    setLookingUp(true);
    try {
      const booking = await api.guestLookupAppointment({
        booking_token: lookupToken.trim(),
        customer_phone: lookupPhone.trim(),
      });
      setLookedUpBooking(booking);
      saveGuestBooking(booking);
      setExpandedQrId(booking.booking_token);
      setFeedback(`Found booking ${booking.booking_token}.`);
    } catch (err) {
      setLookedUpBooking(null);
      setError(err?.detail || 'No booking matches that token and phone number.');
    } finally {
      setLookingUp(false);
    }
  };

  const confirmCancel = async (e) => {
    e.preventDefault();
    if (!cancelTarget) return;
    const phoneToVerify = cancelPhone.trim() || cancelTarget.customer_phone || lookupPhone.trim();
    if (phoneToVerify.replace(/\D/g, '').length < 7) {
      setCancelError('Please enter the phone number used when booking.');
      return;
    }
    setActionLoading(true);
    setCancelError('');
    setError('');
    setFeedback('');
    try {
      const updated = await api.guestCancelAppointment({
        booking_token: cancelTarget.booking_token,
        customer_phone: phoneToVerify,
        reason: cancelReason.trim(),
      });
      saveGuestBooking(updated);
      if (lookedUpBooking?.booking_token === updated.booking_token) {
        setLookedUpBooking(updated);
      }
      setFeedback(`Booking ${updated.booking_token} cancelled and slot released.`);
      setCancelTarget(null);
      setCancelReason('');
      setCancelPhone('');
      setCancelError('');
    } catch (err) {
      setCancelError(err?.detail || 'Could not cancel booking.');
    } finally {
      setActionLoading(false);
    }
  };

  // Show looked-up booking at top + any other bookings saved on this browser
  const displayedBookings = [];
  const seen = new Set();
  if (lookedUpBooking?.booking_token) {
    displayedBookings.push(lookedUpBooking);
    seen.add(lookedUpBooking.booking_token);
  }
  (guestBookings || []).forEach((b) => {
    if (b?.booking_token && !seen.has(b.booking_token)) {
      displayedBookings.push(b);
      seen.add(b.booking_token);
    }
  });

  return (
    <>
      <section className="pt-28 pb-10 sm:pt-36 sm:pb-12 bg-forest text-ivory">
        <div className="mx-auto max-w-5xl px-4 sm:px-8 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <SectionHeading
            eyebrow="No Account Required"
            tone="light"
            title="Track Your Booking"
            subtitle="Enter your booking token and phone number to view your QR pass, check status, or cancel an appointment."
          />
          <Button to="/book" variant="gold" size="md">
            <Plus className="h-4 w-4" />
            New Booking
          </Button>
        </div>
      </section>

      <section className="py-10 sm:py-14 bg-ivory min-h-[60vh]">
        <div className="mx-auto max-w-5xl px-4 sm:px-8 space-y-8">
          {/* Guest Token + Phone Lookup Card */}
          <form
            onSubmit={handleLookup}
            className="rounded-[26px] bg-white border border-forest/12 p-5 sm:p-7 shadow-[0_10px_28px_rgba(7,59,50,0.05)] space-y-4"
          >
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                Find Any Reservation
              </p>
              <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-forest">
                Booking Lookup
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label htmlFor="guest-token" className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1">
                  Booking Token *
                </label>
                <input
                  id="guest-token"
                  type="text"
                  required
                  value={lookupToken}
                  onChange={(e) => setLookupToken(e.target.value)}
                  placeholder="SF-XXXXXXXX"
                  className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm font-mono text-forest focus:border-forest focus:bg-white focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="guest-phone" className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1">
                  Phone Number *
                </label>
                <input
                  id="guest-phone"
                  type="tel"
                  required
                  value={lookupPhone}
                  onChange={(e) => setLookupPhone(e.target.value)}
                  placeholder="+91 98111 11001"
                  className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm focus:border-forest focus:bg-white focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3 flex items-end">
                <Button type="submit" variant="primary" size="md" disabled={lookingUp} className="w-full min-h-[44px]">
                  {lookingUp ? (
                    <Loader2 className="h-4 w-4 animate-spin text-gold" />
                  ) : (
                    <>
                      <Search className="h-4 w-4 text-gold" />
                      Find Booking
                    </>
                  )}
                </Button>
              </div>
            </div>
          </form>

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

          {/* Recent Bookings Saved on This Device / Lookup Result */}
          <div className="space-y-4">
            <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-forest">
              {displayedBookings.length > 0 ? 'Your Bookings on This Device' : 'No Recent Bookings'}
            </h2>

            {displayedBookings.length === 0 ? (
              <div className="rounded-[26px] bg-white border border-forest/12 p-10 text-center space-y-4">
                <p className="text-sm text-charcoal/65 max-w-md mx-auto">
                  Book an appointment directly with your name and phone number — or look up an existing reservation using your token above.
                </p>
                <Button to="/book" variant="primary" size="md">
                  Book Your Chair
                </Button>
              </div>
            ) : (
              displayedBookings.map((appt) => {
                const isQrOpen = expandedQrId === appt.booking_token;
                const canCancel = appt.status === 'confirmed';
                return (
                  <article
                    key={appt.booking_token}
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
                            {String(appt.status || 'confirmed').replace('_', ' ')}
                          </span>
                          <span className="text-xs text-charcoal/60">{appt.salon_name || shop.name}</span>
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
                          <span>
                            Barber: <strong className="text-forest">{appt.staff_name}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-editorial text-2xl font-semibold text-forest tabular-nums mr-2">
                          {formatMoney(appt.price_snapshot)}
                        </span>
                        <button
                          type="button"
                          disabled={refreshingToken === appt.booking_token}
                          onClick={() => handleRefreshBooking(appt)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-forest/20 bg-white px-3.5 py-2 text-xs font-semibold text-forest hover:bg-ivory disabled:opacity-60"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 text-gold ${
                              refreshingToken === appt.booking_token ? 'animate-spin' : ''
                            }`}
                          />
                          Refresh
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedQrId(isQrOpen ? null : appt.booking_token)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-forest px-4 py-2 text-xs font-semibold text-ivory hover:bg-charcoal"
                        >
                          <QrCode className="h-3.5 w-3.5 text-gold" />
                          {isQrOpen ? 'Hide QR' : 'Show QR'}
                        </button>
                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelTarget(appt);
                              setCancelPhone(appt.customer_phone || lookupPhone || '');
                              setCancelReason('');
                              setCancelError('');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-charcoal/20 px-3.5 py-2 text-xs font-semibold text-charcoal/75 hover:border-charcoal"
                          >
                            <X className="h-3.5 w-3.5" />
                            Cancel
                          </button>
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
              })
            )}
          </div>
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
                Phone Number (verification) *
              </label>
              <input
                type="tel"
                required
                value={cancelPhone}
                onChange={(e) => setCancelPhone(e.target.value)}
                placeholder="+91 98111 11001"
                className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm"
              />
            </div>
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
            {cancelError && (
              <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs text-amber-950">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{cancelError}</span>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="md" onClick={() => { setCancelTarget(null); setCancelError(''); }}>
                Keep Booking
              </Button>
              <Button type="submit" variant="primary" size="md" disabled={actionLoading}>
                {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm Cancel'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
