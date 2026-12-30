import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  ShieldAlert,
  UserCheck,
  Clock,
  Calendar,
  User,
  Scissors,
  Info,
} from 'lucide-react';
import Button from '../components/common/Button';
import { parseVerificationInput } from '../../services/qrService';
import { formatReadableDate } from '../../context/ShopContext';
import { format24hTo12h } from '../../services/availabilityService';

const SCANNER_ELEMENT_ID = 'salonflow-qr-reader';

const RESULT_META = {
  valid: {
    badge: 'Valid — Ready to Check In',
    wrapper: 'bg-white border-forest/25',
    banner: 'bg-forest text-ivory',
    Icon: CheckCircle2,
    iconClass: 'text-gold',
  },
  already_checked_in: {
    badge: 'Already Checked In',
    wrapper: 'bg-white border-gold',
    banner: 'bg-gold/25 text-forest border-b border-gold/45',
    Icon: AlertTriangle,
    iconClass: 'text-forest',
  },
  cancelled: {
    badge: 'Cancelled — Check-In Blocked',
    wrapper: 'bg-white border-charcoal/25',
    banner: 'bg-charcoal text-ivory',
    Icon: XCircle,
    iconClass: 'text-ivory/80',
  },
  completed: {
    badge: 'Already Completed',
    wrapper: 'bg-white border-forest/20',
    banner: 'bg-ivory text-forest border-b border-forest/15',
    Icon: CheckCircle2,
    iconClass: 'text-forest/70',
  },
  not_found: {
    badge: 'Booking Not Found',
    wrapper: 'bg-white border-charcoal/20',
    banner: 'bg-ivory text-charcoal border-b border-forest/15',
    Icon: ShieldAlert,
    iconClass: 'text-forest',
  },
  invalid_input: {
    badge: 'Input Required',
    wrapper: 'bg-white border-gold/40',
    banner: 'bg-ivory text-forest border-b border-gold/30',
    Icon: Info,
    iconClass: 'text-gold',
  },
};

function classifyBackendBooking(booking) {
  if (!booking) {
    return {
      state: 'not_found',
      message: 'No booking matches this QR token.',
      booking: null,
    };
  }
  if (booking.status === 'cancelled' || booking.status === 'rejected' || booking.status === 'no_show') {
    return {
      state: 'cancelled',
      message: `This appointment is ${booking.status.replace('_', ' ')} and cannot be checked in.`,
      booking,
    };
  }
  if (booking.status === 'checked_in' || booking.status === 'in_progress') {
    return {
      state: 'already_checked_in',
      message: 'Guest is already checked in.',
      booking,
    };
  }
  if (booking.status === 'completed') {
    return {
      state: 'completed',
      message: 'This appointment has already been completed.',
      booking,
    };
  }
  return {
    state: 'valid',
    message: 'Verified on server — ready to check in.',
    booking,
  };
}

/**
 * Reusable Owner QR Scanner & Manual Lookup component powered by `html5-qrcode`.
 * Calls async server-side `onVerify(token)` and `onCheckIn(bookingId, addToQueue)`.
 */
