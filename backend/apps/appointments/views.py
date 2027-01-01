from datetime import date as date_type
import hmac
import re

from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import StaffProfile
from apps.appointments.models import Appointment
from apps.appointments.serializers import (
    AppointmentCancelSerializer,
    AppointmentCheckInSerializer,
    AppointmentCreateSerializer,
    AppointmentRescheduleSerializer,
    AppointmentSerializer,
    GuestCancelSerializer,
    GuestLookupSerializer,
)
from apps.appointments.services import (
    cancel_appointment,
    check_in_appointment,
    complete_appointment,
    create_appointment,
    mark_no_show_appointment,
    reschedule_appointment,
    start_appointment,
)
from apps.common.exceptions import SalonFlowAPIException, SlotUnavailableError
from apps.common.permissions import (
    get_authorized_salon_or_404,
    get_user_member_salon_ids,
    is_super_admin,
    resolve_salon_by_id_or_slug,
    user_is_salon_member,
)
from apps.scheduling.services import calculate_availability, get_day_utc_bounds, get_salon_tz
from apps.services.models import Service, StaffService


class AppointmentCreateView(APIView):
    """
    Public booking endpoint — customers do NOT need to sign up or log in.
    Throttled via `booking` scope; authenticated owners/staff may also create
    walk-in appointments directly.
    """

    permission_classes = [AllowAny]
    throttle_scope = "booking"

    def post(self, request):
        serializer = AppointmentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        salon_ref = data.get("salon_id") or data.get("salon_slug")
        salon = resolve_salon_by_id_or_slug(salon_ref)

        service = Service.objects.filter(pk=data["service_id"], salon=salon).first()
        if service is None:
            raise SalonFlowAPIException(
                detail="Selected service does not belong to this salon.",
                code="invalid_service",
            )

        is_auth = bool(request.user and request.user.is_authenticated)
        is_member = is_auth and user_is_salon_member(request.user, salon.id)
        customer_user = (
            None if (not is_auth or (is_member and data.get("customer_name"))) else request.user
        )
        customer_name = (
            data.get("customer_name") or (request.user.name if is_auth else "") or ""
        ).strip()
        customer_phone = (
            data.get("customer_phone") or (request.user.phone if is_auth else "") or ""
        ).strip()
        customer_email = (
            data.get("customer_email") or (request.user.email if customer_user else "")
        ).strip()

        if not customer_name or not customer_phone:
            raise SalonFlowAPIException(
                detail="customer_name and customer_phone are required.",
                code="missing_customer_details",
            )

        staff_id = data.get("staff_id")
        start_at = data["start_at"]

        if staff_id is None:
            # Automatically pick first available eligible staff member for this exact start_at
            local_date = start_at.astimezone(get_salon_tz(salon)).date()
            avail = calculate_availability(salon=salon, service=service, date_obj=local_date)
            iso_target = start_at.isoformat().replace("+00:00", "Z")
            matching = [s for s in avail["slots"] if s["start_at"] == iso_target]
            if not matching:
                raise SlotUnavailableError(
                    detail="No staff members are available at the selected start time."
                )
            staff_id = matching[0]["staff_id"]
        else:
            # Validate cross-entity salon ownership upfront
            staff_exists = StaffProfile.objects.filter(pk=staff_id, salon=salon).exists()
            if not staff_exists:
                raise SalonFlowAPIException(
                    detail="Selected staff member does not belong to this salon.",
                    code="cross_tenant_staff",
                )

        appointment = create_appointment(
            salon=salon,
            service=service,
            staff_id=staff_id,
            start_at=start_at,
            customer=customer_user,
            customer_name=customer_name,
            customer_phone=customer_phone,
            customer_email=customer_email,
            notes=data.get("notes", ""),
        )
        return Response(
            AppointmentSerializer(appointment).data,
            status=status.HTTP_201_CREATED,
        )


class MyAppointmentsListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = (
            Appointment.objects.filter(customer=request.user)
            .select_related("salon", "staff", "service", "queue_entry")
            .order_by("-start_at")
        )
        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)
        return Response(AppointmentSerializer(qs, many=True).data)


class SalonAppointmentsListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        salon = get_authorized_salon_or_404(request.user, pk, require_owner=False)
        qs = Appointment.objects.filter(salon=salon).select_related(
            "salon", "staff", "service", "queue_entry"
        )

        # If user is staff (and not owner/super_admin) and asks ?mine=true, filter to own StaffProfile
        raw_date = request.query_params.get("date")
        if raw_date:
            try:
                d = date_type.fromisoformat(raw_date)
            except ValueError as exc:
                raise SalonFlowAPIException(
                    detail="Invalid date format. Use YYYY-MM-DD.",
                    code="invalid_date",
                ) from exc
            day_start, day_end = get_day_utc_bounds(salon, d)
            qs = qs.filter(start_at__gte=day_start, start_at__lt=day_end)

        status_filter = request.query_params.get("status")
        if status_filter and status_filter != "all":
            qs = qs.filter(status=status_filter)

        staff_id = request.query_params.get("staff_id")
        if staff_id:
            if not str(staff_id).isdigit():
                raise SalonFlowAPIException(
                    detail="Invalid staff_id parameter.",
                    code="invalid_staff",
                )
            qs = qs.filter(staff_id=int(staff_id))

        mine = request.query_params.get("mine", "").lower() in ("1", "true", "yes")
        if mine:
            qs = qs.filter(staff__user=request.user)

        search = request.query_params.get("search", "").strip()
        if search:
            qs = qs.filter(
                Q(customer_name__icontains=search)
                | Q(customer_phone__icontains=search)
                | Q(booking_token__icontains=search)
            )

        return Response(AppointmentSerializer(qs.order_by("start_at"), many=True).data)


