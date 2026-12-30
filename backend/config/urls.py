"""Root URL configuration for SalonFlow API and OpenAPI documentation."""

from django.contrib import admin
from django.http import HttpResponse, JsonResponse
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

from apps.scheduling.views import AvailabilityView


def api_root(_request):
    return JsonResponse(
        {
            "status": "ok",
            "service": "salonflow-api",
            "health": "/api/health/",
            "docs": "/api/docs/",
            "redoc": "/api/redoc/",
            "schema": "/api/schema/",
        }
    )


def health_check(_request):
    return JsonResponse({"status": "ok", "service": "salonflow-api"})


def favicon_view(_request):
    return HttpResponse(status=204)


urlpatterns = [
    path("", api_root, name="api-root"),
    path("favicon.ico", favicon_view, name="favicon"),
    path("django-admin/", admin.site.urls),
    path("api/health/", health_check, name="api-health"),
    # OpenAPI Schema & Interactive Docs
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
    # Core Domain Routes
    path("api/auth/", include("apps.accounts.urls")),
    path("api/staff/", include("apps.accounts.staff_urls")),
    path("api/salons/", include("apps.salons.urls")),
    path("api/services/", include("apps.services.urls")),
    path("api/schedules/", include("apps.scheduling.urls")),
    path("api/availability/", AvailabilityView.as_view(), name="availability"),
    path("api/appointments/", include("apps.appointments.urls")),
    path("api/queue/", include("apps.queue_management.urls")),
    path("api/attendance/", include("apps.attendance.urls")),
    path("api/notifications/", include("apps.notifications.urls")),
    path("api/admin/", include("apps.analytics.admin_urls")),
]
