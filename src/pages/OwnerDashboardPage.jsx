import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  CalendarCheck2,
  Clock,
  Users,
  UserCheck,
  QrCode,
  ScanLine,
  Copy,
  CheckCheck,
  LayoutList,
  Scissors,
  TrendingUp,
  Play,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Radio,
  ShieldCheck,
  CalendarOff,
  RotateCw,
  UserPlus,
} from 'lucide-react';
import ShopLogo from '../components/common/ShopLogo';
import Button from '../components/common/Button';
import ShopQrCode from '../components/qr/ShopQrCode';
import QrCodeDisplay from '../components/qr/QrCodeDisplay';
import BookingQrScanner from '../components/qr/BookingQrScanner';
import {
  useShop,
  getTodayISO,
  getUpcomingDates,
  formatReadableDate,
} from '../context/ShopContext';
import { api } from '../services/apiClient';
import { createQueueSocket } from '../services/queueSocket';
import {
  fetchLiveAvailability,
  format24hTo12h,
} from '../services/availabilityService';
import { buildShopBookingUrl } from '../services/qrService';

const DASHBOARD_TABS = [
  { id: 'appointments', label: 'Appointments', Icon: LayoutList },
  { id: 'queue', label: 'Live Queue', Icon: Radio },
  { id: 'scanner', label: 'Scan QR', Icon: ScanLine },
  { id: 'shop-qr', label: 'QR Codes', Icon: QrCode },
  { id: 'services', label: 'Services', Icon: Scissors },
  { id: 'team', label: 'Staff & HR', Icon: Users },
];

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'checked_in', label: 'Checked In' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'no_show', label: 'No Show' },
];

const STATUS_STYLES = {
  confirmed: 'bg-forest text-ivory border-forest',
  checked_in: 'bg-gold text-forest border-gold',
  in_progress: 'bg-emerald-700 text-white border-emerald-700',
  completed: 'bg-ivory text-forest border-forest/25',
  cancelled: 'bg-white text-charcoal/55 border-charcoal/20 line-through',
  rejected: 'bg-white text-charcoal/55 border-charcoal/20',
  no_show: 'bg-charcoal text-ivory border-charcoal',
};

const STATUS_LABELS = {
  confirmed: 'Confirmed',
  checked_in: 'Checked In',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
  no_show: 'No Show',
};

