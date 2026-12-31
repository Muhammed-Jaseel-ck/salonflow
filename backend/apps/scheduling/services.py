"""
Duration-Based Availability Calculation Engine.

All timestamps are stored and compared in UTC. All working-hour, weekday,
and calendar date boundaries are calculated in `salon.timezone`.
Half-open interval overlap rule: [start_a, end_a) overlaps [start_b, end_b)
iff start_b < end_a AND end_b > start_a.
"""

from datetime import date, datetime, time, timedelta, timezone as dt_timezone
from zoneinfo import ZoneInfo

from django.db.models import Q
from django.utils import timezone

from apps.accounts.models import StaffProfile
from apps.appointments.models import Appointment
from apps.attendance.models import LeaveRequest
from apps.common.exceptions import SalonFlowAPIException
from apps.salons.models import Salon
from apps.scheduling.models import ScheduleBreak, WorkingHours
from apps.services.models import Service, StaffService


DELAY_PUBLIC_NOTE = (
    "Staff member is currently finishing a delayed service; live slots adjusted."
)


def get_salon_tz(salon: Salon) -> ZoneInfo:
    return ZoneInfo(salon.timezone or "Asia/Kolkata")


def get_salon_local_date(salon: Salon, now_utc: datetime | None = None) -> date:
    now = now_utc or timezone.now()
    return now.astimezone(get_salon_tz(salon)).date()


def get_day_utc_bounds(salon: Salon, date_obj: date) -> tuple[datetime, datetime]:
    tz = get_salon_tz(salon)
    local_start = datetime.combine(date_obj, time.min, tzinfo=tz)
    local_next_day = datetime.combine(date_obj + timedelta(days=1), time.min, tzinfo=tz)
    return (
        local_start.astimezone(dt_timezone.utc),
        local_next_day.astimezone(dt_timezone.utc),
    )


def intervals_overlap(
    start_a: datetime, end_a: datetime, start_b: datetime, end_b: datetime
) -> bool:
    """Half-open interval overlap check: [start_a, end_a) vs [start_b, end_b)."""
    return start_b < end_a and end_b > start_a


def resolve_effective_working_hours(
    salon: Salon, weekday: int, staff: StaffProfile | None = None
) -> WorkingHours | None:
    if staff is not None:
        staff_wh = WorkingHours.objects.filter(
            salon=salon, staff=staff, weekday=weekday
        ).first()
        if staff_wh is not None:
            return staff_wh
    return WorkingHours.objects.filter(
        salon=salon, staff__isnull=True, weekday=weekday
    ).first()


def get_staff_working_window_utc(
    salon: Salon, date_obj: date, staff: StaffProfile | None = None
) -> tuple[datetime, datetime] | None:
    wh = resolve_effective_working_hours(salon, date_obj.weekday(), staff=staff)
    if wh is None or wh.is_closed or wh.open_time is None or wh.close_time is None:
        return None
    tz = get_salon_tz(salon)
    open_local = datetime.combine(date_obj, wh.open_time, tzinfo=tz)
    close_local = datetime.combine(date_obj, wh.close_time, tzinfo=tz)
    return (
        open_local.astimezone(dt_timezone.utc),
        close_local.astimezone(dt_timezone.utc),
    )


def get_active_overrun_blocks(
    salon: Salon,
    staff: StaffProfile,
    now_utc: datetime,
    exclude_appointment_id: int | None = None,
) -> list[tuple[datetime, datetime]]:
    """
    Detect active `in_progress` appointments for `staff` that are running past
    their scheduled `end_at` (either because `now_utc > end_at` or because the
    service started late such that `actual_started_at + duration_snapshot > end_at`).
    """
    qs = Appointment.objects.filter(
        salon=salon,
        staff=staff,
        status=Appointment.Status.IN_PROGRESS,
    )
    if exclude_appointment_id:
        qs = qs.exclude(pk=exclude_appointment_id)

    overruns: list[tuple[datetime, datetime]] = []
    min_extension = timedelta(minutes=max(salon.slot_increment_minutes, 10))

    for appt in qs:
        expected_finish = (
            appt.actual_started_at + timedelta(minutes=appt.duration_snapshot)
            if appt.actual_started_at
            else appt.end_at
        )
        is_delayed = now_utc > appt.end_at or expected_finish > appt.end_at
        if is_delayed:
            blocked_until = max(now_utc + min_extension, expected_finish)
            if salon.buffer_minutes:
                blocked_until += timedelta(minutes=salon.buffer_minutes)
            overruns.append((appt.start_at, blocked_until))

    return overruns


def is_staff_on_approved_leave(staff: StaffProfile, date_obj: date) -> bool:
    return LeaveRequest.objects.filter(
        staff=staff,
        status=LeaveRequest.Status.APPROVED,
        start_date__lte=date_obj,
        end_date__gte=date_obj,
    ).exists()