class VerifyBookingTokenView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, token):
        clean_token = str(token).strip()
        appointment = (
            Appointment.objects.select_related("salon", "staff", "service", "queue_entry")
            .filter(booking_token__iexact=clean_token)
            .first()
        )
        if appointment is None:
            raise SalonFlowAPIException(
                detail="No appointment matches this booking token.",
                code="token_not_found",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        if not is_super_admin(request.user) and appointment.salon_id not in get_user_member_salon_ids(
            request.user
        ):
            raise PermissionDenied("You do not have permission to verify tokens for this salon.")

        return Response(AppointmentSerializer(appointment).data)


def _get_appointment_for_customer_or_member(request, pk) -> Appointment:
    appointment = get_object_or_404(
        Appointment.objects.select_related("salon", "staff", "service", "queue_entry"),
        pk=pk,
    )
    if user_is_salon_member(request.user, appointment.salon_id):
        return appointment
    if appointment.customer_id and appointment.customer_id == request.user.id:
        return appointment
    raise PermissionDenied("You do not have permission to modify this appointment.")


def _get_appointment_for_member_only(request, pk) -> Appointment:
    appointment = get_object_or_404(
        Appointment.objects.select_related("salon", "staff", "service", "queue_entry"),
        pk=pk,
    )
    if not user_is_salon_member(request.user, appointment.salon_id):
        raise PermissionDenied("Only salon staff or owners can perform this action.")
    return appointment


class AppointmentCancelView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        appointment = _get_appointment_for_customer_or_member(request, pk)
        serializer = AppointmentCancelSerializer(data=request.data or {})
        serializer.is_valid(raise_exception=True)
        updated = cancel_appointment(
            appointment=appointment,
            actor=request.user,
            reason=serializer.validated_data.get("reason", ""),
            request=request,
        )
        return Response(AppointmentSerializer(updated).data)


class AppointmentRescheduleView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        appointment = _get_appointment_for_customer_or_member(request, pk)
        serializer = AppointmentRescheduleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = reschedule_appointment(
            appointment=appointment,
            actor=request.user,
            new_start_at=serializer.validated_data["start_at"],
            new_staff_id=serializer.validated_data.get("staff_id"),
            request=request,
        )
        return Response(AppointmentSerializer(updated).data)


class AppointmentCheckInView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        appointment = _get_appointment_for_member_only(request, pk)
        serializer = AppointmentCheckInSerializer(data=request.data or {})
        serializer.is_valid(raise_exception=True)
        updated = check_in_appointment(
            appointment=appointment,
            actor=request.user,
            add_to_queue=serializer.validated_data.get("add_to_queue", False),
            request=request,
        )
        return Response(AppointmentSerializer(updated).data)


class AppointmentStartView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        appointment = _get_appointment_for_member_only(request, pk)
        updated = start_appointment(
            appointment=appointment,
            actor=request.user,
            request=request,
        )
        return Response(AppointmentSerializer(updated).data)


class AppointmentCompleteView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        appointment = _get_appointment_for_member_only(request, pk)
        updated = complete_appointment(
            appointment=appointment,
            actor=request.user,
            request=request,
        )
        return Response(AppointmentSerializer(updated).data)


def _normalize_phone_digits(raw_phone: str) -> str:
    return re.sub(r"\D", "", str(raw_phone or ""))


def _find_guest_appointment(booking_token: str, customer_phone: str) -> Appointment:
    token_clean = str(booking_token or "").strip()
    phone_digits = _normalize_phone_digits(customer_phone)
    if not token_clean or len(phone_digits) < 7:
        raise SalonFlowAPIException(
            detail="No booking matches that token and phone number.",
            code="booking_not_found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    appointment = (
        Appointment.objects.select_related("salon", "staff", "service", "queue_entry")
        .filter(booking_token__iexact=token_clean)
        .first()
    )
    if appointment is None:
        raise SalonFlowAPIException(
            detail="No booking matches that token and phone number.",
            code="booking_not_found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    stored_digits = _normalize_phone_digits(appointment.customer_phone)
    # Match last 10 digits if both have >=10 digits, otherwise exact normalized digits
    a = stored_digits[-10:] if len(stored_digits) >= 10 else stored_digits
    b = phone_digits[-10:] if len(phone_digits) >= 10 else phone_digits
    if not a or not hmac.compare_digest(a, b):
        raise SalonFlowAPIException(
            detail="No booking matches that token and phone number.",
            code="booking_not_found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    return appointment


class GuestAppointmentLookupView(APIView):
    """
    Allows customers WITHOUT an account to look up their own booking using
    BOTH the opaque booking_token and the matching phone number.
    """

    permission_classes = [AllowAny]
    throttle_scope = "booking"

    def post(self, request):
        serializer = GuestLookupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        appointment = _find_guest_appointment(
            serializer.validated_data["booking_token"],
            serializer.validated_data["customer_phone"],
        )
        return Response(AppointmentSerializer(appointment).data)


class GuestAppointmentCancelView(APIView):
    """
    Allows customers WITHOUT an account to cancel their own booking using
    BOTH the opaque booking_token and the matching phone number.
    """

    permission_classes = [AllowAny]
    throttle_scope = "booking"

    def post(self, request):
        serializer = GuestCancelSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        appointment = _find_guest_appointment(
            serializer.validated_data["booking_token"],
            serializer.validated_data["customer_phone"],
        )
        updated = cancel_appointment(
            appointment=appointment,
            actor=None,
            reason=serializer.validated_data.get("reason", ""),
            request=request,
        )
        return Response(AppointmentSerializer(updated).data)


class AppointmentNoShowView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        appointment = _get_appointment_for_member_only(request, pk)
        updated = mark_no_show_appointment(
            appointment=appointment,
            actor=request.user,
            request=request,
        )
        return Response(AppointmentSerializer(updated).data)
