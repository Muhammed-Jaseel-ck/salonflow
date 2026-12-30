from django.db import models


class QueueEntry(models.Model):
    class EntrySource(models.TextChoices):
        APPOINTMENT = "appointment", "Appointment"
        WALK_IN = "walk_in", "Walk-in"

    class Status(models.TextChoices):
        WAITING = "waiting", "Waiting"
        CALLED = "called", "Called"
        SERVING = "serving", "Serving"
        COMPLETED = "completed", "Completed"
        SKIPPED = "skipped", "Skipped"
        CANCELLED = "cancelled", "Cancelled"

    salon = models.ForeignKey(
        "salons.Salon",
        on_delete=models.CASCADE,
        related_name="queue_entries",
    )
    entry_source = models.CharField(
        max_length=16,
        choices=EntrySource.choices,
        default=EntrySource.WALK_IN,
    )
    appointment = models.OneToOneField(
        "appointments.Appointment",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="queue_entry",
    )
    customer_name = models.CharField(max_length=150)
    customer_phone = models.CharField(max_length=40, blank=True, default="")
    service = models.ForeignKey(
        "services.Service",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="queue_entries",
    )
    assigned_staff = models.ForeignKey(
        "accounts.StaffProfile",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="queue_entries",
    )
    queue_date = models.DateField()
    queue_number = models.PositiveIntegerField()
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.WAITING,
    )
    joined_at = models.DateTimeField(auto_now_add=True)
    called_at = models.DateTimeField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["queue_date", "queue_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["salon", "queue_date", "queue_number"],
                name="uniq_queue_salon_date_number",
            )
        ]
        indexes = [
            models.Index(
                fields=["salon", "queue_date", "status"],
                name="idx_queue_salon_date_status",
            ),
        ]

    def __str__(self):
        return f"Q#{self.queue_number} ({self.salon.slug} {self.queue_date} {self.status})"
