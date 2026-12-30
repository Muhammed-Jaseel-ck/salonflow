from django.urls import path
from apps.notifications.views import MyNotificationListView, NotificationRetryView

urlpatterns = [
    path("my/", MyNotificationListView.as_view(), name="notifications-my"),
    path("<int:pk>/retry/", NotificationRetryView.as_view(), name="notifications-retry"),
]
