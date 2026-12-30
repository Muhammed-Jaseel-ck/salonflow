from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import F, Q


class WorkingHours(models.Model):
    WEEKDAY_CHOICES = [
        (0, "Monday"),
        (1, "Tuesday"),
        (2, "Wednesday"),
        (3, "Thursday"),
        (4, "Friday"),
        (5, "Saturday"),
        (6, "Sunday"),
    ]

    salon = models.ForeignKey(
        "salons.Salon",
        on_delete=models.CASCADE,
        related_name="working_hours",
    )
    staff = models.ForeignKey(
        "accounts.StaffProfile",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="working_hours",
    )
    weekday = models.PositiveSmallIntegerField(
        choices=WEEKDAY_CHOICES,
        validators=[MinValueValidator(0), MaxValueValidator(6)],
    )
    open_time = models.TimeField(null=True, blank=True)
    close_time = models.TimeField(null=True, blank=True)
    is_closed = models.BooleanField(default=False)

    class Meta:
        ordering = ["weekday"]
        constraints = [
            models.UniqueConstraint(
                fields=["salon", "weekday"],
                condition=Q(staff__isnull=True),
                name="uniq_working_hours_salon_default_weekday",
            ),
            models.UniqueConstraint(
                fields=["salon", "staff", "weekday"],
                condition=Q(staff__isnull=False),
                name="uniq_working_hours_staff_weekday",
            ),
            models.CheckConstraint(
                condition=Q(is_closed=True)
                | (
                    Q(open_time__isnull=False)
                    & Q(close_time__isnull=False)
                    & Q(open_time__lt=F("close_time"))
                ),
                name="chk_working_hours_open_lt_close",
            ),
        ]

    def clean(self):
        if self.staff_id and self.staff.salon_id != self.salon_id:
            raise ValidationError("Staff member must belong to the same salon.")
        if not self.is_closed:
            if self.open_time is None or self.close_time is None:
                raise ValidationError("open_time and close_time are required when is_closed is False.")
            if self.open_time >= self.close_time:
                raise ValidationError("open_time must be strictly earlier than close_time.")

    def __str__(self):
        target = self.staff.display_name if self.staff_id else "Salon Default"
        return f"{self.salon.slug} [{target}] day={self.weekday}"


class ScheduleBreak(models.Model):
    salon = models.ForeignKey(
        "salons.Salon",
        on_delete=models.CASCADE,
        related_name="schedule_breaks",
    )
    staff = models.ForeignKey(
        "accounts.StaffProfile",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="schedule_breaks",
    )
    start_at = models.DateTimeField()
    end_at = models.DateTimeField()
    reason = models.CharField(max_length=200, blank=True, default="")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["start_at"]
        indexes = [
            models.Index(
                fields=["salon", "staff", "start_at"],
                name="idx_break_salon_staff_start",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(end_at__gt=F("start_at")),
                name="chk_schedule_break_end_gt_start",
            ),
        ]

    def clean(self):
        if self.staff_id and self.staff.salon_id != self.salon_id:
            raise ValidationError("Staff member must belong to the same salon.")
        if self.start_at and self.end_at and self.end_at <= self.start_at:
            raise ValidationError("end_at must be strictly after start_at.")

    def __str__(self):
        return f"Break({self.salon.slug}, {self.start_at} - {self.end_at})"
