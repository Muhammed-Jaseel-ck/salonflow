"""
Comprehensive SalonFlow Backend Test Suite covering ALL acceptance criteria:
- Simultaneous concurrency double-booking (ThreadPoolExecutor -> 1x 201 + 1x 409)
- Half-open interval boundary & overlap rules (12:00-12:40 + 12:40-13:20 allowed; 12:20-13:00 409)
- Cancelled/rejected appointments release slots immediately
- Duration snapshot immutability when service duration changes
- Actual service progress & overrun delay protection (no auto-complete; blocks live slots; public-safe note)
- Past slots disappear from availability automatically
- Schedule closed weekdays, breaks, approved vs rejected leave, timezone/midnight/DST edge cases
- Multi-tenant isolation & RBAC (zero IDOR across Salon A vs Salon B, Customer A vs B, 401 on unauth QR check-in, pending salon unbookable)
- Public daily summary accuracy & zero PII guarantee
- Attendance rules (duplicate open 409, checkout without open 400, server UTC timestamp authority, audited owner correction)
- Queue lifecycle, PII separation, and notification resilience (provider exception marks failed without rolling back booking)
- Super admin workflow, P&L calculation, and OpenAPI schema generation
"""

from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, time, timedelta, timezone as dt_timezone
from decimal import Decimal
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.db import connections
from django.utils import timezone
import pytest
from rest_framework.test import APIClient

from apps.accounts.models import SalonMembership, StaffProfile, User
from apps.analytics.models import SalonExpense
from apps.appointments.models import Appointment
from apps.attendance.models import Attendance, LeaveRequest
from apps.common.models import AuditLog
from apps.notifications.models import Notification
from apps.notifications.services import BaseNotificationProvider
from apps.queue_management.models import QueueEntry
from apps.salons.models import Salon
from apps.scheduling.models import ScheduleBreak, WorkingHours
from apps.scheduling.services import DELAY_PUBLIC_NOTE, calculate_availability
from apps.services.models import Service, StaffService
from apps.subscriptions.models import Subscription


IST = ZoneInfo("Asia/Kolkata")


def auth_client(user: User) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client


def create_tenant_fixture(slug_suffix="a", tz="Asia/Kolkata", approval_status=Salon.ApprovalStatus.APPROVED):
    owner = User.objects.create_user(
        email=f"owner-{slug_suffix}@test.demo",
        password="Password#2026",
        name=f"Owner {slug_suffix.upper()}",
        phone=f"+9199000100{slug_suffix}",
        role=User.Role.SALON_OWNER,
    )
    staff_user = User.objects.create_user(
        email=f"staff-{slug_suffix}@test.demo",
        password="Password#2026",
        name=f"Staff {slug_suffix.upper()}",
        phone=f"+9199000200{slug_suffix}",
        role=User.Role.STAFF,
    )
    salon = Salon.objects.create(
        owner=owner,
        name=f"Salon {slug_suffix.upper()}",
        slug=f"salon-{slug_suffix}",
        timezone=tz,
        approval_status=approval_status,
        is_active=True,
        slot_increment_minutes=20,
        buffer_minutes=0,
        cancellation_cutoff_minutes=60,
    )
    Subscription.objects.create(salon=salon, plan=Subscription.Plan.PRO, status=Subscription.Status.ACTIVE)
    SalonMembership.objects.create(user=owner, salon=salon, role=SalonMembership.Role.OWNER, is_active=True)
    SalonMembership.objects.create(user=staff_user, salon=salon, role=SalonMembership.Role.STAFF, is_active=True)

    staff = StaffProfile.objects.create(
        user=staff_user,
        salon=salon,
        display_name=f"Barber {slug_suffix.upper()}",
        job_title="Master Barber",
        is_active=True,
        booking_eligible=True,
        commission_rate=Decimal("25.00"),
    )
    service = Service.objects.create(
        salon=salon,
        name="Skin Fade",
        category="cuts",
        price=Decimal("200.00"),
        duration_minutes=40,
        is_active=True,
    )
    StaffService.objects.create(staff=staff, service=service)
    for wd in range(7):
        WorkingHours.objects.create(
            salon=salon,
            staff=None,
            weekday=wd,
            open_time=time(9, 0),
            close_time=time(20, 0),
            is_closed=False,
        )
    return {
        "owner": owner,
        "staff_user": staff_user,
        "salon": salon,
        "staff": staff,
        "service": service,
    }


def next_future_date(days=3) -> date:
    return timezone.now().astimezone(IST).date() + timedelta(days=days)


def ist_dt(d: date, hh: int, mm: int) -> datetime:
    return datetime.combine(d, time(hh, mm), tzinfo=IST).astimezone(dt_timezone.utc)


