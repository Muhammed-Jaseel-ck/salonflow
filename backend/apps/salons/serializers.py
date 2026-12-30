from datetime import time
from django.db import transaction
from django.utils.text import slugify
from rest_framework import serializers

from apps.accounts.models import SalonMembership, StaffProfile, User
from apps.common.validators import validate_iana_timezone
from apps.salons.models import Salon
from apps.scheduling.models import WorkingHours
from apps.subscriptions.models import Subscription


class SalonPublicSerializer(serializers.ModelSerializer):
    owner_name = serializers.CharField(source="owner.name", read_only=True)

    class Meta:
        model = Salon
        fields = [
            "id",
            "name",
            "slug",
            "tagline",
            "description",
            "address",
            "city",
            "timezone",
            "contact_phone",
            "contact_email",
            "approval_status",
            "is_active",
            "slot_increment_minutes",
            "buffer_minutes",
            "cancellation_cutoff_minutes",
            "branding",
            "owner_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "approval_status", "owner_name", "created_at", "updated_at"]


class SalonCreateSerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True)
    timezone = serializers.CharField(
        default="Asia/Kolkata", validators=[validate_iana_timezone]
    )

    class Meta:
        model = Salon
        fields = [
            "id",
            "name",
            "slug",
            "tagline",
            "description",
            "address",
            "city",
            "timezone",
            "contact_phone",
            "contact_email",
            "slot_increment_minutes",
            "buffer_minutes",
            "cancellation_cutoff_minutes",
            "branding",
        ]
        read_only_fields = ["id"]

    def validate_slug(self, value):
        cleaned = slugify(value or "")
        if cleaned and Salon.objects.filter(slug=cleaned).exists():
            raise serializers.ValidationError("A salon with this slug already exists.")
        return cleaned

    def create(self, validated_data):
        user = self.context["request"].user
        raw_slug = validated_data.get("slug") or slugify(validated_data["name"])
        base_slug = raw_slug or "salon"
        candidate = base_slug
        counter = 2
        while Salon.objects.filter(slug=candidate).exists():
            candidate = f"{base_slug}-{counter}"
            counter += 1
        validated_data["slug"] = candidate

        with transaction.atomic():
            salon = Salon.objects.create(
                owner=user,
                approval_status=Salon.ApprovalStatus.PENDING,
                **validated_data,
            )
            if user.role == User.Role.CUSTOMER:
                user.role = User.Role.SALON_OWNER
                user.save(update_fields=["role", "updated_at"])

            SalonMembership.objects.update_or_create(
                user=user,
                salon=salon,
                defaults={"role": SalonMembership.Role.OWNER, "is_active": True},
            )
            StaffProfile.objects.get_or_create(
                user=user,
                salon=salon,
                defaults={
                    "display_name": user.name,
                    "job_title": "Founder & Master Stylist",
                    "booking_eligible": True,
                },
            )
            Subscription.objects.get_or_create(
                salon=salon,
                defaults={
                    "plan": Subscription.Plan.STARTER,
                    "status": Subscription.Status.TRIAL,
                },
            )
            # Seed sensible default Mon-Sun hours so owners have an immediate working baseline
            for wd in range(7):
                WorkingHours.objects.get_or_create(
                    salon=salon,
                    staff=None,
                    weekday=wd,
                    defaults={
                        "open_time": time(9, 0),
                        "close_time": time(20, 0),
                        "is_closed": False,
                    },
                )
        return salon


class SalonUpdateSerializer(serializers.ModelSerializer):
    timezone = serializers.CharField(required=False, validators=[validate_iana_timezone])

    class Meta:
        model = Salon
        fields = [
            "name",
            "tagline",
            "description",
            "address",
            "city",
            "timezone",
            "contact_phone",
            "contact_email",
            "is_active",
            "slot_increment_minutes",
            "buffer_minutes",
            "cancellation_cutoff_minutes",
            "branding",
        ]
