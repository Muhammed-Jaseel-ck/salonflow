from rest_framework import serializers
from apps.subscriptions.models import Subscription


class SubscriptionSerializer(serializers.ModelSerializer):
    salon_name = serializers.CharField(source="salon.name", read_only=True)
    salon_slug = serializers.CharField(source="salon.slug", read_only=True)

    class Meta:
        model = Subscription
        fields = [
            "id",
            "salon_id",
            "salon_name",
            "salon_slug",
            "plan",
            "status",
            "start_date",
            "end_date",
            "billing_reference",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "salon_id", "salon_name", "salon_slug", "created_at", "updated_at"]
