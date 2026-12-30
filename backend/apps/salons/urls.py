from django.urls import path
from apps.analytics.views import (
    SalonAuditLogListView,
    SalonDailySummaryView,
    SalonExpenseDetailView,
    SalonExpenseListCreateView,
    SalonProfitLossView,
)
from apps.appointments.views import SalonAppointmentsListView
from apps.notifications.views import SalonNotificationListView
from apps.salons.views import (
    SalonDetailView,
    SalonListCreateView,
    SalonQRView,
    SalonRotateQRView,
)

urlpatterns = [
    path("", SalonListCreateView.as_view(), name="salon-list-create"),
    path("<int:pk>/qr/", SalonQRView.as_view(), name="salon-qr"),
    path("<int:pk>/rotate-qr/", SalonRotateQRView.as_view(), name="salon-rotate-qr"),
    path(
        "<str:id_or_slug>/daily-summary/",
        SalonDailySummaryView.as_view(),
        name="salon-daily-summary",
    ),
    path(
        "<int:pk>/appointments/",
        SalonAppointmentsListView.as_view(),
        name="salon-appointments",
    ),
    path(
        "<int:pk>/profit-loss/",
        SalonProfitLossView.as_view(),
        name="salon-profit-loss",
    ),
    path(
        "<int:pk>/expenses/",
        SalonExpenseListCreateView.as_view(),
        name="salon-expenses",
    ),
    path(
        "<int:pk>/expenses/<int:expense_id>/",
        SalonExpenseDetailView.as_view(),
        name="salon-expense-detail",
    ),
    path(
        "<int:pk>/audit-logs/",
        SalonAuditLogListView.as_view(),
        name="salon-audit-logs",
    ),
    path(
        "<int:pk>/notifications/",
        SalonNotificationListView.as_view(),
        name="salon-notifications",
    ),
    path("<str:id_or_slug>/", SalonDetailView.as_view(), name="salon-detail"),
]
