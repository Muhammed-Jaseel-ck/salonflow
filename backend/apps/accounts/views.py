from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from apps.accounts.models import SalonMembership, StaffProfile
from apps.accounts.serializers import (
    LoginSerializer,
    LogoutSerializer,
    RegisterSerializer,
    StaffCreateSerializer,
    StaffManagementSerializer,
    StaffPublicSerializer,
    StaffUpdateSerializer,
    UserProfileSerializer,
)
from apps.common.audit import log_audit_event
from apps.common.cache import (
    bump_public_cache,
    get_public_cached,
    make_public_cache_key,
    set_public_cached,
)
from apps.common.exceptions import SalonFlowAPIException
from apps.common.permissions import (
    get_authorized_salon_or_404,
    resolve_salon_by_id_or_slug,
    user_is_salon_owner,
)
from apps.salons.models import Salon
from apps.services.models import Service, StaffService


def _tokens_for_user(user):
    refresh = RefreshToken.for_user(user)
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
    }


class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        tokens = _tokens_for_user(user)
        return Response(
            {
                **tokens,
                "user": UserProfileSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        tokens = _tokens_for_user(user)
        return Response(
            {
                **tokens,
                "user": UserProfileSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class RefreshView(TokenRefreshView):
    throttle_scope = "auth"


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            serializer.save()
        except Exception as exc:  # noqa: BLE001
            raise SalonFlowAPIException(
                detail="Invalid or already blacklisted refresh token.",
                code="invalid_refresh_token",
                status_code=status.HTTP_400_BAD_REQUEST,
            ) from exc
        return Response({"detail": "Logged out successfully."}, status=status.HTTP_200_OK)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserProfileSerializer(request.user).data)

    def patch(self, request):
        user = request.user
        allowed_fields = {"name", "phone"}
        updated = []
        for field in allowed_fields:
            if field in request.data:
                setattr(user, field, str(request.data[field]).strip())
                updated.append(field)
        if updated:
            user.save(update_fields=updated + ["updated_at"])
        return Response(UserProfileSerializer(user).data)


class StaffListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]

    def get(self, request):
        salon_ref = request.query_params.get("salon_id") or request.query_params.get(
            "salon_slug"
        )
        if not salon_ref:
            raise SalonFlowAPIException(
                detail="salon_id or salon_slug query parameter is required.",
                code="missing_salon_id",
            )

        is_anon_public = not (request.user and request.user.is_authenticated)
        cache_key = None
        if is_anon_public:
            cache_key = make_public_cache_key("staff_list", salon_ref)
            cached = get_public_cached(cache_key)
            if cached is not None:
                return Response(cached)

        salon = resolve_salon_by_id_or_slug(salon_ref)
        is_owner = user_is_salon_owner(request.user, salon.id)
        if not is_owner and (
            salon.approval_status != Salon.ApprovalStatus.APPROVED or not salon.is_active
        ):
            raise SalonFlowAPIException(
                detail="Salon not found.",
                code="not_found",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        qs = StaffProfile.objects.filter(salon=salon).select_related("user").prefetch_related(
            "staff_services"
        )
        if not is_owner:
            qs = qs.filter(is_active=True)

        serializer_cls = StaffManagementSerializer if is_owner else StaffPublicSerializer
        data = serializer_cls(qs, many=True).data
        if cache_key is not None:
            set_public_cached(cache_key, data)
        return Response(data)

    def post(self, request):
        salon_id = request.data.get("salon_id")
        if not salon_id:
            raise SalonFlowAPIException(
                detail="salon_id is required.",
                code="missing_salon_id",
            )
        salon = get_authorized_salon_or_404(request.user, salon_id, require_owner=True)

        serializer = StaffCreateSerializer(data=request.data, context={"salon": salon})
        serializer.is_valid(raise_exception=True)
        staff = serializer.save()
        bump_public_cache()

        log_audit_event(
            actor=request.user,
            salon=salon,
            action="staff.created",
            target_model="StaffProfile",
            target_id=staff.id,
            after_data={
                "display_name": staff.display_name,
                "email": staff.user.email,
                "commission_rate": staff.commission_rate,
            },
            request=request,
        )
        return Response(StaffManagementSerializer(staff).data, status=status.HTTP_201_CREATED)


class StaffDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def _get_staff(self, request, pk):
        staff = get_object_or_404(
            StaffProfile.objects.select_related("salon", "user"), pk=pk
        )
        if not user_is_salon_owner(request.user, staff.salon_id):
            raise PermissionDenied("You do not have permission to manage this staff member.")
        return staff

    def patch(self, request, pk):
        staff = self._get_staff(request, pk)
        serializer = StaffUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        before = {
            "display_name": staff.display_name,
            "job_title": staff.job_title,
            "is_active": staff.is_active,
            "booking_eligible": staff.booking_eligible,
            "commission_rate": staff.commission_rate,
        }

        with transaction.atomic():
            for field in (
                "display_name",
                "job_title",
                "bio",
                "avatar_url",
                "is_active",
                "booking_eligible",
                "commission_rate",
            ):
                if field in data:
                    setattr(staff, field, data[field])
            staff.save()

            if "membership_role" in data:
                SalonMembership.objects.update_or_create(
                    user=staff.user,
                    salon=staff.salon,
                    defaults={"role": data["membership_role"], "is_active": staff.is_active},
                )
            elif "is_active" in data:
                SalonMembership.objects.filter(
                    user=staff.user, salon=staff.salon
                ).update(is_active=staff.is_active)

            if "service_ids" in data:
                valid_services = list(
                    Service.objects.filter(salon=staff.salon, id__in=data["service_ids"])
                )
                StaffService.objects.filter(staff=staff).exclude(
                    service__in=valid_services
                ).delete()
                for srv in valid_services:
                    StaffService.objects.get_or_create(staff=staff, service=srv)

            log_audit_event(
                actor=request.user,
                salon=staff.salon,
                action="staff.updated",
                target_model="StaffProfile",
                target_id=staff.id,
                before_data=before,
                after_data={
                    "display_name": staff.display_name,
                    "job_title": staff.job_title,
                    "is_active": staff.is_active,
                    "booking_eligible": staff.booking_eligible,
                    "commission_rate": staff.commission_rate,
                    "membership_role": data.get("membership_role"),
                },
                request=request,
            )
            bump_public_cache()

        return Response(StaffManagementSerializer(staff).data)

    def delete(self, request, pk):
        staff = self._get_staff(request, pk)
        before = {"is_active": staff.is_active, "booking_eligible": staff.booking_eligible}
        staff.is_active = False
        staff.booking_eligible = False
        staff.save(update_fields=["is_active", "booking_eligible"])
        bump_public_cache()
        SalonMembership.objects.filter(user=staff.user, salon=staff.salon).update(
            is_active=False
        )
        log_audit_event(
            actor=request.user,
            salon=staff.salon,
            action="staff.deactivated",
            target_model="StaffProfile",
            target_id=staff.id,
            before_data=before,
            after_data={"is_active": False, "booking_eligible": False},
            request=request,
        )
        return Response(status=status.HTTP_204_NO_CONTENT)
