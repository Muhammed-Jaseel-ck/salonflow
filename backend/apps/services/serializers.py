from rest_framework import serializers
from apps.services.models import Service


class ServiceSerializer(serializers.ModelSerializer):
    staff_ids = serializers.SerializerMethodField()

    class Meta:
        model = Service
        fields = [
            "id",
            "salon_id",
            "name",
            "category",
            "description",
            "price",
            "duration_minutes",
            "is_active",
            "sort_order",
            "staff_ids",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "salon_id", "staff_ids", "created_at", "updated_at"]

    def get_staff_ids(self, obj):
        return list(obj.staff_services.values_list("staff_id", flat=True))


class ServiceCreateSerializer(serializers.ModelSerializer):
    salon_id = serializers.IntegerField(write_only=True)
    staff_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False, default=list, write_only=True
    )

    class Meta:
        model = Service
        fields = [
            "id",
            "salon_id",
            "name",
            "category",
            "description",
            "price",
            "duration_minutes",
            "is_active",
            "sort_order",
            "staff_ids",
        ]
        read_only_fields = ["id"]


class ServiceStaffMappingSerializer(serializers.Serializer):
    staff_id = serializers.IntegerField()
