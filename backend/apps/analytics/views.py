from datetime import date as date_type

from django.conf import settings
from django.db.models import Sum
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.analytics.models import SalonExpense
from apps.analytics.serializers import AuditLogSerializer, SalonExpenseSerializer
from apps.analytics.services import build_daily_summary, build_profit_loss_report
from apps.appointments.models import Appointment
from apps.common.audit import log_audit_event
from apps.common.cache import (
    bump_public_cache,
    get_public_cached,
    make_public_cache_key,
    set_public_cached,
)
from apps.common.exceptions import SalonFlowAPIException
from apps.common.models import AuditLog
from apps.common.permissions import (
    IsSuperAdmin,
    get_authorized_salon_or_404,
    resolve_salon_by_id_or_slug,
    user_is_salon_member,
)
from apps.salons.models import Salon
from apps.salons.serializers import SalonPublicSerializer
from apps.subscriptions.models import Subscription


def _parse_optional_date(raw_value: str | None, field_name: str):
    if not raw_value:
        return None
    try:
        return date_type.fromisoformat(raw_value)
    except ValueError as exc:
        raise SalonFlowAPIException(
            detail=f"Invalid {field_name}. Use YYYY-MM-DD.",
            code="invalid_date",
        ) from exc


class SalonDailySummaryView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, id_or_slug):
        target_date = _parse_optional_date(request.query_params.get("date"), "date")
        service_id = request.query_params.get("service_id")
        staff_id = request.query_params.get("staff_id")
        is_anon_public = not (request.user and request.user.is_authenticated)
        cache_key = None
        if is_anon_public:
            cache_key = make_public_cache_key(
                "daily_summary",
                id_or_slug,
                target_date.isoformat() if target_date else "today",
                service_id or "",
                staff_id or "",
            )
            cached = get_public_cached(cache_key)
            if cached is not None:
                return Response(cached)

        salon = resolve_salon_by_id_or_slug(id_or_slug)
        if (
            salon.approval_status != Salon.ApprovalStatus.APPROVED or not salon.is_active
        ) and not user_is_salon_member(request.user, salon.id):
            raise SalonFlowAPIException(
                detail="Salon not found.",
                code="not_found",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        summary = build_daily_summary(
            salon=salon,
            date_obj=target_date,
            service_id=int(service_id) if service_id and str(service_id).isdigit() else None,
            staff_id=int(staff_id) if staff_id and str(staff_id).isdigit() else None,
        )
        if cache_key is not None:
            set_public_cached(
                cache_key,
                summary,
                ttl=getattr(settings, "SUMMARY_CACHE_TTL", 15),
            )
        return Response(summary)


class SalonProfitLossView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        salon = get_authorized_salon_or_404(request.user, pk, require_owner=True)
        start_date = _parse_optional_date(request.query_params.get("start_date"), "start_date")
        end_date = _parse_optional_date(request.query_params.get("end_date"), "end_date")
        report = build_profit_loss_report(salon, start_date=start_date, end_date=end_date)
        return Response(report)


class SalonExpenseListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        salon = get_authorized_salon_or_404(request.user, pk, require_owner=True)
        qs = SalonExpense.objects.filter(salon=salon).select_related("created_by")
        start_date = _parse_optional_date(request.query_params.get("start_date"), "start_date")
        end_date = _parse_optional_date(request.query_params.get("end_date"), "end_date")
        if start_date:
            qs = qs.filter(expense_date__gte=start_date)
        if end_date:
            qs = qs.filter(expense_date__lte=end_date)
        return Response(SalonExpenseSerializer(qs, many=True).data)

    def post(self, request, pk):
        salon = get_authorized_salon_or_404(request.user, pk, require_owner=True)
        serializer = SalonExpenseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        expense = serializer.save(salon=salon, created_by=request.user)
        return Response(SalonExpenseSerializer(expense).data, status=status.HTTP_201_CREATED)


class SalonExpenseDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def _get_expense(self, request, pk, expense_id):
        salon = get_authorized_salon_or_404(request.user, pk, require_owner=True)
        return get_object_or_404(SalonExpense, pk=expense_id, salon=salon)

    def patch(self, request, pk, expense_id):
        expense = self._get_expense(request, pk, expense_id)
        serializer = SalonExpenseSerializer(expense, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(SalonExpenseSerializer(expense).data)

    def delete(self, request, pk, expense_id):
        expense = self._get_expense(request, pk, expense_id)
        expense.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SalonAuditLogListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        salon = get_authorized_salon_or_404(request.user, pk, require_owner=True)
        qs = AuditLog.objects.filter(salon=salon).select_related("actor")[:200]
        return Response(AuditLogSerializer(qs, many=True).data)


class AdminOverviewView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        total_salons = Salon.objects.count()
        approved_salons = Salon.objects.filter(
            approval_status=Salon.ApprovalStatus.APPROVED
        ).count()
        pending_salons = Salon.objects.filter(
            approval_status=Salon.ApprovalStatus.PENDING
        ).count()
        rejected_salons = Salon.objects.filter(
            approval_status=Salon.ApprovalStatus.REJECTED
        ).count()

        total_users = User.objects.count()
        total_appointments = Appointment.objects.count()
        completed_revenue = (
            Appointment.objects.filter(status=Appointment.Status.COMPLETED)
            .aggregate(total=Sum("price_snapshot"))
            .get("total")
            or 0
        )
        active_subscriptions = Subscription.objects.filter(
            status__in=[Subscription.Status.ACTIVE, Subscription.Status.TRIAL]
        ).count()

        return Response(
            {
                "salons": {
                    "total": total_salons,
                    "approved": approved_salons,
                    "pending": pending_salons,
                    "rejected": rejected_salons,
                },
                "users": {
                    "total": total_users,
                    "customers": User.objects.filter(role=User.Role.CUSTOMER).count(),
                    "owners": User.objects.filter(role=User.Role.SALON_OWNER).count(),
                    "staff": User.objects.filter(role=User.Role.STAFF).count(),
                },
                "appointments": {
                    "total": total_appointments,
                    "completed": Appointment.objects.filter(
                        status=Appointment.Status.COMPLETED
                    ).count(),
                    "completed_revenue": str(completed_revenue),
                },
                "active_subscriptions": active_subscriptions,
            }
        )


class AdminSalonListView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        qs = Salon.objects.select_related("owner").order_by("-created_at")
        approval_status = request.query_params.get("approval_status")
        if approval_status:
            qs = qs.filter(approval_status=approval_status)
        return Response(SalonPublicSerializer(qs, many=True).data)


class AdminSalonApproveView(APIView):
    permission_classes = [IsSuperAdmin]

    def post(self, request, pk):
        salon = get_object_or_404(Salon, pk=pk)
        before = {"approval_status": salon.approval_status}
        salon.approval_status = Salon.ApprovalStatus.APPROVED
        salon.is_active = True
        salon.save(update_fields=["approval_status", "is_active", "updated_at"])
        bump_public_cache()

        log_audit_event(
            actor=request.user,
            salon=salon,
            action="salon.approved",
            target_model="Salon",
            target_id=salon.id,
            before_data=before,
            after_data={"approval_status": salon.approval_status},
            request=request,
        )
        return Response(SalonPublicSerializer(salon).data)


class AdminSalonRejectView(APIView):
    permission_classes = [IsSuperAdmin]

    def post(self, request, pk):
        salon = get_object_or_404(Salon, pk=pk)
        before = {"approval_status": salon.approval_status}
        reason = str(request.data.get("reason", "")).strip()
        salon.approval_status = Salon.ApprovalStatus.REJECTED
        salon.save(update_fields=["approval_status", "updated_at"])
        bump_public_cache()

        log_audit_event(
            actor=request.user,
            salon=salon,
            action="salon.rejected",
            target_model="Salon",
            target_id=salon.id,
            before_data=before,
            after_data={"approval_status": salon.approval_status, "reason": reason},
            request=request,
        )
        return Response(SalonPublicSerializer(salon).data)
