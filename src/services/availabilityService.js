/**
 * Dynamic Availability & Automatic Slot Release Service (`Asia/Kolkata`).
 *
 * IMPORTANT (Backend Preparation):
 * All time-window math, overlap detection, and automatic slot-release logic
 * lives here — cleanly isolated from React components. Currently evaluated
 * against local demo state (`localStorage`) and the browser clock.
 *
 * In production, a backend service should run these exact interval checks
 * inside a database transaction (or exclusion constraint on `tstzrange`) to
 * prevent simultaneous conflicting bookings across multiple devices.
 */

import { api } from './apiClient';

export const SHOP_TIMEZONE = 'Asia/Kolkata';
const IST_OFFSET = '+05:30';
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Converts a 24-hour "HH:MM" (or "HH:MM:SS") backend string into "hh:mm AM/PM".
 * Leaves already-formatted 12-hour strings unchanged.
 */
export function format24hTo12h(timeStr) {
  if (!timeStr) return '';
  const cleaned = String(timeStr).trim();
  if (/AM|PM/i.test(cleaned)) return cleaned;
  const match = cleaned.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return cleaned;
  const hour24 = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(hour24) || !Number.isFinite(minute)) return cleaned;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
}

/**
 * Calls the authoritative Django availability endpoint (/api/availability/).
 * Returns { salon_id, salon_slug, service_id, duration_minutes, date, timezone, slots, notes }.
 */
export async function fetchLiveAvailability({
  salonId,
  salonSlug,
  serviceId,
  staffId,
  date,
}) {
  const params = {
    service_id: serviceId,
    date,
  };
  if (salonId) {
    params.salon_id = salonId;
  } else if (salonSlug) {
    params.salon_slug = salonSlug;
  }
  if (staffId && staffId !== 'any') {
    params.staff_id = staffId;
  }
  return api.getAvailability(params);
}

/**
 * Fetches the public-safe daily summary (/api/salons/:id_or_slug/daily-summary/).
 */
export async function fetchDailySummary(idOrSlug, params) {
  return api.getDailySummary(idOrSlug, params);
}

/**
 * Returns YYYY-MM-DD in Asia/Kolkata regardless of the user's OS timezone.
 */
export function getISTDateISO(input = new Date()) {
  const dateObj = input instanceof Date ? input : new Date(input);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SHOP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dateObj);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

/**
 * Formats an epoch timestamp (ms) into a readable 12-hour IST clock string.
 */
export function formatTimeInIST(epochMs) {
  if (!Number.isFinite(epochMs)) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: SHOP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(epochMs));
}

/**
 * Formats an epoch timestamp (ms) into YYYY-MM-DDTHH:mm:ss+05:30.
 */
