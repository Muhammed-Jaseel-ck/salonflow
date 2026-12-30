from rest_framework import serializers
from apps.scheduling.models import ScheduleBreak, WorkingHours


class WorkingHoursSerializer(serializers.ModelSerializer):
    salon_id = serializers.IntegerField(required=False)
    staff_id = serializers.IntegerField(required=False, allow_null=True)
    weekday_label = serializers.CharField(source="get_weekday_display", read_only=True)
    staff_name = serializers.CharField(
        source="staff.display_name", read_only=True, default=None
    )

    class Meta:
        model = WorkingHours
        fields = [
            "id",
            "salon_id",
            "staff_id",
            "staff_name",
            "weekday",
            "weekday_label",
            "open_time",
            "close_time",
            "is_closed",
        ]
        read_only_fields = ["id", "weekday_label", "staff_name"]

    def validate(self, attrs):
        is_closed = attrs.get("is_closed", False)
        open_time = attrs.get("open_time")
        close_time = attrs.get("close_time")
        if not is_closed:
            if open_time is None or close_time is None:
                raise serializers.ValidationError(
                    "open_time and close_time are required when is_closed is False."
                )
            if open_time >= close_time:
                raise serializers.ValidationError("open_time must be earlier than close_time.")
        return attrs


class ScheduleBreakSerializer(serializers.ModelSerializer):
    salon_id = serializers.IntegerField(required=False)
    staff_id = serializers.IntegerField(required=False, allow_null=True)
    staff_name = serializers.CharField(
        source="staff.display_name", read_only=True, default=None
    )

    class Meta:
        model = ScheduleBreak
        fields = [
            "id",
            "salon_id",
            "staff_id",
            "staff_name",
            "start_at",
            "end_at",
            "reason",
            "is_active",
        ]
        read_only_fields = ["id", "staff_name"]

    def validate(self, attrs):
        start_at = attrs.get("start_at")
        end_at = attrs.get("end_at")
        if start_at and end_at and end_at <= start_at:
            raise serializers.ValidationError("end_at must be strictly after start_at.")
        return attrs
