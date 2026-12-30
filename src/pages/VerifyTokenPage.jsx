import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ShieldCheck,
  ArrowLeft,
  Info,
  Loader2,
  UserCheck,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import Button from '../components/common/Button';
import { useShop, formatReadableDate } from '../context/ShopContext';
import { api } from '../services/apiClient';
import { format24hTo12h } from '../services/availabilityService';

/**
 * Supports both `/verify/:token` and `/shop/:shopSlug/verify?token=...`.
 * Exposes ZERO personal customer information to anonymous/public scans.
 * If opened by an authenticated staff member, owner, or super_admin belonging
 * to the salon, verifies live against Django and offers one-tap Check In.
 */
export default function VerifyTokenPage() {
  const { shop, user, ownerMembership, staffMembership, formatMoney } = useShop();
  const params = useParams();
  const [searchParams] = useSearchParams();
  const token = params.token || searchParams.get('token') || '';
  const maskedToken =
    token.length > 10 ? `${token.slice(0, 6)}••••${token.slice(-4)}` : token || 'Opaque token';

  const canVerify = Boolean(
    user &&
      (user.role === 'super_admin' ||
        user.role === 'salon_owner' ||
        user.role === 'staff' ||
        ownerMembership ||
        staffMembership)
  );

  const [loading, setLoading] = useState(false);
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (!canVerify || !token) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    api
      .verifyBookingToken(token)
      .then((data) => {
        if (!cancelled) setBooking(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.detail || 'Could not verify booking token.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canVerify, token]);

  const handleCheckIn = async () => {
    if (!booking) return;
    setCheckingIn(true);
    setError('');
    setFeedback('');
    try {
      const updated = await api.checkInAppointment(booking.id, true);
      setBooking(updated);
      setFeedback('Customer checked in and added to live queue.');
    } catch (err) {
      setError(err?.detail || 'Check-in failed.');
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <section className="min-h-[75vh] pt-36 pb-20 bg-ivory flex items-center">
      <div className="mx-auto max-w-xl px-5 w-full">
        <div className="rounded-[28px] bg-white border border-forest/12 p-8 sm:p-10 shadow-[0_20px_54px_rgba(7,59,50,0.08)] text-center space-y-6">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-forest text-gold">
            <ShieldCheck className="h-7 w-7" />
          </span>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
              {booking?.salon_name || shop.name} &middot; {shop.platformName}
            </p>
            <h1 className="font-editorial text-4xl font-medium text-forest leading-tight">
              Booking Verification Token
            </h1>
            <p className="text-sm text-charcoal/74 leading-relaxed">
              This QR code contains only an opaque verification token — zero personal customer details are embedded inside it.
            </p>
          </div>

          <div className="rounded-2xl bg-ivory border border-forest/12 px-4 py-3 text-xs">
            <span className="text-charcoal/60 uppercase tracking-[0.14em] text-[10px] font-semibold block mb-1">
              Token Identifier
            </span>
            <span className="font-mono font-semibold text-forest">
              {canVerify ? token : maskedToken}
            </span>
          </div>

          {canVerify ? (
            <div className="space-y-4 text-left">
              {loading && (
                <div className="py-6 flex justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-gold" />
                </div>
              )}

              {error && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs text-amber-950 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {feedback && (
                <div className="rounded-xl bg-forest text-ivory px-4 py-3 text-xs flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-gold shrink-0" />
                  <span>{feedback}</span>
                </div>
              )}

              {booking && (
                <div className="rounded-2xl bg-ivory/60 border border-forest/15 p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-editorial text-2xl font-medium text-forest">
                      {booking.customer_name}
                    </span>
                    <span className="rounded-full bg-gold/25 border border-gold/45 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-forest">
                      {booking.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-charcoal/80">
                    <strong>{booking.service_name}</strong> ({booking.duration_snapshot} min) &middot;{' '}
                    {formatMoney(booking.price_snapshot)}
                  </p>
                  <p className="text-charcoal/70 tabular-nums">
                    {formatReadableDate(booking.local_date)} &middot;{' '}
                    {format24hTo12h(booking.local_start_time)} – {format24hTo12h(booking.local_end_time)}
                    {' · '}Barber: <strong>{booking.staff_name}</strong>
                  </p>

                  {booking.status === 'confirmed' && (
                    <Button
                      variant="primary"
                      size="lg"
                      disabled={checkingIn}
                      onClick={handleCheckIn}
                      className="w-full mt-2"
                    >
                      {checkingIn ? (
                        <Loader2 className="h-4 w-4 animate-spin text-gold" />
                      ) : (
                        <UserCheck className="h-4 w-4 text-gold" />
                      )}
                      Check In &amp; Add to Queue
                    </Button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-ivory/60 border border-gold/40 px-4 py-3 text-left flex items-start gap-2.5 text-xs text-charcoal/75">
              <Info className="h-4 w-4 text-gold shrink-0 mt-0.5" />
              <span>
                Present this QR code at the front desk. Authorized salon staff can sign in to verify and check you in.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {canVerify && (
              <Button to={user.role === 'staff' ? '/staff' : '/owner/dashboard'} variant="outline" size="md">
                Open Console
              </Button>
            )}
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-forest hover:text-charcoal px-3 py-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Shop Home
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