def get_staff_blocking_intervals(
    *,
    salon: Salon,
    staff: StaffProfile,
    day_start_utc: datetime,
    day_end_utc: datetime,
    now_utc: datetime,
    exclude_appointment_id: int | None = None,
) -> tuple[list[tuple[datetime, datetime]], bool]:
    """
    Collect all blocking intervals [b_start, b_end) for a staff member on a given UTC day
    window: blocking appointments (+ buffer_minutes), active ScheduleBreaks (staff + salon-wide),
    and active overrun delays.
    """
    blocks: list[tuple[datetime, datetime]] = []
    buffer_delta = timedelta(minutes=salon.buffer_minutes or 0)

    # a. Blocking appointments overlapping the day window
    appts_qs = Appointment.objects.filter(
        salon=salon,
        staff=staff,
        status__in=Appointment.BLOCKING_STATUSES,
        start_at__lt=day_end_utc,
        end_at__gt=day_start_utc - buffer_delta,
    )
    if exclude_appointment_id:
        appts_qs = appts_qs.exclude(pk=exclude_appointment_id)

    for appt in appts_qs:
        blocks.append((appt.start_at, appt.end_at + buffer_delta))

    # b. Active ScheduleBreaks (staff-specific OR salon-wide)
    breaks_qs = ScheduleBreak.objects.filter(
        salon=salon,
        is_active=True,
        start_at__lt=day_end_utc,
        end_at__gt=day_start_utc,
    ).filter(Q(staff=staff) | Q(staff__isnull=True))

    for brk in breaks_qs:
        blocks.append((brk.start_at, brk.end_at))

    # c. Actual Service Overrun / Delay Protection
    overrun_blocks = get_active_overrun_blocks(
        salon=salon,
        staff=staff,
        now_utc=now_utc,
        exclude_appointment_id=exclude_appointment_id,
    )
    has_delay = False
    for ov_start, ov_end in overrun_blocks:
        if intervals_overlap(ov_start, ov_end, day_start_utc, day_end_utc):
            blocks.append((ov_start, ov_end))
            has_delay = True

    return blocks, has_delay


