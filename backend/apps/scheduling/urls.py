from django.urls import path
from apps.scheduling.views import ScheduleBreakView, WorkingHoursView

urlpatterns = [
    path("working-hours/", WorkingHoursView.as_view(), name="schedule-working-hours"),
    path("breaks/", ScheduleBreakView.as_view(), name="schedule-breaks"),
    path("breaks/<int:pk>/", ScheduleBreakView.as_view(), name="schedule-break-detail"),
]