# ---------------------------------------------------------------------------
# 1. SIMULTANEOUS CONCURRENCY DOUBLE-BOOKING TEST
# ---------------------------------------------------------------------------
@pytest.mark.django_db(transaction=True)
def test_concurrent_double_booking_returns_one_201_and_one_409():
    tenant = create_tenant_fixture("conc")
    c1 = User.objects.create_user(
        email="c1-conc@test.demo", password="Password#2026", name="Cust One", phone="9991110001"
    )
    c2 = User.objects.create_user(
        email="c2-conc@test.demo", password="Password#2026", name="Cust Two", phone="9991110002"
    )

    target_start = ist_dt(next_future_date(4), 12, 0).isoformat()

    def attempt_booking(user):
        connections.close_all()
        try:
            client = auth_client(user)
            resp = client.post(
                "/api/appointments/",
                {
                    "salon_id": tenant["salon"].id,
                    "service_id": tenant["service"].id,
                    "staff_id": tenant["staff"].id,
                    "start_at": target_start,
                },
                format="json",
            )
            return resp.status_code, resp.json()
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(attempt_booking, c1)
        f2 = pool.submit(attempt_booking, c2)
        results = [f1.result(), f2.result()]

    statuses = sorted([r[0] for r in results])
    assert statuses == [201, 409], f"Expected [201, 409], got {results}"

    conflict_payload = next(r[1] for r in results if r[0] == 409)
    assert conflict_payload["code"] == "slot_unavailable"
    assert (
        Appointment.objects.filter(
            staff=tenant["staff"], status__in=Appointment.BLOCKING_STATUSES
        ).count()
        == 1
    )


# ---------------------------------------------------------------------------
# 2. BOUNDARY, OVERLAP & CANCELLATION RELEASE TESTS
# ---------------------------------------------------------------------------
@pytest.mark.django_db
def test_boundary_adjacency_overlap_and_cancel_release():
    tenant = create_tenant_fixture("bound")
    customer = User.objects.create_user(
        email="cust-bound@test.demo", password="Password#2026", name="Arjun", phone="9991112222"
    )
    client = auth_client(customer)
    d = next_future_date(3)

    # Book 12:00 - 12:40 (40m) -> 201
    r1 = client.post(
        "/api/appointments/",
        {
            "salon_id": tenant["salon"].id,
            "service_id": tenant["service"].id,
            "staff_id": tenant["staff"].id,
            "start_at": ist_dt(d, 12, 0).isoformat(),
        },
        format="json",
    )
    assert r1.status_code == 201
    appt1_id = r1.json()["id"]

    # Adjacent 12:40 - 13:20 -> BOTH succeed (201)
    r2 = client.post(
        "/api/appointments/",
        {
            "salon_id": tenant["salon"].id,
            "service_id": tenant["service"].id,
            "staff_id": tenant["staff"].id,
            "start_at": ist_dt(d, 12, 40).isoformat(),
        },
        format="json",
    )
    assert r2.status_code == 201

    # Partial overlap 12:20 - 13:00 -> 409
    r_overlap = client.post(
        "/api/appointments/",
        {
            "salon_id": tenant["salon"].id,
            "service_id": tenant["service"].id,
            "staff_id": tenant["staff"].id,
            "start_at": ist_dt(d, 12, 20).isoformat(),
        },
        format="json",
    )
    assert r_overlap.status_code == 409
    assert r_overlap.json()["code"] == "slot_unavailable"

    # Cancel first appointment -> slot 12:00 - 12:40 becomes bookable again
    r_cancel = client.post(
        f"/api/appointments/{appt1_id}/cancel/",
        {"reason": "Change of plans"},
        format="json",
    )
    assert r_cancel.status_code == 200
    assert r_cancel.json()["status"] == "cancelled"

    r_rebook = client.post(
        "/api/appointments/",
        {
            "salon_id": tenant["salon"].id,
            "service_id": tenant["service"].id,
            "staff_id": tenant["staff"].id,
            "start_at": ist_dt(d, 12, 0).isoformat(),
        },
        format="json",
    )
    assert r_rebook.status_code == 201

    # Rejected appointment also does NOT block re-booking
    Appointment.objects.filter(pk=r_rebook.json()["id"]).update(
        status=Appointment.Status.REJECTED
    )
    r_rebook_after_reject = client.post(
        "/api/appointments/",
        {
            "salon_id": tenant["salon"].id,
            "service_id": tenant["service"].id,
            "staff_id": tenant["staff"].id,
            "start_at": ist_dt(d, 12, 0).isoformat(),
        },
        format="json",
    )
    assert r_rebook_after_reject.status_code == 201


