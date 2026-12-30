"""
Idempotent demo seed command: `python manage.py seed_salonflow`

Seeds:
- 1 Super Admin (admin@salonflow.app)
- Salon #1 (Approved — Primary Showcase): Urban Cuts Barbershop (`urban-cuts`)
  matching existing frontend showcase services, working hours, and artisans
  (Marcus Hale, Julian Reid, Devon Brooks) with StaffService mappings,
  appointments, live queue entries, attendance records, and P&L expenses.
- Salon #2 (Approved — Second Tenant): Savile Grooming Lounge (`savile-grooming`)
- Salon #3 (Pending Approval): The Brass Chair Atelier (`the-brass-chair`)
"""

from datetime import datetime, time, timedelta, timezone as dt_timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import SalonMembership, StaffProfile, User
from apps.analytics.models import SalonExpense
from apps.appointments.models import Appointment
from apps.attendance.models import Attendance, LeaveRequest
from apps.queue_management.models import QueueEntry
from apps.salons.models import Salon
from apps.scheduling.models import WorkingHours
from apps.services.models import Service, StaffService
from apps.subscriptions.models import Subscription


URBAN_CUTS_SERVICES = [
    (
        "Classic Haircut",
        "cuts",
        "Timeless scissor-over-comb or clipper cut tailored to your natural growth, finished with a clean taper and crisp neck tidy.",
        Decimal("150.00"),
        30,
        1,
    ),
    (
        "Skin Fade",
        "cuts",
        "Seamless zero-to-crown graduation blended with pinpoint detail, sharp hairline sculpting, and textured matte styling.",
        Decimal("200.00"),
        40,
        2,
    ),
    (
        "Beard Trim",
        "beard",
        "Balanced beard shaping, crisp cheek and jawline definition, warm towel softening, and cedarwood conditioning oil.",
        Decimal("100.00"),
        20,
        3,
    ),
    (
        "Haircut + Beard",
        "beard",
        "Our signature full grooming session pairing a Classic Haircut or Skin Fade with a sculpted Beard Trim and steamed towel finish.",
        Decimal("250.00"),
        50,
        4,
    ),
    (
        "Hair Styling",
        "care",
        "Event-ready blow-dry direction, volume sculpting, and tailored hold using lightweight pomade, cream, or matte clay.",
        Decimal("120.00"),
        20,
        5,
    ),
    (
        "Head Massage",
        "care",
        "Slow, tension-releasing acupressure massage across scalp, temples, and neck with chilled eucalyptus tonic.",
        Decimal("150.00"),
        20,
        6,
    ),
    (
        "Hair Wash",
        "care",
        "Clarifying botanical shampoo, soothing scalp scrub, warm towel infusion, and revitalizing cool rinse.",
        Decimal("80.00"),
        15,
        7,
    ),
]

URBAN_CUTS_HOURS = {
    0: (time(9, 0), time(19, 30)),
    1: (time(9, 0), time(19, 30)),
    2: (time(9, 0), time(20, 0)),
    3: (time(9, 0), time(20, 0)),
    4: (time(9, 0), time(20, 30)),
    5: (time(8, 30), time(19, 0)),
    6: (time(10, 0), time(17, 0)),
}


def _upsert_user(*, email: str, password: str, name: str, phone: str, role: str, is_staff=False, is_superuser=False):
    user, created = User.objects.get_or_create(
        email=email.lower(),
        defaults={
            "name": name,
            "phone": phone,
            "role": role,
            "is_active": True,
            "is_staff": is_staff,
            "is_superuser": is_superuser,
        },
    )
    if created:
        user.set_password(password)
        user.save(update_fields=["password"])
    return user


