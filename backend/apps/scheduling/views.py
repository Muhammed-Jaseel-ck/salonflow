from datetime import date as date_type

from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import StaffProfile
from apps.common.exceptions import SalonFlowAPIException
from apps.common.permissions import (
    get_authorized_salon_or_404,
    resolve_salon_by_id_or_slug,
    user_is_salon_owner,
)
from apps.scheduling.models import ScheduleBreak, WorkingHours
from apps.scheduling.serializers import ScheduleBreakSerializer, WorkingHoursSerializer
from apps.scheduling.services import calculate_availability
from apps.services.models import Service


class WorkingHoursView(APIView):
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
        salon = resolve_salon_by_id_or_slug(salon_ref)
        qs = WorkingHours.objects.filter(salon=salon).select_related("staff")
        staff_id = request.query_params.get("staff_id")
        if staff_id == "none":
            qs = qs.filter(staff__isnull=True)
        elif staff_id:
            if not str(staff_id).isdigit():
                raise SalonFlowAPIException(
                    detail="Invalid staff_id parameter.",
                    code="invalid_staff",
                )
            qs = qs.filter(staff_id=int(staff_id))
        return Response(WorkingHoursSerializer(qs, many=True).data)

    def _upsert(self, request):
        payload = request.data
        items = payload.get("hours") if isinstance(payload, dict) and "hours" in payload else payload
        if isinstance(items, dict):
            items = [items]
        if not isinstance(items, list) or not items:
            raise SalonFlowAPIException(
                detail="Provide a working hours object or a list of working hours.",
                code="invalid_payload",
            )

        top_salon_id = payload.get("salon_id") if isinstance(payload, dict) else None
        results = []
        with transaction.atomic():
            for raw in items:
                salon_id = raw.get("salon_id") or top_salon_id
                if not salon_id:
                    raise SalonFlowAPIException(
                        detail="salon_id is required for working hours.",
                        code="missing_salon_id",
                    )
                salon = get_authorized_salon_or_404(
                    request.user, salon_id, require_owner=True
                )
                serializer = WorkingHoursSerializer(data=raw)
                serializer.is_valid(raise_exception=True)
                data = serializer.validated_data

                staff = None
                if data.get("staff_id"):
                    staff = StaffProfile.objects.filter(
                        pk=data["staff_id"], salon=salon
                    ).first()
                    if staff is None:
                        raise SalonFlowAPIException(
                            detail="Staff member does not belong to this salon.",
                            code="cross_tenant_staff",
                        )

                is_closed = data.get("is_closed", False)
                obj, _ = WorkingHours.objects.update_or_create(
                    salon=salon,
                    staff=staff,
                    weekday=data["weekday"],
                    defaults={
                        "is_closed": is_closed,
                        "open_time": None if is_closed else data.get("open_time"),
                        "close_time": None if is_closed else data.get("close_time"),
                    },
                )
                results.append(obj)

        return Response(
            WorkingHoursSerializer(results, many=True).data,
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        return self._upsert(request)

    def put(self, request):
        return self._upsert(request)


class ScheduleBreakView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        salon_ref = request.query_params.get("salon_id") or request.query_params.get(
            "salon_slug"
        )
        if not salon_ref:
            raise SalonFlowAPIException(
                detail="salon_id is required.",
                code="missing_salon_id",
            )
        salon = get_authorized_salon_or_404(request.user, salon_ref, require_owner=False)
        qs = ScheduleBreak.objects.filter(salon=salon, is_active=True).select_related("staff")
        staff_id = request.query_params.get("staff_id")
        if staff_id:
            if not str(staff_id).isdigit():
                raise SalonFlowAPIException(
                    detail="Invalid staff_id parameter.",
                    code="invalid_staff",
                )
            qs = qs.filter(staff_id=int(staff_id))
        return Response(ScheduleBreakSerializer(qs, many=True).data)

    def post(self, request):
        salon_id = request.data.get("salon_id")
        if not salon_id:
            raise SalonFlowAPIException(detail="salon_id is required.", code="missing_salon_id")
        salon = get_authorized_salon_or_404(request.user, salon_id, require_owner=True)

        serializer = ScheduleBreakSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        staff = None
        if data.get("staff_id"):
            staff = StaffProfile.objects.filter(pk=data["staff_id"], salon=salon).first()
            if staff is None:
                raise SalonFlowAPIException(
                    detail="Staff member does not belong to this salon.",
                    code="cross_tenant_staff",
                )

        brk = ScheduleBreak.objects.create(
            salon=salon,
            staff=staff,
            start_at=data["start_at"],
            end_at=data["end_at"],
            reason=data.get("reason", ""),
            is_active=data.get("is_active", True),
        )
        return Response(ScheduleBreakSerializer(brk).data, status=status.HTTP_201_CREATED)

    def delete(self, request, pk=None):
        break_id = pk or request.query_params.get("id") or request.data.get("id")
        if not break_id:
            raise SalonFlowAPIException(detail="Break id is required.", code="missing_id")
        if not str(break_id).isdigit():
            raise SalonFlowAPIException(detail="Invalid break id.", code="invalid_id")
        brk = get_object_or_404(ScheduleBreak.objects.select_related("salon"), pk=int(break_id))
        if not user_is_salon_owner(request.user, brk.salon_id):
            raise PermissionDenied("You do not have permission to delete this break.")
        brk.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AvailabilityView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        salon_ref = request.query_params.get("salon_id") or request.query_params.get(
            "salon_slug"
        )
        service_id = request.query_params.get("service_id")
        raw_date = request.query_params.get("date")
        staff_id = request.query_params.get("staff_id")

        if not salon_ref or not service_id or not raw_date:
            raise SalonFlowAPIException(
                detail="salon_id (or salon_slug), service_id, and date (YYYY-MM-DD) are required.",
                code="missing_parameters",
            )

        try:
            date_obj = date_type.fromisoformat(raw_date)
        except ValueError as exc:
            raise SalonFlowAPIException(
                detail="Invalid date format. Use YYYY-MM-DD.",
                code="invalid_date",
            ) from exc

        salon = resolve_salon_by_id_or_slug(salon_ref)
        if not str(service_id).isdigit():
            raise SalonFlowAPIException(
                detail="Service not found for this salon.",
                code="invalid_service",
            )
        service = Service.objects.filter(pk=int(service_id), salon=salon).first()
        if service is None:
            raise SalonFlowAPIException(
                detail="Service not found for this salon.",
                code="invalid_service",
            )

        staff = None
        if staff_id and str(staff_id).lower() not in ("any", "null", "none"):
            if not str(staff_id).isdigit():
                raise SalonFlowAPIException(
                    detail="Staff member not found for this salon.",
                    code="invalid_staff",
                )
            staff = StaffProfile.objects.filter(pk=int(staff_id), salon=salon).first()
            if staff is None:
                raise SalonFlowAPIException(
                    detail="Staff member not found for this salon.",
                    code="invalid_staff",
                )

        result = calculate_availability(
            salon=salon,
            service=service,
            date_obj=date_obj,
            staff=staff,
        )
        return Response(result)