# ---------------------------------------------------------------------------
# 3. DURATION SNAPSHOT IMMUTABILITY TEST
# ---------------------------------------------------------------------------
@pytest.mark.django_db
def test_duration_snapshot_immutability_on_service_update():
    tenant = create_tenant_fixture("snap")
    customer = User.objects.create_user(
        email="cust-snap@test.demo", password="Password#2026", name="Snap Cust", phone="9991113333"
    )
    d = next_future_date(3)
    start1 = ist_dt(d, 10, 0)

    r1 = auth_client(customer).post(
        "/api/appointments/",
        {
            "salon_id": tenant["salon"].id,
            "service_id": tenant["service"].id,
            "staff_id": tenant["staff"].id,
            "start_at": start1.isoformat(),
        },
        format="json",
    )
    assert r1.status_code == 201
    appt1 = Appointment.objects.get(pk=r1.json()["id"])
    assert appt1.duration_snapshot == 40
    assert appt1.end_at == start1 + timedelta(minutes=40)

    # Owner edits service duration from 40 -> 60 minutes (and price 200 -> 260)
    r_patch = auth_client(tenant["owner"]).patch(
        f"/api/services/{tenant['service'].id}/",
        {"duration_minutes": 60, "price": "260.00"},
        format="json",
    )
    assert r_patch.status_code == 200
    assert AuditLog.objects.filter(
        salon=tenant["salon"], action="service.updated"
    ).exists()

    # Historical appointment MUST preserve duration_snapshot == 40 and original end_at
    appt1.refresh_from_db()
    assert appt1.duration_snapshot == 40
    assert appt1.price_snapshot == Decimal("200.00")
    assert appt1.end_at == start1 + timedelta(minutes=40)

    # New booking uses updated 60-minute duration
    start2 = ist_dt(d, 14, 0)
    r2 = auth_client(customer).post(
        "/api/appointments/",
        {
            "salon_id": tenant["salon"].id,
            "service_id": tenant["service"].id,
            "staff_id": tenant["staff"].id,
            "start_at": start2.isoformat(),
        },
        format="json",
    )
    assert r2.status_code == 201
    appt2 = Appointment.objects.get(pk=r2.json()["id"])
    assert appt2.duration_snapshot == 60
    assert appt2.price_snapshot == Decimal("260.00")
    assert appt2.end_at == start2 + timedelta(minutes=60)


# ---------------------------------------------------------------------------
# 4. ACTUAL SERVICE PROGRESS, OVERRUN DELAY & PAST SLOTS TEST
# ---------------------------------------------------------------------------
@pytest.mark.django_db
def test_actual_service_progress_overrun_delay_and_past_slots():
    tenant = create_tenant_fixture("delay")
    d = date(2027, 2, 10)
    fake_now = ist_dt(d, 12, 10)

    # Confirmed appointment whose scheduled end_at is already in the past (11:00-11:40)
    past_confirmed = Appointment.objects.create(
        salon=tenant["salon"],
        customer_name="Secret Guest One",
        customer_phone="9000000001",
        staff=tenant["staff"],
        service=tenant["service"],
        start_at=ist_dt(d, 11, 0),
        end_at=ist_dt(d, 11, 40),
        duration_snapshot=40,
        price_snapshot=Decimal("200.00"),
        status=Appointment.Status.CONFIRMED,
    )

    # Active in_progress appointment running PAST its scheduled end_at (11:20-12:00; now is 12:10)
    overrun_appt = Appointment.objects.create(
        salon=tenant["salon"],
        customer_name="Private Delayed VIP",
        customer_phone="9000000002",
        staff=tenant["staff"],
        service=tenant["service"],
        start_at=ist_dt(d, 11, 20),
        end_at=ist_dt(d, 12, 0),
        duration_snapshot=40,
        price_snapshot=Decimal("200.00"),
        status=Appointment.Status.IN_PROGRESS,
        actual_started_at=ist_dt(d, 11, 45),
    )

    avail = calculate_availability(
        salon=tenant["salon"],
        service=tenant["service"],
        date_obj=d,
        staff=tenant["staff"],
        now_utc=fake_now,
    )

    # Neither appointment was auto-marked completed
    past_confirmed.refresh_from_db()
    overrun_appt.refresh_from_db()
    assert past_confirmed.status == Appointment.Status.CONFIRMED
    assert overrun_appt.status == Appointment.Status.IN_PROGRESS

    # Past slots (< 12:10) AND immediate overrun slot (12:20) are blocked; slots >= 12:40 are open
    slot_starts = [s["start"] for s in avail["slots"]]
    assert "11:00" not in slot_starts
    assert "12:00" not in slot_starts
    assert "12:20" not in slot_starts
    assert "12:40" in slot_starts

    # Public-safe delay note present, ZERO customer PII leaked
    assert DELAY_PUBLIC_NOTE in avail["notes"]
    serialized = str(avail)
    assert "Private Delayed VIP" not in serialized
    assert "Secret Guest One" not in serialized
    assert "9000000002" not in serialized


