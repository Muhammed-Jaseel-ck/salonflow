import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { shopConfig } from '../config/shopConfig';
import { generateOpaqueBookingToken } from '../services/qrService';
import {
  SHOP_TIMEZONE,
  getISTDateISO,
  getUpcomingISTDates,
  formatISTReadableDate,
  computeAppointmentWindow,
  getSlotAvailability,
  validateBookingWindow,
  getAppointmentSlotState,
} from '../services/availabilityService';

const ShopContext = createContext(null);

const APPOINTMENTS_KEY = `salonflow_${shopConfig.id}_appointments_v6`;
const OWNER_SESSION_KEY = `salonflow_${shopConfig.id}_owner_v1`;
const LAST_BOOKING_KEY = `salonflow_${shopConfig.id}_last_booking_v1`;
const SERVICES_KEY = `salonflow_${shopConfig.id}_services_v1`;
const EXPENSES_KEY = `salonflow_${shopConfig.id}_expenses_v1`;

function loadExpenses() {
  try {
    const raw = localStorage.getItem(EXPENSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadServices(defaultServices) {
  try {
    const raw = localStorage.getItem(SERVICES_KEY);
    if (!raw) return defaultServices;
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved) || saved.length === 0) return defaultServices;
    // Merge onto defaults so local asset imports always remain valid
    return defaultServices.map((def) => {
      const override = saved.find((item) => item.id === def.id);
      if (!override) return def;
      const minutes = Number(override.durationMinutes) || def.durationMinutes;
      return {
        ...def,
        price: Number.isFinite(Number(override.price)) ? Number(override.price) : def.price,
        durationMinutes: minutes,
        duration: `${minutes} min`,
        durationLabel: `${minutes} minutes`,
        active: override.active !== undefined ? Boolean(override.active) : true,
      };
    });
  } catch {
    return defaultServices;
  }
}

export function toISODate(dateObj) {
  return getISTDateISO(dateObj);
}

export function getTodayISO() {
  return getISTDateISO(new Date());
}

export function getUpcomingDates(count = 10, nowMs = Date.now()) {
  return getUpcomingISTDates(count, nowMs);
}

export function formatReadableDate(iso, nowMs = Date.now()) {
  return formatISTReadableDate(iso, nowMs);
}

function loadInitialAppointments() {
  try {
    const raw = localStorage.getItem(APPOINTMENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors and fall back to seed data
  }
  return shopConfig.initialAppointments;
}

function loadOwnerSession() {
  try {
    const raw = localStorage.getItem(OWNER_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function loadLastBooking(appointmentsList) {
  try {
    const raw = localStorage.getItem(LAST_BOOKING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.id) {
      return appointmentsList.find((a) => a.id === parsed.id) || parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function ShopProvider({ children, config = shopConfig }) {
  const [appointments, setAppointments] = useState(loadInitialAppointments);
  const [services, setServices] = useState(() => loadServices(config.services));
  const [expenses, setExpenses] = useState(loadExpenses);
  const [ownerSession, setOwnerSession] = useState(loadOwnerSession);
  const [selectedServiceIds, setSelectedServiceIds] = useState([]);
  const [lastBooking, setLastBooking] = useState(() => loadLastBooking(appointments));
  const [nowMs, setNowMs] = useState(() => Date.now());

  const mergedShop = useMemo(
    () => ({ ...config, services }),
    [config, services]
  );

  useEffect(() => {
    try {
      const persistable = services.map((s) => ({
        id: s.id,
        price: s.price,
        durationMinutes: s.durationMinutes,
        active: s.active !== false,
      }));
      localStorage.setItem(SERVICES_KEY, JSON.stringify(persistable));
    } catch {
      // ignore storage errors
    }
  }, [services]);

  useEffect(() => {
    try {
      localStorage.setItem(EXPENSES_KEY, JSON.stringify(expenses));
    } catch {
      // ignore storage errors
    }
  }, [expenses]);

  const addExpense = useCallback(({ title, category, amount, date, notes = '' }) => {
    const record = {
      id: `exp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      title: String(title || '').trim(),
      category: category || 'Other',
      amount: Math.max(0, Number(amount) || 0),
      date: date || getISTDateISO(new Date()),
      notes: String(notes || '').trim(),
      createdAt: new Date().toISOString(),
    };
    setExpenses((prev) => [record, ...prev]);
    return record;
  }, []);

  const deleteExpense = useCallback((id) => {
    setExpenses((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshAvailabilityNow = useCallback(() => {
    setNowMs(Date.now());
  }, []);

  // Live clock refresh + focus/visibility recalculation + cross-tab localStorage sync
  useEffect(() => {
    const intervalMs = config.booking?.autoRefreshMs || 15000;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);

    const handleFocus = () => setNowMs(Date.now());
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    };
    const handleStorage = (event) => {
      if (event.key === APPOINTMENTS_KEY && event.newValue) {
        try {
          const synced = JSON.parse(event.newValue);
          if (Array.isArray(synced)) {
            setAppointments(synced);
            setNowMs(Date.now());
          }
        } catch {
          // ignore malformed storage updates
        }
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('storage', handleStorage);
    };
  }, [config.booking?.autoRefreshMs]);

  useEffect(() => {
    try {
      localStorage.setItem(APPOINTMENTS_KEY, JSON.stringify(appointments));
    } catch {
      // ignore quota/private-mode failures
    }
  }, [appointments]);

  useEffect(() => {
    try {
      if (lastBooking) {
        localStorage.setItem(LAST_BOOKING_KEY, JSON.stringify(lastBooking));
      }
    } catch {
      // ignore quota/private-mode failures
    }
  }, [lastBooking]);

  useEffect(() => {
    try {
      if (ownerSession) {
        localStorage.setItem(OWNER_SESSION_KEY, JSON.stringify(ownerSession));
      } else {
        localStorage.removeItem(OWNER_SESSION_KEY);
      }
    } catch {
      // ignore quota/private-mode failures
    }
  }, [ownerSession]);

  const getServiceById = useCallback(
    (id) => services.find((s) => s.id === id) || null,
    [services]
  );

  const getBarberById = useCallback(
    (id) => config.barbers.find((b) => b.id === id) || null,
    [config.barbers]
  );

  const updateService = useCallback((id, patch) => {
    setServices((prev) =>
      prev.map((srv) => {
        if (srv.id !== id) return srv;
        const nextMinutes =
          patch.durationMinutes !== undefined
            ? Math.max(5, Math.min(240, Number(patch.durationMinutes) || srv.durationMinutes))
            : srv.durationMinutes;
        const nextPrice =
          patch.price !== undefined
            ? Math.max(0, Number(patch.price) || 0)
            : srv.price;
        return {
          ...srv,
          price: nextPrice,
          durationMinutes: nextMinutes,
          duration: `${nextMinutes} min`,
          durationLabel: `${nextMinutes} minutes`,
          active: patch.active !== undefined ? Boolean(patch.active) : srv.active,
        };
      })
    );
  }, []);

  const resetServices = useCallback(() => {
    setServices(config.services);
  }, [config.services]);

  const calculateTotals = useCallback(
    (serviceIds) => {
      return serviceIds.reduce(
        (acc, id) => {
          const s = services.find((srv) => srv.id === id);
          if (s) {
            acc.price += s.price;
            acc.duration += s.durationMinutes;
          }
          return acc;
        },
        { price: 0, duration: 0 }
      );
    },
    [services]
  );

  const toggleServiceId = useCallback((id) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const clearServiceSelection = useCallback(() => {
    setSelectedServiceIds([]);
  }, []);

  const getSlotAvailabilityFor = useCallback(
    ({ dateISO, startTimeLabel, durationMinutes = 30, barberId = 'any', excludeId = null, atTimeMs }) => {
      return getSlotAvailability({
        dateISO,
        startTimeLabel,
        durationMinutes,
        barberId,
        barbers: config.barbers,
        appointments,
        nowMs: atTimeMs ?? nowMs,
        excludeId,
      });
    },
    [appointments, config.barbers, nowMs]
  );

  const isSlotTaken = useCallback(
    (date, time, barberId, excludeId = null, durationMinutes = 30) => {
      return !getSlotAvailability({
        dateISO: date,
        startTimeLabel: time,
        durationMinutes,
        barberId,
        barbers: config.barbers,
        appointments,
        nowMs,
        excludeId,
      }).isAvailable;
    },
    [appointments, config.barbers, nowMs]
  );

  const getSlotState = useCallback(
    (appointment) => getAppointmentSlotState(appointment, nowMs),
    [nowMs]
  );

  /**
   * Re-checks availability against the live current clock right before saving
   * and persists exact Asia/Kolkata start/end timestamps on the record.
   */
  const createAppointment = useCallback(
    ({
      customerName,
      customerPhone,
      customerEmail,
      serviceIds,
      barberId,
      date,
      time,
      notes = '',
      source = 'Online',
      status = 'pending',
    }) => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      const totals = calculateTotals(serviceIds);

      const validation = validateBookingWindow({
        dateISO: date,
        startTimeLabel: time,
        durationMinutes: totals.duration,
        barberId,
        barbers: config.barbers,
        appointments,
        nowMs: currentNow,
      });

      if (!validation.ok) {
        const err = new Error(validation.reason || 'Selected time slot is no longer available.');
        err.code = 'SLOT_CONFLICT';
        throw err;
      }

      const window = validation.availability.window;
      const assignedBarberId =
        barberId && barberId !== 'any'
          ? barberId
          : validation.assignedBarberId || config.barbers[0].id;

      const record = {
        id: `apt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        reference: `${config.bookingPrefix}-${Math.floor(100000 + Math.random() * 900000)}`,
        token: generateOpaqueBookingToken(),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: (customerEmail || '').trim(),
        serviceIds: [...serviceIds],
        barberId: assignedBarberId,
        date,
        time: window.startTimeLabel,
        endTime: window.endTimeLabel,
        startTimestamp: window.startTimestamp,
        endTimestamp: window.endTimestamp,
        startISO: window.startISO,
        endISO: window.endISO,
        timezone: SHOP_TIMEZONE,
        totalPrice: totals.price,
        totalDuration: totals.duration,
        status,
        checkedInAt: status === 'checked_in' ? new Date(currentNow).toISOString() : null,
        notes: notes.trim(),
        source,
        createdAt: new Date(currentNow).toISOString(),
      };

      setAppointments((prev) => [record, ...prev]);
      setLastBooking(record);
      return record;
    },
    [appointments, calculateTotals, config.barbers, config.bookingPrefix]
  );

  const updateAppointmentStatus = useCallback((id, status) => {
    setNowMs(Date.now());
    setAppointments((prev) =>
      prev.map((apt) => {
        if (apt.id !== id) return apt;
        if (status === 'checked_in') {
          if (apt.status === 'cancelled' || apt.status === 'checked_in' || apt.checkedInAt) {
            return apt;
          }
          return { ...apt, status: 'checked_in', checkedInAt: new Date().toISOString() };
        }
        return { ...apt, status };
      })
    );
  }, []);

  const checkInAppointment = useCallback(
    (id) => {
      const target = appointments.find((apt) => apt.id === id);
      if (!target) {
        return { ok: false, reason: 'Booking not found.' };
      }
      if (target.status === 'cancelled') {
        return { ok: false, reason: 'Cancelled bookings cannot be checked in.' };
      }
      if (target.status === 'checked_in' || target.checkedInAt) {
        return { ok: false, reason: 'Duplicate check-in blocked: guest already checked in.' };
      }
      if (target.status === 'completed') {
        return { ok: false, reason: 'This appointment is already completed.' };
      }

      const timestamp = new Date().toISOString();
      setAppointments((prev) =>
        prev.map((apt) =>
          apt.id === id ? { ...apt, status: 'checked_in', checkedInAt: timestamp } : apt
        )
      );
      return { ok: true, checkedInAt: timestamp };
    },
    [appointments]
  );

  const rescheduleAppointment = useCallback(
    (id, date, time, barberId) => {
      const target = appointments.find((a) => a.id === id);
      if (!target) return { ok: false, reason: 'Appointment not found.' };

      const nextBarberId = barberId || target.barberId;
      const currentNow = Date.now();
      setNowMs(currentNow);

      const validation = validateBookingWindow({
        dateISO: date,
        startTimeLabel: time,
        durationMinutes: target.totalDuration || 30,
        barberId: nextBarberId,
        barbers: config.barbers,
        appointments,
        nowMs: currentNow,
        excludeId: id,
      });

      if (!validation.ok) {
        return { ok: false, reason: validation.reason };
      }

      const window = computeAppointmentWindow({
        dateISO: date,
        startTimeLabel: time,
        durationMinutes: target.totalDuration || 30,
      });

      setAppointments((prev) =>
        prev.map((apt) =>
          apt.id === id
            ? {
                ...apt,
                date,
                time: window.startTimeLabel,
                endTime: window.endTimeLabel,
                startTimestamp: window.startTimestamp,
                endTimestamp: window.endTimestamp,
                startISO: window.startISO,
                endISO: window.endISO,
                timezone: SHOP_TIMEZONE,
                barberId: nextBarberId,
              }
            : apt
        )
      );
      return { ok: true };
    },
    [appointments, config.barbers]
  );

  const deleteAppointment = useCallback((id) => {
    setAppointments((prev) => prev.filter((apt) => apt.id !== id));
  }, []);

  const loginOwner = useCallback(
    (email, password) => {
      const validEmail = email.trim().toLowerCase() === config.ownerDemo.email.toLowerCase();
      const validPass = password === config.ownerDemo.password;
      if (validEmail && validPass) {
        const session = {
          name: config.ownerDemo.ownerName,
          role: config.ownerDemo.role,
          email: config.ownerDemo.email,
          loggedInAt: new Date().toISOString(),
        };
        setOwnerSession(session);
        return { ok: true, session };
      }
      return { ok: false, error: 'Invalid email or password.' };
    },
    [config.ownerDemo]
  );

  const logoutOwner = useCallback(() => {
    setOwnerSession(null);
  }, []);

  const formatMoney = useCallback(
    (amount) => `${config.currencySymbol}${Number(amount || 0).toFixed(0)}`,
    [config.currencySymbol]
  );

  const value = useMemo(
    () => ({
      shop: mergedShop,
      appointments,
      expenses,
      addExpense,
      deleteExpense,
      nowMs,
      refreshAvailabilityNow,
      ownerSession,
      selectedServiceIds,
      setSelectedServiceIds,
      toggleServiceId,
      clearServiceSelection,
      lastBooking,
      setLastBooking,
      getServiceById,
      getBarberById,
      updateService,
      resetServices,
      calculateTotals,
      getSlotAvailabilityFor,
      getSlotState,
      isSlotTaken,
      createAppointment,
      checkInAppointment,
      updateAppointmentStatus,
      rescheduleAppointment,
      deleteAppointment,
      loginOwner,
      logoutOwner,
      formatMoney,
    }),
    [
      mergedShop,
      appointments,
      expenses,
      addExpense,
      deleteExpense,
      nowMs,
      refreshAvailabilityNow,
      ownerSession,
      selectedServiceIds,
      toggleServiceId,
      clearServiceSelection,
      lastBooking,
      getServiceById,
      getBarberById,
      updateService,
      resetServices,
      calculateTotals,
      getSlotAvailabilityFor,
      getSlotState,
      isSlotTaken,
      createAppointment,
      checkInAppointment,
      updateAppointmentStatus,
      rescheduleAppointment,
      deleteAppointment,
      loginOwner,
      logoutOwner,
      formatMoney,
    ]
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop() {
  const ctx = useContext(ShopContext);
  if (!ctx) {
    throw new Error('useShop must be used within a ShopProvider');
  }
  return ctx;
}
