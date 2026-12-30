from datetime import date as date_type

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import StaffProfile
from apps.common.exceptions import SalonFlowAPIException
from apps.common.permissions import (
    resolve_salon_by_id_or_slug,
    user_is_salon_member,
)
from apps.queue_management.models import QueueEntry
from apps.queue_management.serializers import JoinQueueSerializer, QueueActionSerializer
from apps.queue_management.services import (
    build_queue_snapshot,
    join_queue,
    serialize_queue_entry,
    transition_queue_entry,
)
from apps.salons.models import Salon
from apps.services.models import Service


class SalonQueueView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, salon_id):
        salon = resolve_salon_by_id_or_slug(salon_id)
        is_member = user_is_salon_member(request.user, salon.id)
        if not is_member and (
            salon.approval_status != Salon.ApprovalStatus.APPROVED or not salon.is_active
        ):
            raise SalonFlowAPIException(
                detail="Salon not found.",
                code="not_found",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        raw_date = request.query_params.get("date")
        q_date = None
        if raw_date:
            try:
                q_date = date_type.fromisoformat(raw_date)
            except ValueError as exc:
                raise SalonFlowAPIException(
                    detail="Invalid date format. Use YYYY-MM-DD.",
                    code="invalid_date",
                ) from exc

        snapshot = build_queue_snapshot(salon, include_private=is_member, queue_date=q_date)
        return Response(snapshot)


class SalonQueueJoinView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, salon_id):
        salon = resolve_salon_by_id_or_slug(salon_id)
        is_member = user_is_salon_member(request.user, salon.id)
        if not is_member and (
            salon.approval_status != Salon.ApprovalStatus.APPROVED or not salon.is_active
        ):
            raise SalonFlowAPIException(
                detail="Salon is not open for walk-in queue.",
                code="salon_not_approved",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        serializer = JoinQueueSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        service = None
        if data.get("service_id"):
            service = Service.objects.filter(
                pk=data["service_id"], salon=salon, is_active=True
            ).first()
            if service is None:
                raise SalonFlowAPIException(
                    detail="Selected service does not belong to this salon.",
                    code="invalid_service",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

        assigned_staff = None
        if data.get("assigned_staff_id"):
            assigned_staff = StaffProfile.objects.filter(
                pk=data["assigned_staff_id"], salon=salon, is_active=True
            ).first()
            if assigned_staff is None:
                raise SalonFlowAPIException(
                    detail="Selected staff member does not belong to this salon.",
                    code="invalid_staff",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

        entry = join_queue(
            salon=salon,
            customer_name=data["customer_name"],
            customer_phone=data.get("customer_phone", ""),
            service=service,
            assigned_staff=assigned_staff,
            entry_source=data.get("entry_source", QueueEntry.EntrySource.WALK_IN),
        )
        return Response(
            serialize_queue_entry(entry, include_private=is_member),
            status=status.HTTP_201_CREATED,
        )


class QueueTransitionBaseView(APIView):
    permission_classes = [IsAuthenticated]
    target_status: str = ""

    def post(self, request, pk):
        entry = get_object_or_404(
            QueueEntry.objects.select_related("salon", "service", "assigned_staff"),
            pk=pk,
        )
        if not user_is_salon_member(request.user, entry.salon_id):
            raise PermissionDenied("You do not have permission to manage this salon's queue.")

        serializer = QueueActionSerializer(data=request.data or {})
        serializer.is_valid(raise_exception=True)

        assigned_staff = None
        if serializer.validated_data.get("assigned_staff_id"):
            assigned_staff = StaffProfile.objects.filter(
                pk=serializer.validated_data["assigned_staff_id"],
                salon=entry.salon,
                is_active=True,
            ).first()
            if assigned_staff is None:
                raise SalonFlowAPIException(
                    detail="Selected staff member does not belong to this salon.",
                    code="invalid_staff",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

        updated = transition_queue_entry(
            entry, self.target_status, assigned_staff=assigned_staff
        )
        return Response(serialize_queue_entry(updated, include_private=True))


class QueueCallView(QueueTransitionBaseView):
    target_status = QueueEntry.Status.CALLED


class QueueStartView(QueueTransitionBaseView):
    target_status = QueueEntry.Status.SERVING


class QueueCompleteView(QueueTransitionBaseView):
    target_status = QueueEntry.Status.COMPLETED


class QueueSkipView(QueueTransitionBaseView):
    target_status = QueueEntry.Status.SKIPPED


class QueueCancelView(QueueTransitionBaseView):
    target_status = QueueEntry.Status.CANCELLED