# ---------------------------------------------------------------------------
# 5. SCHEDULE, BREAK, LEAVE & TIMEZONE EDGE-CASE TESTS
# ---------------------------------------------------------------------------
@pytest.mark.django_db
def test_closed_day_break_leave_and_timezone_boundaries():
    tenant = create_tenant_fixture("sched", tz="America/New_York")
    ny = ZoneInfo("America/New_York")
    # Pick a DST spring-forward Monday in New York (2027-03-15, day after DST transition)
    d = date(2027, 3, 15)
    now_early = datetime.combine(d, time(7, 0), tzinfo=ny).astimezone(dt_timezone.utc)

    # Closed weekday -> 0 slots
    WorkingHours.objects.filter(salon=tenant["salon"], weekday=d.weekday()).update(
        is_closed=True, open_time=None, close_time=None
    )
    res_closed = calculate_availability(
        tenant["salon"], tenant["service"], d, now_utc=now_early
    )
    assert res_closed["slots"] == []

    # Re-open 09:00-13:00 NY time
    WorkingHours.objects.filter(salon=tenant["salon"], weekday=d.weekday()).update(
        is_closed=False, open_time=time(9, 0), close_time=time(13, 0)
    )

    # Add break 10:00-11:00 NY time
    ScheduleBreak.objects.create(
        salon=tenant["salon"],
        staff=tenant["staff"],
        start_at=datetime.combine(d, time(10, 0), tzinfo=ny).astimezone(dt_timezone.utc),
        end_at=datetime.combine(d, time(11, 0), tzinfo=ny).astimezone(dt_timezone.utc),
        reason="Team lunch",
    )
    res_break = calculate_availability(
        tenant["salon"], tenant["service"], d, now_utc=now_early
    )
    starts = [s["start"] for s in res_break["slots"]]
    assert "09:00" in starts
    assert "09:40" not in starts  # 09:40-10:20 overlaps 10:00-11:00 break
    assert "10:00" not in starts
    assert "11:00" in starts

    # Rejected leave does NOT block availability
    leave = LeaveRequest.objects.create(
        salon=tenant["salon"],
        staff=tenant["staff"],
        start_date=d,
        end_date=d,
        reason="Errand",
        status=LeaveRequest.Status.REJECTED,
    )
    res_rejected_leave = calculate_availability(
        tenant["salon"], tenant["service"], d, now_utc=now_early
    )
    assert len(res_rejected_leave["slots"]) > 0

    # Approved leave immediately blocks availability
    leave.status = LeaveRequest.Status.APPROVED
    leave.save(update_fields=["status"])
    res_approved_leave = calculate_availability(
        tenant["salon"], tenant["service"], d, now_utc=now_early
    )
    assert res_approved_leave["slots"] == []


