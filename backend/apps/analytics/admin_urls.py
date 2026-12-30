from django.urls import path
from apps.analytics.views import (
    AdminOverviewView,
    AdminSalonApproveView,
    AdminSalonListView,
    AdminSalonRejectView,
)
from apps.subscriptions.views import AdminSubscriptionListView

urlpatterns = [
    path("overview/", AdminOverviewView.as_view(), name="admin-overview"),
    path("salons/", AdminSalonListView.as_view(), name="admin-salons"),
    path(
        "salons/<int:pk>/approve/",
        AdminSalonApproveView.as_view(),
        name="admin-salon-approve",
    ),
    path(
        "salons/<int:pk>/reject/",
        AdminSalonRejectView.as_view(),
        name="admin-salon-reject",
    ),
    path(
        "subscriptions/",
        AdminSubscriptionListView.as_view(),
        name="admin-subscriptions",
    ),
    path(
        "subscriptions/<int:pk>/",
        AdminSubscriptionListView.as_view(),
        name="admin-subscription-detail",
    ),
]
