from rest_framework import serializers
from apps.analytics.models import SalonExpense
from apps.common.models import AuditLog


class SalonExpenseSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(
        source="created_by.name", read_only=True, default=None
    )

    class Meta:
        model = SalonExpense
        fields = [
            "id",
            "salon_id",
            "category",
            "title",
            "amount",
            "expense_date",
            "notes",
            "created_by_id",
            "created_by_name",
            "created_at",
        ]
        read_only_fields = ["id", "salon_id", "created_by_id", "created_by_name", "created_at"]


class AuditLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.name", read_only=True, default=None)
    actor_email = serializers.EmailField(source="actor.email", read_only=True, default=None)

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "actor_id",
            "actor_name",
            "actor_email",
            "salon_id",
            "action",
            "target_model",
            "target_id",
            "before_data",
            "after_data",
            "ip_address",
            "created_at",
        ]
