from decimal import Decimal
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models


class Service(models.Model):
    salon = models.ForeignKey(
        "salons.Salon",
        on_delete=models.CASCADE,
        related_name="services",
    )
    name = models.CharField(max_length=160)
    category = models.CharField(max_length=60, blank=True, default="cuts")
    description = models.TextField(blank=True, default="")
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    duration_minutes = models.PositiveIntegerField(
        validators=[MinValueValidator(5)],
    )
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "id"]
        indexes = [
            models.Index(fields=["salon", "is_active"], name="idx_service_salon_active"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(price__gte=0),
                name="chk_service_price_non_negative",
            ),
            models.CheckConstraint(
                condition=models.Q(duration_minutes__gte=5),
                name="chk_service_duration_min_5",
            ),
        ]

    def __str__(self):
        return f"{self.name} ({self.duration_minutes}m, {self.salon.slug})"


class StaffService(models.Model):
    staff = models.ForeignKey(
        "accounts.StaffProfile",
        on_delete=models.CASCADE,
        related_name="staff_services",
    )
    service = models.ForeignKey(
        Service,
        on_delete=models.CASCADE,
        related_name="staff_services",
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["staff", "service"],
                name="uniq_staff_service_mapping",
            )
        ]

    def clean(self):
        if self.staff_id and self.service_id and self.staff.salon_id != self.service.salon_id:
            raise ValidationError("Staff member and service must belong to the same salon.")

    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.staff.display_name} -> {self.service.name}"
