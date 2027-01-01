from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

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
    get_user_owner_salon_ids,
    is_super_admin,
    resolve_salon_by_id_or_slug,
    user_is_salon_member,
    user_is_salon_owner,
)
from apps.salons.models import Salon
from apps.salons.serializers import (
    SalonCreateSerializer,
    SalonPublicSerializer,
    SalonUpdateSerializer,
)


class SalonListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]

    def get(self, request):
        mine = request.query_params.get("mine", "").lower() in ("1", "true", "yes")
        city = request.query_params.get("city")
        search = request.query_params.get("search")
        cache_key = None
        if not mine:
            cache_key = make_public_cache_key("salons_list", city or "", search or "")
            cached = get_public_cached(cache_key)
            if cached is not None:
                return Response(cached)

        if mine and request.user.is_authenticated:
            if is_super_admin(request.user):
                qs = Salon.objects.select_related("owner").all()
            else:
                owner_ids = get_user_owner_salon_ids(request.user)
                qs = Salon.objects.select_related("owner").filter(id__in=owner_ids)
        else:
            qs = Salon.objects.select_related("owner").filter(
                approval_status=Salon.ApprovalStatus.APPROVED,
                is_active=True,
            )

        if city:
            qs = qs.filter(city__icontains=city)
        if search:
            qs = qs.filter(name__icontains=search)

        data = SalonPublicSerializer(qs, many=True).data
        if cache_key is not None:
            set_public_cached(cache_key, data)
        return Response(data)

    def post(self, request):
        serializer = SalonCreateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        salon = serializer.save()
        bump_public_cache()
        log_audit_event(
            actor=request.user,
            salon=salon,
            action="salon.registered",
            target_model="Salon",
            target_id=salon.id,
            after_data={"name": salon.name, "slug": salon.slug, "approval_status": salon.approval_status},
            request=request,
        )
        return Response(SalonPublicSerializer(salon).data, status=status.HTTP_201_CREATED)


class SalonDetailView(APIView):
    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]

    def get(self, request, id_or_slug):
        is_anon_public = not (request.user and request.user.is_authenticated)
        cache_key = None
        if is_anon_public:
            cache_key = make_public_cache_key("salon_detail", id_or_slug)
            cached = get_public_cached(cache_key)
            if cached is not None:
                return Response(cached)

        salon = resolve_salon_by_id_or_slug(id_or_slug)
        if salon.approval_status != Salon.ApprovalStatus.APPROVED or not salon.is_active:
            if not user_is_salon_member(request.user, salon.id):
                raise SalonFlowAPIException(
                    detail="Salon not found.",
                    code="not_found",
                    status_code=status.HTTP_404_NOT_FOUND,
                )
        data = SalonPublicSerializer(salon).data
        if cache_key is not None:
            set_public_cached(cache_key, data)
        return Response(data)

    def patch(self, request, id_or_slug):
        salon = get_authorized_salon_or_404(request.user, id_or_slug, require_owner=True)
        before = {
            "name": salon.name,
            "timezone": salon.timezone,
            "slot_increment_minutes": salon.slot_increment_minutes,
            "buffer_minutes": salon.buffer_minutes,
            "cancellation_cutoff_minutes": salon.cancellation_cutoff_minutes,
        }
        serializer = SalonUpdateSerializer(salon, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        bump_public_cache()
        log_audit_event(
            actor=request.user,
            salon=salon,
            action="salon.updated",
            target_model="Salon",
            target_id=salon.id,
            before_data=before,
            after_data={
                "name": salon.name,
                "timezone": salon.timezone,
                "slot_increment_minutes": salon.slot_increment_minutes,
                "buffer_minutes": salon.buffer_minutes,
                "cancellation_cutoff_minutes": salon.cancellation_cutoff_minutes,
            },
            request=request,
        )
        return Response(SalonPublicSerializer(salon).data)


class SalonQRView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, pk):
        salon = resolve_salon_by_id_or_slug(pk)
        is_owner = user_is_salon_owner(request.user, salon.id)
        if not is_owner and (
            salon.approval_status != Salon.ApprovalStatus.APPROVED or not salon.is_active
        ):
            raise SalonFlowAPIException(
                detail="Salon not found.",
                code="not_found",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        payload = {
            "salon_id": salon.id,
            "salon_slug": salon.slug,
            "salon_name": salon.name,
            "public_booking_path": f"/s/{salon.slug}/book",
            "legacy_booking_path": f"/shop/{salon.slug}/book",
        }
        if is_owner:
            payload["attendance_qr_secret"] = salon.attendance_qr_secret
            payload["staff_attendance_path"] = (
                f"/staff/attendance-checkin?salon={salon.slug}&token={salon.attendance_qr_secret}"
            )
        return Response(payload)


class SalonRotateQRView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        salon = get_authorized_salon_or_404(request.user, pk, require_owner=True)
        old_prefix = salon.attendance_qr_secret[:6]
        new_secret = salon.rotate_qr_secret()
        log_audit_event(
            actor=request.user,
            salon=salon,
            action="salon.qr_secret_rotated",
            target_model="Salon",
            target_id=salon.id,
            before_data={"secret_prefix": old_prefix},
            after_data={"secret_prefix": new_secret[:6]},
            request=request,
        )
        return Response(
            {
                "salon_id": salon.id,
                "salon_slug": salon.slug,
                "attendance_qr_secret": new_secret,
                "staff_attendance_path": (
                    f"/staff/attendance-checkin?salon={salon.slug}&token={new_secret}"
                ),
            }
        )
