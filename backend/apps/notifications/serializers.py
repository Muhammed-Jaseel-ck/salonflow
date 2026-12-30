from rest_framework import serializers
from apps.notifications.models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    salon_name = serializers.CharField(source="salon.name", read_only=True, default=None)

    class Meta:
        model = Notification
        fields = [
            "id",
            "recipient_id",
            "salon_id",
            "salon_name",
            "recipient_contact",
            "event_type",
            "payload",
            "channel",
            "delivery_status",
            "retry_count",
            "error_message",
            "created_at",
            "sent_at",
        ]