def calculate_availability(
    salon: Salon,
    service: Service,
    date_obj: date,
    staff: StaffProfile | None = None,
    *,
    now_utc: datetime | None = None,
    exclude_appointment_id: int | None = None,
) -> dict:
    """
    Pure, testable duration-based availability calculation engine.
    Returns exact API payload shape with slots formatted in `salon.timezone`.
    """
    if salon.approval_status != Salon.ApprovalStatus.APPROVED or not salon.is_active:
        raise SalonFlowAPIException(
            detail="This salon is not currently open for public bookings.",
            code="salon_not_bookable",
            status_code=400,
        )

    if service.salon_id != salon.id or not service.is_active:
        raise SalonFlowAPIException(
            detail="Selected service is unavailable for this salon.",
            code="invalid_service",
            status_code=400,
        )

    now = now_utc or timezone.now()
    tz = get_salon_tz(salon)
    day_start_utc, day_end_utc = get_day_utc_bounds(salon, date_obj)

    # Preload candidate staff, leaves, working hours, blocking appointments,
    # breaks, and in-progress overrun rows in bulk to avoid N+1 round-trips
    # (critical when app and managed Postgres communicate over WAN).
    if staff is not None:
        is_eligible = (
            staff.salon_id == salon.id
            and staff.is_active
            and staff.booking_eligible
            and StaffService.objects.filter(staff=staff, service=service).exists()
        )
        if not is_eligible:
            raise SalonFlowAPIException(
                detail="Selected staff member cannot perform this service at this salon.",
                code="invalid_staff_service",
                status_code=400,
            )
        candidate_staff = [staff]
    else:
        candidate_staff = list(
            StaffProfile.objects.filter(
                salon=salon,
                is_active=True,
                booking_eligible=True,
                staff_services__service=service,
            )
            .distinct()
            .order_by("id")
        )

    if not candidate_staff:
        return {
            "salon_id": salon.id,
            "salon_slug": salon.slug,
            "service_id": service.id,
            "duration_minutes": service.duration_minutes,
            "date": date_obj.isoformat(),
            "timezone": salon.timezone,
            "slots": [],
            "notes": [],
        }

    staff_ids = [m.id for m in candidate_staff]
    buffer_delta = timedelta(minutes=salon.buffer_minutes or 0)
    min_extension = timedelta(minutes=max(salon.slot_increment_minutes, 10))

    # 1. Approved leaves (1 query)
    on_leave_ids = set(
        LeaveRequest.objects.filter(
            staff_id__in=staff_ids,
            status=LeaveRequest.Status.APPROVED,
            start_date__lte=date_obj,
            end_date__gte=date_obj,
        ).values_list("staff_id", flat=True)
    )

    # 2. Effective working hours for weekday (1 query)
    wh_rows = list(
        WorkingHours.objects.filter(
            salon=salon,
            weekday=date_obj.weekday(),
        ).filter(Q(staff_id__in=staff_ids) | Q(staff__isnull=True))
    )
    default_wh = next((w for w in wh_rows if w.staff_id is None), None)
    staff_wh_map = {w.staff_id: w for w in wh_rows if w.staff_id is not None}

    # 3. Blocking appointments overlapping day window (1 query)
    appts_qs = Appointment.objects.filter(
        salon=salon,
        staff_id__in=staff_ids,
        status__in=Appointment.BLOCKING_STATUSES,
        start_at__lt=day_end_utc,
        end_at__gt=day_start_utc - buffer_delta,
    )
    if exclude_appointment_id:
        appts_qs = appts_qs.exclude(pk=exclude_appointment_id)
    blocks_by_staff: dict[int, list[tuple[datetime, datetime]]] = {
        sid: [] for sid in staff_ids
    }
    for appt in appts_qs.only("staff_id", "start_at", "end_at"):
        blocks_by_staff[appt.staff_id].append((appt.start_at, appt.end_at + buffer_delta))

    # 4. Active ScheduleBreaks (1 query)
    breaks_qs = (
        ScheduleBreak.objects.filter(
            salon=salon,
            is_active=True,
            start_at__lt=day_end_utc,
            end_at__gt=day_start_utc,
        )
        .filter(Q(staff_id__in=staff_ids) | Q(staff__isnull=True))
        .only("staff_id", "start_at", "end_at")
    )
    salon_wide_breaks: list[tuple[datetime, datetime]] = []
    for brk in breaks_qs:
        if brk.staff_id is None:
            salon_wide_breaks.append((brk.start_at, brk.end_at))
        else:
            blocks_by_staff[brk.staff_id].append((brk.start_at, brk.end_at))
    if salon_wide_breaks:
        for sid in staff_ids:
            blocks_by_staff[sid].extend(salon_wide_breaks)

    # 5. Active in_progress overrun delays (1 query)
    overrun_qs = Appointment.objects.filter(
        salon=salon,
        staff_id__in=staff_ids,
        status=Appointment.Status.IN_PROGRESS,
    )
    if exclude_appointment_id:
        overrun_qs = overrun_qs.exclude(pk=exclude_appointment_id)
    delayed_staff_ids: set[int] = set()
    for appt in overrun_qs.only(
        "staff_id", "start_at", "end_at", "actual_started_at", "duration_snapshot"
    ):
        expected_finish = (
            appt.actual_started_at + timedelta(minutes=appt.duration_snapshot)
            if appt.actual_started_at
            else appt.end_at
        )
        if now > appt.end_at or expected_finish > appt.end_at:
            blocked_until = max(now + min_extension, expected_finish) + buffer_delta
            if intervals_overlap(appt.start_at, blocked_until, day_start_utc, day_end_utc):
                blocks_by_staff[appt.staff_id].append((appt.start_at, blocked_until))
                delayed_staff_ids.add(appt.staff_id)

    duration_delta = timedelta(minutes=service.duration_minutes)
    step_delta = timedelta(minutes=salon.slot_increment_minutes)

    slots: list[dict] = []
    notes: list[str] = []
    delay_noted = False

    for member in candidate_staff:
        if member.id in on_leave_ids:
            continue

        wh = staff_wh_map.get(member.id) or default_wh
        if wh is None or wh.is_closed or wh.open_time is None or wh.close_time is None:
            continue
        open_utc = datetime.combine(date_obj, wh.open_time, tzinfo=tz).astimezone(
            dt_timezone.utc
        )
        close_utc = datetime.combine(date_obj, wh.close_time, tzinfo=tz).astimezone(
            dt_timezone.utc
        )

        blocking_intervals = blocks_by_staff[member.id]
        if member.id in delayed_staff_ids and not delay_noted:
            notes.append(DELAY_PUBLIC_NOTE)
            delay_noted = True

        candidate_start = open_utc
        while candidate_start + duration_delta <= close_utc:
            if candidate_start >= now:
                candidate_end = candidate_start + duration_delta
                conflict = any(
                    intervals_overlap(candidate_start, candidate_end, b_start, b_end)
                    for b_start, b_end in blocking_intervals
                )
                if not conflict:
                    local_start = candidate_start.astimezone(tz)
                    local_end = candidate_end.astimezone(tz)
                    slots.append(
                        {
                            "start": local_start.strftime("%H:%M"),
                            "end": local_end.strftime("%H:%M"),
                            "start_at": candidate_start.isoformat().replace("+00:00", "Z"),
                            "end_at": candidate_end.isoformat().replace("+00:00", "Z"),
                            "staff_id": member.id,
                            "staff_name": member.display_name,
                        }
                    )
            candidate_start += step_delta

    slots.sort(key=lambda item: (item["start_at"], item["staff_id"]))

    return {
        "salon_id": salon.id,
        "salon_slug": salon.slug,
        "service_id": service.id,
        "duration_minutes": service.duration_minutes,
        "date": date_obj.isoformat(),
        "timezone": salon.timezone,
        "slots": slots,
        "notes": notes,
    }
