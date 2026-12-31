from django.urls import path
from apps.appointments.views import (
    AppointmentCancelView,
    AppointmentCheckInView,
    AppointmentCompleteView,
    AppointmentCreateView,
    AppointmentNoShowView,
    AppointmentRescheduleView,
    AppointmentStartView,
    GuestAppointmentCancelView,
    GuestAppointmentLookupView,
    MyAppointmentsListView,
    VerifyBookingTokenView,
)

urlpatterns = [
    path("", AppointmentCreateView.as_view(), name="appointment-create"),
    path("guest-lookup/", GuestAppointmentLookupView.as_view(), name="appointment-guest-lookup"),
    path("guest-cancel/", GuestAppointmentCancelView.as_view(), name="appointment-guest-cancel"),
    path("my/", MyAppointmentsListView.as_view(), name="appointment-my-list"),
    path(
        "verify-token/<str:token>/",
        VerifyBookingTokenView.as_view(),
        name="appointment-verify-token",
    ),
    path("<int:pk>/cancel/", AppointmentCancelView.as_view(), name="appointment-cancel"),
    path(
        "<int:pk>/reschedule/",
        AppointmentRescheduleView.as_view(),
        name="appointment-reschedule",
    ),
    path(
        "<int:pk>/check-in/",
        AppointmentCheckInView.as_view(),
        name="appointment-check-in",
    ),
    path("<int:pk>/start/", AppointmentStartView.as_view(), name="appointment-start"),
    path(
        "<int:pk>/complete/",
        AppointmentCompleteView.as_view(),
        name="appointment-complete",
    ),
    path(
        "<int:pk>/no-show/",
        AppointmentNoShowView.as_view(),
        name="appointment-no-show",
    ),
]