# ---------------------------------------------------------------------------
# 6. MULTI-TENANT ISOLATION & RBAC (IDOR) TESTS
# ---------------------------------------------------------------------------
@pytest.mark.django_db
def test_multi_tenant_isolation_rbac_and_pending_salon_guard():
    salon_a = create_tenant_fixture("isoa")
    salon_b = create_tenant_fixture("isob")
    pending_salon = create_tenant_fixture(
        "pend", approval_status=Salon.ApprovalStatus.PENDING
    )

    cust_a = User.objects.create_user(
        email="custa@test.demo", password="Password#2026", name="Cust A", phone="9990001111"
    )
    cust_b = User.objects.create_user(
        email="custb@test.demo", password="Password#2026", name="Cust B", phone="9990002222"
    )

    d = next_future_date(3)
    # Create Salon B appointment, queue entry, attendance, expense
    appt_b = Appointment.objects.create(
        salon=salon_b["salon"],
        customer=cust_b,
        customer_name="Cust B",
        customer_phone="9990002222",
        staff=salon_b["staff"],
        service=salon_b["service"],
        start_at=ist_dt(d, 11, 0),
        end_at=ist_dt(d, 11, 40),
        duration_snapshot=40,
        price_snapshot=Decimal("200.00"),
    )
    q_b = QueueEntry.objects.create(
        salon=salon_b["salon"],
        customer_name="Walkin B",
        customer_phone="9990009999",
        queue_date=d,
        queue_number=1,
    )
    att_b = Attendance.objects.create(
        salon=salon_b["salon"],
        staff=salon_b["staff"],
        work_date=d,
        check_in_at=ist_dt(d, 9, 0),
    )
    exp_b = SalonExpense.objects.create(
        salon=salon_b["salon"],
        category=SalonExpense.Category.RENT,
        title="B Rent",
        amount=Decimal("5000.00"),
        expense_date=d,
        created_by=salon_b["owner"],
    )

    owner_a_client = auth_client(salon_a["owner"])
    # Salon A owner attempting cross-tenant reads/mutations on Salon B -> 403/404
    assert owner_a_client.patch(
        f"/api/services/{salon_b['service'].id}/", {"price": "1.00"}, format="json"
    ).status_code in (403, 404)
    assert owner_a_client.delete(f"/api/services/{salon_b['service'].id}/").status_code in (403, 404)
    assert owner_a_client.get(f"/api/salons/{salon_b['salon'].id}/appointments/").status_code in (403, 404)
    assert owner_a_client.post(f"/api/appointments/{appt_b.id}/check-in/").status_code in (403, 404)
    assert owner_a_client.post(f"/api/queue/{q_b.id}/call/").status_code in (403, 404)
    assert owner_a_client.patch(
        f"/api/attendance/{att_b.id}/correct/",
        {"correction_reason": "IDOR attempt", "status": "absent"},
        format="json",
    ).status_code in (403, 404)
    assert owner_a_client.get(f"/api/salons/{salon_b['salon'].id}/expenses/").status_code in (403, 404)
    assert owner_a_client.delete(
        f"/api/salons/{salon_b['salon'].id}/expenses/{exp_b.id}/"
    ).status_code in (403, 404)

    # Customer A cannot cancel Customer B's appointment
    assert auth_client(cust_a).post(
        f"/api/appointments/{appt_b.id}/cancel/", {"reason": "Hijack"}, format="json"
    ).status_code == 403

    # Unauthenticated staff QR attendance check-in -> strictly 401 Unauthorized
    anon = APIClient()
    r_unauth_qr = anon.post(
        "/api/attendance/check-in/",
        {
            "salon_id": salon_a["salon"].id,
            "source": "qr",
            "qr_token": salon_a["salon"].attendance_qr_secret,
        },
        format="json",
    )
    assert r_unauth_qr.status_code == 401

    # Pending salon CANNOT be publicly booked
    r_pending = auth_client(cust_a).post(
        "/api/appointments/",
        {
            "salon_id": pending_salon["salon"].id,
            "service_id": pending_salon["service"].id,
            "staff_id": pending_salon["staff"].id,
            "start_at": ist_dt(d, 11, 0).isoformat(),
        },
        format="json",
    )
    assert r_pending.status_code == 400
    assert r_pending.json()["code"] == "salon_not_approved"


# ---------------------------------------------------------------------------
# 7. DAILY SUMMARY PRIVACY & ACCURACY TEST
# ---------------------------------------------------------------------------
@pytest.mark.django_db
def test_daily_summary_accuracy_and_zero_pii():
    tenant = create_tenant_fixture("sum")
    d = next_future_date(2)

    Appointment.objects.create(
        salon=tenant["salon"],
        customer_name="Top Secret Customer",
        customer_phone="+91-99887-76655",
        customer_email="secret.vip@private.io",
        staff=tenant["staff"],
        service=tenant["service"],
        start_at=ist_dt(d, 10, 0),
        end_at=ist_dt(d, 10, 40),
        duration_snapshot=40,
        price_snapshot=Decimal("200.00"),
        status=Appointment.Status.CONFIRMED,
    )
    QueueEntry.objects.create(
        salon=tenant["salon"],
        customer_name="Queue Secret Guest",
        customer_phone="+91-77665-54433",
        service=tenant["service"],
        queue_date=d,
        queue_number=1,
        status=QueueEntry.Status.WAITING,
    )
    QueueEntry.objects.create(
        salon=tenant["salon"],
        customer_name="Serving Secret Guest",
        customer_phone="+91-66554-43322",
        service=tenant["service"],
        assigned_staff=tenant["staff"],
        queue_date=d,
        queue_number=2,
        status=QueueEntry.Status.SERVING,
        started_at=timezone.now() - timedelta(minutes=5),
    )

    resp = APIClient().get(
        f"/api/salons/{tenant['salon'].slug}/daily-summary/?date={d.isoformat()}"
    )
    assert resp.status_code == 200
    body = resp.json()

    assert body["total_scheduled_appointments"] == 1
    assert body["waiting_customers"] == 1
    assert body["serving_customers"] == 1
    assert body["barbers_on_duty"] == 1
    assert body["available_slots"] > 0
    assert body["is_estimate"] is True
    assert isinstance(body["estimated_wait_minutes"], int)

    raw_text = str(body)
    for forbidden in (
        "Top Secret Customer",
        "99887",
        "secret.vip@private.io",
        "Queue Secret Guest",
        "Serving Secret Guest",
        "77665",
        "66554",
    ):
        assert forbidden not in raw_text


