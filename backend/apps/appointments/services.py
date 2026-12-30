"""
Concurrency-Safe Transactional Booking, Reschedule & Appointment Lifecycle Engine.
"""

from datetime import datetime, timedelta

from django.db import IntegrityError, connection, transaction
from django.db.models import Q
from django.utils import timezone

from apps.accounts.models import StaffProfile
from apps.appointments.models import Appointment
from apps.common.audit import log_audit_event
from apps.common.exceptions import (
    InvalidStateTransitionError,
    SalonFlowAPIException,
    SlotUnavailableError,
)
from apps.common.permissions import user_is_salon_member
from apps.notifications.models import Notification
from apps.notifications.services import dispatch_notification
from apps.queue_management.models import QueueEntry
from apps.queue_management.services import broadcast_queue_update, join_queue
from apps.salons.models import Salon
from apps.scheduling.models import ScheduleBreak
from apps.scheduling.services import (
    get_active_overrun_blocks,
    get_salon_tz,
    get_staff_working_window_utc,
    intervals_overlap,
    is_staff_on_approved_leave,
)
from apps.services.models import Service, StaffService


VALID_TRANSITIONS = {
    Appointment.Status.CONFIRMED: {
        Appointment.Status.CHECKED_IN,
        Appointment.Status.IN_PROGRESS,
        Appointment.Status.CANCELLED,
        Appointment.Status.NO_SHOW,
        Appointment.Status.REJECTED,
    },
    Appointment.Status.CHECKED_IN: {
        Appointment.Status.IN_PROGRESS,
        Appointment.Status.CANCELLED,
        Appointment.Status.NO_SHOW,
    },
    Appointment.Status.IN_PROGRESS: {
        Appointment.Status.COMPLETED,
    },
    Appointment.Status.COMPLETED: set(),
    Appointment.Status.CANCELLED: set(),
    Appointment.Status.REJECTED: set(),
    Appointment.Status.NO_SHOW: set(),
}


def _validate_slot_under_lock(
    *,
    salon: Salon,
    staff: StaffProfile,
    service: Service,
    start_at: datetime,
    end_at: datetime,
    now_utc: datetime,
    exclude_appointment_id: int | None = None,
) -> None:
    if start_at < now_utc:
        raise SlotUnavailableError(
            detail="Cannot book a time slot in the past. Please choose a future slot."
        )

    tz = get_salon_tz(salon)
    local_date = start_at.astimezone(tz).date()

    # 1. Staff must not be on approved leave
    if is_staff_on_approved_leave(staff, local_date):
        raise SlotUnavailableError(
            detail="Selected staff member is on approved leave on this date."
        )

    # 2. Must fit inside effective working hours
    window = get_staff_working_window_utc(salon, local_date, staff=staff)
    if window is None:
        raise SlotUnavailableError(
            detail="Salon or staff member is closed on the selected day."
        )
    open_utc, close_utc = window
    if start_at < open_utc or end_at > close_utc:
        raise SlotUnavailableError(
            detail="Selected time slot falls outside operating hours."
        )

    # 3. Must not overlap any active ScheduleBreak (staff or whole salon)
    overlapping_break = (
        ScheduleBreak.objects.filter(
            salon=salon,
            is_active=True,
            start_at__lt=end_at,
            end_at__gt=start_at,
        )
        .filter(Q(staff=staff) | Q(staff__isnull=True))
        .exists()
    )
    if overlapping_break:
        raise SlotUnavailableError(
            detail="Selected time slot overlaps a scheduled break."
        )

    # 4. Must not overlap any active service overrun delay
    overrun_blocks = get_active_overrun_blocks(
        salon=salon,
        staff=staff,
        now_utc=now_utc,
        exclude_appointment_id=exclude_appointment_id,
    )
    for ov_start, ov_end in overrun_blocks:
        if intervals_overlap(start_at, end_at, ov_start, ov_end):
            raise SlotUnavailableError(
                detail="Staff member is currently finishing a delayed service. Please refresh slots."
            )

    # 5. Half-open overlap check against blocking appointments (+ buffer_minutes)
    buffer_delta = timedelta(minutes=salon.buffer_minutes or 0)
    blocking_qs = Appointment.objects.filter(
        salon=salon,
        staff=staff,
        status__in=Appointment.BLOCKING_STATUSES,
        start_at__lt=end_at,
        end_at__gt=start_at - buffer_delta,
    )
    if exclude_appointment_id:
        blocking_qs = blocking_qs.exclude(pk=exclude_appointment_id)

    for existing in blocking_qs:
        if intervals_overlap(start_at, end_at, existing.start_at, existing.end_at + buffer_delta):
            raise SlotUnavailableError(
                detail="Selected slot is no longer available. Please refresh slots."
            )


