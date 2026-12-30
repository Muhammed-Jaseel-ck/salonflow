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

    if staff is not None:
        if (
            staff.salon_id != salon.id
            or not staff.is_active
            or not staff.booking_eligible
            or not StaffService.objects.filter(staff=staff, service=service).exists()
        ):
            raise SalonFlowAPIException(
                detail="Selected staff member cannot perform this service at this salon.",
                code="invalid_staff_service",
                status_code=400,
            )
        candidate_staff = [staff]
    else:
        eligible_staff_ids = StaffService.objects.filter(service=service).values_list(
            "staff_id", flat=True
        )
        candidate_staff = list(
            StaffProfile.objects.filter(
                salon=salon,
                is_active=True,
                booking_eligible=True,
                id__in=eligible_staff_ids,
            ).order_by("id")
        )

    duration_delta = timedelta(minutes=service.duration_minutes)
    step_delta = timedelta(minutes=salon.slot_increment_minutes)

    slots: list[dict] = []
    notes: list[str] = []
    delay_noted = False

    for member in candidate_staff:
        # 1. Approved leave excludes staff from availability for date_obj
        if is_staff_on_approved_leave(member, date_obj):
            continue

        # 2. Resolve effective working hours in salon.timezone
        window = get_staff_working_window_utc(salon, date_obj, staff=member)
        if window is None:
            continue
        open_utc, close_utc = window

        # 3. Collect blocking intervals (appointments + buffer + breaks + overruns)
        blocking_intervals, has_delay = get_staff_blocking_intervals(
            salon=salon,
            staff=member,
            day_start_utc=day_start_utc,
            day_end_utc=day_end_utc,
            now_utc=now,
            exclude_appointment_id=exclude_appointment_id,
        )
        if has_delay and not delay_noted:
            notes.append(DELAY_PUBLIC_NOTE)
            delay_noted = True

        # 4. Generate candidate slots stepping by slot_increment_minutes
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
