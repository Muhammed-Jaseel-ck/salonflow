"""
Live Queue Management Engine & Privacy-Safe WebSocket Broadcasts.
"""

from datetime import date, datetime
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import connection, transaction
from django.db.models import Max
from django.utils import timezone

from apps.accounts.models import StaffProfile
from apps.attendance.models import Attendance, LeaveRequest
from apps.common.exceptions import InvalidStateTransitionError, SalonFlowAPIException
from apps.notifications.models import Notification
from apps.notifications.services import dispatch_notification
from apps.queue_management.models import QueueEntry
from apps.salons.models import Salon
from apps.scheduling.models import WorkingHours
from apps.scheduling.services import get_salon_local_date

logger = logging.getLogger(__name__)

ESTIMATION_METHOD = "Based on active services, queued durations, and on-duty staff"
DEFAULT_SERVICE_DURATION = 20


def count_on_duty_staff(salon: Salon, date_obj: date) -> int:
    active_staff = list(
        StaffProfile.objects.filter(salon=salon, is_active=True).only("id")
    )
    if not active_staff:
        return 0

    approved_leave_ids = set(
        LeaveRequest.objects.filter(
            salon=salon,
            status=LeaveRequest.Status.APPROVED,
            start_date__lte=date_obj,
            end_date__gte=date_obj,
        ).values_list("staff_id", flat=True)
    )
    checked_in_ids = set(
        Attendance.objects.filter(
            salon=salon,
            work_date=date_obj,
            check_out_at__isnull=True,
        ).values_list("staff_id", flat=True)
    )
    # Preload weekday working hours in 1 query (avoids N+1 loop over staff)
    wh_rows = list(
        WorkingHours.objects.filter(
            salon=salon,
            weekday=date_obj.weekday(),
        ).only("staff_id", "is_closed", "open_time", "close_time")
    )
    default_wh = next((w for w in wh_rows if w.staff_id is None), None)
    staff_wh_map = {w.staff_id: w for w in wh_rows if w.staff_id is not None}

    on_duty = 0
    for member in active_staff:
        if member.id in checked_in_ids:
            on_duty += 1
            continue
        if member.id in approved_leave_ids:
            continue
        wh = staff_wh_map.get(member.id) or default_wh
        if (
            wh is not None
            and not wh.is_closed
            and wh.open_time is not None
            and wh.close_time is not None
        ):
            on_duty += 1
    return on_duty


def _compute_serving_remaining_minutes(serving_entries, now: datetime) -> float:
    total_minutes = 0.0
    for entry in serving_entries:
        dur = float(entry.service.duration_minutes if entry.service_id else DEFAULT_SERVICE_DURATION)
        started = entry.started_at or entry.joined_at
        elapsed = max(0.0, (now - started).total_seconds() / 60.0)
        if elapsed > dur:
            remaining = dur / 2.0
        else:
            remaining = max(dur - elapsed, 1.0)
        total_minutes += remaining
    return total_minutes


def estimate_queue_wait(
    salon: Salon,
    queue_date: date | None = None,
    *,
    up_to_queue_number: int | None = None,
    now_utc: datetime | None = None,
    serving_entries=None,
    waiting_entries=None,
    active_staff_count: int | None = None,
) -> dict:
    """
    Deterministic wait estimator:
    Sum remaining time of currently serving entries (or fallback to
    service.duration_minutes / 2 if elapsed > duration) + sum of duration_minutes
    (default 20 min) for entries ahead in waiting/called order, divided by
    max(active_staff_count, 1).
    """
    now = now_utc or timezone.now()
    q_date = queue_date or get_salon_local_date(salon, now)

    if serving_entries is None:
        serving_entries = QueueEntry.objects.filter(
            salon=salon,
            queue_date=q_date,
            status=QueueEntry.Status.SERVING,
        ).select_related("service")

    if waiting_entries is None:
        waiting_qs = QueueEntry.objects.filter(
            salon=salon,
            queue_date=q_date,
            status__in=[QueueEntry.Status.WAITING, QueueEntry.Status.CALLED],
        ).select_related("service")
        if up_to_queue_number is not None:
            waiting_qs = waiting_qs.filter(queue_number__lt=up_to_queue_number)
        waiting_list = waiting_qs
    else:
        waiting_list = (
            [e for e in waiting_entries if e.queue_number < up_to_queue_number]
            if up_to_queue_number is not None
            else waiting_entries
        )

    total_minutes = _compute_serving_remaining_minutes(serving_entries, now)
    for entry in waiting_list:
        dur = float(entry.service.duration_minutes if entry.service_id else DEFAULT_SERVICE_DURATION)
        total_minutes += dur

    staff_count = (
        max(active_staff_count, 1)
        if active_staff_count is not None
        else max(count_on_duty_staff(salon, q_date), 1)
    )
    estimated = int(round(total_minutes / staff_count))

    return {
        "estimated_wait_minutes": estimated,
        "is_estimate": True,
        "estimation_method": ESTIMATION_METHOD,
    }


