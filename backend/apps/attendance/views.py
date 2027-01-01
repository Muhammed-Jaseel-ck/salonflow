from datetime import date as date_type

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import StaffProfile
from apps.attendance.models import Attendance, LeaveRequest
from apps.attendance.serializers import (
    AttendanceCheckInSerializer,
    AttendanceCheckOutSerializer,
    AttendanceCorrectionSerializer,
    AttendanceSerializer,
    LeaveRequestCreateSerializer,
    LeaveRequestSerializer,
    LeaveReviewSerializer,
)
from apps.attendance.services import (
    check_in_staff,
    check_out_staff,
    correct_attendance,
    review_leave_request,
)
from apps.common.exceptions import SalonFlowAPIException
from apps.common.permissions import (
    get_authorized_salon_or_404,
    resolve_salon_by_id_or_slug,
    user_is_salon_owner,
)
from apps.scheduling.services import get_salon_local_date


class AttendanceCheckInView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = AttendanceCheckInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        salon = resolve_salon_by_id_or_slug(data.get("salon_id") or data.get("salon_slug"))

        # Explicitly ignore any client-supplied check_in_at / work_date
        record = check_in_staff(
            user=request.user,
            salon=salon,
            source=data.get("source", Attendance.Source.MANUAL),
            qr_token=data.get("qr_token", ""),
            notes=data.get("notes", ""),
            request=request,
        )
        return Response(AttendanceSerializer(record).data, status=status.HTTP_201_CREATED)


class AttendanceCheckOutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = AttendanceCheckOutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        salon = resolve_salon_by_id_or_slug(data.get("salon_id") or data.get("salon_slug"))

        record = check_out_staff(
            user=request.user,
            salon=salon,
            notes=data.get("notes", ""),
            request=request,
        )
        return Response(AttendanceSerializer(record).data)


class MyAttendanceListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = (
            Attendance.objects.filter(staff__user=request.user)
            .select_related("salon", "staff", "corrected_by")
            .order_by("-work_date", "-check_in_at")
        )
        salon_id = request.query_params.get("salon_id")
        if salon_id:
            if not str(salon_id).isdigit():
                raise SalonFlowAPIException(
                    detail="Invalid salon_id parameter.",
                    code="invalid_salon",
                )
            qs = qs.filter(salon_id=int(salon_id))
        records = list(qs[:100])
        open_session = next((r for r in records if r.check_out_at is None), None)
        return Response(
            {
                "open_session": AttendanceSerializer(open_session).data if open_session else None,
                "records": AttendanceSerializer(records, many=True).data,
            }
        )


class SalonAttendanceReportView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, salon_id):
        salon = get_authorized_salon_or_404(request.user, salon_id, require_owner=True)
        period = request.query_params.get("period", "daily").lower()
        raw_date = request.query_params.get("date")
        if raw_date:
            try:
                target_date = date_type.fromisoformat(raw_date)
            except ValueError as exc:
                raise SalonFlowAPIException(
                    detail="Invalid date format. Use YYYY-MM-DD.",
                    code="invalid_date",
                ) from exc
        else:
            target_date = get_salon_local_date(salon)

        qs = Attendance.objects.filter(salon=salon).select_related(
            "salon", "staff", "corrected_by"
        )
        if period == "monthly":
            qs = qs.filter(work_date__year=target_date.year, work_date__month=target_date.month)
        else:
            qs = qs.filter(work_date=target_date)

        records = list(qs.order_by("-work_date", "-check_in_at"))
        summary = {
            "total_records": len(records),
            "present_count": sum(1 for r in records if r.status == Attendance.Status.PRESENT),
            "late_count": sum(1 for r in records if r.status == Attendance.Status.LATE),
            "open_sessions": sum(1 for r in records if r.check_out_at is None),
        }
        return Response(
            {
                "salon_id": salon.id,
                "period": period,
                "date": target_date.isoformat(),
                "summary": summary,
                "records": AttendanceSerializer(records, many=True).data,
            }
        )


class AttendanceCorrectView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        attendance = get_object_or_404(
            Attendance.objects.select_related("salon", "staff", "corrected_by"), pk=pk
        )
        if not user_is_salon_owner(request.user, attendance.salon_id):
            raise PermissionDenied("Only the salon owner can correct attendance records.")

        serializer = AttendanceCorrectionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        updated = correct_attendance(
            attendance=attendance,
            owner_user=request.user,
            correction_reason=data["correction_reason"],
            check_in_at=data.get("check_in_at"),
            check_out_at=data.get("check_out_at"),
            status_value=data.get("status"),
            notes=data.get("notes"),
            request=request,
        )
        return Response(AttendanceSerializer(updated).data)


class LeaveRequestListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        salon_ref = request.query_params.get("salon_id")
        if salon_ref:
            salon = get_authorized_salon_or_404(request.user, salon_ref, require_owner=False)
            if user_is_salon_owner(request.user, salon.id):
                qs = LeaveRequest.objects.filter(salon=salon)
            else:
                qs = LeaveRequest.objects.filter(salon=salon, staff__user=request.user)
        else:
            qs = LeaveRequest.objects.filter(staff__user=request.user)

        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)

        qs = qs.select_related("salon", "staff", "reviewed_by").order_by("-created_at")
        return Response(LeaveRequestSerializer(qs, many=True).data)

    def post(self, request):
        serializer = LeaveRequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        salon = resolve_salon_by_id_or_slug(data.get("salon_id") or data.get("salon_slug"))

        staff = StaffProfile.objects.filter(
            user=request.user, salon=salon, is_active=True
        ).first()
        if staff is None:
            raise PermissionDenied("Active staff profile required to request leave.")

        leave = LeaveRequest.objects.create(
            salon=salon,
            staff=staff,
            start_date=data["start_date"],
            end_date=data["end_date"],
            reason=data["reason"].strip(),
            status=LeaveRequest.Status.PENDING,
        )
        return Response(LeaveRequestSerializer(leave).data, status=status.HTTP_201_CREATED)


class LeaveRequestReviewView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        leave = get_object_or_404(
            LeaveRequest.objects.select_related("salon", "staff", "reviewed_by"), pk=pk
        )
        if not user_is_salon_owner(request.user, leave.salon_id):
            raise PermissionDenied("Only the salon owner can review leave requests.")

        serializer = LeaveReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = review_leave_request(
            leave_request=leave,
            owner_user=request.user,
            decision=serializer.validated_data["decision"],
            request=request,
        )
        return Response(LeaveRequestSerializer(updated).data)
