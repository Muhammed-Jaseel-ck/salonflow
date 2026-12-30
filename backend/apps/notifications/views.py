from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions import get_authorized_salon_or_404, user_is_salon_owner
from apps.notifications.models import Notification
from apps.notifications.serializers import NotificationSerializer
from apps.notifications.services import retry_notification


class MyNotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = Notification.objects.filter(recipient=request.user).select_related("salon")[:100]
        return Response(NotificationSerializer(qs, many=True).data)


class SalonNotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        salon = get_authorized_salon_or_404(request.user, pk, require_owner=True)
        qs = Notification.objects.filter(salon=salon).select_related("salon")
        status_filter = request.query_params.get("delivery_status")
        if status_filter:
            qs = qs.filter(delivery_status=status_filter)
        return Response(NotificationSerializer(qs[:100], many=True).data)


class NotificationRetryView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        notification = get_object_or_404(
            Notification.objects.select_related("salon"), pk=pk
        )
        if not notification.salon_id or not user_is_salon_owner(
            request.user, notification.salon_id
        ):
            raise PermissionDenied("You do not have permission to retry this notification.")

        updated = retry_notification(notification)
        return Response(NotificationSerializer(updated).data)
