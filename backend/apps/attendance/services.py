"""
Authenticated Staff Attendance & Leave Management Engine.

All check-in and check-out timestamps are strictly server-generated in UTC.
"""

from datetime import timedelta
import hmac

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.accounts.models import StaffProfile
from apps.attendance.models import Attendance, LeaveRequest
from apps.common.audit import log_audit_event
from apps.common.exceptions import ConflictError, SalonFlowAPIException
from apps.notifications.models import Notification
from apps.notifications.services import dispatch_notification
from apps.salons.models import Salon
from apps.scheduling.services import get_salon_local_date, get_staff_working_window_utc

LATE_GRACE_MINUTES = 15


def _get_active_staff_profile(user, salon: Salon) -> StaffProfile:
    staff = StaffProfile.objects.filter(
        user=user, salon=salon, is_active=True
    ).first()
    if staff is None:
        raise SalonFlowAPIException(
            detail="You do not have an active staff profile at this salon.",
            code="staff_profile_required",
            status_code=403,
        )
    return staff


def check_in_staff(
    *,
    user,
    salon: Salon,
    source: str = Attendance.Source.MANUAL,
    qr_token: str = "",
    notes: str = "",
    request=None,
) -> Attendance:
    staff = _get_active_staff_profile(user, salon)

    if source == Attendance.Source.QR:
        if not qr_token or not hmac.compare_digest(
            str(qr_token).strip(), str(salon.attendance_qr_secret)
        ):
            raise SalonFlowAPIException(
                detail="Invalid or expired salon attendance QR token.",
                code="invalid_qr_token",
                status_code=400,
            )

    now_utc = timezone.now()
    work_date = get_salon_local_date(salon, now_utc)

    # Determine late classification using staff/salon effective working hours + 15m grace
    attendance_status = Attendance.Status.PRESENT
    window = get_staff_working_window_utc(salon, work_date, staff=staff)
    if window is not None:
        open_utc, _ = window
        if now_utc > open_utc + timedelta(minutes=LATE_GRACE_MINUTES):
            attendance_status = Attendance.Status.LATE

    try:
        with transaction.atomic():
            if Attendance.objects.filter(
                staff=staff, work_date=work_date, check_out_at__isnull=True
            ).exists():
                raise ConflictError(
                    detail="You already have an open check-in session for today.",
                    code="duplicate_open_attendance",
                )

            record = Attendance.objects.create(
                salon=salon,
                staff=staff,
                work_date=work_date,
                check_in_at=now_utc,
                status=attendance_status,
                source=source,
                notes=(notes or "").strip(),
            )
            if attendance_status == Attendance.Status.LATE and salon.contact_email:
                transaction.on_commit(
                    lambda: dispatch_notification(
                        event_type=Notification.EventType.ATTENDANCE_ALERT,
                        recipient=salon.owner,
                        salon=salon,
                        recipient_contact=salon.contact_email,
                        channel=Notification.Channel.EMAIL,
                        payload={
                            "staff_name": staff.display_name,
                            "work_date": work_date.isoformat(),
                            "status": attendance_status,
                        },
                    )
                )
            return record
    except IntegrityError as exc:
        raise ConflictError(
            detail="You already have an open check-in session for today.",
            code="duplicate_open_attendance",
        ) from exc


def check_out_staff(
    *,
    user,
    salon: Salon,
    notes: str = "",
    request=None,
) -> Attendance:
    staff = _get_active_staff_profile(user, salon)
    now_utc = timezone.now()

    with transaction.atomic():
        open_record = (
            Attendance.objects.select_for_update()
            .filter(salon=salon, staff=staff, check_out_at__isnull=True)
            .order_by("-check_in_at")
            .first()
        )
        if open_record is None:
            raise SalonFlowAPIException(
                detail="No open check-in session found to check out.",
                code="no_open_attendance",
                status_code=400,
            )

        open_record.check_out_at = now_utc
        if notes:
            open_record.notes = (
                f"{open_record.notes}\n{notes.strip()}".strip()
                if open_record.notes
                else notes.strip()
            )
        open_record.save(update_fields=["check_out_at", "notes", "updated_at"])
        return open_record


def correct_attendance(
    *,
    attendance: Attendance,
    owner_user,
    correction_reason: str,
    check_in_at=None,
    check_out_at=None,
    status_value: str | None = None,
    notes: str | None = None,
    request=None,
) -> Attendance:
    reason_clean = (correction_reason or "").strip()
    if not reason_clean:
        raise SalonFlowAPIException(
            detail="A non-empty correction_reason is required for attendance edits.",
            code="correction_reason_required",
            status_code=400,
        )

    before_data = {
        "check_in_at": attendance.check_in_at,
        "check_out_at": attendance.check_out_at,
        "status": attendance.status,
        "notes": attendance.notes,
    }

    with transaction.atomic():
        locked = Attendance.objects.select_for_update().select_related("salon").get(
            pk=attendance.id
        )
        if check_in_at is not None:
            locked.check_in_at = check_in_at
        if check_out_at is not None:
            locked.check_out_at = check_out_at
        if locked.check_out_at is not None and locked.check_out_at < locked.check_in_at:
            raise SalonFlowAPIException(
                detail="check_out_at cannot be earlier than check_in_at.",
                code="invalid_attendance_times",
                status_code=400,
            )
        if status_value is not None:
            locked.status = status_value
        if notes is not None:
            locked.notes = notes
        locked.corrected_by = owner_user
        locked.correction_reason = reason_clean
        locked.save()

        log_audit_event(
            actor=owner_user,
            salon=locked.salon,
            action="attendance.corrected",
            target_model="Attendance",
            target_id=locked.id,
            before_data=before_data,
            after_data={
                "check_in_at": locked.check_in_at,
                "check_out_at": locked.check_out_at,
                "status": locked.status,
                "notes": locked.notes,
                "correction_reason": reason_clean,
            },
            request=request,
        )
    return locked


def review_leave_request(
    *,
    leave_request: LeaveRequest,
    owner_user,
    decision: str,
    request=None,
) -> LeaveRequest:
    if decision not in (LeaveRequest.Status.APPROVED, LeaveRequest.Status.REJECTED):
        raise SalonFlowAPIException(
            detail="Decision must be 'approved' or 'rejected'.",
            code="invalid_leave_decision",
            status_code=400,
        )

    before_status = leave_request.status
    with transaction.atomic():
        locked = LeaveRequest.objects.select_for_update().select_related("salon").get(
            pk=leave_request.id
        )
        locked.status = decision
        locked.reviewed_by = owner_user
        locked.reviewed_at = timezone.now()
        locked.save(update_fields=["status", "reviewed_by", "reviewed_at"])

        log_audit_event(
            actor=owner_user,
            salon=locked.salon,
            action=f"leave.{decision}",
            target_model="LeaveRequest",
            target_id=locked.id,
            before_data={"status": before_status},
            after_data={
                "status": locked.status,
                "start_date": locked.start_date,
                "end_date": locked.end_date,
            },
            request=request,
        )
    return locked
