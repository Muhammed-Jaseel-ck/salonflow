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
import Button from '../common/Button';
import { verifyBookingTokenLocal } from '../../services/qrService';
import { formatReadableDate } from '../../context/ShopContext';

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

/**
 * Reusable Owner QR Scanner & Manual Lookup component powered by `html5-qrcode`.
 * Verifies opaque tokens or booking references via `qrService.verifyBookingTokenLocal`.
 */
export default function BookingQrScanner({
  appointments,
  getServiceById,
  getBarberById,
  formatMoney,
  onCheckIn,
}) {
  const scannerRef = useRef(null);
  const activeScanRef = useRef(false);

  const [cameraState, setCameraState] = useState('idle'); // idle | starting | scanning | error
  const [cameraError, setCameraError] = useState('');
  const [manualQuery, setManualQuery] = useState('');
  const [lastRawInput, setLastRawInput] = useState('');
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
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // ignore stop errors on already-stopped tracks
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
          if (instance.isScanning) {
            instance.stop().catch(() => {});
          }
          instance.clear();
        } catch {
          // ignore unmount cleanup issues
        }
        scannerRef.current = null;
      }
    };
  }, []);

  // Re-verify automatically when appointments update (e.g. right after Check In)
  useEffect(() => {
    if (!lastRawInput) return;
    setVerificationResult(
      verifyBookingTokenLocal({ rawInput: lastRawInput, appointments })
    );
  }, [appointments, lastRawInput]);

  const runVerification = useCallback(
    (rawInput) => {
      setCheckInMessage('');
      setLastRawInput(rawInput);
      const res = verifyBookingTokenLocal({ rawInput, appointments });
      setVerificationResult(res);
    },
    [appointments]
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
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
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
        () => {
          // ignore continuous frame decode misses
        }
      );

      setCameraState('scanning');
    } catch (err) {
      scannerRef.current = null;
      activeScanRef.current = false;
      setCameraState('error');
      const message = String(err?.message || err || '');
      if (message.toLowerCase().includes('permission') || message.toLowerCase().includes('notallowed')) {
        setCameraError(
          'Camera permission was denied. Allow camera access in your browser settings, or enter the booking reference manually.'
        );
      } else if (message.toLowerCase().includes('notfound') || message.toLowerCase().includes('device')) {
        setCameraError(
          'No camera was detected on this device. You can verify any booking using the manual reference lookup.'
        );
      } else {
        setCameraError(
          message ||
            'Could not start the camera scanner. Please use manual booking reference lookup below.'
        );
      }
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    runVerification(manualQuery);
  };

  const handleCheckInClick = () => {
    if (!verificationResult?.booking || verificationResult.state !== 'valid') return;
    const result = onCheckIn(verificationResult.booking.id);
    if (result?.ok) {
      setCheckInMessage(
        `${verificationResult.booking.customerName} (${verificationResult.booking.reference}) is now checked in.`
      );
    } else if (result?.reason) {
      setCheckInMessage(result.reason);
    }
  };

  const resultMeta = verificationResult
    ? RESULT_META[verificationResult.state] || RESULT_META.not_found
    : null;
  const booking = verificationResult?.booking || null;
  const barber = booking ? getBarberById(booking.barberId) : null;
  const servicesList = booking
    ? booking.serviceIds.map((id) => getServiceById(id)?.name).filter(Boolean).join(', ')
    : '';

  return (
    <div className="space-y-6">
      {/* Honest Frontend Demo Verification Disclaimer */}
      <div className="rounded-2xl bg-white border border-gold/45 px-4 py-3 flex items-start gap-2.5 text-xs text-charcoal/78">
        <Info className="h-4 w-4 text-gold shrink-0 mt-0.5" />
        <p>
          <strong className="text-forest">Frontend Demo Mode:</strong> QR verification checks opaque booking tokens against local browser records (<code className="font-mono text-[11px]">localStorage</code>). In production, tokens are validated server-side to enforce single-use check-ins across all devices.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Camera Scanner + Manual Reference Lookup */}
        <div className="lg:col-span-6 space-y-5">
          {/* Camera Card */}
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
                  className="inline-flex w-full sm:w-auto min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-charcoal px-4 py-2 text-xs font-semibold text-ivory hover:bg-forest transition-colors"
                >
                  <CameraOff className="h-3.5 w-3.5" />
                  Stop Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startCamera}
                  disabled={cameraState === 'starting'}
                  className="inline-flex w-full sm:w-auto min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-forest px-4 py-2 text-xs font-semibold text-ivory hover:bg-charcoal transition-colors disabled:opacity-60"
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

            {/* Scanner Viewport */}
            <div className="relative rounded-2xl overflow-hidden bg-forest/95 border border-gold/30 min-h-[260px] flex items-center justify-center">
              {/* Target mount node for html5-qrcode */}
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
                    Tap <strong className="text-gold">Start Camera</strong> and grant browser permission, or use manual lookup below.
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

          {/* Manual Reference / Opaque Token Lookup */}
          <form
            onSubmit={handleManualSubmit}
            className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-6 shadow-[0_8px_28px_rgba(7,59,50,0.04)] space-y-4"
          >
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                Manual Fallback
              </p>
              <h3 className="font-editorial text-2xl font-medium text-forest leading-tight">
                Lookup Reference or Token
              </h3>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-forest/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="scanner-manual-ref" className="sr-only">
                  Booking reference or opaque token
                </label>
                <input
                  id="scanner-manual-ref"
                  name="manualRef"
                  type="text"
                  value={manualQuery}
                  onChange={(e) => setManualQuery(e.target.value)}
                  placeholder="Enter UC-482978 or sfk_ token..."
                  className="w-full rounded-xl border border-forest/20 bg-ivory/40 pl-10 pr-4 py-2.5 text-sm text-charcoal placeholder:text-charcoal/45 focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
                />
              </div>
              <Button type="submit" variant="primary" size="md" className="w-full sm:w-auto min-h-[44px]">
                Verify Booking
              </Button>
            </div>

            {/* Quick demo test chips */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-charcoal/55 mr-1">Try demo:</span>
              {[
                { label: 'Valid (UC-482978)', value: 'UC-482978' },
                { label: 'Already In (UC-482934)', value: 'UC-482934' },
                { label: 'Cancelled (UC-483019)', value: 'UC-483019' },
              ].map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => {
                    setManualQuery(chip.value);
                    runVerification(chip.value);
                  }}
                  className="rounded-full bg-ivory border border-forest/15 px-2.5 py-1 font-medium text-forest hover:bg-forest hover:text-ivory transition-colors"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </form>
        </div>

        {/* Right: Verification Result & Check-In Action */}
        <div className="lg:col-span-6">
          {!verificationResult ? (
            <div className="rounded-[24px] bg-white border border-dashed border-forest/25 p-10 text-center space-y-3">
              <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-ivory text-forest">
                <UserCheck className="h-6 w-6 text-gold" />
              </span>
              <h3 className="font-editorial text-3xl font-medium text-forest">
                Awaiting Scan or Reference
              </h3>
              <p className="text-sm text-charcoal/65 max-w-sm mx-auto leading-relaxed">
                Scan a customer&rsquo;s booking QR token or enter their reference code to inspect status and check them in.
              </p>
            </div>
          ) : (
            <div
              className={`rounded-[26px] border overflow-hidden shadow-[0_16px_44px_rgba(7,59,50,0.09)] animate-fade-up ${resultMeta.wrapper}`}
            >
              {/* Status Banner */}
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
                        {booking.reference} &middot; {booking.source}
                      </p>
                      <h4 className="font-editorial text-3xl font-medium text-forest mt-0.5">
                        {booking.customerName}
                      </h4>
                      <p className="text-xs text-charcoal/65 tabular-nums mt-0.5">
                        {booking.customerPhone}
                        {booking.customerEmail ? ` · ${booking.customerEmail}` : ''}
                      </p>
                    </div>
                    <span className="font-editorial text-3xl font-semibold text-forest tabular-nums">
                      {formatMoney(booking.totalPrice)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="flex items-start gap-2.5">
                      <Scissors className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                      <div>
                        <p className="uppercase tracking-[0.14em] text-charcoal/50 font-semibold">
                          Service
                        </p>
                        <p className="font-semibold text-forest text-sm mt-0.5">
                          {servicesList}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <User className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                      <div>
                        <p className="uppercase tracking-[0.14em] text-charcoal/50 font-semibold">
                          Barber
                        </p>
                        <p className="font-semibold text-forest text-sm mt-0.5">
                          {barber?.name || 'Assigned Barber'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Calendar className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                      <div>
                        <p className="uppercase tracking-[0.14em] text-charcoal/50 font-semibold">
                          Date
                        </p>
                        <p className="font-semibold text-forest text-sm mt-0.5">
                          {formatReadableDate(booking.date)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Clock className="h-4 w-4 text-gold shrink-0 mt-0.5" />
                      <div>
                        <p className="uppercase tracking-[0.14em] text-charcoal/50 font-semibold">
                          Time &amp; Duration
                        </p>
                        <p className="font-semibold text-forest text-sm tabular-nums mt-0.5">
                          {booking.endTime ? `${booking.time} – ${booking.endTime}` : booking.time} ({booking.totalDuration} min)
                        </p>
                      </div>
                    </div>
                  </div>

                  {booking.checkedInAt && (
                    <div className="rounded-xl bg-ivory border border-gold/40 px-4 py-2.5 text-xs text-forest">
                      Checked in at{' '}
                      <strong className="tabular-nums">
                        {new Date(booking.checkedInAt).toLocaleString()}
                      </strong>
                    </div>
                  )}

                  {checkInMessage && (
                    <div className="rounded-xl bg-forest text-ivory px-4 py-2.5 text-xs flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-gold shrink-0" />
                      <span>{checkInMessage}</span>
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <span className="font-mono text-[10px] text-charcoal/45 truncate max-w-[200px]">
                      Token: {booking.token || 'N/A'}
                    </span>

                    <Button
                      variant="primary"
                      size="lg"
                      className="w-full sm:w-auto min-h-[46px]"
                      disabled={verificationResult.state !== 'valid'}
                      onClick={handleCheckInClick}
                    >
                      <UserCheck className="h-4 w-4 text-gold" />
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
                  Check that the booking reference starts with your shop prefix (e.g.{' '}
                  <span className="font-mono font-semibold text-forest">UC-482978</span>) or scan a freshly generated booking token QR.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