export function formatISOInIST(epochMs) {
  const shifted = new Date(epochMs + IST_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(
    shifted.getUTCDate()
  )}T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(
    shifted.getUTCSeconds()
  )}${IST_OFFSET}`;
}

/**
 * Parses a 12-hour label like "12:00 PM" or "09:30 AM" into minutes from midnight.
 */
export function parseTimeLabelToMinutes(timeLabel) {
  const match = String(timeLabel || '')
    .trim()
    .match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;

  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const period = match[3].toUpperCase();

  if (period === 'PM' && hour !== 12) hour += 12;
  if (period === 'AM' && hour === 12) hour = 0;

  return hour * 60 + minute;
}

/**
 * Formats minutes since midnight (e.g. 770) to "12:50 PM".
 */
export function formatMinutesToTimeLabel(totalMinutes) {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
}

/**
 * Converts an IST calendar date (YYYY-MM-DD) + 12-hour time label to epoch ms.
 */
export function toISTTimestamp(dateISO, timeLabel) {
  const mins = parseTimeLabelToMinutes(timeLabel);
  if (!dateISO || mins === null) return NaN;
  const hour = String(Math.floor(mins / 60)).padStart(2, '0');
  const minute = String(mins % 60).padStart(2, '0');
  return new Date(`${dateISO}T${hour}:${minute}:00${IST_OFFSET}`).getTime();
}

/**
 * Calculates the full appointment time window: endTime = startTime + durationMinutes.
 */
export function computeAppointmentWindow({
  dateISO,
  startTimeLabel,
  durationMinutes,
}) {
  const duration = Math.max(0, Number(durationMinutes) || 0);
  const startTimestamp = toISTTimestamp(dateISO, startTimeLabel);
  if (!Number.isFinite(startTimestamp)) return null;

  const endTimestamp = startTimestamp + duration * 60 * 1000;
  const startMins = parseTimeLabelToMinutes(startTimeLabel);
  const endTimeLabel = formatMinutesToTimeLabel(startMins + duration);

  return {
    dateISO,
    timezone: SHOP_TIMEZONE,
    durationMinutes: duration,
    startTimeLabel: formatMinutesToTimeLabel(startMins),
    endTimeLabel,
    startTimestamp,
    endTimestamp,
    startISO: formatISOInIST(startTimestamp),
    endISO: formatISOInIST(endTimestamp),
  };
}

/**
 * Resolves start/end timestamps for any appointment record, supporting both
 * timestamped records and legacy records that only carry date/time/totalDuration.
 */
export function getAppointmentWindow(appointment) {
  if (!appointment) return null;

  if (
    Number.isFinite(appointment.startTimestamp) &&
    Number.isFinite(appointment.endTimestamp)
  ) {
    return {
      dateISO: appointment.date,
      timezone: appointment.timezone || SHOP_TIMEZONE,
      durationMinutes:
        appointment.totalDuration ||
        Math.round((appointment.endTimestamp - appointment.startTimestamp) / 60000),
      startTimeLabel: appointment.time,
      endTimeLabel: appointment.endTime || formatTimeInIST(appointment.endTimestamp),
      startTimestamp: appointment.startTimestamp,
      endTimestamp: appointment.endTimestamp,
      startISO: appointment.startISO || formatISOInIST(appointment.startTimestamp),
      endISO: appointment.endISO || formatISOInIST(appointment.endTimestamp),
    };
  }

  if (appointment.startISO && appointment.endISO) {
    const startTimestamp = new Date(appointment.startISO).getTime();
    const endTimestamp = new Date(appointment.endISO).getTime();
    if (Number.isFinite(startTimestamp) && Number.isFinite(endTimestamp)) {
      return {
        dateISO: appointment.date,
        timezone: appointment.timezone || SHOP_TIMEZONE,
        durationMinutes:
          appointment.totalDuration || Math.round((endTimestamp - startTimestamp) / 60000),
        startTimeLabel: appointment.time,
        endTimeLabel: appointment.endTime || formatTimeInIST(endTimestamp),
        startTimestamp,
        endTimestamp,
        startISO: appointment.startISO,
        endISO: appointment.endISO,
      };
    }
  }

  return computeAppointmentWindow({
    dateISO: appointment.date,
    startTimeLabel: appointment.time,
    durationMinutes: appointment.totalDuration || 30,
  });
}

/**
 * Half-open interval overlap check: [startA, endA) vs [startB, endB).
 * Back-to-back appointments (e.g. 12:00–12:50 and 12:50–13:20) do NOT overlap.
 */
export function intervalsOverlap(startA, endA, startB, endB) {
  return startA < endB && endA > startB;
}

/**
 * Determines whether an appointment is actively holding its time slot at `nowMs`.
 *
 * - Cancelled bookings release their slot IMMEDIATELY.
 * - Expired bookings (`nowMs >= endTimestamp`) release their slot AUTOMATICALLY
 *   without requiring manual owner action or deleting historical records.
 */
export function isAppointmentBlocking(appointment, nowMs = Date.now()) {
  if (!appointment || appointment.status === 'cancelled') return false;
  const window = getAppointmentWindow(appointment);
  if (!window) return false;
  return nowMs < window.endTimestamp;
}

/**
 * Returns the live slot release state of a booking for Owner Dashboard display.
 */
export function getAppointmentSlotState(appointment, nowMs = Date.now()) {
  if (!appointment) return { code: 'unknown', label: 'Unknown' };
  if (appointment.status === 'cancelled') {
    return { code: 'released_cancelled', label: 'Released (Cancelled)' };
  }
  const window = getAppointmentWindow(appointment);
  if (!window) return { code: 'unknown', label: 'Unknown' };
  if (nowMs >= window.endTimestamp) {
    return { code: 'released_expired', label: 'Slot Released' };
  }
  return { code: 'blocking', label: 'Blocking Slot' };
}

/**
 * Finds all active (non-cancelled, non-expired) conflicting appointments
 * for a candidate time interval and optional barber.
 */
export function findConflictingAppointments({
  appointments = [],
  startTimestamp,
  endTimestamp,
  barberId = 'any',
  nowMs = Date.now(),
  excludeId = null,
}) {
  return appointments.filter((apt) => {
    if (excludeId && apt.id === excludeId) return false;
    if (!isAppointmentBlocking(apt, nowMs)) return false;
    if (barberId && barberId !== 'any' && apt.barberId !== barberId) return false;

    const aptWindow = getAppointmentWindow(apt);
    if (!aptWindow) return false;
    return intervalsOverlap(
      startTimestamp,
      endTimestamp,
      aptWindow.startTimestamp,
      aptWindow.endTimestamp
    );
  });
}

/**
 * Evaluates full availability for a single candidate start time slot given:
 * - selected date (IST)
 * - candidate start time label
 * - total duration of selected service(s) in minutes
 * - preferred barberId ('any' or specific barber id)
 * - live `nowMs` timestamp
 *
 * Never mutates or deletes historical bookings.
 */
export function getSlotAvailability({
  dateISO,
  startTimeLabel,
  durationMinutes = 30,
  barberId = 'any',
  barbers = [],
  appointments = [],
  nowMs = Date.now(),
  excludeId = null,
}) {
  // Always compute full interval duration (even if 0 services selected yet, use 30m preview)
  const effectiveDuration = durationMinutes > 0 ? durationMinutes : 30;
  const window = computeAppointmentWindow({
    dateISO,
    startTimeLabel,
    durationMinutes: effectiveDuration,
  });

  if (!window) {
    return {
      isAvailable: false,
      status: 'invalid',
      reason: 'Invalid time slot.',
      window: null,
      conflicts: [],
      freeBarberIds: [],
      hasReleasedHistory: false,
    };
  }

  // Detect any historical appointment overlapping this slot that has been released
  // (either cancelled or past its endTimestamp) — useful for transparent UI badges.
  const hasReleasedHistory = appointments.some((apt) => {
    if (excludeId && apt.id === excludeId) return false;
    if (barberId && barberId !== 'any' && apt.barberId !== barberId) return false;
    const aptWindow = getAppointmentWindow(apt);
    if (!aptWindow) return false;
    const overlaps = intervalsOverlap(
      window.startTimestamp,
      window.endTimestamp,
      aptWindow.startTimestamp,
      aptWindow.endTimestamp
    );
    return overlaps && !isAppointmentBlocking(apt, nowMs);
  });

  // Check if slot start time has already elapsed in Asia/Kolkata
  if (window.startTimestamp <= nowMs) {
    return {
      isAvailable: false,
      status: 'past',
      reason: `Start time ${window.startTimeLabel} has already passed (IST).`,
      window,
      conflicts: [],
      freeBarberIds: [],
      hasReleasedHistory,
    };
  }

  // Determine which barbers are free for the entire [start, end) duration
  const candidateBarbers =
    barberId && barberId !== 'any'
      ? barbers.filter((b) => b.id === barberId)
      : barbers;

  const freeBarberIds = [];
  const allConflicts = [];

  candidateBarbers.forEach((barber) => {
    const conflicts = findConflictingAppointments({
      appointments,
      startTimestamp: window.startTimestamp,
      endTimestamp: window.endTimestamp,
      barberId: barber.id,
      nowMs,
      excludeId,
    });
    if (conflicts.length === 0) {
      freeBarberIds.push(barber.id);
    } else {
      allConflicts.push(...conflicts);
    }
  });

  if (freeBarberIds.length === 0) {
    const firstConflict = allConflicts[0];
    const conflictWindow = firstConflict ? getAppointmentWindow(firstConflict) : null;
    return {
      isAvailable: false,
      status: 'occupied',
      reason: conflictWindow
        ? `Overlaps ${conflictWindow.startTimeLabel} – ${conflictWindow.endTimeLabel} IST`
        : 'All chairs are booked during this time window.',
      window,
      conflicts: allConflicts,
      freeBarberIds: [],
      hasReleasedHistory,
    };
  }

  return {
    isAvailable: true,
    status: 'available',
    reason: hasReleasedHistory
      ? `Released & available (${window.startTimeLabel} – ${window.endTimeLabel})`
      : `Available (${window.startTimeLabel} – ${window.endTimeLabel})`,
    window,
    conflicts: [],
    freeBarberIds,
    hasReleasedHistory,
  };
}

/**
 * Convenience validator run right before confirming a booking to guard
 * against stale UI state or last-second conflicts.
 */
export function validateBookingWindow({
  dateISO,
  startTimeLabel,
  durationMinutes,
  barberId = 'any',
  barbers = [],
  appointments = [],
  nowMs = Date.now(),
  excludeId = null,
}) {
  const availability = getSlotAvailability({
    dateISO,
    startTimeLabel,
    durationMinutes,
    barberId,
    barbers,
    appointments,
    nowMs,
    excludeId,
  });

  if (!availability.isAvailable) {
    return {
      ok: false,
      reason: availability.reason,
      availability,
    };
  }

  return {
    ok: true,
    assignedBarberId: availability.freeBarberIds[0] || barbers[0]?.id || null,
    availability,
  };
}

/**
 * Returns upcoming IST dates starting from today in Asia/Kolkata.
 */
export function getUpcomingISTDates(count = 10, nowMs = Date.now()) {
  const todayISO = getISTDateISO(new Date(nowMs));
  const [y, m, d] = todayISO.split('-').map(Number);
  const dates = [];

  for (let i = 0; i < count; i += 1) {
    const dt = new Date(Date.UTC(y, m - 1, d + i, 6, 0, 0)); // midday IST safe
    const iso = getISTDateISO(dt);
    const weekday = new Intl.DateTimeFormat('en-US', {
      timeZone: SHOP_TIMEZONE,
      weekday: 'short',
    }).format(dt);
    const monthShort = new Intl.DateTimeFormat('en-US', {
      timeZone: SHOP_TIMEZONE,
      month: 'short',
    }).format(dt);
    const dayNum = Number(iso.split('-')[2]);

    dates.push({
      iso,
      dayShort: i === 0 ? 'Today' : i === 1 ? 'Tmrw' : weekday,
      dayNum,
      monthShort,
      label: `${weekday}, ${monthShort} ${dayNum}`,
    });
  }

  return dates;
}

/**
 * Formats an IST date ISO string into a readable label relative to today in IST.
 */
export function formatISTReadableDate(iso, nowMs = Date.now()) {
  if (!iso) return '';
  const todayISO = getISTDateISO(new Date(nowMs));
  const [ty, tm, td] = todayISO.split('-').map(Number);
  const tomorrowISO = getISTDateISO(new Date(Date.UTC(ty, tm - 1, td + 1, 6, 0, 0)));

  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 6, 0, 0));
  const shortDate = new Intl.DateTimeFormat('en-US', {
    timeZone: SHOP_TIMEZONE,
    month: 'short',
    day: 'numeric',
  }).format(dt);

  if (iso === todayISO) return `Today, ${shortDate}`;
  if (iso === tomorrowISO) return `Tomorrow, ${shortDate}`;

  return new Intl.DateTimeFormat('en-US', {
    timeZone: SHOP_TIMEZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(dt);
}