class Command(BaseCommand):
    help = "Idempotently seed SalonFlow demo tenants, staff, services, appointments, queue, attendance, and P&L."

    @transaction.atomic
    def handle(self, *args, **options):
        now_utc = timezone.now()
        ist = ZoneInfo("Asia/Kolkata")
        today_ist = now_utc.astimezone(ist).date()
        yesterday_ist = today_ist - timedelta(days=1)
        tomorrow_ist = today_ist + timedelta(days=1)

        # 1. Super Admin
        _upsert_user(
            email="admin@salonflow.app",
            password="AdminPass#2026",
            name="SalonFlow Platform Admin",
            phone="+91-98000-00001",
            role=User.Role.SUPER_ADMIN,
            is_staff=True,
            is_superuser=True,
        )

        # 2. Salon #1 — Primary Showcase (Urban Cuts Barbershop)
        marcus_user = _upsert_user(
            email="owner@urbancuts.demo",
            password="UrbanOwner#2026",
            name="Marcus Hale",
            phone="+91-98201-55001",
            role=User.Role.SALON_OWNER,
        )
        julian_user = _upsert_user(
            email="julian@urbancuts.demo",
            password="StaffPass#2026",
            name="Julian Reid",
            phone="+91-98201-55002",
            role=User.Role.STAFF,
        )
        devon_user = _upsert_user(
            email="devon@urbancuts.demo",
            password="StaffPass#2026",
            name="Devon Brooks",
            phone="+91-98201-55003",
            role=User.Role.STAFF,
        )

        arjun_user = _upsert_user(
            email="arjun@customer.demo",
            password="Customer#2026",
            name="Arjun Patel",
            phone="+91-98111-11001",
            role=User.Role.CUSTOMER,
        )
        ryan_user = _upsert_user(
            email="ryan@customer.demo",
            password="Customer#2026",
            name="Ryan Torres",
            phone="+91-98111-11002",
            role=User.Role.CUSTOMER,
        )

        urban_cuts, _ = Salon.objects.update_or_create(
            slug="urban-cuts",
            defaults={
                "owner": marcus_user,
                "name": "Urban Cuts Barbershop",
                "tagline": "Sharp craft. Unhurried ritual.",
                "description": (
                    "Precision classic haircuts, seamless skin fades, hot-towel beard work, "
                    "and restorative head massages in a calm neighborhood barbershop."
                ),
                "address": "214 Mercer Avenue, Suite B, Downtown Arts District",
                "city": "Mumbai",
                "timezone": "Asia/Kolkata",
                "contact_phone": "(212) 555-0194",
                "contact_email": "hello@urbancutsbarbershop.com",
                "approval_status": Salon.ApprovalStatus.APPROVED,
                "is_active": True,
                "slot_increment_minutes": 15,
                "buffer_minutes": 0,
                "cancellation_cutoff_minutes": 60,
                "branding": {
                    "currencySymbol": "₹",
                    "bookingPrefix": "UC",
                    "established": "2018",
                    "theme": {
                        "forest": "#073B32",
                        "ivory": "#EDEFE5",
                        "gold": "#D6B66E",
                        "white": "#FFFFFF",
                        "charcoal": "#252A27",
                    },
                },
            },
        )

        Subscription.objects.update_or_create(
            salon=urban_cuts,
            defaults={
                "plan": Subscription.Plan.PRO,
                "status": Subscription.Status.ACTIVE,
                "billing_reference": "SF-SUB-URBAN-001",
            },
        )

        SalonMembership.objects.update_or_create(
            user=marcus_user,
            salon=urban_cuts,
            defaults={"role": SalonMembership.Role.OWNER, "is_active": True},
        )
        SalonMembership.objects.update_or_create(
            user=julian_user,
            salon=urban_cuts,
            defaults={"role": SalonMembership.Role.STAFF, "is_active": True},
        )
        SalonMembership.objects.update_or_create(
            user=devon_user,
            salon=urban_cuts,
            defaults={"role": SalonMembership.Role.STAFF, "is_active": True},
        )

        marcus_staff, _ = StaffProfile.objects.update_or_create(
            user=marcus_user,
            salon=urban_cuts,
            defaults={
                "display_name": "Marcus Hale",
                "job_title": "Founder & Master Barber",
                "bio": "Trained in traditional scissor-over-comb craft before opening Urban Cuts. Known for composed, long-lasting tapers and razor detail.",
                "avatar_url": "artisan-marcus",
                "is_active": True,
                "booking_eligible": True,
                "commission_rate": Decimal("20.00"),
            },
        )
        julian_staff, _ = StaffProfile.objects.update_or_create(
            user=julian_user,
            salon=urban_cuts,
            defaults={
                "display_name": "Julian Reid",
                "job_title": "Senior Barber & Stylist",
                "bio": "Specializes in seamless drop fades, modern textured crops, and natural volume styling tailored for effortless weekday upkeep.",
                "avatar_url": "artisan-julian",
                "is_active": True,
                "booking_eligible": True,
                "commission_rate": Decimal("35.00"),
            },
        )
        devon_staff, _ = StaffProfile.objects.update_or_create(
            user=devon_user,
            salon=urban_cuts,
            defaults={
                "display_name": "Devon Brooks",
                "job_title": "Barber & Beard Specialist",
                "bio": "Combines geometric beard sculpting with calm hospitality, turning every beard trim and scalp ritual into a true midweek reset.",
                "avatar_url": "artisan-devon",
                "is_active": True,
                "booking_eligible": True,
                "commission_rate": Decimal("35.00"),
            },
        )

        urban_services = {}
        for name, category, desc, price, duration, sort_order in URBAN_CUTS_SERVICES:
            srv, _ = Service.objects.update_or_create(
                salon=urban_cuts,
                name=name,
                defaults={
                    "category": category,
                    "description": desc,
                    "price": price,
                    "duration_minutes": duration,
                    "is_active": True,
                    "sort_order": sort_order,
                },
            )
            urban_services[name] = srv
            for member in (marcus_staff, julian_staff, devon_staff):
                StaffService.objects.get_or_create(staff=member, service=srv)

        for weekday, (open_t, close_t) in URBAN_CUTS_HOURS.items():
            WorkingHours.objects.update_or_create(
                salon=urban_cuts,
                staff=None,
                weekday=weekday,
                defaults={
                    "open_time": open_t,
                    "close_time": close_t,
                    "is_closed": False,
                },
            )

        # Idempotent Sample Appointments for Urban Cuts (keyed by fixed booking_tokens)
        completed_1_start = datetime.combine(yesterday_ist, time(11, 0), tzinfo=ist).astimezone(dt_timezone.utc)
        completed_2_start = datetime.combine(yesterday_ist, time(14, 0), tzinfo=ist).astimezone(dt_timezone.utc)
        upcoming_1_start = datetime.combine(tomorrow_ist, time(11, 0), tzinfo=ist).astimezone(dt_timezone.utc)
        upcoming_2_start = datetime.combine(tomorrow_ist, time(12, 30), tzinfo=ist).astimezone(dt_timezone.utc)

        seed_appointments = [
            (
                "SF-DEMO1001",
                arjun_user,
                "Arjun Patel",
                arjun_user.phone,
                arjun_user.email,
                marcus_staff,
                urban_services["Haircut + Beard"],
                completed_1_start,
                Appointment.Status.COMPLETED,
                "Regular bi-weekly fade and hot towel finish",
            ),
            (
                "SF-DEMO1002",
                ryan_user,
                "Ryan Torres",
                ryan_user.phone,
                ryan_user.email,
                julian_staff,
                urban_services["Skin Fade"],
                completed_2_start,
                Appointment.Status.COMPLETED,
                "Mid skin fade with textured crop",
            ),
            (
                "SF-DEMO1003",
                arjun_user,
                "Arjun Patel",
                arjun_user.phone,
                arjun_user.email,
                marcus_staff,
                urban_services["Skin Fade"],
                upcoming_1_start,
                Appointment.Status.CONFIRMED,
                "Prefer zero taper on sides",
            ),
            (
                "SF-DEMO1004",
                ryan_user,
                "Ryan Torres",
                ryan_user.phone,
                ryan_user.email,
                devon_staff,
                urban_services["Beard Trim"],
                upcoming_2_start,
                Appointment.Status.CONFIRMED,
                "Cedarwood oil finish",
            ),
        ]

        for token, cust, cname, cphone, cemail, stf, srv, start_dt, st_val, note in seed_appointments:
            end_dt = start_dt + timedelta(minutes=srv.duration_minutes)
            Appointment.objects.get_or_create(
                booking_token=token,
                defaults={
                    "salon": urban_cuts,
                    "customer": cust,
                    "customer_name": cname,
                    "customer_phone": cphone,
                    "customer_email": cemail,
                    "staff": stf,
                    "service": srv,
                    "start_at": start_dt,
                    "end_at": end_dt,
                    "duration_snapshot": srv.duration_minutes,
                    "price_snapshot": srv.price,
                    "status": st_val,
                    "checked_in_at": start_dt if st_val == Appointment.Status.COMPLETED else None,
                    "actual_started_at": start_dt if st_val == Appointment.Status.COMPLETED else None,
                    "actual_completed_at": end_dt if st_val == Appointment.Status.COMPLETED else None,
                    "notes": note,
                },
            )

        # Idempotent Live Queue entries for Urban Cuts today
        queue_seed = [
            (1, "Vikram Nair", "+91-98220-33001", urban_services["Classic Haircut"], marcus_staff, QueueEntry.Status.SERVING),
            (2, "Rohan Kulkarni", "+91-98220-33002", urban_services["Skin Fade"], julian_staff, QueueEntry.Status.WAITING),
            (3, "Kabir Verma", "+91-98220-33003", urban_services["Beard Trim"], devon_staff, QueueEntry.Status.WAITING),
        ]
        for qnum, qname, qphone, qsrv, qstaff, qstatus in queue_seed:
            QueueEntry.objects.get_or_create(
                salon=urban_cuts,
                queue_date=today_ist,
                queue_number=qnum,
                defaults={
                    "entry_source": QueueEntry.EntrySource.WALK_IN,
                    "customer_name": qname,
                    "customer_phone": qphone,
                    "service": qsrv,
                    "assigned_staff": qstaff,
                    "status": qstatus,
                    "started_at": now_utc - timedelta(minutes=10) if qstatus == QueueEntry.Status.SERVING else None,
                },
            )

        # Idempotent Attendance for today
        check_in_base = datetime.combine(today_ist, time(9, 5), tzinfo=ist).astimezone(dt_timezone.utc)
        for member in (marcus_staff, julian_staff):
            if not Attendance.objects.filter(salon=urban_cuts, staff=member, work_date=today_ist).exists():
                Attendance.objects.create(
                    salon=urban_cuts,
                    staff=member,
                    work_date=today_ist,
                    check_in_at=min(check_in_base, now_utc),
                    status=Attendance.Status.PRESENT,
                    source=Attendance.Source.QR,
                    notes="Morning QR shift check-in",
                )

        # Idempotent Pending Leave Request example
        leave_start = today_ist + timedelta(days=7)
        LeaveRequest.objects.get_or_create(
            salon=urban_cuts,
            staff=devon_staff,
            start_date=leave_start,
            end_date=leave_start + timedelta(days=1),
            defaults={
                "reason": "Family weekend travel",
                "status": LeaveRequest.Status.PENDING,
            },
        )

        # Idempotent P&L Expenses for Urban Cuts
        expenses_seed = [
            ("Grooming Oils & Steamed Linen Restock", SalonExpense.Category.SUPPLIES, Decimal("180.00"), yesterday_ist),
            ("Shop Utilities & Espresso Bar", SalonExpense.Category.UTILITIES, Decimal("120.00"), today_ist),
        ]
        for title, cat, amount, exp_date in expenses_seed:
            SalonExpense.objects.get_or_create(
                salon=urban_cuts,
                title=title,
                expense_date=exp_date,
                defaults={
                    "category": cat,
                    "amount": amount,
                    "notes": "Seeded operating expense",
                    "created_by": marcus_user,
                },
            )

        # 3. Salon #2 — Approved Second Tenant (Multi-Tenant Isolation)
        savile_owner = _upsert_user(
            email="owner@savile.demo",
            password="SavileOwner#2026",
            name="Rohan Kapoor",
            phone="+91-98300-66001",
            role=User.Role.SALON_OWNER,
        )
        savile_staff_user = _upsert_user(
            email="aarav@savile.demo",
            password="StaffPass#2026",
            name="Aarav Mehta",
            phone="+91-98300-66002",
            role=User.Role.STAFF,
        )

        savile_salon, _ = Salon.objects.update_or_create(
            slug="savile-grooming",
            defaults={
                "owner": savile_owner,
                "name": "Savile Grooming Lounge",
                "tagline": "Bespoke tailoring for hair & beard.",
                "description": "Independent luxury men's salon for executive cuts and grooming.",
                "address": "42 Pali Hill Road, Bandra West",
                "city": "Mumbai",
                "timezone": "Asia/Kolkata",
                "contact_phone": "+91-22-5550-8821",
                "contact_email": "concierge@savile.demo",
                "approval_status": Salon.ApprovalStatus.APPROVED,
                "is_active": True,
                "slot_increment_minutes": 15,
                "buffer_minutes": 5,
                "cancellation_cutoff_minutes": 60,
            },
        )
        Subscription.objects.update_or_create(
            salon=savile_salon,
            defaults={
                "plan": Subscription.Plan.STARTER,
                "status": Subscription.Status.ACTIVE,
                "billing_reference": "SF-SUB-SAVILE-002",
            },
        )
        SalonMembership.objects.update_or_create(
            user=savile_owner,
            salon=savile_salon,
            defaults={"role": SalonMembership.Role.OWNER, "is_active": True},
        )
        SalonMembership.objects.update_or_create(
            user=savile_staff_user,
            salon=savile_salon,
            defaults={"role": SalonMembership.Role.STAFF, "is_active": True},
        )
        savile_staff, _ = StaffProfile.objects.update_or_create(
            user=savile_staff_user,
            salon=savile_salon,
            defaults={
                "display_name": "Aarav Mehta",
                "job_title": "Lead Stylist",
                "bio": "Executive scissor styling and hot-towel beard design.",
                "is_active": True,
                "booking_eligible": True,
                "commission_rate": Decimal("30.00"),
            },
        )
        savile_srv, _ = Service.objects.update_or_create(
            salon=savile_salon,
            name="Executive Scissor Cut",
            defaults={
                "category": "cuts",
                "description": "Precision tailored haircut with scalp wash and finish.",
                "price": Decimal("450.00"),
                "duration_minutes": 45,
                "is_active": True,
                "sort_order": 1,
            },
        )
        StaffService.objects.get_or_create(staff=savile_staff, service=savile_srv)
        for wd in range(7):
            WorkingHours.objects.update_or_create(
                salon=savile_salon,
                staff=None,
                weekday=wd,
                defaults={"open_time": time(10, 0), "close_time": time(20, 0), "is_closed": False},
            )

        # 4. Salon #3 — Pending Approval (Super Admin Workflow Demo)
        brass_owner = _upsert_user(
            email="owner@brasschair.demo",
            password="BrassOwner#2026",
            name="Zaid Siddiqui",
            phone="+91-98400-77001",
            role=User.Role.SALON_OWNER,
        )
        brass_salon, _ = Salon.objects.update_or_create(
            slug="the-brass-chair",
            defaults={
                "owner": brass_owner,
                "name": "The Brass Chair Atelier",
                "tagline": "Heritage barbershop craft.",
                "description": "Pending approval boutique barbershop awaiting platform onboarding.",
                "address": "18 Indiranagar 100ft Road",
                "city": "Bengaluru",
                "timezone": "Asia/Kolkata",
                "contact_phone": "+91-80-5550-4411",
                "contact_email": "hello@brasschair.demo",
                "approval_status": Salon.ApprovalStatus.PENDING,
                "is_active": True,
                "slot_increment_minutes": 15,
                "buffer_minutes": 0,
            },
        )
        Subscription.objects.update_or_create(
            salon=brass_salon,
            defaults={
                "plan": Subscription.Plan.FREE,
                "status": Subscription.Status.TRIAL,
                "billing_reference": "SF-SUB-BRASS-003",
            },
        )
        SalonMembership.objects.update_or_create(
            user=brass_owner,
            salon=brass_salon,
            defaults={"role": SalonMembership.Role.OWNER, "is_active": True},
        )

        self.stdout.write(self.style.SUCCESS("\nSalonFlow demo dataset seeded successfully!\n"))
        self.stdout.write("=" * 68)
        self.stdout.write("DEMO CREDENTIALS")
        self.stdout.write("=" * 68)
        self.stdout.write("Super Admin         : admin@salonflow.app      / AdminPass#2026")
        self.stdout.write("Salon #1 Owner (UC) : owner@urbancuts.demo     / UrbanOwner#2026")
        self.stdout.write("Salon #1 Staff #1   : julian@urbancuts.demo    / StaffPass#2026")
        self.stdout.write("Salon #1 Staff #2   : devon@urbancuts.demo     / StaffPass#2026")
        self.stdout.write("Customer #1         : arjun@customer.demo      / Customer#2026")
        self.stdout.write("Customer #2         : ryan@customer.demo       / Customer#2026")
        self.stdout.write("Salon #2 Owner      : owner@savile.demo        / SavileOwner#2026")
        self.stdout.write("Salon #2 Staff      : aarav@savile.demo        / StaffPass#2026")
        self.stdout.write("Salon #3 (Pending)  : owner@brasschair.demo    / BrassOwner#2026")
        self.stdout.write("=" * 68)