# ---------------------------------------------------------------------------
# 8. ATTENDANCE RULES & AUDIT LOG TEST
# ---------------------------------------------------------------------------
@pytest.mark.django_db
def test_attendance_rules_server_timestamps_and_audited_correction():
    tenant = create_tenant_fixture("att")
    staff_client = auth_client(tenant["staff_user"])
    owner_client = auth_client(tenant["owner"])

    # Check-out without open check-in -> 400
    r_no_open = staff_client.post(
        "/api/attendance/check-out/",
        {"salon_id": tenant["salon"].id},
        format="json",
    )
    assert r_no_open.status_code == 400

    # Invalid QR token -> 400
    r_bad_qr = staff_client.post(
        "/api/attendance/check-in/",
        {"salon_id": tenant["salon"].id, "source": "qr", "qr_token": "wrong-token"},
        format="json",
    )
    assert r_bad_qr.status_code == 400

    # Valid QR check-in attempting to spoof check_in_at -> client timestamp ignored!
    spoofed_time = "2020-01-01T00:00:00Z"
    before_now = timezone.now() - timedelta(seconds=5)
    r_in = staff_client.post(
        "/api/attendance/check-in/",
        {
            "salon_id": tenant["salon"].id,
            "source": "qr",
            "qr_token": tenant["salon"].attendance_qr_secret,
            "check_in_at": spoofed_time,
        },
        format="json",
    )
    assert r_in.status_code == 201
    att_id = r_in.json()["id"]
    att_obj = Attendance.objects.get(pk=att_id)
    assert att_obj.check_in_at >= before_now
    assert att_obj.check_in_at.year >= 2026

    # Duplicate open check-in -> 409 Conflict
    r_dup = staff_client.post(
        "/api/attendance/check-in/",
        {"salon_id": tenant["salon"].id, "source": "manual"},
        format="json",
    )
    assert r_dup.status_code == 409

    # Valid check-out -> 200
    r_out = staff_client.post(
        "/api/attendance/check-out/",
        {"salon_id": tenant["salon"].id},
        format="json",
    )
    assert r_out.status_code == 200
    assert r_out.json()["check_out_at"] is not None

    # Owner correction without reason -> 400
    r_corr_no_reason = owner_client.patch(
        f"/api/attendance/{att_id}/correct/",
        {"status": "present", "correction_reason": ""},
        format="json",
    )
    assert r_corr_no_reason.status_code == 400

    # Owner correction with reason -> 200 + AuditLog created
    r_corr = owner_client.patch(
        f"/api/attendance/{att_id}/correct/",
        {"status": "half_day", "correction_reason": "Approved early afternoon departure"},
        format="json",
    )
    assert r_corr.status_code == 200
    assert r_corr.json()["status"] == "half_day"
    audit = AuditLog.objects.filter(
        salon=tenant["salon"], action="attendance.corrected", target_id=str(att_id)
    ).first()
    assert audit is not None
    assert audit.after_data["status"] == "half_day"


# ---------------------------------------------------------------------------
# 9. QUEUE LIFECYCLE & NOTIFICATION RESILIENCE TESTS
# ---------------------------------------------------------------------------
class FailingProvider(BaseNotificationProvider):
    name = "failing_mock"

    def send(self, notification):
        raise RuntimeError("Simulated downstream SMS/Email outage")


@pytest.mark.django_db(transaction=True)
def test_queue_lifecycle_and_notification_provider_failure_resilience():
    tenant = create_tenant_fixture("qn")
    customer = User.objects.create_user(
        email="cust-qn@test.demo", password="Password#2026", name="Queue Cust", phone="9994445555"
    )
    owner_client = auth_client(tenant["owner"])
    d = next_future_date(3)

    # Booking MUST succeed (201) even if notification provider throws an exception!
    with patch(
        "apps.notifications.services.get_notification_provider",
        return_value=FailingProvider(),
    ):
        r_book = auth_client(customer).post(
            "/api/appointments/",
            {
                "salon_id": tenant["salon"].id,
                "service_id": tenant["service"].id,
                "staff_id": tenant["staff"].id,
                "start_at": ist_dt(d, 15, 0).isoformat(),
            },
            format="json",
        )
    assert r_book.status_code == 201
    notif = Notification.objects.filter(
        salon=tenant["salon"], event_type=Notification.EventType.BOOKING_CONFIRMED
    ).first()
    assert notif is not None
    assert notif.delivery_status == Notification.DeliveryStatus.FAILED
    assert "Simulated downstream" in notif.error_message

    # Owner retries failed notification -> recovers to SENT
    r_retry = owner_client.post(f"/api/notifications/{notif.id}/retry/")
    assert r_retry.status_code == 200
    assert r_retry.json()["delivery_status"] == "sent"
    assert r_retry.json()["retry_count"] == 1

    # Queue join + public vs private PII separation + progression transitions
    r_join = owner_client.post(
        f"/api/queue/{tenant['salon'].id}/join/",
        {
            "customer_name": "Walkin Private Name",
            "customer_phone": "+91-91234-56789",
            "service_id": tenant["service"].id,
            "assigned_staff_id": tenant["staff"].id,
        },
        format="json",
    )
    assert r_join.status_code == 201
    entry_id = r_join.json()["id"]

    # Public GET hides customer_name and customer_phone
    pub_q = APIClient().get(f"/api/queue/{tenant['salon'].id}/").json()
    assert pub_q["waiting_count"] == 1
    assert "customer_name" not in pub_q["entries"][0]
    assert "Walkin Private Name" not in str(pub_q)

    # Owner GET sees full customer_name and customer_phone
    priv_q = owner_client.get(f"/api/queue/{tenant['salon'].id}/").json()
    assert priv_q["entries"][0]["customer_name"] == "Walkin Private Name"

    # Progression: call -> start -> complete
    assert owner_client.post(f"/api/queue/{entry_id}/call/").json()["status"] == "called"
    assert owner_client.post(f"/api/queue/{entry_id}/start/").json()["status"] == "serving"
    assert owner_client.post(f"/api/queue/{entry_id}/complete/").json()["status"] == "completed"


