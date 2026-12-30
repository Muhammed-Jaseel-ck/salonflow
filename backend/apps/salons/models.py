import secrets
from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.common.validators import validate_iana_timezone


def generate_attendance_qr_secret() -> str:
    return secrets.token_urlsafe(32)


class Salon(models.Model):
    class ApprovalStatus(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="owned_salons",
    )
    name = models.CharField(max_length=180)
    slug = models.SlugField(max_length=120, unique=True, db_index=True)
    tagline = models.CharField(max_length=240, blank=True, default="")
    description = models.TextField(blank=True, default="")
    address = models.CharField(max_length=300, blank=True, default="")
    city = models.CharField(max_length=120, blank=True, default="")
    timezone = models.CharField(
        max_length=64,
        default="Asia/Kolkata",
        validators=[validate_iana_timezone],
    )
    contact_phone = models.CharField(max_length=40, blank=True, default="")
    contact_email = models.EmailField(blank=True, default="")
    approval_status = models.CharField(
        max_length=16,
        choices=ApprovalStatus.choices,
        default=ApprovalStatus.PENDING,
        db_index=True,
    )
    is_active = models.BooleanField(default=True)
    slot_increment_minutes = models.PositiveSmallIntegerField(
        default=15,
        validators=[MinValueValidator(5), MaxValueValidator(60)],
    )
    buffer_minutes = models.PositiveSmallIntegerField(
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(60)],
    )
    cancellation_cutoff_minutes = models.PositiveIntegerField(default=60)
    attendance_qr_secret = models.CharField(
        max_length=128,
        default=generate_attendance_qr_secret,
    )
    branding = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(slot_increment_minutes__gte=5, slot_increment_minutes__lte=60),
                name="chk_salon_slot_increment_range",
            ),
        ]

    def rotate_qr_secret(self) -> str:
        self.attendance_qr_secret = generate_attendance_qr_secret()
        self.save(update_fields=["attendance_qr_secret", "updated_at"])
        return self.attendance_qr_secret

    def __str__(self):
        return f"{self.name} ({self.slug})"