def _acquire_staff_lock(salon: Salon, staff_id: int) -> StaffProfile:
    staff = (
        StaffProfile.objects.select_for_update()
        .filter(id=staff_id, salon=salon, is_active=True, booking_eligible=True)
        .first()
    )
    if staff is None:
        raise SalonFlowAPIException(
            detail="Selected staff member is not available for booking at this salon.",
            code="invalid_staff",
            status_code=400,
        )
    if connection.vendor == "sqlite":
        # Upgrade SQLite deferred transaction to an immediate write lock so
        # concurrent booking threads serialize deterministically.
        StaffProfile.objects.filter(pk=staff.pk).update(is_active=staff.is_active)
    return staff


def create_appointment(
    *,
    salon: Salon,
    service: Service,
    staff_id: int,
    start_at: datetime,
    customer=None,
    customer_name: str,
    customer_phone: str,
    customer_email: str = "",
    notes: str = "",
) -> Appointment:
    if salon.approval_status != Salon.ApprovalStatus.APPROVED or not salon.is_active:
        raise SalonFlowAPIException(
            detail="This salon is not approved for bookings.",
            code="salon_not_approved",
            status_code=400,
        )

    if service.salon_id != salon.id or not service.is_active:
        raise SalonFlowAPIException(
            detail="Selected service does not belong to this salon or is inactive.",
            code="invalid_service",
            status_code=400,
        )

    now = timezone.now()
    duration_snapshot = service.duration_minutes
    price_snapshot = service.price
    end_at = start_at + timedelta(minutes=duration_snapshot)

    try:
        with transaction.atomic():
            staff = _acquire_staff_lock(salon, staff_id)

            if not StaffService.objects.filter(staff=staff, service=service).exists():
                raise SalonFlowAPIException(
                    detail="Selected staff member does not offer this service.",
                    code="invalid_staff_service",
                    status_code=400,
                )

            _validate_slot_under_lock(
                salon=salon,
                staff=staff,
                service=service,
                start_at=start_at,
                end_at=end_at,
                now_utc=now,
            )

            appointment = Appointment.objects.create(
                salon=salon,
                customer=customer if getattr(customer, "is_authenticated", False) else None,
                customer_name=customer_name.strip(),
                customer_phone=customer_phone.strip(),
                customer_email=(customer_email or "").strip(),
                staff=staff,
                service=service,
                start_at=start_at,
                end_at=end_at,
                duration_snapshot=duration_snapshot,
                price_snapshot=price_snapshot,
                status=Appointment.Status.CONFIRMED,
                notes=(notes or "").strip(),
            )

            recipient_contact = appointment.customer_email or appointment.customer_phone
            channel = (
                Notification.Channel.EMAIL
                if appointment.customer_email
                else Notification.Channel.SMS
            )
            transaction.on_commit(
                lambda: dispatch_notification(
                    event_type=Notification.EventType.BOOKING_CONFIRMED,
                    recipient=appointment.customer,
                    salon=salon,
                    recipient_contact=recipient_contact,
                    channel=channel,
                    payload={
                        "appointment_id": appointment.id,
                        "booking_token": appointment.booking_token,
                        "salon_name": salon.name,
                        "service_name": service.name,
                        "staff_name": staff.display_name,
                        "start_at": appointment.start_at.isoformat(),
                        "end_at": appointment.end_at.isoformat(),
                        "duration_minutes": appointment.duration_snapshot,
                    },
                )
            )
            return appointment
    except IntegrityError as exc:
        raise SlotUnavailableError(
            detail="Selected slot is no longer available. Please refresh slots."
        ) from exc