# ---------------------------------------------------------------------------
# 10. SUPER ADMIN, P&L ANALYTICS & OPENAPI SCHEMA TESTS
# ---------------------------------------------------------------------------
@pytest.mark.django_db
def test_super_admin_pnl_and_openapi_schema():
    admin_user = User.objects.create_superuser(
        email="super@test.demo", password="Password#2026", name="Super Admin"
    )
    pending = create_tenant_fixture("adm", approval_status=Salon.ApprovalStatus.PENDING)
    admin_client = auth_client(admin_user)

    r_overview = admin_client.get("/api/admin/overview/")
    assert r_overview.status_code == 200
    assert r_overview.json()["salons"]["pending"] >= 1

    r_approve = admin_client.post(f"/api/admin/salons/{pending['salon'].id}/approve/")
    assert r_approve.status_code == 200
    assert r_approve.json()["approval_status"] == "approved"
    assert AuditLog.objects.filter(
        salon=pending["salon"], action="salon.approved"
    ).exists()

    # Completed appointment + expense -> P&L accuracy
    d = next_future_date(1)
    Appointment.objects.create(
        salon=pending["salon"],
        customer_name="Paid Guest",
        customer_phone="9998887777",
        staff=pending["staff"],  # 25% commission
        service=pending["service"],  # 200.00
        start_at=ist_dt(d, 10, 0),
        end_at=ist_dt(d, 10, 40),
        duration_snapshot=40,
        price_snapshot=Decimal("200.00"),
        status=Appointment.Status.COMPLETED,
    )
    owner_client = auth_client(pending["owner"])
    r_exp = owner_client.post(
        f"/api/salons/{pending['salon'].id}/expenses/",
        {
            "category": "supplies",
            "title": "Pomade restock",
            "amount": "50.00",
            "expense_date": d.isoformat(),
        },
        format="json",
    )
    assert r_exp.status_code == 201

    r_pnl = owner_client.get(f"/api/salons/{pending['salon'].id}/profit-loss/")
    assert r_pnl.status_code == 200
    pnl = r_pnl.json()
    assert pnl["total_revenue"] == "200.00"
    assert pnl["total_commissions"] == "50.00"
    assert pnl["total_expenses"] == "50.00"
    assert pnl["net_profit"] == "100.00"

    # OpenAPI schema endpoint works cleanly
    r_schema = APIClient().get("/api/schema/")
    assert r_schema.status_code == 200


