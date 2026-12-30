from django.urls import path
from apps.attendance.views import (
    AttendanceCheckInView,
    AttendanceCheckOutView,
    AttendanceCorrectView,
    LeaveRequestListCreateView,
    LeaveRequestReviewView,
    MyAttendanceListView,
    SalonAttendanceReportView,
)

urlpatterns = [
    path("check-in/", AttendanceCheckInView.as_view(), name="attendance-check-in"),
    path("check-out/", AttendanceCheckOutView.as_view(), name="attendance-check-out"),
    path("my/", MyAttendanceListView.as_view(), name="attendance-my"),
    path(
        "salons/<int:salon_id>/reports/",
        SalonAttendanceReportView.as_view(),
        name="attendance-salon-reports",
    ),
    path("<int:pk>/correct/", AttendanceCorrectView.as_view(), name="attendance-correct"),
    path("leaves/", LeaveRequestListCreateView.as_view(), name="attendance-leaves"),
    path(
        "leaves/<int:pk>/review/",
        LeaveRequestReviewView.as_view(),
        name="attendance-leave-review",
    ),
]
