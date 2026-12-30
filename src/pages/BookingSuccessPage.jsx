import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Check,
  Calendar,
  Clock,
  MapPin,
  Phone,
  Printer,
  User,
  Scissors,
  ArrowRight,
  LockKeyhole,
  ShieldCheck,
  FileDown,
} from 'lucide-react';
import Button from '../components/common/Button';
import BookingTokenQrCode from '../components/qr/BookingTokenQrCode';
import { useShop, formatReadableDate } from '../context/ShopContext';

const STATUS_LABELS = {
  pending: 'Pending Confirmation',
  confirmed: 'Confirmed',
  checked_in: 'Checked In',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export default function BookingSuccessPage() {
  const { shop, lastBooking, appointments, getServiceById, getBarberById, formatMoney } =
    useShop();
  const location = useLocation();

  const stateBooking = location.state?.booking || lastBooking;
  // Pull the latest persisted record when available so status updates reflect live
  const booking =
    stateBooking &&
    (appointments.find((a) => a.id === stateBooking.id) || stateBooking);

  if (!booking) {
    return (
      <section className="min-h-[70vh] pt-36 pb-20 bg-ivory flex items-center">
        <div className="mx-auto max-w-xl px-5 text-center space-y-5">
          <h1 className="font-editorial text-4xl sm:text-5xl font-medium text-forest">
            No recent booking found.
          </h1>
          <p className="text-sm text-charcoal/72 leading-relaxed">
            Reserve a chair at {shop.name} to receive your booking reference and opaque QR verification token.
          </p>
          <div className="pt-2">
            <Button to="/shop/urban-cuts/book" variant="primary" size="lg">
              Book an Appointment
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const barber = getBarberById(booking.barberId);
  const serviceList = booking.serviceIds
    .map((id) => getServiceById(id))
    .filter(Boolean);

  const primaryServiceSummary = serviceList.map((s) => s.name).join(', ');

  const handleSaveTokenFile = () => {
    const content = [
      `${shop.name} — Booking Token`,
      `Reference: ${booking.reference}`,
      `Status: ${STATUS_LABELS[booking.status] || booking.status}`,
      `Service: ${primaryServiceSummary}`,
      `Date: ${booking.date}`,
      `Time: ${booking.endTime ? `${booking.time} – ${booking.endTime} IST` : booking.time} (${booking.totalDuration} min)`,
      `Opaque Verification Token: ${booking.token || booking.reference}`,
      `Address: ${shop.contact.addressLine1}, ${shop.contact.cityStateZip}`,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `urban-cuts-token-${booking.reference}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="pt-24 pb-14 sm:pt-36 lg:pb-24 bg-ivory min-h-[82vh]">
      <div className="mx-auto max-w-4xl px-4 sm:px-8">
        <div className="rounded-[24px] sm:rounded-[30px] bg-white border border-forest/12 overflow-hidden shadow-[0_24px_60px_rgba(7,59,50,0.10)] animate-fade-up">
          {/* Forest Green Confirmation Banner */}
          <div className="bg-forest text-ivory px-5 py-7 sm:px-10 sm:py-9 text-center space-y-2.5 sm:space-y-3">
            <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-gold text-forest shadow-lg">
              <Check className="h-7 w-7 stroke-[2.8]" />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold">
              Reference &middot; {booking.reference}
            </p>
            <h1 className="font-editorial text-4xl sm:text-5xl font-medium leading-tight">
              You&rsquo;re booked, {booking.customerName.split(' ')[0]}.
            </h1>
            <p className="text-sm text-ivory/76 max-w-md mx-auto">
              Show your booking token QR at <strong className="text-ivory">{shop.name}</strong> when you arrive. Pay directly in the shop after your visit.
            </p>
          </div>

          {/* Two-Column Receipt + Booking Token QR */}
          <div className="p-4 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 items-start">
            {/* Left: Booking Details */}
            <div className="lg:col-span-7 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pb-6 border-b border-forest/10 text-sm">
                <div className="flex items-start gap-3">
                  <Calendar className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-charcoal/55">
                      Date
                    </p>
                    <p className="font-semibold text-forest mt-0.5">
                      {formatReadableDate(booking.date)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Clock className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-charcoal/55">
                      Time &amp; Duration
                    </p>
                    <p className="font-semibold text-forest tabular-nums mt-0.5">
                      {booking.endTime
                        ? `${booking.time} – ${booking.endTime} IST`
                        : booking.time}{' '}
                      ({booking.totalDuration} min)
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <User className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-charcoal/55">
                      Barber
                    </p>
                    <p className="font-semibold text-forest mt-0.5">
                      {barber ? barber.name : 'Assigned Barber'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Scissors className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-charcoal/55">
                      Status
                    </p>
                    <span className="mt-1 inline-flex whitespace-nowrap items-center rounded-full bg-gold/25 border border-gold/45 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-forest">
                      {STATUS_LABELS[booking.status] || booking.status}
                    </span>
                  </div>
                </div>
              </div>

              {/* Services Breakdown */}
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-charcoal/55 mb-3">
                  Services Reserved
                </p>
                <ul className="divide-y divide-forest/8 rounded-2xl border border-forest/10 bg-ivory/40 px-4">
                  {serviceList.map((srv) => (
                    <li
                      key={srv.id}
                      className="py-3 flex items-center justify-between gap-4 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-forest">{srv.name}</p>
                        <p className="text-xs text-charcoal/60">{srv.durationLabel || srv.duration}</p>
                      </div>
                      <span className="font-semibold text-forest tabular-nums">
                        {formatMoney(srv.price)}
                      </span>
                    </li>
                  ))}
                  <li className="py-3.5 flex items-center justify-between gap-4">
                    <span className="text-xs font-semibold uppercase tracking-[0.16em] text-charcoal/70">
                      Total Due In Shop
                    </span>
                    <span className="font-editorial text-3xl font-semibold text-forest tabular-nums">
                      {formatMoney(booking.totalPrice)}
                    </span>
                  </li>
                </ul>
              </div>

              {/* Guest + Shop Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-charcoal/74 bg-ivory/45 rounded-2xl p-4 border border-forest/8">
                <div className="space-y-1">
                  <p className="font-semibold uppercase tracking-[0.14em] text-forest">
                    Guest
                  </p>
                  <p>{booking.customerName}</p>
                  <p className="tabular-nums">{booking.customerPhone}</p>
                  {booking.customerEmail && <p>{booking.customerEmail}</p>}
                </div>
                <div className="space-y-1">
                  <p className="font-semibold uppercase tracking-[0.14em] text-forest inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-gold" /> Location
                  </p>
                  <p>{shop.contact.addressLine1}</p>
                  <p>{shop.contact.cityStateZip}</p>
                  <p className="inline-flex items-center gap-1 tabular-nums">
                    <Phone className="h-3 w-3 text-gold" />
                    {shop.contact.phone}
                  </p>
                </div>
                {booking.notes && (
                  <div className="sm:col-span-2 pt-2 border-t border-forest/10">
                    <p className="font-semibold uppercase tracking-[0.14em] text-forest mb-0.5">
                      Notes
                    </p>
                    <p>{booking.notes}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Opaque Booking Verification Token QR */}
            <aside className="lg:col-span-5 rounded-[24px] bg-ivory/60 border border-gold/45 p-4 sm:p-6 flex flex-col items-center text-center space-y-4">
              <BookingTokenQrCode
                shop={shop}
                booking={booking}
                serviceSummary={primaryServiceSummary}
                size={240}
              />

              <button
                type="button"
                onClick={handleSaveTokenFile}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-full border border-forest/25 bg-white px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-forest hover:bg-ivory transition-colors print:hidden"
              >
                <FileDown className="h-3.5 w-3.5 text-gold shrink-0" />
                Save Token (.txt)
              </button>

              <div className="w-full pt-3 border-t border-forest/10 space-y-2 text-[11px] text-charcoal/68">
                <p className="inline-flex items-center justify-center gap-1.5 font-medium text-forest">
                  <ShieldCheck className="h-3.5 w-3.5 text-gold shrink-0" />
                  Privacy-safe opaque token (no personal info in QR)
                </p>
                <p className="font-mono text-[10px] text-charcoal/52 break-all">
                  {booking.token}
                </p>
                <p className="text-[10px] text-charcoal/52 leading-relaxed">
                  Demo verification checks local browser records only.
                </p>
              </div>
            </aside>
          </div>

          {/* Footer Actions */}
          <div className="px-4 pb-6 sm:px-10 sm:pb-10 pt-2 border-t border-forest/10 space-y-4 print:hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4">
              <div className="flex flex-col min-[380px]:flex-row items-stretch min-[380px]:items-center gap-2.5">
                <Button to="/" variant="primary" size="md" className="min-h-[44px]">
                  Back to Home
                </Button>
                <Button to="/shop/urban-cuts/book" variant="outline" size="md" className="min-h-[44px]">
                  Book Another
                </Button>
              </div>

              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full border border-forest/25 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-forest hover:bg-ivory transition-colors"
              >
                <Printer className="h-4 w-4 text-gold shrink-0" />
                Print Booking Token
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-charcoal/58">
              <span>Test scanning or entering {booking.reference} inside the Owner Dashboard.</span>
              <Link
                to="/owner/login"
                className="inline-flex items-center gap-1 font-semibold text-forest hover:text-charcoal"
              >
                <LockKeyhole className="h-3.5 w-3.5 text-gold" />
                Owner Portal
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