def serialize_queue_entry(
    entry: QueueEntry,
    *,
    include_private: bool = False,
    wait_estimate: int = 0,
) -> dict:
    data = {
        "id": entry.id,
        "salon_id": entry.salon_id,
        "queue_date": entry.queue_date.isoformat(),
        "queue_number": entry.queue_number,
        "entry_source": entry.entry_source,
        "status": entry.status,
        "service_id": entry.service_id,
        "service_name": entry.service.name if entry.service_id else None,
        "assigned_staff_id": entry.assigned_staff_id,
        "assigned_staff_name": (
            entry.assigned_staff.display_name if entry.assigned_staff_id else None
        ),
        "joined_at": entry.joined_at.isoformat().replace("+00:00", "Z") if entry.joined_at else None,
        "called_at": entry.called_at.isoformat().replace("+00:00", "Z") if entry.called_at else None,
        "started_at": entry.started_at.isoformat().replace("+00:00", "Z") if entry.started_at else None,
        "completed_at": (
            entry.completed_at.isoformat().replace("+00:00", "Z") if entry.completed_at else None
        ),
        "estimated_wait_minutes": wait_estimate,
        "is_estimate": True,
    }
    if include_private:
        data["customer_name"] = entry.customer_name
        data["customer_phone"] = entry.customer_phone
        data["appointment_id"] = entry.appointment_id
    return data


def build_queue_snapshot(
    salon: Salon,
    *,
    include_private: bool = False,
    queue_date: date | None = None,
) -> dict:
    now = timezone.now()
    q_date = queue_date or get_salon_local_date(salon, now)
    entries = list(
        QueueEntry.objects.filter(salon=salon, queue_date=q_date)
        .select_related("service", "assigned_staff")
        .order_by("queue_number")
    )

    serving_entries = [e for e in entries if e.status == QueueEntry.Status.SERVING]
    waiting_entries = [
        e for e in entries if e.status in (QueueEntry.Status.WAITING, QueueEntry.Status.CALLED)
    ]
    active_staff_count = max(count_on_duty_staff(salon, q_date), 1)
    serving_remaining = _compute_serving_remaining_minutes(serving_entries, now)

    cumulative_wait_ahead = 0.0
    serialized_entries = []
    for entry in entries:
        if entry.status in (QueueEntry.Status.WAITING, QueueEntry.Status.CALLED):
            entry_wait = int(round((serving_remaining + cumulative_wait_ahead) / active_staff_count))
            cumulative_wait_ahead += float(
                entry.service.duration_minutes if entry.service_id else DEFAULT_SERVICE_DURATION
            )
        else:
            entry_wait = 0
        serialized_entries.append(
            serialize_queue_entry(
                entry,
                include_private=include_private,
                wait_estimate=entry_wait,
            )
        )

    overall_estimated_wait = int(
        round((serving_remaining + cumulative_wait_ahead) / active_staff_count)
    )

    return {
        "salon_id": salon.id,
        "salon_slug": salon.slug,
        "queue_date": q_date.isoformat(),
        "timezone": salon.timezone,
        "waiting_count": len(waiting_entries),
        "serving_count": len(serving_entries),
        "estimated_wait_minutes": overall_estimated_wait,
        "is_estimate": True,
        "estimation_method": ESTIMATION_METHOD,
        "entries": serialized_entries,
        "updated_at": now.isoformat().replace("+00:00", "Z"),
    }


