from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.audit import log_audit_event
from apps.common.exceptions import SalonFlowAPIException
from apps.common.permissions import IsSuperAdmin
from apps.subscriptions.models import Subscription
from apps.subscriptions.serializers import SubscriptionSerializer


class AdminSubscriptionListView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        qs = Subscription.objects.select_related("salon").order_by("-updated_at")
        return Response(SubscriptionSerializer(qs, many=True).data)

    def patch(self, request, pk=None):
        sub_id = pk or request.data.get("id")
        salon_id = request.data.get("salon_id")
        if sub_id:
            if not str(sub_id).isdigit():
                raise SalonFlowAPIException(
                    detail="Invalid subscription id.",
                    code="invalid_id",
                )
            sub = get_object_or_404(
                Subscription.objects.select_related("salon"), pk=int(sub_id)
            )
        elif salon_id:
            if not str(salon_id).isdigit():
                raise SalonFlowAPIException(
                    detail="Invalid salon_id.",
                    code="invalid_id",
                )
            sub = get_object_or_404(
                Subscription.objects.select_related("salon"), salon_id=int(salon_id)
            )
        else:
            raise SalonFlowAPIException(
                detail="Subscription id or salon_id is required.",
                code="missing_id",
            )

        before = {"plan": sub.plan, "status": sub.status, "end_date": sub.end_date}
        serializer = SubscriptionSerializer(sub, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        log_audit_event(
            actor=request.user,
            salon=sub.salon,
            action="subscription.updated",
            target_model="Subscription",
            target_id=sub.id,
            before_data=before,
            after_data={
                "plan": sub.plan,
                "status": sub.status,
                "end_date": sub.end_date,
            },
            request=request,
        )
        return Response(SubscriptionSerializer(sub).data)