# ---------------------------------------------------------------------------
# 11. GUEST (NO LOGIN / NO SIGNUP) BOOKING, LOOKUP & CANCEL TESTS
# ---------------------------------------------------------------------------
@pytest.mark.django_db
def test_guest_booking_lookup_and_cancel_without_auth():
    tenant = create_tenant_fixture("guest")
    anon = APIClient()
    d = next_future_date(3)
    start_iso = ist_dt(d, 13, 0).isoformat()

    # Guest booking without customer_name/phone -> 400
    r_missing = anon.post(
        "/api/appointments/",
        {
            "salon_id": tenant["salon"].id,
            "service_id": tenant["service"].id,
            "staff_id": tenant["staff"].id,
            "start_at": start_iso,
        },
        format="json",
    )
    assert r_missing.status_code == 400
    assert r_missing.json()["code"] == "missing_customer_details"

    # Valid guest booking -> 201 with customer_id = None
    r_book = anon.post(
        "/api/appointments/",
        {
            "salon_id": tenant["salon"].id,
            "service_id": tenant["service"].id,
            "staff_id": tenant["staff"].id,
            "start_at": start_iso,
            "customer_name": "Guest Walkin",
            "customer_phone": "+91 98765-43210",
        },
        format="json",
    )
    assert r_book.status_code == 201
    token = r_book.json()["booking_token"]
    assert r_book.json()["customer_id"] is None

    # Duplicate guest booking on same slot -> 409 Conflict
    r_dup = anon.post(
        "/api/appointments/",
        {
            "salon_id": tenant["salon"].id,
            "service_id": tenant["service"].id,
            "staff_id": tenant["staff"].id,
            "start_at": start_iso,
            "customer_name": "Second Guest",
            "customer_phone": "+91 90000-00000",
        },
        format="json",
    )
    assert r_dup.status_code == 409

    # Guest lookup with WRONG phone -> 404 (no PII leaked)
    r_wrong = anon.post(
        "/api/appointments/guest-lookup/",
        {"booking_token": token, "customer_phone": "1111111111"},
        format="json",
    )
    assert r_wrong.status_code == 404
    assert "Guest Walkin" not in str(r_wrong.json())

    # Guest lookup with MATCHING token + phone (different formatting) -> 200
    r_lookup = anon.post(
        "/api/appointments/guest-lookup/",
        {"booking_token": token.lower(), "customer_phone": "9876543210"},
        format="json",
    )
    assert r_lookup.status_code == 200
    assert r_lookup.json()["customer_name"] == "Guest Walkin"

    # Guest cancel releases the slot immediately -> rebooking succeeds (201)
    r_cancel = anon.post(
        "/api/appointments/guest-cancel/",
        {"booking_token": token, "customer_phone": "9876543210", "reason": "Running late"},
        format="json",
    )
    assert r_cancel.status_code == 200
    assert r_cancel.json()["status"] == "cancelled"

    r_rebook = anon.post(
        "/api/appointments/",
        {
            "salon_id": tenant["salon"].id,
            "service_id": tenant["service"].id,
            "staff_id": tenant["staff"].id,
            "start_at": start_iso,
            "customer_name": "Third Guest",
            "customer_phone": "9123456789",
        },
        format="json",
    )
    assert r_rebook.status_code == 201


# ---------------------------------------------------------------------------
# 12. REGRESSION: NON-NUMERIC ID GUARDS (400 NOT 500) & BATCHED QUEUE SNAPSHOT
# ---------------------------------------------------------------------------
@pytest.mark.django_db
def test_non_numeric_query_params_return_400_and_batched_queue_wait():
    tenant = create_tenant_fixture("reg")
    admin_user = User.objects.create_superuser(
        email="super-reg@test.demo", password="Password#2026", name="Super Reg"
    )
    owner_client = auth_client(tenant["owner"])
    staff_client = auth_client(tenant["staff_user"])
    admin_client = auth_client(admin_user)

    # All non-numeric ID params return clean 400 (never 500 ValueError)
    assert owner_client.get(f"/api/salons/{tenant['salon'].id}/appointments/?staff_id=not-an-id").status_code == 400
    assert staff_client.get("/api/attendance/my/?salon_id=abc").status_code == 400
    assert APIClient().get(f"/api/schedules/working-hours/?salon_id={tenant['salon'].id}&staff_id=abc").status_code == 400
    assert owner_client.get(f"/api/schedules/breaks/?salon_id={tenant['salon'].id}&staff_id=abc").status_code == 400
    assert owner_client.delete("/api/schedules/breaks/?id=abc").status_code == 400
    assert admin_client.patch("/api/admin/subscriptions/", {"id": "abc"}, format="json").status_code == 400

    # Batched queue snapshot computes accurate cumulative wait per waiting entry
    d = timezone.now().astimezone(IST).date()
    QueueEntry.objects.create(
        salon=tenant["salon"],
        customer_name="Guest One",
        service=tenant["service"],  # 40 min
        queue_date=d,
        queue_number=1,
        status=QueueEntry.Status.WAITING,
    )
    QueueEntry.objects.create(
        salon=tenant["salon"],
        customer_name="Guest Two",
        service=tenant["service"],  # 40 min
        queue_date=d,
        queue_number=2,
        status=QueueEntry.Status.WAITING,
    )
    resp = APIClient().get(f"/api/queue/{tenant['salon'].id}/")
    assert resp.status_code == 200
    data = resp.json()
    assert data["waiting_count"] == 2
    assert data["entries"][0]["estimated_wait_minutes"] == 0
    assert data["entries"][1]["estimated_wait_minutes"] == 40
    assert data["estimated_wait_minutes"] == 80
