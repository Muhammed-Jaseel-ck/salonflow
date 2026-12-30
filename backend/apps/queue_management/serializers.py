from rest_framework import serializers
from apps.queue_management.models import QueueEntry


class JoinQueueSerializer(serializers.Serializer):
    customer_name = serializers.CharField(max_length=150)
    customer_phone = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    service_id = serializers.IntegerField(required=False, allow_null=True)
    assigned_staff_id = serializers.IntegerField(required=False, allow_null=True)
    entry_source = serializers.ChoiceField(
        choices=QueueEntry.EntrySource.choices,
        default=QueueEntry.EntrySource.WALK_IN,
        required=False,
    )


class QueueActionSerializer(serializers.Serializer):
    assigned_staff_id = serializers.IntegerField(required=False, allow_null=True)
