import React, { useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { QrCode, UserCheck, Clock, CheckCircle2, AlertCircle, Loader2, ArrowLeft } from 'lucide-react';
import Button from '../components/common/Button';
import { useShop } from '../context/ShopContext';
import { api } from '../services/apiClient';

/**
 * Protected Staff Attendance QR Check-In Landing (`/staff/attendance-checkin?salon=...&token=...`).
 * Enforces authentication first: unauthenticated scans redirect to login preserving query params.
 * Once authenticated as active staff, allows one-tap QR or Manual check-in/out.
 */
export default function StaffAttendanceCheckInPage() {
  const { user, authLoading, shop } = useShop();
  const [searchParams] = useSearchParams();
  const location = useLocation();

  const salonSlug = searchParams.get('salon') || shop.slug || 'urban-cuts';
  const qrToken = searchParams.get('token') || '';

  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  if (authLoading) {
    return (
      <div className="min-h-screen bg-ivory flex items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-gold" />
      </div>
    );
  }

  if (!user) {
    const nextPath = `${location.pathname}${location.search}`;
    return <Navigate to={`/owner/login?next=${encodeURIComponent(nextPath)}`} replace />;
  }

  const handleCheckIn = async (source) => {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const data = await api.attendanceCheckIn({
        salon_slug: salonSlug,
        source,
        qr_token: source === 'qr' ? qrToken : '',
      });
      setResult({
        type: 'check_in',
        message: `Shift check-in recorded (${data.status.toUpperCase()}) at ${new Date(
          data.check_in_at
        ).toLocaleTimeString()}.`,
      });
    } catch (err) {
      if (err?.code === 'staff_profile_required' || err?.status === 403) {
        setError(
          'Your signed-in account does not have an active staff profile at this salon. Sign in with a staff account to clock in.'
        );
      } else {
        setError(err?.detail || 'Attendance check-in failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async () => {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const data = await api.attendanceCheckOut({ salon_slug: salonSlug });
      setResult({
        type: 'check_out',
        message: `Shift check-out recorded at ${new Date(data.check_out_at).toLocaleTimeString()}.`,
      });
    } catch (err) {
      setError(err?.detail || 'Attendance check-out failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-[28px] bg-white border border-forest/12 p-7 sm:p-9 shadow-[0_20px_54px_rgba(7,59,50,0.09)] space-y-6 text-center">
        <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-forest text-gold">
          <QrCode className="h-7 w-7" />
        </span>

        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold">
            Authenticated Staff Attendance
          </p>
          <h1 className="font-editorial text-4xl font-medium text-forest">
            Shift Check-In / Out
          </h1>
          <p className="text-xs text-charcoal/70">
            Signed in as <strong className="text-forest">{user.name}</strong> &middot; Salon:{' '}
            <strong className="text-forest">{salonSlug}</strong>
          </p>
        </div>

        {result && (
          <div className="rounded-2xl bg-forest text-ivory px-4 py-3.5 text-xs flex items-center gap-2 text-left">
            <CheckCircle2 className="h-4 w-4 text-gold shrink-0" />
            <span>{result.message}</span>
          </div>
        )}

        {error && (
          <div className="rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3.5 text-xs text-amber-950 flex items-center gap-2 text-left">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-3">
          {qrToken && (
            <Button
              variant="primary"
              size="lg"
              disabled={busy}
              onClick={() => handleCheckIn('qr')}
              className="w-full min-h-[48px]"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin text-gold" /> : <UserCheck className="h-4 w-4 text-gold" />}
              One-Tap QR Check-In
            </Button>
          )}
          <Button
            variant={qrToken ? 'outline' : 'primary'}
            size="lg"
            disabled={busy}
            onClick={() => handleCheckIn('manual')}
            className="w-full min-h-[48px]"
          >
            <UserCheck className="h-4 w-4" />
            Manual Check-In
          </Button>
          <Button
            variant="gold"
            size="lg"
            disabled={busy}
            onClick={handleCheckOut}
            className="w-full min-h-[48px]"
          >
            <Clock className="h-4 w-4" />
            Check Out Shift
          </Button>
        </div>

        <Link
          to={
            user.role === 'super_admin'
              ? '/admin'
              : user.role === 'salon_owner'
              ? '/owner/dashboard'
              : '/staff'
          }
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-forest hover:text-charcoal"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {user.role === 'super_admin'
            ? 'Back to Admin'
            : user.role === 'salon_owner'
            ? 'Back to Owner Dashboard'
            : 'Open Staff Portal'}
        </Link>
      </div>
    </div>
  );
}
