from decimal import Decimal
from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


class SalonExpense(models.Model):
    class Category(models.TextChoices):
        RENT = "rent", "Rent"
        UTILITIES = "utilities", "Utilities"
        SUPPLIES = "supplies", "Supplies"
        SALARIES = "salaries", "Salaries"
        MARKETING = "marketing", "Marketing"
        MAINTENANCE = "maintenance", "Maintenance"
        OTHER = "other", "Other"

    salon = models.ForeignKey(
        "salons.Salon",
        on_delete=models.CASCADE,
        related_name="expenses",
    )
    category = models.CharField(
        max_length=24,
        choices=Category.choices,
        default=Category.OTHER,
    )
    title = models.CharField(max_length=180)
    amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    expense_date = models.DateField()
    notes = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_expenses",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-expense_date", "-created_at"]
        indexes = [
            models.Index(fields=["salon", "expense_date"], name="idx_expense_salon_date"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount__gte=0),
                name="chk_expense_amount_non_negative",
            ),
        ]

    def __str__(self):
        return f"{self.title} ({self.amount} on {self.expense_date})"
