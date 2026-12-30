from django.urls import path
from apps.services.views import (
    ServiceDetailView,
    ServiceListCreateView,
    ServiceStaffMappingView,
)

urlpatterns = [
    path("", ServiceListCreateView.as_view(), name="service-list-create"),
    path("<int:pk>/staff/", ServiceStaffMappingView.as_view(), name="service-staff-map"),
    path("<int:pk>/", ServiceDetailView.as_view(), name="service-detail"),
]
