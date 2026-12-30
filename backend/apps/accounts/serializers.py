from decimal import Decimal
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from rest_framework import serializers
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import SalonMembership, StaffProfile, User
from apps.services.models import Service, StaffService


class SalonMembershipBriefSerializer(serializers.ModelSerializer):
    salon_name = serializers.CharField(source="salon.name", read_only=True)
    salon_slug = serializers.CharField(source="salon.slug", read_only=True)
    salon_approval_status = serializers.CharField(
        source="salon.approval_status", read_only=True
    )

    class Meta:
        model = SalonMembership
        fields = [
            "id",
            "salon_id",
            "salon_name",
            "salon_slug",
            "salon_approval_status",
            "role",
            "is_active",
        ]


class StaffProfileBriefSerializer(serializers.ModelSerializer):
    salon_name = serializers.CharField(source="salon.name", read_only=True)
    salon_slug = serializers.CharField(source="salon.slug", read_only=True)

    class Meta:
        model = StaffProfile
        fields = [
            "id",
            "salon_id",
            "salon_name",
            "salon_slug",
            "display_name",
            "job_title",
            "is_active",
            "booking_eligible",
        ]


class UserProfileSerializer(serializers.ModelSerializer):
    memberships = serializers.SerializerMethodField()
    staff_profiles = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "name",
            "email",
            "phone",
            "role",
            "is_active",
            "created_at",
            "memberships",
            "staff_profiles",
        ]
        read_only_fields = ["id", "email", "role", "is_active", "created_at"]

    def get_memberships(self, obj):
        qs = obj.salon_memberships.filter(is_active=True).select_related("salon")
        return SalonMembershipBriefSerializer(qs, many=True).data

    def get_staff_profiles(self, obj):
        qs = obj.staff_profiles.filter(is_active=True).select_related("salon")
        return StaffProfileBriefSerializer(qs, many=True).data


class RegisterSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    password = serializers.CharField(write_only=True, min_length=8)
    role = serializers.ChoiceField(
        choices=[
            (User.Role.CUSTOMER, "Customer"),
            (User.Role.SALON_OWNER, "Salon Owner"),
        ],
        default=User.Role.CUSTOMER,
        required=False,
    )

    def validate_email(self, value):
        normalized = value.strip().lower()
        if User.objects.filter(email=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate_password(self, value):
        validate_password(value)
        return value

    def create(self, validated_data):
        return User.objects.create_user(
            email=validated_data["email"],
            password=validated_data["password"],
            name=validated_data["name"].strip(),
            phone=validated_data.get("phone", "").strip(),
            role=validated_data.get("role", User.Role.CUSTOMER),
        )


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        email = attrs["email"].strip().lower()
        password = attrs["password"]
        user = authenticate(email=email, password=password)
        if not user:
            raise serializers.ValidationError("Invalid email or password.")
        if not user.is_active:
            raise serializers.ValidationError("This account is inactive.")
        attrs["user"] = user
        return attrs


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()

    def save(self, **kwargs):
        token = RefreshToken(self.validated_data["refresh"])
        token.blacklist()


class StaffPublicSerializer(serializers.ModelSerializer):
    service_ids = serializers.SerializerMethodField()

    class Meta:
        model = StaffProfile
        fields = [
            "id",
            "salon_id",
            "display_name",
            "job_title",
            "bio",
            "avatar_url",
            "is_active",
            "booking_eligible",
            "service_ids",
        ]

    def get_service_ids(self, obj):
        return list(obj.staff_services.values_list("service_id", flat=True))


class StaffManagementSerializer(StaffPublicSerializer):
    user_id = serializers.IntegerField(read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    phone = serializers.CharField(source="user.phone", read_only=True)
    role = serializers.CharField(source="user.role", read_only=True)

    class Meta(StaffPublicSerializer.Meta):
        fields = StaffPublicSerializer.Meta.fields + [
            "user_id",
            "email",
            "phone",
            "role",
            "commission_rate",
            "created_at",
        ]


class StaffCreateSerializer(serializers.Serializer):
    salon_id = serializers.IntegerField()
    email = serializers.EmailField()
    name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    password = serializers.CharField(write_only=True, required=False, min_length=8)
    display_name = serializers.CharField(max_length=150)
    job_title = serializers.CharField(max_length=120, required=False, default="Master Barber")
    bio = serializers.CharField(required=False, allow_blank=True, default="")
    avatar_url = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    booking_eligible = serializers.BooleanField(required=False, default=True)
    commission_rate = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        default=Decimal("0.00"),
        min_value=Decimal("0.00"),
        max_value=Decimal("100.00"),
    )
    membership_role = serializers.ChoiceField(
        choices=SalonMembership.Role.choices,
        default=SalonMembership.Role.STAFF,
        required=False,
    )
    service_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False, default=list
    )

    def create(self, validated_data):
        salon = self.context["salon"]
        email = validated_data["email"].strip().lower()
        service_ids = validated_data.get("service_ids") or []
        membership_role = validated_data.get("membership_role", SalonMembership.Role.STAFF)

        with transaction.atomic():
            user = User.objects.filter(email=email).first()
            if user is None:
                raw_password = validated_data.get("password") or "StaffTemp#2026!"
                user = User.objects.create_user(
                    email=email,
                    password=raw_password,
                    name=(validated_data.get("name") or validated_data["display_name"]).strip(),
                    phone=validated_data.get("phone", "").strip(),
                    role=(
                        User.Role.SALON_OWNER
                        if membership_role == SalonMembership.Role.OWNER
                        else User.Role.STAFF
                    ),
                )
            elif user.role == User.Role.CUSTOMER:
                user.role = (
                    User.Role.SALON_OWNER
                    if membership_role == SalonMembership.Role.OWNER
                    else User.Role.STAFF
                )
                user.save(update_fields=["role", "updated_at"])

            SalonMembership.objects.update_or_create(
                user=user,
                salon=salon,
                defaults={"role": membership_role, "is_active": True},
            )

            staff, _ = StaffProfile.objects.update_or_create(
                user=user,
                salon=salon,
                defaults={
                    "display_name": validated_data["display_name"].strip(),
                    "job_title": validated_data.get("job_title", "Master Barber").strip(),
                    "bio": validated_data.get("bio", "").strip(),
                    "avatar_url": validated_data.get("avatar_url", "").strip(),
                    "booking_eligible": validated_data.get("booking_eligible", True),
                    "commission_rate": validated_data.get("commission_rate", Decimal("0.00")),
                    "is_active": True,
                },
            )

            if service_ids:
                valid_services = list(
                    Service.objects.filter(salon=salon, id__in=service_ids)
                )
                for srv in valid_services:
                    StaffService.objects.get_or_create(staff=staff, service=srv)
        return staff


class StaffUpdateSerializer(serializers.Serializer):
    display_name = serializers.CharField(max_length=150, required=False)
    job_title = serializers.CharField(max_length=120, required=False)
    bio = serializers.CharField(required=False, allow_blank=True)
    avatar_url = serializers.CharField(max_length=500, required=False, allow_blank=True)
    is_active = serializers.BooleanField(required=False)
    booking_eligible = serializers.BooleanField(required=False)
    commission_rate = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        min_value=Decimal("0.00"),
        max_value=Decimal("100.00"),
    )
    membership_role = serializers.ChoiceField(
        choices=SalonMembership.Role.choices, required=False
    )
    service_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False
    )