export default function OwnerDashboardPage() {
  const {
    shop,
    user,
    ownerMembership,
    logout,
    refreshSalonData,
    formatMoney,
    nowMs,
  } = useShop();
  const navigate = useNavigate();

  const [ownedSalons, setOwnedSalons] = useState([]);
  const [selectedSalonId, setSelectedSalonId] = useState(
    ownerMembership?.salon_id || (Number.isInteger(Number(shop.id)) ? Number(shop.id) : null)
  );

  const [activeTab, setActiveTab] = useState('appointments');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [appointments, setAppointments] = useState([]);
  const [queueData, setQueueData] = useState({ entries: [], waiting_count: 0, serving_count: 0, estimated_wait_minutes: 0 });
  const [wsStatus, setWsStatus] = useState('connecting');
  const [qrPayload, setQrPayload] = useState(null);
  const [services, setServices] = useState([]);
  const [staff, setStaff] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loadWarning, setLoadWarning] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  // Walk-In Appointment Modal
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInServiceId, setWalkInServiceId] = useState('');
  const [walkInDate, setWalkInDate] = useState(getTodayISO());
  const [walkInSlots, setWalkInSlots] = useState([]);
  const [walkInSlot, setWalkInSlot] = useState(null);
  const [walkInError, setWalkInError] = useState('');
  const [loadingWalkInSlots, setLoadingWalkInSlots] = useState(false);

  // Reschedule Modal
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlots, setRescheduleSlots] = useState([]);
  const [rescheduleSlot, setRescheduleSlot] = useState(null);
  const [rescheduleError, setRescheduleError] = useState('');
  const [loadingRescheduleSlots, setLoadingRescheduleSlots] = useState(false);

  // Walk-In Queue Form
  const [qName, setQName] = useState('');
  const [qPhone, setQPhone] = useState('');
  const [qServiceId, setQServiceId] = useState('');

  // Service Add Modal
  const [newServiceOpen, setNewServiceOpen] = useState(false);
  const [srvForm, setSrvForm] = useState({
    name: '',
    category: 'cuts',
    description: '',
    price: '150',
    duration_minutes: '30',
  });

  // Staff Add Modal
  const [newStaffOpen, setNewStaffOpen] = useState(false);
  const [staffForm, setStaffForm] = useState({
    display_name: '',
    email: '',
    phone: '',
    job_title: 'Barber & Stylist',
    commission_rate: '30',
    password: '',
  });

  const upcomingDates = useMemo(() => getUpcomingDates(10, nowMs), [nowMs]);
  const todayISO = getTodayISO();

  // Load owner's salons list so switcher works cleanly for multi-salon owners / super_admin
  useEffect(() => {
    let active = true;
    api
      .listSalons({ mine: 'true' })
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        setOwnedSalons(list);
        setSelectedSalonId((prev) => {
          if (prev && list.some((s) => s.id === prev)) return prev;
          return list[0]?.id || prev;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const currentSalon = useMemo(
    () => ownedSalons.find((s) => s.id === selectedSalonId) || null,
    [ownedSalons, selectedSalonId]
  );

  const salonId = selectedSalonId || (Number.isInteger(Number(shop.id)) ? Number(shop.id) : null);
  const salonSlug = currentSalon?.slug || shop.slug;
  const salonName = currentSalon?.name || shop.name;
  const shopBookingUrl = useMemo(
    () => buildShopBookingUrl({ slug: salonSlug }),
    [salonSlug]
  );
  const staffAttendanceUrl = useMemo(() => {
    if (!qrPayload?.staff_attendance_path) return '';
    return `${window.location.origin}${qrPayload.staff_attendance_path}`;
  }, [qrPayload]);

  const loadAll = useCallback(async () => {
    if (!salonId) return;
    setLoading(true);
    setError('');
    setLoadWarning('');
    try {
      const settled = await Promise.allSettled([
        api.listSalonAppointments(salonId),
        api.getQueue(salonId),
        api.getSalonQr(salonId),
        api.listServices({ salon_id: salonId, include_inactive: 'true' }),
        api.listStaff({ salon_id: salonId }),
        api.getAttendanceReport(salonId),
        api.listLeaves({ salon_id: salonId }),
        api.listAuditLogs(salonId),
        api.listSalonNotifications(salonId),
      ]);
      const labels = [
        'Appointments',
        'Queue',
        'QR Codes',
        'Services',
        'Staff',
        'Attendance',
        'Leaves',
        'Audit Logs',
        'Notifications',
      ];
      const failed = [];
      const pick = (idx, fallback) => {
        const res = settled[idx];
        if (res.status === 'fulfilled') return res.value;
        failed.push(labels[idx]);
        return fallback;
      };

      const appts = pick(0, []);
      const q = pick(1, { entries: [], waiting_count: 0, serving_count: 0, estimated_wait_minutes: 0 });
      const qr = pick(2, null);
      const srvs = pick(3, []);
      const stf = pick(4, []);
      const att = pick(5, []);
      const lv = pick(6, []);
      const logs = pick(7, []);
      const notifs = pick(8, []);

      setAppointments(Array.isArray(appts) ? appts : []);
      setQueueData(q || { entries: [], waiting_count: 0, serving_count: 0, estimated_wait_minutes: 0 });
      setQrPayload(qr);
      setServices(Array.isArray(srvs) ? srvs : []);
      setStaff(Array.isArray(stf) ? stf : []);
      setAttendance(
        Array.isArray(att?.records) ? att.records : Array.isArray(att) ? att : []
      );
      setLeaves(Array.isArray(lv) ? lv : []);
      setAuditLogs(Array.isArray(logs) ? logs : []);
      setNotifications(Array.isArray(notifs) ? notifs : []);
      if (failed.length > 0) {
        setLoadWarning(`Some sections failed to refresh: ${failed.join(', ')}. Tap Refresh to retry.`);
      }
    } catch (err) {
      setError(err?.detail || 'Failed to load dashboard data.');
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
      const result = await fn();
      if (successMsg) setFeedback(successMsg);
      await loadAll();
      return { ok: true, result };
    } catch (err) {
      const msg = err?.detail || 'Action failed.';
      setError(msg);
      return { ok: false, error: msg };
    } finally {
      setBusy(false);
    }
  };

  // KPI metrics
  const kpis = useMemo(() => {
    const totalCount = appointments.length;
    const todaysCount = appointments.filter(
      (a) => a.local_date === todayISO && !['cancelled', 'rejected'].includes(a.status)
    ).length;
    const queueWaiting = queueData?.waiting_count || 0;
    const checkedInCount = appointments.filter(
      (a) => a.status === 'checked_in' || a.status === 'in_progress'
    ).length;
    const activeRevenue = appointments
      .filter((a) => !['cancelled', 'rejected', 'no_show'].includes(a.status))
      .reduce((sum, a) => sum + Number(a.price_snapshot || 0), 0);
    return { totalCount, todaysCount, queueWaiting, checkedInCount, activeRevenue };
  }, [appointments, todayISO, queueData]);

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appointments
      .filter((apt) => statusFilter === 'all' || apt.status === statusFilter)
      .filter((apt) => {
        if (!q) return true;
        return (
          (apt.customer_name || '').toLowerCase().includes(q) ||
          (apt.booking_token || '').toLowerCase().includes(q) ||
          (apt.customer_phone || '').toLowerCase().includes(q) ||
          (apt.service_name || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => String(b.start_at).localeCompare(String(a.start_at)));
  }, [appointments, statusFilter, searchQuery]);

  // Walk-in availability fetcher
  const loadWalkInSlots = useCallback(
    async (srvId, dateIso) => {
      if (!salonId || !srvId || !dateIso) return;
      setLoadingWalkInSlots(true);
      try {
        const data = await fetchLiveAvailability({
          salonId,
          serviceId: srvId,
          date: dateIso,
        });
        setWalkInSlots(data?.slots || []);
        setWalkInSlot(null);
      } catch {
        setWalkInSlots([]);
      } finally {
        setLoadingWalkInSlots(false);
      }
    },
    [salonId]
  );

  useEffect(() => {
    if (walkInOpen && walkInServiceId && walkInDate) {
      loadWalkInSlots(walkInServiceId, walkInDate);
    }
  }, [walkInOpen, walkInServiceId, walkInDate, loadWalkInSlots]);

  const currencySymbol = currentSalon?.branding?.currencySymbol || shop.currencySymbol;
  const activeServicesList = useMemo(() => services.filter((s) => s.is_active), [services]);

  const handleAddWalkIn = async (e) => {
    e.preventDefault();
    if (!walkInServiceId) {
      setWalkInError('Add at least one active service before booking a walk-in.');
      return;
    }
    if (!walkInName.trim() || !walkInPhone.trim()) {
      setWalkInError('Customer name and phone are required.');
      return;
    }
    if (!walkInSlot) {
      setWalkInError('Please select an available slot.');
      return;
    }
    setWalkInError('');
    const res = await runAction(
      () =>
        api.createAppointment({
          salon_id: salonId,
          service_id: Number(walkInServiceId),
          staff_id: walkInSlot.staff_id,
          start_at: walkInSlot.start_at,
          customer_name: walkInName.trim(),
          customer_phone: walkInPhone.trim(),
          notes: 'Walk-in added from Owner Dashboard',
        }),
      'Walk-in appointment created.'
    );
    if (res.ok) {
      setWalkInName('');
      setWalkInPhone('');
      setWalkInSlot(null);
      setWalkInOpen(false);
    } else {
      setWalkInError(res.error);
    }
  };

  // Reschedule availability fetcher
  const loadRescheduleSlots = useCallback(
    async (apt, dateIso) => {
      if (!apt || !dateIso) return;
      setLoadingRescheduleSlots(true);
      try {
        const data = await fetchLiveAvailability({
          salonId: apt.salon_id,
          serviceId: apt.service_id,
          date: dateIso,
        });
        setRescheduleSlots(data?.slots || []);
        setRescheduleSlot(null);
      } catch {
        setRescheduleSlots([]);
      } finally {
        setLoadingRescheduleSlots(false);
      }
    },
    []
  );

  const openReschedule = (apt) => {
    const startDate = upcomingDates[0]?.iso || apt.local_date;
    setRescheduleTarget(apt);
    setRescheduleDate(startDate);
    setRescheduleError('');
    loadRescheduleSlots(apt, startDate);
  };

  const saveReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleSlot) {
      setRescheduleError('Pick a new available time slot.');
      return;
    }
    const res = await runAction(
      () =>
        api.rescheduleAppointment(rescheduleTarget.id, {
          start_at: rescheduleSlot.start_at,
          staff_id: rescheduleSlot.staff_id,
        }),
      `Rescheduled ${rescheduleTarget.booking_token}.`
    );
    if (res.ok) {
      setRescheduleTarget(null);
    } else {
      setRescheduleError(res.error);
    }
  };

  const handleCopy = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 2000);
    } catch {
      setCopiedKey('');
    }
  };

  const handleJoinQueue = async (e) => {
    e.preventDefault();
    if (!qName.trim()) return;
    const res = await runAction(
      () =>
        api.joinQueue(salonId, {
          customer_name: qName.trim(),
          customer_phone: qPhone.trim(),
          service_id: qServiceId ? Number(qServiceId) : null,
          entry_source: 'walk_in',
        }),
      `${qName.trim()} added to live queue.`
    );
    if (res.ok) {
      setQName('');
      setQPhone('');
    }
  };

  const handleCreateService = async (e) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        api.createService({
          salon_id: salonId,
          name: srvForm.name.trim(),
          category: srvForm.category,
          description: srvForm.description.trim(),
          price: Number(srvForm.price),
          duration_minutes: Number(srvForm.duration_minutes),
          is_active: true,
          staff_ids: staff.filter((m) => m.is_active).map((m) => m.id),
        }),
      `Added service "${srvForm.name.trim()}".`
    );
    if (res.ok) {
      setSrvForm({ name: '', category: 'cuts', description: '', price: '150', duration_minutes: '30' });
      setNewServiceOpen(false);
      refreshSalonData();
    }
  };

  const handleServicePatch = async (id, patch) => {
    await runAction(async () => {
      await api.updateService(id, patch);
      refreshSalonData();
    }, 'Service updated.');
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        api.createStaff({
          salon_id: salonId,
          display_name: staffForm.display_name.trim(),
          email: staffForm.email.trim(),
          phone: staffForm.phone.trim(),
          job_title: staffForm.job_title.trim(),
          commission_rate: Number(staffForm.commission_rate || 0),
          password: staffForm.password || undefined,
          service_ids: services.filter((s) => s.is_active).map((s) => s.id),
        }),
      `Added staff member "${staffForm.display_name.trim()}".`
    );
    if (res.ok) {
      setStaffForm({ display_name: '', email: '', phone: '', job_title: 'Barber & Stylist', commission_rate: '30', password: '' });
      setNewStaffOpen(false);
      refreshSalonData();
    }
  };

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      {/* Executive Dashboard Top Bar */}
      <header className="bg-forest text-ivory border-b border-gold/25 sticky top-0 z-30">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10 py-3.5 sm:py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/owner/dashboard" className="shrink-0">
              <ShopLogo logo={shop.logo} tone="light" size="sm" />
            </Link>
            <span className="hidden sm:inline-block h-6 w-px bg-ivory/20" aria-hidden="true" />
            <div className="hidden sm:block min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                Owner Console &middot; {salonName}
              </p>
              <p className="text-xs text-ivory/75 truncate">{user?.name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {ownedSalons.length > 1 && (
              <select
                value={selectedSalonId || ''}
                onChange={(e) => setSelectedSalonId(Number(e.target.value))}
                aria-label="Select salon"
                className="hidden md:block rounded-full bg-white/10 border border-gold/40 px-3 py-1.5 text-xs font-semibold text-ivory focus:outline-none"
              >
                {ownedSalons.map((s) => (
                  <option key={s.id} value={s.id} className="text-forest bg-white">
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <Link
              to="/owner/profit-loss"
              className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-white/8 px-3 py-2 text-xs font-semibold text-gold hover:bg-gold hover:text-forest transition-colors"
            >
              <TrendingUp className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Profit &amp; Loss</span>
            </Link>
            {user?.role === 'super_admin' && (
              <Link
                to="/admin"
                className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-ivory/25 px-3 py-2 text-xs text-ivory hover:border-gold hover:text-gold"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin
              </Link>
            )}
            <Link
              to="/"
              className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-ivory/20 px-3 py-2 text-xs font-medium text-ivory hover:border-gold hover:text-gold transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Site</span>
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/owner/login');
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-gold/18 border border-gold/40 px-3 py-2 text-xs font-semibold text-gold hover:bg-gold hover:text-forest transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-8 lg:px-10 py-6 sm:py-10 space-y-6 sm:space-y-8">
        {/* Heading + Primary Actions */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-forest/70">
              {salonName} &middot; Live Operations
            </p>
            <h1 className="font-editorial text-4xl sm:text-5xl font-medium text-forest leading-tight mt-1">
              Bookings, Queue &amp; QR
            </h1>
            <p className="mt-1 text-xs text-charcoal/68">
              Active booking value:{' '}
              <strong className="font-semibold text-forest tabular-nums">
                {formatMoney(kpis.activeRevenue)}
              </strong>{' '}
              &middot; Queue:{' '}
              <span className="inline-flex items-center gap-1 font-semibold text-forest">
                <span
                  className={`h-2 w-2 rounded-full ${
                    wsStatus === 'connected' ? 'bg-emerald-500' : 'bg-gold animate-pulse'
                  }`}
                />
                {wsStatus === 'connected' ? 'WebSocket Live' : 'Syncing'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-forest/20 bg-white px-4 py-2 text-xs font-semibold text-forest hover:bg-ivory"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-gold ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Button to="/owner/profit-loss" variant="outline" size="md">
              <TrendingUp className="h-4 w-4 text-gold" />
              Profit &amp; Loss
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setWalkInServiceId(services.find((s) => s.is_active)?.id || '');
                setWalkInDate(todayISO);
                setWalkInError('');
                setWalkInOpen(true);
              }}
            >
              <Plus className="h-4 w-4 text-gold" />
              Add Walk-In
            </Button>
          </div>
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
        {loadWarning && !error && (
          <div className="flex items-center gap-2 rounded-2xl bg-gold/20 border border-gold/50 px-4 py-3 text-xs text-forest">
            <AlertCircle className="h-4 w-4 shrink-0 text-forest" />
            <span>{loadWarning}</span>
          </div>
        )}
        {ownedSalons.length > 1 && (
          <div className="md:hidden">
            <label htmlFor="mobile-owner-salon-select" className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-forest/70 mb-1">
              Active Salon
            </label>
            <select
              id="mobile-owner-salon-select"
              value={selectedSalonId || ''}
              onChange={(e) => setSelectedSalonId(Number(e.target.value))}
              className="w-full rounded-xl border border-forest/20 bg-white px-3.5 py-2.5 text-xs font-semibold text-forest"
            >
              {ownedSalons.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        )}

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {[
            { label: 'Total Bookings', value: kpis.totalCount, sub: 'Database records', Icon: LayoutList },
            { label: "Today's Bookings", value: kpis.todaysCount, sub: formatReadableDate(todayISO), Icon: CalendarCheck2 },
            { label: 'Waiting in Queue', value: kpis.queueWaiting, sub: `~${queueData?.estimated_wait_minutes || 0} min est.`, Icon: Clock },
            { label: 'Checked-In / Active', value: kpis.checkedInCount, sub: 'In chair or waiting', Icon: UserCheck },
          ].map(({ label, value, sub, Icon }) => (
            <div
              key={label}
              className="rounded-[20px] sm:rounded-[22px] bg-white border border-forest/10 p-4 sm:p-5 shadow-[0_6px_20px_rgba(7,59,50,0.04)] flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.1em] text-charcoal/60 leading-tight">
                  {label}
                </span>
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ivory text-forest">
                  <Icon className="h-3.5 w-3.5 text-gold" />
                </span>
              </div>
              <div>
                <p className="font-editorial text-3xl sm:text-4xl font-semibold text-forest tabular-nums leading-none">
                  {value}
                </p>
                <p className="mt-1 text-[11px] text-charcoal/58 truncate">{sub}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Navigation Tabs */}
        <div
          className="flex flex-wrap gap-1.5 rounded-2xl bg-white border border-forest/12 p-1.5 shadow-sm"
          role="tablist"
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
                className={`inline-flex min-h-[42px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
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

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-gold" />
          </div>
        ) : (
          <>
            {/* TAB 1: APPOINTMENTS */}
            {activeTab === 'appointments' && (
              <div className="rounded-[26px] bg-white border border-forest/12 shadow-[0_10px_30px_rgba(7,59,50,0.05)] overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-forest/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex flex-wrap gap-1.5">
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
                          onClick={() => setStatusFilter(tab.id)}
                          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 ${
                            active ? 'bg-forest text-ivory' : 'bg-ivory/70 text-charcoal/75 hover:text-forest'
                          }`}
                        >
                          <span>{tab.label}</span>
                          <span className={`text-[10px] tabular-nums ${active ? 'text-gold' : 'text-charcoal/50'}`}>
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative w-full lg:w-72">
                    <Search className="h-4 w-4 text-forest/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search guest, phone, token..."
                      className="w-full rounded-full border border-forest/18 bg-ivory/40 pl-10 pr-4 py-2 text-xs sm:text-sm focus:border-forest focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {filteredAppointments.length === 0 ? (
                  <div className="py-16 px-6 text-center space-y-2">
                    <p className="font-editorial text-2xl text-forest">No matching appointments.</p>
                    <p className="text-sm text-charcoal/60">Try adjusting your filters or add a walk-in booking.</p>
                  </div>
                ) : (
                  <>
                    <div className="hidden lg:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-ivory/50 border-b border-forest/10 text-[10px] font-semibold uppercase tracking-[0.18em] text-forest/75">
                            <th className="py-3.5 px-5">Token</th>
                            <th className="py-3.5 px-4">Guest</th>
                            <th className="py-3.5 px-4">Service</th>
                            <th className="py-3.5 px-4">Barber</th>
                            <th className="py-3.5 px-4">Schedule</th>
                            <th className="py-3.5 px-4">Price</th>
                            <th className="py-3.5 px-4">Status</th>
                            <th className="py-3.5 px-5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-forest/8 text-sm">
                          {filteredAppointments.map((apt) => (
                            <tr key={apt.id} className="hover:bg-ivory/30">
                              <td className="py-4 px-5 font-mono text-xs font-semibold text-forest whitespace-nowrap">
                                {apt.booking_token}
                                {apt.queue_number && (
                                  <span className="block text-[10px] text-gold font-sans font-semibold">
                                    Queue #{apt.queue_number}
                                  </span>
                                )}
                              </td>
                              <td className="py-4 px-4">
                                <p className="font-semibold text-forest">{apt.customer_name}</p>
                                <p className="text-xs text-charcoal/62 tabular-nums">{apt.customer_phone}</p>
                              </td>
                              <td className="py-4 px-4">
                                <p className="text-xs font-medium text-charcoal">{apt.service_name}</p>
                                <p className="text-[11px] text-charcoal/55 tabular-nums">{apt.duration_snapshot} min</p>
                              </td>
                              <td className="py-4 px-4 text-xs font-medium text-charcoal/85">{apt.staff_name}</td>
                              <td className="py-4 px-4 whitespace-nowrap">
                                <p className="text-xs font-semibold text-forest">{formatReadableDate(apt.local_date, nowMs)}</p>
                                <p className="text-xs text-charcoal/65 tabular-nums">
                                  {format24hTo12h(apt.local_start_time)} – {format24hTo12h(apt.local_end_time)}
                                </p>
                              </td>
                              <td className="py-4 px-4 font-semibold text-forest tabular-nums">
                                {formatMoney(apt.price_snapshot)}
                              </td>
                              <td className="py-4 px-4">
                                <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${STATUS_STYLES[apt.status] || STATUS_STYLES.confirmed}`}>
                                  {STATUS_LABELS[apt.status] || apt.status}
                                </span>
                              </td>
                              <td className="py-4 px-5">
                                <div className="flex items-center justify-end gap-1.5">
                                  {apt.status === 'confirmed' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => runAction(() => api.checkInAppointment(apt.id, true), `Checked in ${apt.customer_name}.`)}
                                      className="inline-flex h-8 whitespace-nowrap items-center gap-1 rounded-full bg-gold px-2.5 text-[10px] font-semibold uppercase text-forest"
                                    >
                                      <UserCheck className="h-3 w-3" /> Check In
                                    </button>
                                  )}
                                  {(apt.status === 'confirmed' || apt.status === 'checked_in') && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => runAction(() => api.startAppointment(apt.id), `Started ${apt.customer_name}.`)}
                                      className="inline-flex h-8 whitespace-nowrap items-center gap-1 rounded-full bg-forest px-2.5 text-[10px] font-semibold uppercase text-ivory"
                                    >
                                      <Play className="h-3 w-3 text-gold" /> Start
                                    </button>
                                  )}
                                  {apt.status === 'in_progress' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => runAction(() => api.completeAppointment(apt.id), `Completed ${apt.customer_name}.`)}
                                      className="inline-flex h-8 whitespace-nowrap items-center gap-1 rounded-full bg-emerald-700 px-2.5 text-[10px] font-semibold uppercase text-white"
                                    >
                                      <Check className="h-3 w-3" /> Complete
                                    </button>
                                  )}
                                  {apt.status === 'confirmed' && (
                                    <>
                                      <button
                                        type="button"
                                        title="Reschedule"
                                        onClick={() => openReschedule(apt)}
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-forest/15 text-forest hover:bg-ivory"
                                      >
                                        <CalendarClock className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        title="Mark No-Show"
                                        onClick={() => runAction(() => api.noShowAppointment(apt.id), `Marked ${apt.customer_name} no-show.`)}
                                        className="inline-flex h-8 px-2 items-center justify-center rounded-full border border-charcoal/20 text-[10px] font-semibold text-charcoal/75 hover:bg-ivory"
                                      >
                                        NS
                                      </button>
                                    </>
                                  )}
                                  {['confirmed', 'checked_in'].includes(apt.status) && (
                                    <button
                                      type="button"
                                      title="Cancel"
                                      onClick={() => runAction(() => api.cancelAppointment(apt.id, 'Cancelled by owner'), `Cancelled ${apt.booking_token}.`)}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-forest/15 text-charcoal/70 hover:text-charcoal"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Cards */}
                    <div className="lg:hidden divide-y divide-forest/10">
                      {filteredAppointments.map((apt) => (
                        <div key={apt.id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="font-mono text-[11px] font-semibold text-forest/70">{apt.booking_token}</span>
                              <p className="font-semibold text-forest text-base">{apt.customer_name}</p>
                              <p className="text-xs text-charcoal/65 tabular-nums">{apt.customer_phone}</p>
                            </div>
                            <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${STATUS_STYLES[apt.status] || STATUS_STYLES.confirmed}`}>
                              {STATUS_LABELS[apt.status] || apt.status}
                            </span>
                          </div>
                          <div className="text-xs bg-ivory/50 rounded-xl p-3 space-y-0.5">
                            <p className="font-medium text-forest">{apt.service_name} ({apt.duration_snapshot}m) &middot; {formatMoney(apt.price_snapshot)}</p>
                            <p className="tabular-nums text-charcoal/75">
                              {formatReadableDate(apt.local_date, nowMs)} &middot; {format24hTo12h(apt.local_start_time)} &middot; {apt.staff_name}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {apt.status === 'confirmed' && (
                              <button type="button" onClick={() => runAction(() => api.checkInAppointment(apt.id, true), 'Checked in!')} className="min-h-[38px] rounded-full bg-gold px-3.5 text-xs font-semibold text-forest">
                                Check In
                              </button>
                            )}
                            {(apt.status === 'confirmed' || apt.status === 'checked_in') && (
                              <button type="button" onClick={() => runAction(() => api.startAppointment(apt.id), 'Service started!')} className="min-h-[38px] rounded-full bg-forest px-3.5 text-xs font-semibold text-ivory">
                                Start
                              </button>
                            )}
                            {apt.status === 'in_progress' && (
                              <button type="button" onClick={() => runAction(() => api.completeAppointment(apt.id), 'Completed!')} className="min-h-[38px] rounded-full bg-emerald-700 px-3.5 text-xs font-semibold text-white">
                                Complete
                              </button>
                            )}
                            {apt.status === 'confirmed' && (
                              <button type="button" onClick={() => openReschedule(apt)} className="min-h-[38px] rounded-full border border-forest/20 px-3 text-xs font-medium text-forest">
                                Reschedule
                              </button>
                            )}
                            {['confirmed', 'checked_in'].includes(apt.status) && (
                              <button type="button" onClick={() => runAction(() => api.cancelAppointment(apt.id, 'Cancelled by owner'), 'Cancelled.')} className="min-h-[38px] rounded-full border border-charcoal/20 px-3 text-xs font-medium text-charcoal/75">
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 2: LIVE QUEUE (WebSocket) */}
            {activeTab === 'queue' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <form onSubmit={handleJoinQueue} className="lg:col-span-4 rounded-[24px] bg-white border border-forest/12 p-6 space-y-4">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Walk-In Intake</p>
                    <h2 className="font-editorial text-2xl font-medium text-forest">Add to Live Queue</h2>
                  </div>
                  <input type="text" required placeholder="Customer name *" value={qName} onChange={(e) => setQName(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
                  <input type="tel" placeholder="Phone (optional)" value={qPhone} onChange={(e) => setQPhone(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
                  <select value={qServiceId} onChange={(e) => setQServiceId(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm">
                    <option value="">General Walk-In</option>
                    {services.filter((s) => s.is_active).map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.duration_minutes}m)</option>
                    ))}
                  </select>
                  <Button type="submit" variant="primary" size="md" disabled={busy} className="w-full">
                    <Plus className="h-4 w-4 text-gold" /> Add to Queue
                  </Button>
                </form>

                <div className="lg:col-span-8 rounded-[24px] bg-white border border-forest/12 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-editorial text-2xl font-medium text-forest">Live Queue Board</h2>
                      <p className="text-xs text-charcoal/65">
                        {queueData?.waiting_count || 0} waiting &middot; {queueData?.serving_count || 0} serving &middot; ~{queueData?.estimated_wait_minutes || 0} min wait
                      </p>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-semibold uppercase ${wsStatus === 'connected' ? 'bg-emerald-100 text-emerald-900' : 'bg-gold/25 text-forest'}`}>
                      <Radio className="h-3 w-3" /> {wsStatus}
                    </span>
                  </div>

                  {(queueData?.entries || []).length === 0 ? (
                    <p className="py-10 text-center text-sm text-charcoal/60 bg-ivory/40 rounded-2xl">Queue is currently empty.</p>
                  ) : (
                    <div className="space-y-3">
                      {queueData.entries.map((q) => (
                        <div key={q.id} className="rounded-2xl bg-ivory/50 border border-forest/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <span className="font-mono text-sm font-bold text-forest mr-2">#{q.queue_number}</span>
                            <span className="font-semibold text-forest">{q.customer_name || 'Guest'}</span>
                            <span className="ml-2 rounded-full bg-white border border-forest/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase">
                              {q.status}
                            </span>
                            <p className="text-xs text-charcoal/65 mt-0.5">
                              {q.service_name || 'Walk-in'} &middot; {q.assigned_staff_name || 'Unassigned'} &middot;{' '}
                              {String(q.entry_source || 'walk_in')
                                .replace(/_/g, ' ')
                                .replace(/\b\w/g, (c) => c.toUpperCase())}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {q.status === 'waiting' && (
                              <Button size="sm" variant="outline" disabled={busy} onClick={() => runAction(() => api.callQueueEntry(q.id), `Called #${q.queue_number}.`)}>
                                Call
                              </Button>
                            )}
                            {['waiting', 'called'].includes(q.status) && (
                              <Button size="sm" variant="primary" disabled={busy} onClick={() => runAction(() => api.startQueueEntry(q.id), `Serving #${q.queue_number}.`)}>
                                Start
                              </Button>
                            )}
                            {q.status === 'serving' && (
                              <Button size="sm" variant="gold" disabled={busy} onClick={() => runAction(() => api.completeQueueEntry(q.id), `Completed #${q.queue_number}.`)}>
                                Complete
                              </Button>
                            )}
                            {['waiting', 'called'].includes(q.status) && (
                              <Button size="sm" variant="ghost" disabled={busy} onClick={() => runAction(() => api.skipQueueEntry(q.id), `Skipped #${q.queue_number}.`)}>
                                Skip
                              </Button>
                            )}
                            {['waiting', 'called', 'serving'].includes(q.status) && (
                              <Button size="sm" variant="ghost" disabled={busy} onClick={() => runAction(() => api.cancelQueueEntry(q.id), `Removed #${q.queue_number}.`)}>
                                Cancel
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: SCAN QR (Server Verification) */}
            {activeTab === 'scanner' && (
              <BookingQrScanner
                formatMoney={formatMoney}
                onVerify={async (token) => {
                  try {
                    const booking = await api.verifyBookingToken(token);
                    return { ok: true, booking };
                  } catch (err) {
                    return { ok: false, error: err?.detail || 'Booking token not found.' };
                  }
                }}
                onCheckIn={async (bookingId, addToQueue) => {
                  try {
                    const booking = await api.checkInAppointment(bookingId, addToQueue);
                    await loadAll();
                    return { ok: true, booking };
                  } catch (err) {
                    return { ok: false, error: err?.detail || 'Check-in failed.' };
                  }
                }}
              />
            )}

            {/* TAB 4: SHOP & ATTENDANCE QR CODES */}
            {activeTab === 'shop-qr' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-[26px] bg-white border border-forest/12 p-6 sm:p-8 space-y-5">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Customer Booking QR</p>
                    <h2 className="font-editorial text-3xl font-medium text-forest">Scan to Book</h2>
                    <p className="text-xs text-charcoal/70 mt-1">
                      Permanent public QR linking directly to {salonName}&rsquo;s live booking page.
                    </p>
                  </div>
                  <div className="flex justify-center rounded-2xl bg-ivory/65 border border-gold/40 p-6">
                    <ShopQrCode shop={{ ...shop, slug: salonSlug, name: salonName }} size={210} />
                  </div>
                  <div className="flex gap-2">
                    <code className="flex-1 truncate rounded-xl bg-ivory border border-forest/12 px-3 py-2 text-xs font-mono text-forest">
                      {shopBookingUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy('shop', shopBookingUrl)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-forest px-3.5 py-2 text-xs font-semibold text-ivory"
                    >
                      {copiedKey === 'shop' ? <CheckCheck className="h-3.5 w-3.5 text-gold" /> : <Copy className="h-3.5 w-3.5 text-gold" />}
                      Copy
                    </button>
                  </div>
                </div>

                <div className="rounded-[26px] bg-white border border-forest/12 p-6 sm:p-8 space-y-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Owner-Only Secret</p>
                      <h2 className="font-editorial text-3xl font-medium text-forest">Staff Attendance QR</h2>
                      <p className="text-xs text-charcoal/70 mt-1">
                        Authenticated staff scan this daily to clock in/out. Rotate anytime if leaked.
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => runAction(() => api.rotateSalonQr(salonId), 'Attendance QR secret rotated! Print the updated QR.')}
                    >
                      <RotateCw className="h-3.5 w-3.5 text-gold" />
                      Rotate
                    </Button>
                  </div>

                  {staffAttendanceUrl ? (
                    <>
                      <div className="flex justify-center rounded-2xl bg-ivory/65 border border-gold/40 p-6">
                        <QrCodeDisplay
                          value={staffAttendanceUrl}
                          label="Staff Check-In QR"
                          size={210}
                          downloadFilename={`${salonSlug}-staff-attendance-qr.png`}
                          caption="Display in the staff room. Requires authenticated staff login."
                        />
                      </div>
                      <div className="flex gap-2">
                        <code className="flex-1 truncate rounded-xl bg-ivory border border-forest/12 px-3 py-2 text-xs font-mono text-forest">
                          {staffAttendanceUrl}
                        </code>
                        <button
                          type="button"
                          onClick={() => handleCopy('att', staffAttendanceUrl)}
                          className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-forest px-3.5 py-2 text-xs font-semibold text-ivory"
                        >
                          {copiedKey === 'att' ? <CheckCheck className="h-3.5 w-3.5 text-gold" /> : <Copy className="h-3.5 w-3.5 text-gold" />}
                          Copy
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-charcoal/60">Attendance QR unavailable for your permission level.</p>
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: SERVICES CRUD */}
            {activeTab === 'services' && (
              <div className="rounded-[26px] bg-white border border-forest/12 shadow-[0_10px_30px_rgba(7,59,50,0.05)] overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-forest/10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Live Catalog</p>
                    <h2 className="font-editorial text-3xl font-medium text-forest">Service Management</h2>
                  </div>
                  <Button variant="primary" size="md" onClick={() => setNewServiceOpen(true)}>
                    <Plus className="h-4 w-4 text-gold" /> Add Service
                  </Button>
                </div>

                <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {services.map((srv) => (
                    <div key={srv.id} className={`rounded-2xl border p-4 space-y-3 ${srv.is_active ? 'bg-ivory/40 border-forest/12' : 'bg-white border-dashed border-charcoal/25 opacity-75'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-editorial text-xl font-medium text-forest truncate">{srv.name}</p>
                          <p className="text-[11px] text-charcoal/60 capitalize">{srv.category}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleServicePatch(srv.id, { is_active: !srv.is_active })}
                          className={`rounded-full px-3 py-1 text-[10px] font-semibold uppercase border ${srv.is_active ? 'bg-forest text-ivory border-forest' : 'bg-white text-charcoal/65 border-charcoal/25'}`}
                        >
                          {srv.is_active ? 'Active' : 'Hidden'}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div>
                          <label className="text-[10px] uppercase font-semibold text-forest/70 block mb-1">Price ({currencySymbol})</label>
                          <input
                            key={`${srv.id}-price-${srv.price}`}
                            type="number"
                            min="0"
                            step="any"
                            defaultValue={Number(srv.price)}
                            onBlur={(e) => {
                              const next = Number(e.target.value);
                              if (Number.isFinite(next) && next >= 0 && next !== Number(srv.price)) {
                                handleServicePatch(srv.id, { price: next });
                              }
                            }}
                            className="w-full rounded-xl border border-forest/18 bg-white px-3 py-1.5 font-semibold text-forest tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] uppercase font-semibold text-forest/70 block mb-1">Minutes</label>
                          <input
                            key={`${srv.id}-dur-${srv.duration_minutes}`}
                            type="number"
                            min="5"
                            step="5"
                            defaultValue={srv.duration_minutes}
                            onBlur={(e) => {
                              const next = Number(e.target.value);
                              if (Number.isFinite(next) && next >= 5 && next !== srv.duration_minutes) {
                                handleServicePatch(srv.id, { duration_minutes: next });
                              }
                            }}
                            className="w-full rounded-xl border border-forest/18 bg-white px-3 py-1.5 font-semibold text-forest tabular-nums"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end pt-1">
                        {srv.is_active ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => runAction(async () => { await api.deleteService(srv.id); refreshSalonData(); }, `Hidden ${srv.name}. You can re-enable it anytime.`)}
                            className="inline-flex items-center gap-1 text-[11px] text-charcoal/55 hover:text-forest"
                          >
                            <Trash2 className="h-3 w-3" /> Hide Service
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleServicePatch(srv.id, { is_active: true })}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-forest hover:text-charcoal"
                          >
                            <Check className="h-3 w-3 text-gold" /> Restore Service
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 6: STAFF, ATTENDANCE, LEAVES & AUDIT */}
            {activeTab === 'team' && (
              <div className="space-y-6">
                <div className="rounded-[26px] bg-white border border-forest/12 p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Artisans &amp; Payroll</p>
                      <h2 className="font-editorial text-3xl font-medium text-forest">Staff Directory</h2>
                    </div>
                    <Button variant="primary" size="md" onClick={() => setNewStaffOpen(true)}>
                      <UserPlus className="h-4 w-4 text-gold" /> Add Staff
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {staff.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-2xl border p-4 space-y-2 ${
                          m.is_active !== false ? 'bg-ivory/50 border-forest/10' : 'bg-white border-dashed border-charcoal/25 opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-forest truncate">{m.display_name}</p>
                          <span className="rounded-full bg-white border border-forest/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-forest shrink-0">
                            {m.commission_rate ?? 0}% comm.
                          </span>
                        </div>
                        <p className="text-xs text-charcoal/70">{m.job_title}</p>
                        <p className="text-[11px] text-charcoal/55 truncate">{m.email || '—'}</p>
                        <div className="pt-1 flex items-center justify-between gap-2">
                          <span className={`text-[10px] font-semibold uppercase ${m.is_active !== false ? 'text-emerald-800' : 'text-charcoal/55'}`}>
                            {m.is_active !== false ? 'Active' : 'Inactive'}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                async () => {
                                  await api.updateStaff(m.id, { is_active: !(m.is_active !== false) });
                                  refreshSalonData();
                                },
                                `${m.display_name} marked ${m.is_active !== false ? 'inactive' : 'active'}.`
                              )
                            }
                            className="rounded-full border border-forest/18 bg-white px-2.5 py-1 text-[10px] font-semibold uppercase text-forest hover:bg-ivory"
                          >
                            {m.is_active !== false ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Pending Leaves */}
                  <div className="rounded-[26px] bg-white border border-forest/12 p-5 sm:p-6 space-y-4">
                    <h2 className="font-editorial text-2xl font-medium text-forest inline-flex items-center gap-2">
                      <CalendarOff className="h-5 w-5 text-gold" /> Leave Requests ({leaves.length})
                    </h2>
                    {leaves.length === 0 ? (
                      <p className="text-xs text-charcoal/60">No leave requests yet.</p>
                    ) : (
                      leaves.map((lv) => (
                        <div key={lv.id} className="rounded-xl bg-ivory/50 border border-forest/10 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div>
                            <p className="font-semibold text-forest">{lv.staff_name} &middot; {lv.start_date} &rarr; {lv.end_date}</p>
                            <p className="text-charcoal/70">{lv.reason}</p>
                          </div>
                          {lv.status === 'pending' ? (
                            <div className="flex gap-1.5">
                              <Button size="sm" variant="primary" disabled={busy} onClick={() => runAction(() => api.reviewLeave(lv.id, 'approved'), 'Leave approved.')}>
                                Approve
                              </Button>
                              <Button size="sm" variant="outline" disabled={busy} onClick={() => runAction(() => api.reviewLeave(lv.id, 'rejected'), 'Leave rejected.')}>
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="rounded-full bg-white border border-forest/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-forest">
                              {lv.status}
                            </span>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {/* Attendance Report */}
                  <div className="rounded-[26px] bg-white border border-forest/12 p-5 sm:p-6 space-y-4">
                    <h2 className="font-editorial text-2xl font-medium text-forest">Attendance Log ({attendance.length})</h2>
                    {attendance.length === 0 ? (
                      <p className="text-xs text-charcoal/60">No attendance entries recorded yet.</p>
                    ) : (
                      attendance.slice(0, 10).map((rec) => (
                        <div key={rec.id} className="rounded-xl bg-ivory/50 border border-forest/10 p-3 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-semibold text-forest">{rec.staff_name} &middot; {rec.work_date}</p>
                            <p className="text-charcoal/65 tabular-nums">
                              In: {new Date(rec.check_in_at).toLocaleTimeString()}
                              {rec.check_out_at ? ` · Out: ${new Date(rec.check_out_at).toLocaleTimeString()}` : ' · Active'}
                            </p>
                          </div>
                          <span className="rounded-full bg-white border border-forest/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-forest">
                            {rec.source}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Notifications Delivery & Retry */}
                <div className="rounded-[26px] bg-white border border-forest/12 p-5 sm:p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-editorial text-2xl font-medium text-forest">
                      Notifications ({notifications.length})
                    </h2>
                    <span className="text-[10px] uppercase tracking-[0.14em] text-charcoal/55 font-semibold">
                      {notifications.filter((n) => n.delivery_status === 'failed').length} failed
                    </span>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-charcoal/60">No notifications sent yet.</p>
                  ) : (
                    <div className="divide-y divide-forest/8 text-xs">
                      {notifications.slice(0, 10).map((n) => (
                        <div key={n.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-semibold text-forest uppercase">{String(n.event_type || '').replace(/_/g, ' ')}</span>
                            <span className="text-charcoal/65 ml-2">
                              {n.channel?.toUpperCase()} &rarr; {n.recipient_contact}
                            </span>
                            {n.error_message && (
                              <p className="text-[11px] text-amber-800 truncate max-w-md">{n.error_message}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                                n.delivery_status === 'sent'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : n.delivery_status === 'failed'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-ivory text-forest'
                              }`}
                            >
                              {n.delivery_status}
                            </span>
                            {n.delivery_status === 'failed' && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => runAction(() => api.retryNotification(n.id), 'Notification retry dispatched.')}
                              >
                                Retry
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recent Audit Logs */}
                <div className="rounded-[26px] bg-white border border-forest/12 p-5 sm:p-6 space-y-3">
                  <h2 className="font-editorial text-2xl font-medium text-forest">Recent Audit Trail</h2>
                  {auditLogs.length === 0 ? (
                    <p className="text-xs text-charcoal/60">No audit entries yet.</p>
                  ) : (
                    <div className="divide-y divide-forest/8 text-xs">
                      {auditLogs.slice(0, 12).map((log) => (
                        <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-mono font-semibold text-forest">{log.action}</span>
                            <span className="text-charcoal/65 ml-2">by {log.actor_name || log.actor_email || 'System'}</span>
                          </div>
                          <span className="text-charcoal/50 tabular-nums">{new Date(log.created_at).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Walk-In Modal */}
      {walkInOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-charcoal/55 backdrop-blur-[2px]" onClick={() => setWalkInOpen(false)} />
          <form onSubmit={handleAddWalkIn} className="relative z-10 w-full max-w-md rounded-[26px] bg-white p-6 shadow-2xl border border-forest/15 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <h3 className="font-editorial text-3xl font-medium text-forest">Add Walk-In</h3>
              <button type="button" onClick={() => setWalkInOpen(false)} className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-forest/15"><X className="h-4 w-4" /></button>
            </div>
            <input type="text" required placeholder="Customer name *" value={walkInName} onChange={(e) => setWalkInName(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
            <input type="tel" required placeholder="Phone number *" value={walkInPhone} onChange={(e) => setWalkInPhone(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
            {activeServicesList.length === 0 ? (
              <p className="text-xs bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2.5 text-amber-950">
                No active services found. Add or restore a service in the Services tab first.
              </p>
            ) : (
              <select value={walkInServiceId} onChange={(e) => setWalkInServiceId(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm">
                {activeServicesList.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} — {formatMoney(s.price)} ({s.duration_minutes}m)</option>
                ))}
              </select>
            )}
            <select value={walkInDate} onChange={(e) => setWalkInDate(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm">
              {upcomingDates.map((d) => (
                <option key={d.iso} value={d.iso}>{d.label}</option>
              ))}
            </select>
            {loadingWalkInSlots ? (
              <div className="py-4 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-gold" /></div>
            ) : walkInSlots.length === 0 ? (
              <p className="text-xs text-charcoal/60 text-center py-3">No open slots on this date.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto">
                {walkInSlots.map((sl) => {
                  const active = walkInSlot?.start_at === sl.start_at && walkInSlot?.staff_id === sl.staff_id;
                  return (
                    <button key={`${sl.start_at}-${sl.staff_id}`} type="button" onClick={() => setWalkInSlot(sl)} className={`rounded-xl border p-2 text-left text-xs ${active ? 'bg-forest text-ivory border-forest' : 'bg-white border-forest/18 text-forest'}`}>
                      <span className="font-semibold block tabular-nums">{format24hTo12h(sl.start)}</span>
                      <span className={`text-[10px] ${active ? 'text-gold' : 'text-charcoal/60'}`}>{sl.staff_name}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {walkInError && <p className="text-xs bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 text-amber-950">{walkInError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="md" onClick={() => setWalkInOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" size="md" disabled={busy || activeServicesList.length === 0}>Confirm Walk-In</Button>
            </div>
          </form>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-charcoal/55 backdrop-blur-[2px]" onClick={() => setRescheduleTarget(null)} />
          <form onSubmit={saveReschedule} className="relative z-10 w-full max-w-md rounded-[26px] bg-white p-6 shadow-2xl border border-forest/15 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-mono text-gold uppercase">{rescheduleTarget.booking_token}</p>
                <h3 className="font-editorial text-3xl font-medium text-forest">Reschedule Guest</h3>
              </div>
              <button type="button" onClick={() => setRescheduleTarget(null)} className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-forest/15"><X className="h-4 w-4" /></button>
            </div>
            <select value={rescheduleDate} onChange={(e) => { setRescheduleDate(e.target.value); loadRescheduleSlots(rescheduleTarget, e.target.value); }} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm">
              {upcomingDates.map((d) => <option key={d.iso} value={d.iso}>{d.label}</option>)}
            </select>
            {loadingRescheduleSlots ? (
              <div className="py-4 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-gold" /></div>
            ) : (
              <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                {rescheduleSlots.map((sl) => {
                  const active = rescheduleSlot?.start_at === sl.start_at && rescheduleSlot?.staff_id === sl.staff_id;
                  return (
                    <button key={`${sl.start_at}-${sl.staff_id}`} type="button" onClick={() => setRescheduleSlot(sl)} className={`rounded-xl border p-2 text-left text-xs ${active ? 'bg-forest text-ivory border-forest' : 'bg-white border-forest/18 text-forest'}`}>
                      <span className="font-semibold block tabular-nums">{format24hTo12h(sl.start)}</span>
                      <span className={`text-[10px] ${active ? 'text-gold' : 'text-charcoal/60'}`}>{sl.staff_name}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {rescheduleError && <p className="text-xs bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 text-amber-950">{rescheduleError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="md" onClick={() => setRescheduleTarget(null)}>Cancel</Button>
              <Button type="submit" variant="primary" size="md" disabled={busy || !rescheduleSlot}>Save Changes</Button>
            </div>
          </form>
        </div>
      )}

      {/* Add Service Modal */}
      {newServiceOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-charcoal/55 backdrop-blur-[2px]" onClick={() => setNewServiceOpen(false)} />
          <form onSubmit={handleCreateService} className="relative z-10 w-full max-w-md rounded-[26px] bg-white p-6 shadow-2xl border border-forest/15 space-y-3.5">
            <h3 className="font-editorial text-3xl font-medium text-forest">Add Service</h3>
            <input type="text" required placeholder="Service name *" value={srvForm.name} onChange={(e) => setSrvForm({ ...srvForm, name: e.target.value })} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
            <select value={srvForm.category} onChange={(e) => setSrvForm({ ...srvForm, category: e.target.value })} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm">
              <option value="cuts">Cuts &amp; Fades</option>
              <option value="beard">Beard &amp; Combo</option>
              <option value="care">Styling &amp; Care</option>
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input type="number" required min="0" placeholder="Price" value={srvForm.price} onChange={(e) => setSrvForm({ ...srvForm, price: e.target.value })} className="rounded-xl border border-forest/20 bg-ivory/35 px-3 py-2.5 text-sm" />
              <input type="number" required min="5" step="5" placeholder="Duration (min)" value={srvForm.duration_minutes} onChange={(e) => setSrvForm({ ...srvForm, duration_minutes: e.target.value })} className="rounded-xl border border-forest/20 bg-ivory/35 px-3 py-2.5 text-sm" />
            </div>
            <textarea rows={2} placeholder="Short description" value={srvForm.description} onChange={(e) => setSrvForm({ ...srvForm, description: e.target.value })} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2 text-sm" />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="md" onClick={() => setNewServiceOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" size="md" disabled={busy}>Create Service</Button>
            </div>
          </form>
        </div>
      )}

      {/* Add Staff Modal */}
      {newStaffOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-charcoal/55 backdrop-blur-[2px]" onClick={() => setNewStaffOpen(false)} />
          <form onSubmit={handleCreateStaff} className="relative z-10 w-full max-w-md rounded-[26px] bg-white p-6 shadow-2xl border border-forest/15 space-y-3.5">
            <h3 className="font-editorial text-3xl font-medium text-forest">Add Staff Member</h3>
            <input type="text" required placeholder="Full Name *" value={staffForm.display_name} onChange={(e) => setStaffForm({ ...staffForm, display_name: e.target.value })} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
            <input type="email" required placeholder="Email *" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <input type="tel" placeholder="Phone" value={staffForm.phone} onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })} className="rounded-xl border border-forest/20 bg-ivory/35 px-3 py-2.5 text-sm" />
              <input type="number" min="0" max="100" placeholder="Commission %" value={staffForm.commission_rate} onChange={(e) => setStaffForm({ ...staffForm, commission_rate: e.target.value })} className="rounded-xl border border-forest/20 bg-ivory/35 px-3 py-2.5 text-sm" />
            </div>
            <input type="text" placeholder="Job Title" value={staffForm.job_title} onChange={(e) => setStaffForm({ ...staffForm, job_title: e.target.value })} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
            <input type="password" minLength={8} placeholder="Initial Password (optional)" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="md" onClick={() => setNewStaffOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" size="md" disabled={busy}>Create Staff</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
