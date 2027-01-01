"""
Public-Safe Daily Salon Summary Engine & Owner Profit/Loss Analytics Engine.
"""

from collections import defaultdict
from datetime import date, datetime
from decimal import Decimal

from django.db.models import Q
from django.utils import timezone

from apps.accounts.models import StaffProfile
from apps.analytics.models import SalonExpense
from apps.appointments.models import Appointment
from apps.attendance.models import Attendance, LeaveRequest
from apps.queue_management.models import QueueEntry
from apps.queue_management.services import ESTIMATION_METHOD, estimate_queue_wait
from apps.salons.models import Salon
from apps.scheduling.models import ScheduleBreak
from apps.scheduling.services import (
    calculate_availability,
    get_day_utc_bounds,
    get_salon_local_date,
    get_staff_working_window_utc,
)
from apps.services.models import Service


def compute_salon_open_status(salon: Salon, now_utc: datetime) -> str:
    if not salon.is_active or salon.approval_status != Salon.ApprovalStatus.APPROVED:
        return "closed"

    local_date = get_salon_local_date(salon, now_utc)
    window = get_staff_working_window_utc(salon, local_date, staff=None)
    if window is None:
        return "closed"

    open_utc, close_utc = window
    if not (open_utc <= now_utc < close_utc):
        return "closed"

    salon_break_active = ScheduleBreak.objects.filter(
        salon=salon,
        staff__isnull=True,
        is_active=True,
        start_at__lte=now_utc,
        end_at__gt=now_utc,
    ).exists()
    return "closed" if salon_break_active else "open"