def broadcast_queue_update(salon: Salon) -> None:
    """Broadcast sanitized public-safe queue snapshot to salon WebSocket channel group."""
    try:
        channel_layer = get_channel_layer()
        if channel_layer is None:
            return
        snapshot = build_queue_snapshot(salon, include_private=False)
        async_to_sync(channel_layer.group_send)(
            f"salon_queue_{salon.id}",
            {
                "type": "queue.update",
                "payload": snapshot,
            },
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning("Failed to broadcast queue update for salon %s: %s", salon.id, exc)


def join_queue(
    *,
    salon: Salon,
    customer_name: str,
    customer_phone: str = "",
    service=None,
    assigned_staff=None,
    entry_source: str = QueueEntry.EntrySource.WALK_IN,
    appointment=None,
) -> QueueEntry:
    if service is not None and service.salon_id != salon.id:
        raise SalonFlowAPIException(
            detail="Service does not belong to this salon.",
            code="cross_tenant_service",
            status_code=400,
        )
    if assigned_staff is not None and assigned_staff.salon_id != salon.id:
        raise SalonFlowAPIException(
            detail="Staff member does not belong to this salon.",
            code="cross_tenant_staff",
            status_code=400,
        )

    now = timezone.now()
    q_date = get_salon_local_date(salon, now)

    with transaction.atomic():
        locked_salon = Salon.objects.select_for_update().get(pk=salon.id)
        if connection.vendor == "sqlite":
            Salon.objects.filter(pk=locked_salon.id).update(is_active=locked_salon.is_active)

        if appointment is not None:
            existing = QueueEntry.objects.filter(appointment=appointment).first()
            if existing is not None:
                return existing

        last_num = (
            QueueEntry.objects.filter(salon=locked_salon, queue_date=q_date)
            .aggregate(max_num=Max("queue_number"))
            .get("max_num")
            or 0
        )
        entry = QueueEntry.objects.create(
            salon=locked_salon,
            entry_source=entry_source,
            appointment=appointment,
            customer_name=customer_name.strip(),
            customer_phone=customer_phone.strip(),
            service=service,
            assigned_staff=assigned_staff,
            queue_date=q_date,
            queue_number=last_num + 1,
            status=QueueEntry.Status.WAITING,
        )
        transaction.on_commit(lambda: broadcast_queue_update(locked_salon))
    return entry


QUEUE_TRANSITIONS = {
    QueueEntry.Status.WAITING: {
        QueueEntry.Status.CALLED,
        QueueEntry.Status.SERVING,
        QueueEntry.Status.SKIPPED,
        QueueEntry.Status.CANCELLED,
    },
    QueueEntry.Status.CALLED: {
        QueueEntry.Status.SERVING,
        QueueEntry.Status.SKIPPED,
        QueueEntry.Status.CANCELLED,
    },
    QueueEntry.Status.SERVING: {
        QueueEntry.Status.COMPLETED,
    },
    QueueEntry.Status.SKIPPED: {
        QueueEntry.Status.CALLED,
        QueueEntry.Status.CANCELLED,
    },
    QueueEntry.Status.COMPLETED: set(),
    QueueEntry.Status.CANCELLED: set(),
}


def transition_queue_entry(
    entry: QueueEntry,
    target_status: str,
    *,
    assigned_staff: StaffProfile | None = None,
) -> QueueEntry:
    allowed = QUEUE_TRANSITIONS.get(entry.status, set())
    if target_status not in allowed:
        raise InvalidStateTransitionError(
            detail=f"Cannot transition queue entry from '{entry.status}' to '{target_status}'."
        )

    now = timezone.now()
    with transaction.atomic():
        locked = QueueEntry.objects.select_for_update().select_related(
            "salon", "service", "assigned_staff", "appointment"
        ).get(pk=entry.pk)
        if assigned_staff is not None:
            if assigned_staff.salon_id != locked.salon_id:
                raise SalonFlowAPIException(
                    detail="Staff member does not belong to this salon.",
                    code="cross_tenant_staff",
                    status_code=400,
                )
            locked.assigned_staff = assigned_staff

        locked.status = target_status
        if target_status == QueueEntry.Status.CALLED:
            locked.called_at = now
        elif target_status == QueueEntry.Status.SERVING:
            locked.started_at = now
        elif target_status == QueueEntry.Status.COMPLETED:
            locked.completed_at = now

        locked.save()

        salon_ref = locked.salon
        if target_status == QueueEntry.Status.CALLED:
            contact = locked.customer_phone or (
                locked.appointment.customer_email if locked.appointment_id else ""
            )
            recipient = locked.appointment.customer if locked.appointment_id else None
            transaction.on_commit(
                lambda: dispatch_notification(
                    event_type=Notification.EventType.QUEUE_CALLED,
                    recipient=recipient,
                    salon=salon_ref,
                    recipient_contact=contact or locked.customer_name,
                    channel=Notification.Channel.SMS if locked.customer_phone else Notification.Channel.PUSH,
                    payload={
                        "queue_number": locked.queue_number,
                        "salon_name": salon_ref.name,
                        "message": f"Queue #{locked.queue_number}: It is your turn at {salon_ref.name}.",
                    },
                )
            )
        transaction.on_commit(lambda: broadcast_queue_update(salon_ref))
    return locked
