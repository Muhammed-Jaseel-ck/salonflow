import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LogOut,
  Clock,
  CheckCircle2,
  Play,
  CalendarOff,
  Radio,
  RefreshCw,
  AlertCircle,
  Loader2,
  UserCheck,
  QrCode,
  ExternalLink,
} from 'lucide-react';
import ShopLogo from '../components/common/ShopLogo';
import Button from '../components/common/Button';
import { useShop, formatReadableDate, getTodayISO } from '../context/ShopContext';
import { api } from '../services/apiClient';
import { createQueueSocket } from '../services/queueSocket';
import { format24hTo12h } from '../services/availabilityService';

export default function StaffPortalPage() {
  const { shop, user, staffMembership, ownerMembership, logout, formatMoney } = useShop();
  const navigate = useNavigate();

  const salonId =
    staffMembership?.salon_id ||
    ownerMembership?.salon_id ||
    (Number.isInteger(Number(shop.id)) ? Number(shop.id) : null);
  const salonName = staffMembership?.salon_name || ownerMembership?.salon_name || shop.name;

  const [tab, setTab] = useState('appointments');
  const [appointments, setAppointments] = useState([]);
  const [queueData, setQueueData] = useState(null);
  const [wsStatus, setWsStatus] = useState('connecting');
  const [attendance, setAttendance] = useState({ open_session: null, records: [] });
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [loadWarning, setLoadWarning] = useState('');

  // Leave form
  const todayISO = getTodayISO();
  const [leaveStart, setLeaveStart] = useState(todayISO);
  const [leaveEnd, setLeaveEnd] = useState(todayISO);
  const [leaveReason, setLeaveReason] = useState('');

  const loadAll = useCallback(async () => {
    if (!salonId) return;
    setLoading(true);
    setError('');
    setLoadWarning('');
    try {
      const settled = await Promise.allSettled([
        api.listSalonAppointments(salonId, { mine: 'true' }),
        api.getQueue(salonId),
        api.getMyAttendance({ salon_id: salonId }),
        api.listLeaves({ salon_id: salonId }),
      ]);
      const labels = ['Appointments', 'Queue', 'Attendance', 'Leaves'];
      const failed = [];
      const pick = (idx, fallback) => {
        const res = settled[idx];
        if (res.status === 'fulfilled') return res.value;
        failed.push(labels[idx]);
        return fallback;
      };
      const appts = pick(0, []);
      const q = pick(1, null);
      const att = pick(2, { open_session: null, records: [] });
      const lv = pick(3, []);
      setAppointments(Array.isArray(appts) ? appts : []);
      setQueueData(q);
      setAttendance(att || { open_session: null, records: [] });
      setLeaves(Array.isArray(lv) ? lv : []);
      if (failed.length > 0) {
        setLoadWarning(`Could not refresh: ${failed.join(', ')}. Tap Refresh to retry.`);
      }
    } catch (err) {
      setError(err?.detail || 'Failed to load staff workspace.');
    } finally {
      setLoading(false);
    }
  }, [salonId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Connect live Django Channels WebSocket for queue updates
  const loadQueueOnly = useCallback(async () => {
    if (!salonId) return;
    try {
      const q = await api.getQueue(salonId);
      if (q) setQueueData(q);
    } catch {
      // keep existing snapshot
    }
  }, [salonId]);

  const wsRef = useRef(null);
  useEffect(() => {
    if (!salonId) return;
    wsRef.current = createQueueSocket({
      salonId,
      onSnapshot: (snapshot) => setQueueData(snapshot),
      onStatusChange: (status) => setWsStatus(status),
      onResyncRequired: () => loadQueueOnly(),
    });
    return () => {
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [salonId, loadQueueOnly]);

  const runAction = async (fn, successMsg) => {
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await fn();
      if (successMsg) setFeedback(successMsg);
      await loadAll();
      return { ok: true };
    } catch (err) {
      setError(err?.detail || 'Action failed.');
      return { ok: false };
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveSubmit = async (e) => {
    e.preventDefault();
    if (!leaveReason.trim()) return;
    if (leaveEnd < leaveStart) {
      setError('End date must be on or after start date.');
      return;
    }
    const res = await runAction(
      () =>
        api.createLeave({
          salon_id: salonId,
          start_date: leaveStart,
          end_date: leaveEnd,
          reason: leaveReason.trim(),
        }),
      'Leave request submitted for owner review.'
    );
    if (res.ok) {
      setLeaveReason('');
    }
  };

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      <header className="bg-forest text-ivory border-b border-gold/25 sticky top-0 z-30">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link to="/staff">
              <ShopLogo logo={shop.logo} tone="light" size="sm" />
            </Link>
            <div className="hidden sm:block">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                Staff Portal &middot; {salonName}
              </p>
              <p className="text-xs text-ivory/80">{user?.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-ivory/25 px-3 py-1.5 text-xs text-ivory hover:border-gold hover:text-gold"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Shop Site
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/owner/login');
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-gold/18 border border-gold/40 px-3 py-1.5 text-xs font-semibold text-gold hover:bg-gold hover:text-forest"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-8 py-8 space-y-6">
        {/* Shift Attendance Banner */}
        <section className="rounded-[26px] bg-forest text-ivory p-6 sm:p-8 border border-gold/30 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold">
              Live Shift Attendance (Server UTC Verified)
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-medium">
              {attendance.open_session ? 'Currently Checked In' : 'Not Checked In Yet'}
            </h1>
            <p className="text-xs text-ivory/75">
              {attendance.open_session
                ? `Checked in at ${new Date(attendance.open_session.check_in_at).toLocaleTimeString()} via ${attendance.open_session.source.toUpperCase()} (${attendance.open_session.status}).`
                : 'Use manual check-in below or scan the salon attendance QR code.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {attendance.open_session ? (
              <Button
                variant="gold"
                size="lg"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => api.attendanceCheckOut({ salon_id: salonId }),
                    'Checked out for today.'
                  )
                }
              >
                <Clock className="h-4 w-4" />
                Check Out Shift
              </Button>
            ) : (
              <Button
                variant="gold"
                size="lg"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => api.attendanceCheckIn({ salon_id: salonId, source: 'manual' }),
                    'Checked in successfully!'
                  )
                }
              >
                <UserCheck className="h-4 w-4" />
                Manual Check-In
              </Button>
            )}
            <Button to="/staff/attendance-checkin" variant="outlineLight" size="md">
              <QrCode className="h-4 w-4 text-gold" />
              QR Check-In Page
            </Button>
          </div>
        </section>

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
        {loadWarning && !error && (
          <div className="flex items-center gap-2 rounded-2xl bg-gold/20 border border-gold/50 px-4 py-3 text-xs text-forest">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{loadWarning}</span>
          </div>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap gap-1.5 rounded-2xl bg-white border border-forest/12 p-1.5">
            {[
              { id: 'appointments', label: `My Appointments (${appointments.length})` },
              { id: 'queue', label: `Live Queue (${queueData?.waiting_count || 0} waiting)` },
              { id: 'leaves', label: `Leave & Attendance (${leaves.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                  tab === t.id ? 'bg-forest text-ivory' : 'text-charcoal/75 hover:text-forest'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 rounded-full border border-forest/20 bg-white px-4 py-2 text-xs font-semibold text-forest"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-gold ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-gold" />
          </div>
        ) : (
          <>
            {tab === 'appointments' && (
              <div className="space-y-3">
                {appointments.length === 0 ? (
                  <div className="rounded-[24px] bg-white border border-forest/12 p-10 text-center text-sm text-charcoal/65">
                    No appointments assigned to you yet.
                  </div>
                ) : (
                  appointments.map((apt) => (
                    <div
                      key={apt.id}
                      className="rounded-[22px] bg-white border border-forest/12 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-forest">
                            {apt.booking_token}
                          </span>
                          <span className="rounded-full bg-ivory border border-forest/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-forest">
                            {apt.status.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="font-editorial text-2xl font-medium text-forest">
                          {apt.customer_name} &middot; {apt.service_name}
                        </p>
                        <p className="text-xs text-charcoal/70 tabular-nums">
                          {formatReadableDate(apt.local_date)} &middot; {format24hTo12h(apt.local_start_time)} – {format24hTo12h(apt.local_end_time)} ({apt.duration_snapshot}m) &middot; {formatMoney(apt.price_snapshot)}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {apt.status === 'confirmed' && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => runAction(() => api.checkInAppointment(apt.id, true), 'Checked in!')}
                          >
                            Check In
                          </Button>
                        )}
                        {(apt.status === 'confirmed' || apt.status === 'checked_in') && (
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={busy}
                            onClick={() => runAction(() => api.startAppointment(apt.id), 'Service started!')}
                          >
                            <Play className="h-3.5 w-3.5 text-gold" />
                            Start Service
                          </Button>
                        )}
                        {apt.status === 'in_progress' && (
                          <Button
                            variant="gold"
                            size="sm"
                            disabled={busy}
                            onClick={() => runAction(() => api.completeAppointment(apt.id), 'Service completed!')}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Complete
                          </Button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'queue' && (
              <div className="rounded-[24px] bg-white border border-forest/12 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-editorial text-2xl font-medium text-forest">
                      Live Salon Queue
                    </h2>
                    <p className="text-xs text-charcoal/65">
                      Estimated wait: ~{queueData?.estimated_wait_minutes || 0} min (live estimate)
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-semibold uppercase ${
                      wsStatus === 'connected' ? 'bg-emerald-100 text-emerald-900' : 'bg-gold/25 text-forest'
                    }`}
                  >
                    <Radio className="h-3 w-3" /> {wsStatus === 'connected' ? 'Live' : 'Syncing'}
                  </span>
                </div>
                {(queueData?.entries || []).length === 0 ? (
                  <p className="text-sm text-charcoal/60 py-6 text-center">Queue is currently empty.</p>
                ) : (
                  <div className="space-y-3">
                    {queueData.entries.map((q) => (
                      <div
                        key={q.id}
                        className="rounded-2xl bg-ivory/50 border border-forest/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <span className="font-mono text-xs font-bold text-forest mr-2">
                            #{q.queue_number}
                          </span>
                          <span className="font-semibold text-forest text-sm">
                            {q.customer_name || 'Guest'}
                          </span>
                          <span className="ml-2 rounded-full bg-white border border-forest/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase">
                            {q.status}
                          </span>
                          <p className="text-xs text-charcoal/65 mt-0.5">
                            {q.service_name || 'Walk-in'} &middot; {q.assigned_staff_name || 'Unassigned'}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {q.status === 'waiting' && (
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => runAction(() => api.callQueueEntry(q.id), `Called #${q.queue_number}`)}>
                              Call
                            </Button>
                          )}
                          {(q.status === 'waiting' || q.status === 'called') && (
                            <Button size="sm" variant="primary" disabled={busy} onClick={() => runAction(() => api.startQueueEntry(q.id), `Serving #${q.queue_number}`)}>
                              Start
                            </Button>
                          )}
                          {q.status === 'serving' && (
                            <Button size="sm" variant="gold" disabled={busy} onClick={() => runAction(() => api.completeQueueEntry(q.id), `Completed #${q.queue_number}`)}>
                              Complete
                            </Button>
                          )}
                          {(q.status === 'waiting' || q.status === 'called') && (
                            <Button size="sm" variant="ghost" disabled={busy} onClick={() => runAction(() => api.skipQueueEntry(q.id), `Skipped #${q.queue_number}`)}>
                              Skip
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'leaves' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleLeaveSubmit}
                  className="lg:col-span-5 rounded-[24px] bg-white border border-forest/12 p-6 space-y-4 self-start"
                >
                  <div className="flex items-center gap-2">
                    <CalendarOff className="h-5 w-5 text-gold" />
                    <h2 className="font-editorial text-2xl font-medium text-forest">Request Leave</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-forest/80 mb-1">
                        Start Date
                      </label>
                      <input
                        type="date"
                        required
                        value={leaveStart}
                        onChange={(e) => {
                          const next = e.target.value;
                          setLeaveStart(next);
                          if (leaveEnd < next) setLeaveEnd(next);
                        }}
                        className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-forest/80 mb-1">
                        End Date
                      </label>
                      <input
                        type="date"
                        required
                        min={leaveStart}
                        value={leaveEnd}
                        onChange={(e) => setLeaveEnd(e.target.value)}
                        className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-forest/80 mb-1">
                      Reason *
                    </label>
                    <textarea rows={3} required value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} placeholder="Personal or medical leave details..." className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-3 py-2 text-xs" />
                  </div>
                  <Button type="submit" variant="primary" size="md" disabled={busy} className="w-full">
                    Submit Leave Request
                  </Button>
                </form>

                <div className="lg:col-span-7 space-y-4">
                  <div className="rounded-[24px] bg-white border border-forest/12 p-6 space-y-3">
                    <h2 className="font-editorial text-2xl font-medium text-forest">My Leave Requests</h2>
                    {leaves.length === 0 ? (
                      <p className="text-xs text-charcoal/60">No leave requests submitted.</p>
                    ) : (
                      leaves.map((lv) => (
                        <div key={lv.id} className="rounded-xl bg-ivory/50 border border-forest/10 p-3.5 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <p className="font-semibold text-forest">
                              {lv.start_date} &rarr; {lv.end_date}
                            </p>
                            <p className="text-charcoal/70">{lv.reason}</p>
                          </div>
                          <span className="rounded-full bg-white border border-forest/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-forest">
                            {lv.status}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="rounded-[24px] bg-white border border-forest/12 p-6 space-y-3">
                    <h2 className="font-editorial text-2xl font-medium text-forest">Recent Attendance</h2>
                    {(attendance.records || []).length === 0 ? (
                      <p className="text-xs text-charcoal/60">No attendance check-ins recorded yet.</p>
                    ) : (
                      (attendance.records || []).slice(0, 8).map((rec) => (
                        <div key={rec.id} className="rounded-xl bg-ivory/50 border border-forest/10 p-3 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-semibold text-forest">{rec.work_date} &middot; {rec.status.toUpperCase()}</p>
                            <p className="text-charcoal/65 tabular-nums">
                              In: {new Date(rec.check_in_at).toLocaleTimeString()}
                              {rec.check_out_at ? ` · Out: ${new Date(rec.check_out_at).toLocaleTimeString()}` : ' · Open'}
                            </p>
                          </div>
                          <span className="text-[10px] uppercase tracking-wider text-forest/70 font-semibold">
                            {rec.source}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
