import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { shopConfig } from '../config/shopConfig';
import {
  api,
  clearStoredTokens,
  getStoredTokens,
  setStoredTokens,
} from '../services/apiClient';
import {
  SHOP_TIMEZONE,
  getISTDateISO,
  getUpcomingISTDates,
  formatISTReadableDate,
  getSlotAvailability,
  getAppointmentSlotState,
  fetchDailySummary,
} from '../services/availabilityService';

const ShopContext = createContext(null);
const LAST_BOOKING_KEY = 'salonflow_last_booking_v2';
const GUEST_BOOKINGS_KEY = 'salonflow_guest_bookings_v1';

function loadGuestBookings() {
  try {
    const raw = localStorage.getItem(GUEST_BOOKINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function slugifyName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\+/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function deriveInitials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

function normalizeBackendService(srv, fallbackServices, fallbackImg) {
  const match = fallbackServices.find(
    (def) =>
      def.name.toLowerCase() === String(srv.name || '').toLowerCase() ||
      def.id === slugifyName(srv.name)
  );
  const minutes = Number(srv.duration_minutes) || match?.durationMinutes || 30;
  const price = Number(srv.price);
  return {
    id: srv.id,
    slug: match?.id || slugifyName(srv.name),
    salon_id: srv.salon_id,
    name: srv.name,
    category: srv.category || match?.category || 'cuts',
    durationMinutes: minutes,
    duration_minutes: minutes,
    duration: `${minutes} min`,
    durationLabel: `${minutes} minutes`,
    price: Number.isFinite(price) ? price : match?.price || 0,
    popular: match?.popular ?? false,
    active: srv.is_active !== false,
    is_active: srv.is_active !== false,
    sort_order: srv.sort_order ?? 0,
    staff_ids: Array.isArray(srv.staff_ids) ? srv.staff_ids : [],
    image: match?.image || fallbackImg,
    imagePosition: match?.imagePosition || 'object-center',
    imageAlt: match?.imageAlt || srv.name,
    shortDescription: srv.description || match?.shortDescription || '',
    description: srv.description || match?.shortDescription || '',
    includes: match?.includes || ['Style consultation', 'Precision service', 'Clean finish'],
  };
}

function normalizeBackendStaff(member, fallbackBarbers) {
  const lowerAvatar = String(member.avatar_url || '').toLowerCase();
  const lowerName = String(member.display_name || '').toLowerCase();
  const match = fallbackBarbers.find((b) => {
    const first = b.name.split(' ')[0].toLowerCase();
    if (lowerAvatar && lowerAvatar.includes(first)) {
      return true;
    }
    return b.name.toLowerCase() === lowerName || first === lowerName.split(' ')[0];
  });

  const isUrl = /^https?:\/\//i.test(String(member.avatar_url || ''));
  return {
    id: member.id,
    salon_id: member.salon_id,
    name: member.display_name,
    display_name: member.display_name,
    initials: deriveInitials(member.display_name),
    role: member.job_title || match?.role || 'Stylist',
    job_title: member.job_title || match?.role || 'Stylist',
    experience: match?.experience || 'Experienced Stylist',
    specialty: match?.specialty || member.job_title || 'Precision Grooming',
    bio: member.bio || match?.bio || '',
    image: isUrl ? member.avatar_url : match?.image || fallbackBarbers[0]?.image,
    is_active: member.is_active !== false,
    booking_eligible: member.booking_eligible !== false,
    service_ids: Array.isArray(member.service_ids) ? member.service_ids : [],
    commission_rate: member.commission_rate,
    email: member.email,
    phone: member.phone,
  };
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

function loadLastBooking() {
  try {
    const raw = localStorage.getItem(LAST_BOOKING_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function getInitialSlugFromPath(defaultSlug) {
  if (typeof window === 'undefined') return defaultSlug;
  const path = window.location.pathname || '';
  const tenantMatch = path.match(/^\/(?:s|shop)\/([^/]+)/i);
  if (tenantMatch?.[1]) {
    return decodeURIComponent(tenantMatch[1]);
  }
  return defaultSlug;
}

export function ShopProvider({ children, config = shopConfig }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [salons, setSalons] = useState([]);
  const [activeSlug, setActiveSlug] = useState(() =>
    getInitialSlugFromPath(config.slug || 'urban-cuts')
  );
  const [backendSalon, setBackendSalon] = useState(null);
  const [backendServices, setBackendServices] = useState(null);
  const [backendStaff, setBackendStaff] = useState(null);
  const [dailySummary, setDailySummary] = useState(null);
  const [salonLoading, setSalonLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const bundleReqIdRef = useRef(0);

  const [selectedServiceIds, setSelectedServiceIds] = useState([]);
  const [lastBooking, setLastBookingState] = useState(loadLastBooking);
  const [guestBookings, setGuestBookings] = useState(loadGuestBookings);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const saveGuestBooking = useCallback((record) => {
    if (!record?.booking_token) return;
    setGuestBookings((prev) => {
      const next = [
        record,
        ...prev.filter((b) => b.booking_token !== record.booking_token),
      ].slice(0, 20);
      try {
        localStorage.setItem(GUEST_BOOKINGS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage failures
      }
      return next;
    });
  }, []);

  const setLastBooking = useCallback(
    (record) => {
      setLastBookingState(record);
      try {
        if (record) {
          localStorage.setItem(LAST_BOOKING_KEY, JSON.stringify(record));
        } else {
          localStorage.removeItem(LAST_BOOKING_KEY);
        }
      } catch {
        // ignore storage failures
      }
      if (record?.booking_token) {
        saveGuestBooking(record);
      }
    },
    [saveGuestBooking]
  );

  const refreshAvailabilityNow = useCallback(() => {
    setNowMs(Date.now());
  }, []);

  // Hydrate authenticated user from stored JWT on initial mount
  const refreshUser = useCallback(async () => {
    const tokens = getStoredTokens();
    if (!tokens?.access && !tokens?.refresh) {
      setUser(null);
      setAuthLoading(false);
      return null;
    }
    try {
      const profile = await api.getMe();
      setUser(profile);
      return profile;
    } catch {
      clearStoredTokens();
      setUser(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
    const handleAuthCleared = () => {
      setUser(null);
    };
    window.addEventListener('salonflow:auth-cleared', handleAuthCleared);
    return () => window.removeEventListener('salonflow:auth-cleared', handleAuthCleared);
  }, [refreshUser]);

  // Load active salon bundle (services, staff) fast with instant sessionStorage cache;
  // fetch slower dailySummary & salons directory lazily in the background so UI never stalls.
  const loadSalonBundle = useCallback(
    async (slugOverride) => {
      const targetSlug = slugOverride || activeSlug || config.slug || 'urban-cuts';
      const reqId = ++bundleReqIdRef.current;
      const cacheKey = `salonflow_bundle_v1_${targetSlug}`;

      let servedFromCache = false;
      try {
        const rawCache = sessionStorage.getItem(cacheKey);
        if (rawCache) {
          const cached = JSON.parse(rawCache);
          if (cached?.salon && cached?.ts && Date.now() - cached.ts < 5 * 60 * 1000) {
            setBackendSalon(cached.salon);
            setBackendServices(Array.isArray(cached.services) ? cached.services : []);
            setBackendStaff(Array.isArray(cached.staff) ? cached.staff : []);
            setSalonLoading(false);
            servedFromCache = true;
          }
        }
      } catch {
        // ignore sessionStorage errors
      }

      if (!servedFromCache) {
        setSalonLoading(true);
      }
      setApiError('');

      try {
        const [salonDetail, servicesRes, staffRes] = await Promise.allSettled([
          api.getSalon(targetSlug),
          api.listServices({ salon_slug: targetSlug }),
          api.listStaff({ salon_slug: targetSlug }),
        ]);
        // Discard stale responses if user navigated to another tenant mid-flight
        if (reqId !== bundleReqIdRef.current) return;
        if (salonDetail.status !== 'fulfilled') {
          throw salonDetail.reason;
        }
        const nextSalon = salonDetail.value;
        const hasServices = servicesRes.status === 'fulfilled' && Array.isArray(servicesRes.value);
        const hasStaff = staffRes.status === 'fulfilled' && Array.isArray(staffRes.value);

        setBackendSalon(nextSalon);
        if (hasServices) setBackendServices(servicesRes.value);
        if (hasStaff) setBackendStaff(staffRes.value);

        if (hasServices && hasStaff) {
          try {
            sessionStorage.setItem(
              cacheKey,
              JSON.stringify({
                salon: nextSalon,
                services: servicesRes.value,
                staff: staffRes.value,
                ts: Date.now(),
              })
            );
          } catch {
            // ignore storage quota
          }
        }
      } catch (err) {
        if (reqId !== bundleReqIdRef.current) return;
        if (!servedFromCache) {
          setApiError(err?.detail || 'Could not load live salon catalog.');
        }
      } finally {
        if (reqId === bundleReqIdRef.current) {
          setSalonLoading(false);
        }
      }

      // Non-blocking background fetches (never hold up booking slots or page render)
      fetchDailySummary(targetSlug)
        .then((summary) => {
          if (reqId === bundleReqIdRef.current && summary) {
            setDailySummary(summary);
          }
        })
        .catch(() => {});

      api.listSalons()
        .then((salonList) => {
          if (reqId === bundleReqIdRef.current && Array.isArray(salonList)) {
            setSalons(salonList);
          }
        })
        .catch(() => {});
    },
    [activeSlug, config.slug]
  );

  useEffect(() => {
    loadSalonBundle(activeSlug);
  }, [activeSlug, loadSalonBundle]);

  const setActiveSalonSlug = useCallback((slug) => {
    if (!slug) return;
    setActiveSlug((prev) => (prev === slug ? prev : slug));
  }, []);

  // Periodic live clock refresh for IST displays
  useEffect(() => {
    const intervalMs = config.booking?.autoRefreshMs || 15000;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);

    const handleFocus = () => setNowMs(Date.now());
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') setNowMs(Date.now());
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [config.booking?.autoRefreshMs]);

  // Auth actions
  const login = useCallback(async (email, password) => {
    try {
      const res = await api.login({ email: email.trim(), password });
      setStoredTokens({ access: res.access, refresh: res.refresh });
      setUser(res.user);
      return { ok: true, user: res.user };
    } catch (err) {
      return {
        ok: false,
        error: err?.detail || 'Invalid email or password.',
      };
    }
  }, []);

  const register = useCallback(async (payload) => {
    try {
      const res = await api.register(payload);
      setStoredTokens({ access: res.access, refresh: res.refresh });
      setUser(res.user);
      return { ok: true, user: res.user };
    } catch (err) {
      const fieldMsg =
        err?.errors && typeof err.errors === 'object'
          ? Object.values(err.errors).flat().join(' ')
          : '';
      return {
        ok: false,
        error: fieldMsg || err?.detail || 'Could not create account.',
      };
    }
  }, []);

  const logout = useCallback(async () => {
    const tokens = getStoredTokens();
    if (tokens?.refresh) {
      try {
        await api.logout(tokens.refresh);
      } catch {
        // clear tokens regardless
      }
    }
    clearStoredTokens();
    setUser(null);
  }, []);

  // Memberships derived from authenticated JWT profile
  const ownerMembership = useMemo(() => {
    if (!user) return null;
    const active = (user.memberships || []).find((m) => m.role === 'owner' && m.is_active);
    if (active) return active;
    if (user.role === 'super_admin' && backendSalon) {
      return {
        salon_id: backendSalon.id,
        salon_name: backendSalon.name,
        salon_slug: backendSalon.slug,
        role: 'owner',
        is_active: true,
      };
    }
    return null;
  }, [user, backendSalon]);

  const staffMembership = useMemo(() => {
    if (!user) return null;
    return (user.staff_profiles || []).find((sp) => sp.is_active) || null;
  }, [user]);

  const ownerSession = useMemo(() => {
    if (!user) return null;
    if (user.role === 'salon_owner' || user.role === 'super_admin' || ownerMembership) {
      return {
        id: user.id,
        name: user.name,
        role: user.role,
        email: user.email,
      };
    }
    return null;
  }, [user, ownerMembership]);

  // Merge live backend salon/services/staff cleanly onto editorial shopConfig visuals
  const mergedShop = useMemo(() => {
    const isPrimaryUrbanCuts =
      !backendSalon || backendSalon.slug === config.slug;

    const services =
      backendServices !== null && backendServices.length > 0
        ? backendServices.map((srv) =>
            normalizeBackendService(srv, config.services, config.images.loungeWide)
          )
        : isPrimaryUrbanCuts
        ? config.services
        : [];

    const barbers =
      backendStaff !== null && backendStaff.length > 0
        ? backendStaff.map((member) => normalizeBackendStaff(member, config.barbers))
        : isPrimaryUrbanCuts
        ? config.barbers
        : [];

    const salonName = backendSalon?.name || config.name;
    const shortName = backendSalon
      ? backendSalon.name.replace(/\s+(Barbershop|Salon|Lounge|Atelier)$/i, '')
      : config.shortName;

    const currencySymbol =
      backendSalon?.branding?.currencySymbol || config.currencySymbol || '₹';

    const firstService = services[0] || null;
    const phoneDisplay = backendSalon?.contact_phone || config.contact.phone;
    const phoneHref =
      !isPrimaryUrbanCuts && backendSalon?.contact_phone
        ? `tel:${backendSalon.contact_phone.replace(/[^+0-9]/g, '')}`
        : config.contact.phoneHref;

    return {
      ...config,
      id: backendSalon?.id || config.id,
      slug: backendSalon?.slug || config.slug,
      name: salonName,
      shortName,
      timezone: backendSalon?.timezone || config.booking?.timezone || SHOP_TIMEZONE,
      currencySymbol,
      approval_status: backendSalon?.approval_status || 'approved',
      slot_increment_minutes: backendSalon?.slot_increment_minutes ?? 15,
      buffer_minutes: backendSalon?.buffer_minutes ?? 0,
      cancellation_cutoff_minutes: backendSalon?.cancellation_cutoff_minutes ?? 60,
      logo: {
        ...config.logo,
        primaryText: isPrimaryUrbanCuts ? config.logo.primaryText : shortName,
        accentText: isPrimaryUrbanCuts ? config.logo.accentText : 'Salon',
        monogram: deriveInitials(shortName) || config.logo.monogram,
      },
      hero: isPrimaryUrbanCuts
        ? config.hero
        : {
            ...config.hero,
            subtitle: backendSalon?.description || config.hero.subtitle,
            featuredCardTitle: firstService?.name || config.hero.featuredCardTitle,
            featuredCardMeta: firstService
              ? `${firstService.durationMinutes} min · ${currencySymbol}${firstService.price}`
              : config.hero.featuredCardMeta,
          },
      about: isPrimaryUrbanCuts
        ? config.about
        : {
            ...config.about,
            lead: backendSalon?.description || config.about.lead,
          },
      contact: {
        ...config.contact,
        addressLine1: backendSalon?.address || config.contact.addressLine1,
        cityStateZip: backendSalon?.city
          ? isPrimaryUrbanCuts
            ? config.contact.cityStateZip
            : backendSalon.city
          : config.contact.cityStateZip,
        phone: phoneDisplay,
        phoneHref,
        email: backendSalon?.contact_email || config.contact.email,
      },
      services,
      barbers,
      booking: {
        ...config.booking,
        timezone: backendSalon?.timezone || config.booking?.timezone || SHOP_TIMEZONE,
      },
    };
  }, [config, backendSalon, backendServices, backendStaff]);

  const getServiceById = useCallback(
    (idOrSlug) => {
      if (idOrSlug === null || idOrSlug === undefined || idOrSlug === '') return null;
      return (
        mergedShop.services.find(
          (s) => String(s.id) === String(idOrSlug) || s.slug === String(idOrSlug)
        ) || null
      );
    },
    [mergedShop.services]
  );

  const getBarberById = useCallback(
    (id) => mergedShop.barbers.find((b) => String(b.id) === String(id)) || null,
    [mergedShop.barbers]
  );

  const calculateTotals = useCallback(
    (serviceIds) => {
      return (serviceIds || []).reduce(
        (acc, id) => {
          const s = getServiceById(id);
          if (s) {
            acc.price += Number(s.price || 0);
            acc.duration += Number(s.durationMinutes || 0);
          }
          return acc;
        },
        { price: 0, duration: 0 }
      );
    },
    [getServiceById]
  );

  const toggleServiceId = useCallback((id) => {
    setSelectedServiceIds((prev) =>
      prev.some((item) => String(item) === String(id))
        ? prev.filter((item) => String(item) !== String(id))
        : [...prev, id]
    );
  }, []);

  const clearServiceSelection = useCallback(() => {
    setSelectedServiceIds([]);
  }, []);

  // Preview helper used by MobileHomeApp strip before hitting authoritative /api/availability/
  const getSlotAvailabilityFor = useCallback(
    ({ dateISO, startTimeLabel, durationMinutes = 30, barberId = 'any', atTimeMs }) => {
      return getSlotAvailability({
        dateISO,
        startTimeLabel,
        durationMinutes,
        barberId,
        barbers: mergedShop.barbers,
        appointments: [],
        nowMs: atTimeMs ?? nowMs,
      });
    },
    [mergedShop.barbers, nowMs]
  );

  const getSlotState = useCallback(
    (appointment) => getAppointmentSlotState(appointment, nowMs),
    [nowMs]
  );

  const formatMoney = useCallback(
    (amount) => `${mergedShop.currencySymbol}${Number(amount || 0).toFixed(0)}`,
    [mergedShop.currencySymbol]
  );

  const value = useMemo(
    () => ({
      shop: mergedShop,
      activeSalon: backendSalon,
      salons,
      activeSlug,
      setActiveSalonSlug,
      refreshSalonData: loadSalonBundle,
      salonLoading,
      dailySummary,
      apiError,
      // Auth
      user,
      isAuthenticated: Boolean(user),
      authLoading,
      login,
      register,
      logout,
      refreshUser,
      ownerMembership,
      staffMembership,
      ownerSession,
      logoutOwner: logout,
      // Timing & booking selection
      nowMs,
      refreshAvailabilityNow,
      selectedServiceIds,
      setSelectedServiceIds,
      toggleServiceId,
      clearServiceSelection,
      lastBooking,
      setLastBooking,
      guestBookings,
      saveGuestBooking,
      getServiceById,
      getBarberById,
      calculateTotals,
      getSlotAvailabilityFor,
      getSlotState,
      formatMoney,
    }),
    [
      mergedShop,
      backendSalon,
      salons,
      activeSlug,
      setActiveSalonSlug,
      loadSalonBundle,
      salonLoading,
      dailySummary,
      apiError,
      user,
      authLoading,
      login,
      register,
      logout,
      refreshUser,
      ownerMembership,
      staffMembership,
      ownerSession,
      nowMs,
      refreshAvailabilityNow,
      selectedServiceIds,
      toggleServiceId,
      clearServiceSelection,
      lastBooking,
      setLastBooking,
      guestBookings,
      saveGuestBooking,
      getServiceById,
      getBarberById,
      calculateTotals,
      getSlotAvailabilityFor,
      getSlotState,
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
