from rest_framework import serializers
from apps.attendance.models import Attendance, LeaveRequest


class AttendanceSerializer(serializers.ModelSerializer):
    staff_name = serializers.CharField(source="staff.display_name", read_only=True)
    salon_name = serializers.CharField(source="salon.name", read_only=True)
    corrected_by_name = serializers.CharField(
        source="corrected_by.name", read_only=True, default=None
    )

    class Meta:
        model = Attendance
        fields = [
            "id",
            "salon_id",
            "salon_name",
            "staff_id",
            "staff_name",
            "work_date",
            "check_in_at",
            "check_out_at",
            "status",
            "source",
            "notes",
            "corrected_by_id",
            "corrected_by_name",
            "correction_reason",
            "created_at",
            "updated_at",
        ]


class AttendanceCheckInSerializer(serializers.Serializer):
    salon_id = serializers.IntegerField(required=False)
    salon_slug = serializers.SlugField(required=False)
    source = serializers.ChoiceField(
        choices=Attendance.Source.choices,
        default=Attendance.Source.MANUAL,
        required=False,
    )
    qr_token = serializers.CharField(required=False, allow_blank=True, default="")
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if not attrs.get("salon_id") and not attrs.get("salon_slug"):
            raise serializers.ValidationError("Either salon_id or salon_slug is required.")
        return attrs


class AttendanceCheckOutSerializer(serializers.Serializer):
    salon_id = serializers.IntegerField(required=False)
    salon_slug = serializers.SlugField(required=False)
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if not attrs.get("salon_id") and not attrs.get("salon_slug"):
            raise serializers.ValidationError("Either salon_id or salon_slug is required.")
        return attrs


class AttendanceCorrectionSerializer(serializers.Serializer):
    check_in_at = serializers.DateTimeField(required=False)
    check_out_at = serializers.DateTimeField(required=False, allow_null=True)
    status = serializers.ChoiceField(choices=Attendance.Status.choices, required=False)
    notes = serializers.CharField(required=False, allow_blank=True)
    correction_reason = serializers.CharField(min_length=3)


class LeaveRequestSerializer(serializers.ModelSerializer):
    staff_name = serializers.CharField(source="staff.display_name", read_only=True)
    salon_name = serializers.CharField(source="salon.name", read_only=True)
    reviewed_by_name = serializers.CharField(
        source="reviewed_by.name", read_only=True, default=None
    )

    class Meta:
        model = LeaveRequest
        fields = [
            "id",
            "salon_id",
            "salon_name",
            "staff_id",
            "staff_name",
            "start_date",
            "end_date",
            "reason",
            "status",
            "reviewed_by_id",
            "reviewed_by_name",
            "reviewed_at",
            "created_at",
        ]


class LeaveRequestCreateSerializer(serializers.Serializer):
    salon_id = serializers.IntegerField(required=False)
    salon_slug = serializers.SlugField(required=False)
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    reason = serializers.CharField(min_length=3)

    def validate(self, attrs):
        if not attrs.get("salon_id") and not attrs.get("salon_slug"):
            raise serializers.ValidationError("Either salon_id or salon_slug is required.")
        if attrs["end_date"] < attrs["start_date"]:
            raise serializers.ValidationError("end_date must be on or after start_date.")
        return attrs


class LeaveReviewSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(
        choices=[
            (LeaveRequest.Status.APPROVED, "Approved"),
            (LeaveRequest.Status.REJECTED, "Rejected"),
        ]
    )
