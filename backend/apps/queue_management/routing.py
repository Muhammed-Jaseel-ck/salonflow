from django.urls import re_path
from apps.queue_management.consumers import SalonQueueConsumer

websocket_urlpatterns = [
    re_path(r"^ws/queue/(?P<salon_id>\d+)/$", SalonQueueConsumer.as_asgi()),
]