def build_daily_summary(
    salon: Salon,
    date_obj: date | None = None,
    *,
    service_id: int | None = None,
    staff_id: int | None = None,
    now_utc: datetime | None = None,
) -> dict:
    """
    Public-safe daily operational summary with STRICTLY SEPARATED metrics and
    ZERO customer PII (no customer names, phone numbers, emails, or appointment IDs).
    """
    now = now_utc or timezone.now()
    target_date = date_obj or get_salon_local_date(salon, now)
    day_start_utc, day_end_utc = get_day_utc_bounds(salon, target_date)

    salon_status = compute_salon_open_status(salon, now)

    # Scheduled non-cancelled, non-rejected appointments on target_date
    total_scheduled_appointments = Appointment.objects.filter(
        salon=salon,
        start_at__gte=day_start_utc,
        start_at__lt=day_end_utc,
    ).exclude(
        status__in=[Appointment.Status.CANCELLED, Appointment.Status.REJECTED]
    ).count()

    # Available bookable candidate slots
    available_slots_count = 0
    service = None
    if service_id:
        service = Service.objects.filter(
            pk=service_id, salon=salon, is_active=True
        ).first()
    if service is None:
        service = (
            Service.objects.filter(salon=salon, is_active=True)
            .order_by("sort_order", "id")
            .first()
        )

    staff = None
    if staff_id:
        staff = StaffProfile.objects.filter(
            pk=staff_id, salon=salon, is_active=True, booking_eligible=True
        ).first()

    if (
        service is not None
        and salon.approval_status == Salon.ApprovalStatus.APPROVED
        and salon.is_active
    ):
        try:
            avail = calculate_availability(
                salon=salon,
                service=service,
                date_obj=target_date,
                staff=staff,
                now_utc=now,
            )
            available_slots_count = len(avail["slots"])
        except Exception:  # noqa: BLE001
            available_slots_count = 0

    # Strictly separated live queue entries (1 query reused for counts + wait estimate)
    today_queue_entries = list(
        QueueEntry.objects.filter(
            salon=salon,
            queue_date=target_date,
            status__in=[
                QueueEntry.Status.WAITING,
                QueueEntry.Status.CALLED,
                QueueEntry.Status.SERVING,
            ],
        ).select_related("service")
    )
    waiting_entries = [
        e
        for e in today_queue_entries
        if e.status in (QueueEntry.Status.WAITING, QueueEntry.Status.CALLED)
    ]
    serving_entries = [
        e for e in today_queue_entries if e.status == QueueEntry.Status.SERVING
    ]
    waiting_customers = len(waiting_entries)
    serving_customers = len(serving_entries)

    # Barbers on duty vs currently available
    active_staff = list(StaffProfile.objects.filter(salon=salon, is_active=True))
    approved_leave_ids = set(
        LeaveRequest.objects.filter(
            salon=salon,
            status=LeaveRequest.Status.APPROVED,
            start_date__lte=target_date,
            end_date__gte=target_date,
        ).values_list("staff_id", flat=True)
    )
    checked_in_ids = set(
        Attendance.objects.filter(
            salon=salon,
            work_date=target_date,
            check_out_at__isnull=True,
        ).values_list("staff_id", flat=True)
    )

    # Preload weekday working hours for all active staff in 1 query
    from apps.scheduling.models import WorkingHours

    wh_rows = list(
        WorkingHours.objects.filter(
            salon=salon,
            weekday=target_date.weekday(),
        )
    )
    default_wh = next((w for w in wh_rows if w.staff_id is None), None)
    staff_wh_map = {w.staff_id: w for w in wh_rows if w.staff_id is not None}

    on_duty_staff_ids: set[int] = set()
    for member in active_staff:
        if member.id in checked_in_ids:
            on_duty_staff_ids.add(member.id)
        elif member.id not in approved_leave_ids:
            wh = staff_wh_map.get(member.id) or default_wh
            if wh is not None and not wh.is_closed and wh.open_time is not None and wh.close_time is not None:
                on_duty_staff_ids.add(member.id)

    busy_in_appt = set(
        Appointment.objects.filter(
            salon=salon,
            staff_id__in=on_duty_staff_ids,
            status=Appointment.Status.IN_PROGRESS,
        ).values_list("staff_id", flat=True)
    )
    busy_in_queue = {
        e.assigned_staff_id
        for e in serving_entries
        if e.assigned_staff_id in on_duty_staff_ids
    }
    salon_wide_break = ScheduleBreak.objects.filter(
        salon=salon,
        staff__isnull=True,
        is_active=True,
        start_at__lte=now,
        end_at__gt=now,
    ).exists()
    busy_in_break = (
        set(on_duty_staff_ids)
        if salon_wide_break
        else set(
            ScheduleBreak.objects.filter(
                salon=salon,
                staff_id__in=on_duty_staff_ids,
                is_active=True,
                start_at__lte=now,
                end_at__gt=now,
            ).values_list("staff_id", flat=True)
        )
    )

    busy_staff_ids = busy_in_appt | busy_in_queue | busy_in_break
    barbers_on_duty = len(on_duty_staff_ids)
    barbers_available = len(on_duty_staff_ids - busy_staff_ids)

    wait = estimate_queue_wait(
        salon,
        target_date,
        now_utc=now,
        serving_entries=serving_entries,
        waiting_entries=waiting_entries,
        active_staff_count=max(barbers_on_duty, 1),
    )

    return {
        "salon_id": salon.id,
        "salon_slug": salon.slug,
        "date": target_date.isoformat(),
        "timezone": salon.timezone,
        "salon_status": salon_status,
        "total_scheduled_appointments": total_scheduled_appointments,
        "available_slots": available_slots_count,
        "waiting_customers": waiting_customers,
        "serving_customers": serving_customers,
        "barbers_on_duty": barbers_on_duty,
        "barbers_available": barbers_available,
        "estimated_wait_minutes": wait["estimated_wait_minutes"],
        "is_estimate": True,
        "estimation_method": ESTIMATION_METHOD,
    }