def reschedule_appointment(
    *,
    appointment: Appointment,
    actor,
    new_start_at: datetime,
    new_staff_id: int | None = None,
    request=None,
) -> Appointment:
    if appointment.status in Appointment.TERMINAL_STATUSES or appointment.status == Appointment.Status.IN_PROGRESS:
        raise InvalidStateTransitionError(
            detail=f"Appointments with status '{appointment.status}' cannot be rescheduled."
        )

    now = timezone.now()
    salon = appointment.salon
    target_staff_id = new_staff_id or appointment.staff_id
    # Preserve historical duration_snapshot immutably
    duration_minutes = appointment.duration_snapshot
    new_end_at = new_start_at + timedelta(minutes=duration_minutes)

    before_snapshot = {
        "staff_id": appointment.staff_id,
        "start_at": appointment.start_at,
        "end_at": appointment.end_at,
    }

    try:
        with transaction.atomic():
            staff = _acquire_staff_lock(salon, target_staff_id)

            if not StaffService.objects.filter(staff=staff, service=appointment.service).exists():
                raise SalonFlowAPIException(
                    detail="Selected staff member does not offer this service.",
                    code="invalid_staff_service",
                    status_code=400,
                )

            _validate_slot_under_lock(
                salon=salon,
                staff=staff,
                service=appointment.service,
                start_at=new_start_at,
                end_at=new_end_at,
                now_utc=now,
                exclude_appointment_id=appointment.id,
            )

            locked_appt = Appointment.objects.select_for_update().get(pk=appointment.id)
            locked_appt.staff = staff
            locked_appt.start_at = new_start_at
            locked_appt.end_at = new_end_at
            locked_appt.save(update_fields=["staff", "start_at", "end_at", "updated_at"])

            log_audit_event(
                actor=actor,
                salon=salon,
                action="appointment.rescheduled",
                target_model="Appointment",
                target_id=locked_appt.id,
                before_data=before_snapshot,
                after_data={
                    "staff_id": locked_appt.staff_id,
                    "start_at": locked_appt.start_at,
                    "end_at": locked_appt.end_at,
                },
                request=request,
            )

            recipient_contact = locked_appt.customer_email or locked_appt.customer_phone
            channel = (
                Notification.Channel.EMAIL
                if locked_appt.customer_email
                else Notification.Channel.SMS
            )
            transaction.on_commit(
                lambda: dispatch_notification(
                    event_type=Notification.EventType.RESCHEDULE,
                    recipient=locked_appt.customer,
                    salon=salon,
                    recipient_contact=recipient_contact,
                    channel=channel,
                    payload={
                        "appointment_id": locked_appt.id,
                        "booking_token": locked_appt.booking_token,
                        "new_start_at": locked_appt.start_at.isoformat(),
                        "new_end_at": locked_appt.end_at.isoformat(),
                    },
                )
            )
            return locked_appt
    except IntegrityError as exc:
        raise SlotUnavailableError(
            detail="Selected slot is no longer available. Please refresh slots."
        ) from exc


def _assert_transition(appointment: Appointment, target_status: str):
    allowed = VALID_TRANSITIONS.get(appointment.status, set())
    if target_status not in allowed:
        raise InvalidStateTransitionError(
            detail=f"Cannot transition appointment from '{appointment.status}' to '{target_status}'."
        )


def check_in_appointment(
    *,
    appointment: Appointment,
    actor,
    add_to_queue: bool = False,
    request=None,
) -> Appointment:
    _assert_transition(appointment, Appointment.Status.CHECKED_IN)
    now = timezone.now()

    with transaction.atomic():
        locked = Appointment.objects.select_for_update().select_related(
            "salon", "service", "staff"
        ).get(pk=appointment.id)
        _assert_transition(locked, Appointment.Status.CHECKED_IN)
        locked.status = Appointment.Status.CHECKED_IN
        locked.checked_in_at = now
        locked.save(update_fields=["status", "checked_in_at", "updated_at"])

        if add_to_queue:
            join_queue(
                salon=locked.salon,
                customer_name=locked.customer_name,
                customer_phone=locked.customer_phone,
                service=locked.service,
                assigned_staff=locked.staff,
                entry_source=QueueEntry.EntrySource.APPOINTMENT,
                appointment=locked,
            )
    return locked


def start_appointment(*, appointment: Appointment, actor, request=None) -> Appointment:
    _assert_transition(appointment, Appointment.Status.IN_PROGRESS)
    now = timezone.now()

    with transaction.atomic():
        locked = Appointment.objects.select_for_update().select_related("salon").get(
            pk=appointment.id
        )
        _assert_transition(locked, Appointment.Status.IN_PROGRESS)
        locked.status = Appointment.Status.IN_PROGRESS
        locked.actual_started_at = now
        if locked.checked_in_at is None:
            locked.checked_in_at = now
        locked.save(
            update_fields=["status", "actual_started_at", "checked_in_at", "updated_at"]
        )

        linked_queue = QueueEntry.objects.filter(appointment=locked).first()
        if linked_queue and linked_queue.status in (
            QueueEntry.Status.WAITING,
            QueueEntry.Status.CALLED,
        ):
            linked_queue.status = QueueEntry.Status.SERVING
            linked_queue.started_at = now
            linked_queue.save(update_fields=["status", "started_at"])
            salon_ref = locked.salon
            transaction.on_commit(lambda: broadcast_queue_update(salon_ref))
    return locked


