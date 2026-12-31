from rest_framework import serializers
from apps.appointments.models import Appointment
from apps.scheduling.services import get_salon_tz


class AppointmentSerializer(serializers.ModelSerializer):
    salon_name = serializers.CharField(source="salon.name", read_only=True)
    salon_slug = serializers.CharField(source="salon.slug", read_only=True)
    salon_timezone = serializers.CharField(source="salon.timezone", read_only=True)
    service_name = serializers.CharField(source="service.name", read_only=True)
    staff_name = serializers.CharField(source="staff.display_name", read_only=True)
    local_date = serializers.SerializerMethodField()
    local_start_time = serializers.SerializerMethodField()
    local_end_time = serializers.SerializerMethodField()
    queue_entry_id = serializers.SerializerMethodField()
    queue_number = serializers.SerializerMethodField()

    class Meta:
        model = Appointment
        fields = [
            "id",
            "salon_id",
            "salon_name",
            "salon_slug",
            "salon_timezone",
            "customer_id",
            "customer_name",
            "customer_phone",
            "customer_email",
            "staff_id",
            "staff_name",
            "service_id",
            "service_name",
            "start_at",
            "end_at",
            "local_date",
            "local_start_time",
            "local_end_time",
            "duration_snapshot",
            "price_snapshot",
            "booking_token",
            "status",
            "checked_in_at",
            "actual_started_at",
            "actual_completed_at",
            "cancelled_at",
            "cancellation_reason",
            "notes",
            "queue_entry_id",
            "queue_number",
            "created_at",
            "updated_at",
        ]

    def get_local_date(self, obj):
        return obj.start_at.astimezone(get_salon_tz(obj.salon)).date().isoformat()

    def get_local_start_time(self, obj):
        return obj.start_at.astimezone(get_salon_tz(obj.salon)).strftime("%H:%M")

    def get_local_end_time(self, obj):
        return obj.end_at.astimezone(get_salon_tz(obj.salon)).strftime("%H:%M")

    def get_queue_entry_id(self, obj):
        qe = getattr(obj, "queue_entry", None)
        return qe.id if qe else None

    def get_queue_number(self, obj):
        qe = getattr(obj, "queue_entry", None)
        return qe.queue_number if qe else None


class AppointmentCreateSerializer(serializers.Serializer):
    salon_id = serializers.IntegerField(required=False)
    salon_slug = serializers.SlugField(required=False)
    service_id = serializers.IntegerField()
    staff_id = serializers.IntegerField(required=False, allow_null=True)
    start_at = serializers.DateTimeField()
    customer_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    customer_phone = serializers.CharField(max_length=40, required=False, allow_blank=True)
    customer_email = serializers.EmailField(required=False, allow_blank=True, default="")
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if not attrs.get("salon_id") and not attrs.get("salon_slug"):
            raise serializers.ValidationError("Either salon_id or salon_slug is required.")
        return attrs


class AppointmentCancelSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class AppointmentRescheduleSerializer(serializers.Serializer):
    start_at = serializers.DateTimeField()
    staff_id = serializers.IntegerField(required=False, allow_null=True)


class AppointmentCheckInSerializer(serializers.Serializer):
    add_to_queue = serializers.BooleanField(required=False, default=False)


class GuestLookupSerializer(serializers.Serializer):
    booking_token = serializers.CharField(max_length=32)
    customer_phone = serializers.CharField(max_length=40)


class GuestCancelSerializer(serializers.Serializer):
    booking_token = serializers.CharField(max_length=32)
    customer_phone = serializers.CharField(max_length=40)
    reason = serializers.CharField(required=False, allow_blank=True, default="")