def build_profit_loss_report(
    salon: Salon,
    *,
    start_date: date | None = None,
    end_date: date | None = None,
) -> dict:
    appts_qs = Appointment.objects.filter(salon=salon).select_related("service", "staff")
    expenses_qs = SalonExpense.objects.filter(salon=salon)

    if start_date:
        start_utc, _ = get_day_utc_bounds(salon, start_date)
        appts_qs = appts_qs.filter(start_at__gte=start_utc)
        expenses_qs = expenses_qs.filter(expense_date__gte=start_date)
    if end_date:
        _, end_utc = get_day_utc_bounds(salon, end_date)
        appts_qs = appts_qs.filter(start_at__lt=end_utc)
        expenses_qs = expenses_qs.filter(expense_date__lte=end_date)

    completed_appts = list(appts_qs.filter(status=Appointment.Status.COMPLETED))
    pipeline_appts = list(
        appts_qs.filter(
            status__in=[
                Appointment.Status.CONFIRMED,
                Appointment.Status.CHECKED_IN,
                Appointment.Status.IN_PROGRESS,
            ]
        )
    )
    expenses = list(expenses_qs.order_by("-expense_date", "-created_at"))

    total_revenue = Decimal("0.00")
    total_commissions = Decimal("0.00")
    service_map: dict[str, dict] = {}
    daily_map: dict[str, dict] = defaultdict(
        lambda: {"revenue": Decimal("0.00"), "commissions": Decimal("0.00"), "expenses": Decimal("0.00")}
    )

    for appt in completed_appts:
        price = appt.price_snapshot
        rate = appt.staff.commission_rate if appt.staff_id else Decimal("0.00")
        commission = (price * rate / Decimal("100.00")).quantize(Decimal("0.01"))
        total_revenue += price
        total_commissions += commission

        srv_name = appt.service.name if appt.service_id else "Service"
        if srv_name not in service_map:
            service_map[srv_name] = {"name": srv_name, "count": 0, "revenue": Decimal("0.00")}
        service_map[srv_name]["count"] += 1
        service_map[srv_name]["revenue"] += price

        local_day = get_salon_local_date(salon, appt.start_at).isoformat()
        daily_map[local_day]["revenue"] += price
        daily_map[local_day]["commissions"] += commission

    pipeline_value = sum((a.price_snapshot for a in pipeline_appts), Decimal("0.00"))
    total_expenses = Decimal("0.00")
    category_map: dict[str, dict] = {}

    for exp in expenses:
        total_expenses += exp.amount
        cat = exp.category
        if cat not in category_map:
            category_map[cat] = {"category": cat, "count": 0, "amount": Decimal("0.00")}
        category_map[cat]["count"] += 1
        category_map[cat]["amount"] += exp.amount
        daily_map[exp.expense_date.isoformat()]["expenses"] += exp.amount

    net_profit = total_revenue - total_commissions - total_expenses
    profit_margin = (
        round(float((net_profit / total_revenue) * Decimal("100")), 1)
        if total_revenue > 0
        else None
    )

    daily_trends = [
        {
            "date": day_key,
            "revenue": str(vals["revenue"]),
            "commissions": str(vals["commissions"]),
            "expenses": str(vals["expenses"]),
            "net_profit": str(vals["revenue"] - vals["commissions"] - vals["expenses"]),
        }
        for day_key, vals in sorted(daily_map.items())
    ]

    return {
        "salon_id": salon.id,
        "salon_slug": salon.slug,
        "start_date": start_date.isoformat() if start_date else None,
        "end_date": end_date.isoformat() if end_date else None,
        "completed_count": len(completed_appts),
        "pipeline_count": len(pipeline_appts),
        "total_revenue": str(total_revenue),
        "pipeline_value": str(pipeline_value),
        "total_commissions": str(total_commissions),
        "total_expenses": str(total_expenses),
        "net_profit": str(net_profit),
        "profit_margin": profit_margin,
        "service_breakdown": [
            {"name": v["name"], "count": v["count"], "revenue": str(v["revenue"])}
            for v in sorted(service_map.values(), key=lambda x: x["revenue"], reverse=True)
        ],
        "expense_breakdown": [
            {"category": v["category"], "count": v["count"], "amount": str(v["amount"])}
            for v in sorted(category_map.values(), key=lambda x: x["amount"], reverse=True)
        ],
        "daily_trends": daily_trends,
    }