def complete_appointment(*, appointment: Appointment, actor, request=None) -> Appointment:
    _assert_transition(appointment, Appointment.Status.COMPLETED)
    now = timezone.now()

    with transaction.atomic():
        locked = Appointment.objects.select_for_update().select_related("salon").get(
            pk=appointment.id
        )
        _assert_transition(locked, Appointment.Status.COMPLETED)
        locked.status = Appointment.Status.COMPLETED
        locked.actual_completed_at = now
        locked.save(update_fields=["status", "actual_completed_at", "updated_at"])

        linked_queue = QueueEntry.objects.filter(appointment=locked).first()
        if linked_queue and linked_queue.status in (
            QueueEntry.Status.WAITING,
            QueueEntry.Status.CALLED,
            QueueEntry.Status.SERVING,
        ):
            linked_queue.status = QueueEntry.Status.COMPLETED
            linked_queue.completed_at = now
            linked_queue.save(update_fields=["status", "completed_at"])
            salon_ref = locked.salon
            transaction.on_commit(lambda: broadcast_queue_update(salon_ref))
    return locked


def mark_no_show_appointment(*, appointment: Appointment, actor, request=None) -> Appointment:
    _assert_transition(appointment, Appointment.Status.NO_SHOW)
    with transaction.atomic():
        locked = Appointment.objects.select_for_update().select_related("salon").get(
            pk=appointment.id
        )
        _assert_transition(locked, Appointment.Status.NO_SHOW)
        before_status = locked.status
        locked.status = Appointment.Status.NO_SHOW
        locked.save(update_fields=["status", "updated_at"])

        linked_queue = QueueEntry.objects.filter(appointment=locked).first()
        if linked_queue and linked_queue.status in (
            QueueEntry.Status.WAITING,
            QueueEntry.Status.CALLED,
        ):
            linked_queue.status = QueueEntry.Status.CANCELLED
            linked_queue.save(update_fields=["status"])
            salon_ref = locked.salon
            transaction.on_commit(lambda: broadcast_queue_update(salon_ref))

        log_audit_event(
            actor=actor,
            salon=locked.salon,
            action="appointment.no_show",
            target_model="Appointment",
            target_id=locked.id,
            before_data={"status": before_status},
            after_data={"status": locked.status},
            request=request,
        )
    return locked


def cancel_appointment(
    *,
    appointment: Appointment,
    actor,
    reason: str = "",
    request=None,
) -> Appointment:
    _assert_transition(appointment, Appointment.Status.CANCELLED)
    now = timezone.now()
    salon = appointment.salon
    is_staff_or_owner = user_is_salon_member(actor, salon.id)

    # Enforce cancellation cutoff for customers (owners/staff may override)
    if not is_staff_or_owner:
        cutoff = timedelta(minutes=salon.cancellation_cutoff_minutes or 0)
        if appointment.start_at - now < cutoff:
            raise SalonFlowAPIException(
                detail=(
                    f"Cancellations must be made at least {salon.cancellation_cutoff_minutes} "
                    "minutes before the scheduled appointment."
                ),
                code="cancellation_cutoff_passed",
                status_code=400,
            )

    with transaction.atomic():
        locked = Appointment.objects.select_for_update().select_related("salon").get(
            pk=appointment.id
        )
        _assert_transition(locked, Appointment.Status.CANCELLED)
        before_status = locked.status
        locked.status = Appointment.Status.CANCELLED
        locked.cancelled_at = now
        locked.cancellation_reason = (reason or "").strip()
        locked.save(
            update_fields=["status", "cancelled_at", "cancellation_reason", "updated_at"]
        )

        linked_queue = QueueEntry.objects.filter(appointment=locked).first()
        if linked_queue and linked_queue.status in (
            QueueEntry.Status.WAITING,
            QueueEntry.Status.CALLED,
        ):
            linked_queue.status = QueueEntry.Status.CANCELLED
            linked_queue.save(update_fields=["status"])
            transaction.on_commit(lambda: broadcast_queue_update(salon))

        log_audit_event(
            actor=actor,
            salon=salon,
            action="appointment.cancelled",
            target_model="Appointment",
            target_id=locked.id,
            before_data={"status": before_status},
            after_data={
                "status": locked.status,
                "cancellation_reason": locked.cancellation_reason,
            },
            request=request,
        )

        recipient_contact = locked.customer_email or locked.customer_phone
        channel = (
            Notification.Channel.EMAIL
            if locked.customer_email
            else Notification.Channel.SMS
        )
        transaction.on_commit(
            lambda: dispatch_notification(
                event_type=Notification.EventType.CANCELLATION,
                recipient=locked.customer,
                salon=salon,
                recipient_contact=recipient_contact,
                channel=channel,
                payload={
                    "appointment_id": locked.id,
                    "booking_token": locked.booking_token,
                    "reason": locked.cancellation_reason,
                },
            )
        )
    return locked
