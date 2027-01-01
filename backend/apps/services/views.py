from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import StaffProfile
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
from apps.services.serializers import (
    ServiceCreateSerializer,
    ServiceSerializer,
    ServiceStaffMappingSerializer,
)


class ServiceListCreateView(APIView):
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
        category = request.query_params.get("category")
        is_anon_public = not (request.user and request.user.is_authenticated)
        cache_key = None
        if is_anon_public:
            cache_key = make_public_cache_key("services_list", salon_ref, category or "all")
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

        qs = Service.objects.filter(salon=salon).prefetch_related("staff_services")
        include_inactive = (
            is_owner
            and request.query_params.get("include_inactive", "").lower()
            in ("1", "true", "yes")
        )
        if not include_inactive:
            qs = qs.filter(is_active=True)

        if category and category != "all":
            qs = qs.filter(category=category)

        data = ServiceSerializer(qs, many=True).data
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
        serializer = ServiceCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        data.pop("salon_id", None)
        staff_ids = data.pop("staff_ids", [])

        service = Service.objects.create(salon=salon, **data)
        if staff_ids:
            valid_staff = StaffProfile.objects.filter(salon=salon, id__in=staff_ids)
            for member in valid_staff:
                StaffService.objects.get_or_create(staff=member, service=service)
        else:
            # Default: map all currently active booking-eligible staff of this salon so service is immediately bookable
            for member in StaffProfile.objects.filter(
                salon=salon, is_active=True, booking_eligible=True
            ):
                StaffService.objects.get_or_create(staff=member, service=service)

        log_audit_event(
            actor=request.user,
            salon=salon,
            action="service.created",
            target_model="Service",
            target_id=service.id,
            after_data={
                "name": service.name,
                "price": service.price,
                "duration_minutes": service.duration_minutes,
            },
            request=request,
        )
        bump_public_cache()
        return Response(ServiceSerializer(service).data, status=status.HTTP_201_CREATED)


class ServiceDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def _get_service(self, request, pk):
        service = get_object_or_404(Service.objects.select_related("salon"), pk=pk)
        if not user_is_salon_owner(request.user, service.salon_id):
            raise PermissionDenied("You do not have permission to manage this service.")
        return service

    def patch(self, request, pk):
        service = self._get_service(request, pk)
        before = {
            "name": service.name,
            "price": service.price,
            "duration_minutes": service.duration_minutes,
            "is_active": service.is_active,
        }
        serializer = ServiceSerializer(service, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        bump_public_cache()

        log_audit_event(
            actor=request.user,
            salon=service.salon,
            action="service.updated",
            target_model="Service",
            target_id=service.id,
            before_data=before,
            after_data={
                "name": service.name,
                "price": service.price,
                "duration_minutes": service.duration_minutes,
                "is_active": service.is_active,
            },
            request=request,
        )
        return Response(ServiceSerializer(service).data)

    def delete(self, request, pk):
        service = self._get_service(request, pk)
        before = {"name": service.name, "is_active": service.is_active}
        service.is_active = False
        service.save(update_fields=["is_active", "updated_at"])
        bump_public_cache()
        log_audit_event(
            actor=request.user,
            salon=service.salon,
            action="service.deactivated",
            target_model="Service",
            target_id=service.id,
            before_data=before,
            after_data={"is_active": False},
            request=request,
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class ServiceStaffMappingView(APIView):
    permission_classes = [IsAuthenticated]

    def _get_service_and_staff(self, request, pk):
        service = get_object_or_404(Service.objects.select_related("salon"), pk=pk)
        if not user_is_salon_owner(request.user, service.salon_id):
            raise PermissionDenied("You do not have permission to manage this service.")

        raw_staff_id = request.data.get("staff_id") or request.query_params.get("staff_id")
        serializer = ServiceStaffMappingSerializer(data={"staff_id": raw_staff_id})
        serializer.is_valid(raise_exception=True)
        staff_id = serializer.validated_data["staff_id"]

        staff = StaffProfile.objects.filter(pk=staff_id, salon=service.salon).first()
        if staff is None:
            raise SalonFlowAPIException(
                detail="Staff member does not belong to this salon.",
                code="cross_tenant_staff",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        return service, staff

    def post(self, request, pk):
        service, staff = self._get_service_and_staff(request, pk)
        mapping, created = StaffService.objects.get_or_create(staff=staff, service=service)
        bump_public_cache()
        return Response(
            {
                "id": mapping.id,
                "service_id": service.id,
                "staff_id": staff.id,
                "created": created,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def delete(self, request, pk):
        service, staff = self._get_service_and_staff(request, pk)
        StaffService.objects.filter(staff=staff, service=service).delete()
        bump_public_cache()
        return Response(status=status.HTTP_204_NO_CONTENT)
