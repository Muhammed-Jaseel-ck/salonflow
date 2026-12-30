from django.urls import path
from apps.queue_management.views import (
    QueueCallView,
    QueueCancelView,
    QueueCompleteView,
    QueueSkipView,
    QueueStartView,
    SalonQueueJoinView,
    SalonQueueView,
)

urlpatterns = [
    path("<int:pk>/call/", QueueCallView.as_view(), name="queue-call"),
    path("<int:pk>/start/", QueueStartView.as_view(), name="queue-start"),
    path("<int:pk>/complete/", QueueCompleteView.as_view(), name="queue-complete"),
    path("<int:pk>/skip/", QueueSkipView.as_view(), name="queue-skip"),
    path("<int:pk>/cancel/", QueueCancelView.as_view(), name="queue-cancel"),
    path("<str:salon_id>/join/", SalonQueueJoinView.as_view(), name="queue-join"),
    path("<str:salon_id>/", SalonQueueView.as_view(), name="queue-detail"),
]