export default function BookingQrScanner({
  formatMoney,
  onVerify,
  onCheckIn,
}) {
  const scannerRef = useRef(null);
  const activeScanRef = useRef(false);

  const [cameraState, setCameraState] = useState('idle');
  const [cameraError, setCameraError] = useState('');
  const [manualQuery, setManualQuery] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [addToQueue, setAddToQueue] = useState(true);
  const [verificationResult, setVerificationResult] = useState(null);
  const [checkInMessage, setCheckInMessage] = useState('');

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    activeScanRef.current = false;
    if (!instance) {
      setCameraState('idle');
      return;
    }
    try {
      if (instance.isScanning) await instance.stop();
      instance.clear();
    } catch {
      // ignore stop errors
    } finally {
      scannerRef.current = null;
      setCameraState('idle');
    }
  }, []);

  useEffect(() => {
    return () => {
      const instance = scannerRef.current;
      if (instance) {
        try {
          if (instance.isScanning) instance.stop().catch(() => {});
          instance.clear();
        } catch {
          // ignore unmount cleanup issues
        }
        scannerRef.current = null;
      }
    };
  }, []);

  const runVerification = useCallback(
    async (rawInput) => {
      setCheckInMessage('');
      const parsed = parseVerificationInput(rawInput);
      if (parsed.kind === 'empty') {
        setVerificationResult({
          state: 'invalid_input',
          message: 'Please scan a booking QR code or enter a token.',
          booking: null,
        });
        return;
      }

      setVerifying(true);
      try {
        const res = await onVerify(parsed.value);
        if (res?.ok && res.booking) {
          setVerificationResult(classifyBackendBooking(res.booking));
        } else {
          setVerificationResult({
            state: 'not_found',
            message: res?.error || 'No booking matches this token for your salon.',
            booking: null,
          });
        }
      } catch (err) {
        setVerificationResult({
          state: 'not_found',
          message: err?.detail || 'Server verification failed.',
          booking: null,
        });
      } finally {
        setVerifying(false);
      }
    },
    [onVerify]
  );

  const startCamera = async () => {
    if (cameraState === 'starting' || cameraState === 'scanning') return;
    setCameraError('');
    setCameraState('starting');

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          'Camera access is unavailable in this browser or context. Use manual lookup below.'
        );
      }

      const instance = new Html5Qrcode(SCANNER_ELEMENT_ID);
      scannerRef.current = instance;
      activeScanRef.current = true;

      await instance.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: (vw, vh) => {
            const minEdge = Math.min(vw, vh);
            const size = Math.max(150, Math.min(240, Math.floor(minEdge * 0.72)));
            return { width: size, height: size };
          },
          aspectRatio: 1,
        },
        (decodedText) => {
          if (!activeScanRef.current) return;
          activeScanRef.current = false;
          runVerification(decodedText);
          stopCamera();
        },
        () => {}
      );

      setCameraState('scanning');
    } catch (err) {
      scannerRef.current = null;
      activeScanRef.current = false;
      setCameraState('error');
      const message = String(err?.message || err || '');
      if (message.toLowerCase().includes('permission') || message.toLowerCase().includes('notallowed')) {
        setCameraError(
          'Camera permission was denied. Allow camera access or enter the booking token manually.'
        );
      } else {
        setCameraError(message || 'Could not start camera scanner. Use manual lookup below.');
      }
    }
  };

  const handleCheckInClick = async () => {
    if (!verificationResult?.booking || verificationResult.state !== 'valid') return;
    setCheckingIn(true);
    try {
      const result = await onCheckIn(verificationResult.booking.id, addToQueue);
      if (result?.ok) {
        if (result.booking) {
          setVerificationResult(classifyBackendBooking(result.booking));
        }
        setCheckInMessage(
          `${verificationResult.booking.customer_name} (${verificationResult.booking.booking_token}) checked in${
            addToQueue ? ' & added to live queue.' : '.'
          }`
        );
      } else if (result?.error) {
        setCheckInMessage(result.error);
      }
    } finally {
      setCheckingIn(false);
    }
  };

  const resultMeta = verificationResult
    ? RESULT_META[verificationResult.state] || RESULT_META.not_found
    : null;
  const booking = verificationResult?.booking || null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-[24px] bg-white border border-forest/12 p-4 sm:p-6 shadow-[0_8px_28px_rgba(7,59,50,0.04)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                  Camera Scanner (Rear Camera)
                </p>
                <h3 className="font-editorial text-2xl font-medium text-forest leading-tight">
                  Scan Booking Token QR
                </h3>
              </div>

              {cameraState === 'scanning' ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex w-full sm:w-auto min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-charcoal px-4 py-2 text-xs font-semibold text-ivory"
                >
                  <CameraOff className="h-3.5 w-3.5" />
                  Stop Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startCamera}
                  disabled={cameraState === 'starting'}
                  className="inline-flex w-full sm:w-auto min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-forest px-4 py-2 text-xs font-semibold text-ivory disabled:opacity-60"
                >
                  {cameraState === 'starting' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-gold" />
                  ) : (
                    <Camera className="h-3.5 w-3.5 text-gold" />
                  )}
                  {cameraState === 'starting' ? 'Opening Camera...' : 'Start Camera'}
                </button>
              )}
            </div>

            <div className="relative rounded-2xl overflow-hidden bg-forest/95 border border-gold/30 min-h-[260px] flex items-center justify-center">
              <div
                id={SCANNER_ELEMENT_ID}
                className={`w-full ${cameraState === 'scanning' || cameraState === 'starting' ? 'block' : 'hidden'}`}
              />

              {cameraState === 'idle' && (
                <div className="p-8 text-center text-ivory space-y-3 max-w-xs">
                  <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/10 border border-gold/40">
                    <Camera className="h-5 w-5 text-gold" />
                  </span>
                  <p className="text-sm font-medium">Ready to scan customer QR token</p>
                  <p className="text-xs text-ivory/68 leading-relaxed">
                    Tap <strong className="text-gold">Start Camera</strong> or use manual token lookup below.
                  </p>
                </div>
              )}

              {cameraState === 'error' && (
                <div className="p-6 text-center text-ivory space-y-3 max-w-sm">
                  <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-gold/20 border border-gold/50">
                    <CameraOff className="h-5 w-5 text-gold" />
                  </span>
                  <p className="text-sm font-semibold text-gold">Camera Unavailable</p>
                  <p className="text-xs text-ivory/80 leading-relaxed">{cameraError}</p>
                </div>
              )}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runVerification(manualQuery);
            }}
            className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-6 shadow-[0_8px_28px_rgba(7,59,50,0.04)] space-y-4"
          >
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                Server Verification
              </p>
              <h3 className="font-editorial text-2xl font-medium text-forest leading-tight">
                Lookup Booking Token
              </h3>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-forest/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="scanner-manual-ref"
                  type="text"
                  value={manualQuery}
                  onChange={(e) => setManualQuery(e.target.value)}
                  placeholder="Enter booking token (e.g. SF-...)"
                  className="w-full rounded-xl border border-forest/20 bg-ivory/40 pl-10 pr-4 py-2.5 text-sm text-charcoal placeholder:text-charcoal/45 focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
                />
              </div>
              <Button type="submit" variant="primary" size="md" disabled={verifying} className="w-full sm:w-auto min-h-[44px]">
                {verifying ? <Loader2 className="h-4 w-4 animate-spin text-gold" /> : 'Verify Token'}
              </Button>
            </div>
          </form>
        </div>

        <div className="lg:col-span-6">
          {!verificationResult ? (
            <div className="rounded-[24px] bg-white border border-dashed border-forest/25 p-10 text-center space-y-3">
              <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-ivory text-forest">
                <UserCheck className="h-6 w-6 text-gold" />
              </span>
              <h3 className="font-editorial text-3xl font-medium text-forest">
                Awaiting Scan or Token
              </h3>
              <p className="text-sm text-charcoal/65 max-w-sm mx-auto leading-relaxed">
                Scan a customer&rsquo;s QR token or paste their token code to verify directly against the live database.
              </p>
            </div>
          ) : (
            <div
              className={`rounded-[26px] border overflow-hidden shadow-[0_16px_44px_rgba(7,59,50,0.09)] animate-fade-up ${resultMeta.wrapper}`}
            >
              <div className={`px-6 py-5 flex items-center gap-3 ${resultMeta.banner}`}>
                <resultMeta.Icon className={`h-6 w-6 shrink-0 ${resultMeta.iconClass}`} />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em]">
                    {resultMeta.badge}
                  </p>
                  <p className="text-xs opacity-85 mt-0.5">{verificationResult.message}</p>
                </div>
              </div>

              {booking ? (
                <div className="p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-forest/10">
                    <div>
                      <p className="font-mono text-xs font-semibold text-forest/70">
                        {booking.booking_token}
                      </p>
                      <h4 className="font-editorial text-3xl font-medium text-forest mt-0.5">
                        {booking.customer_name}
                      </h4>
                      <p className="text-xs text-charcoal/65 tabular-nums mt-0.5">
                        {booking.customer_phone}
                        {booking.customer_email ? ` · ${booking.customer_email}` : ''}
                      </p>
                    </div>
                    <span className="font-editorial text-3xl font-semibold text-forest tabular-nums">
                      {formatMoney(booking.price_snapshot)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="flex items-start gap-2.5">
                      <Scissors className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                      <div>
                        <p className="uppercase tracking-[0.14em] text-charcoal/50 font-semibold">Service</p>
                        <p className="font-semibold text-forest text-sm mt-0.5">{booking.service_name}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <User className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                      <div>
                        <p className="uppercase tracking-[0.14em] text-charcoal/50 font-semibold">Barber</p>
                        <p className="font-semibold text-forest text-sm mt-0.5">{booking.staff_name}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Calendar className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                      <div>
                        <p className="uppercase tracking-[0.14em] text-charcoal/50 font-semibold">Date</p>
                        <p className="font-semibold text-forest text-sm mt-0.5">
                          {formatReadableDate(booking.local_date)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Clock className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                      <div>
                        <p className="uppercase tracking-[0.14em] text-charcoal/50 font-semibold">Time</p>
                        <p className="font-semibold text-forest text-sm tabular-nums mt-0.5">
                          {format24hTo12h(booking.local_start_time)} – {format24hTo12h(booking.local_end_time)} ({booking.duration_snapshot}m)
                        </p>
                      </div>
                    </div>
                  </div>

                  {booking.checked_in_at && (
                    <div className="rounded-xl bg-ivory border border-gold/40 px-4 py-2.5 text-xs text-forest">
                      Checked in at{' '}
                      <strong className="tabular-nums">
                        {new Date(booking.checked_in_at).toLocaleString()}
                      </strong>
                    </div>
                  )}

                  {checkInMessage && (
                    <div className="rounded-xl bg-forest text-ivory px-4 py-2.5 text-xs flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-gold shrink-0" />
                      <span>{checkInMessage}</span>
                    </div>
                  )}

                  {verificationResult.state === 'valid' && (
                    <label className="flex items-center gap-2 text-xs text-charcoal/80 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={addToQueue}
                        onChange={(e) => setAddToQueue(e.target.checked)}
                        className="rounded border-forest/30 accent-forest"
                      />
                      <span>Also add checked-in customer to live queue</span>
                    </label>
                  )}

                  <div className="pt-1 flex justify-end">
                    <Button
                      variant="primary"
                      size="lg"
                      className="w-full sm:w-auto min-h-[46px]"
                      disabled={verificationResult.state !== 'valid' || checkingIn}
                      onClick={handleCheckInClick}
                    >
                      {checkingIn ? (
                        <Loader2 className="h-4 w-4 animate-spin text-gold" />
                      ) : (
                        <UserCheck className="h-4 w-4 text-gold" />
                      )}
                      <span>
                        {verificationResult.state === 'already_checked_in'
                          ? 'Already Checked In'
                          : verificationResult.state === 'cancelled'
                          ? 'Cannot Check In'
                          : verificationResult.state === 'completed'
                          ? 'Visit Completed'
                          : 'Check In Guest'}
                      </span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="p-6 text-sm text-charcoal/72">
                  Verify that the customer&rsquo;s token belongs to your salon or scan their Booking Token QR code directly.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
