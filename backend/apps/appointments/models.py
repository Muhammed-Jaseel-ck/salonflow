import secrets
import string

from django.conf import settings
from django.contrib.postgres.fields import RangeOperators
from django.db import models
from django.db.models import F, Func, Q, Value

from apps.common.db import PostgresOnlyExclusionConstraint


def generate_booking_token() -> str:
    alphabet = string.ascii_uppercase + string.digits
    code = "".join(secrets.choice(alphabet) for _ in range(8))
    return f"SF-{code}"


class Appointment(models.Model):
    class Status(models.TextChoices):
        CONFIRMED = "confirmed", "Confirmed"
        CHECKED_IN = "checked_in", "Checked In"
        IN_PROGRESS = "in_progress", "In Progress"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"
        REJECTED = "rejected", "Rejected"
        NO_SHOW = "no_show", "No Show"

    BLOCKING_STATUSES = [
        Status.CONFIRMED,
        Status.CHECKED_IN,
        Status.IN_PROGRESS,
    ]
    TERMINAL_STATUSES = [
        Status.COMPLETED,
        Status.CANCELLED,
        Status.REJECTED,
        Status.NO_SHOW,
    ]

    salon = models.ForeignKey(
        "salons.Salon",
        on_delete=models.CASCADE,
        related_name="appointments",
    )
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="appointments",
    )
    customer_name = models.CharField(max_length=150)
    customer_phone = models.CharField(max_length=40)
    customer_email = models.EmailField(blank=True, default="")
    staff = models.ForeignKey(
        "accounts.StaffProfile",
        on_delete=models.PROTECT,
        related_name="appointments",
    )
    service = models.ForeignKey(
        "services.Service",
        on_delete=models.PROTECT,
        related_name="appointments",
    )
    start_at = models.DateTimeField()
    end_at = models.DateTimeField()
    duration_snapshot = models.PositiveIntegerField()
    price_snapshot = models.DecimalField(max_digits=10, decimal_places=2)
    booking_token = models.CharField(
        max_length=32,
        unique=True,
        db_index=True,
        default=generate_booking_token,
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.CONFIRMED,
    )
    checked_in_at = models.DateTimeField(null=True, blank=True)
    actual_started_at = models.DateTimeField(null=True, blank=True)
    actual_completed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancellation_reason = models.TextField(blank=True, default="")
    notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-start_at"]
        indexes = [
            models.Index(fields=["salon", "start_at"], name="idx_appt_salon_start"),
            models.Index(fields=["staff", "start_at"], name="idx_appt_staff_start"),
            models.Index(fields=["salon", "status"], name="idx_appt_salon_status"),
            models.Index(fields=["customer", "start_at"], name="idx_appt_customer_start"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(end_at__gt=F("start_at")),
                name="chk_appointment_end_after_start",
            ),
            PostgresOnlyExclusionConstraint(
                name="excl_appointment_no_staff_overlap",
                expressions=[
                    (F("staff"), RangeOperators.EQUAL),
                    (
                        Func(F("start_at"), F("end_at"), Value("[)"), function="tstzrange"),
                        RangeOperators.OVERLAPS,
                    ),
                ],
                condition=Q(status__in=["confirmed", "checked_in", "in_progress"]),
            ),
        ]

    def __str__(self):
        return f"{self.booking_token} ({self.salon.slug} / {self.staff.display_name})"
