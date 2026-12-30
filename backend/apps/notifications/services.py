"""
Pluggable Notification Provider Architecture with safe delivery tracking & retries.
"""

import json
import logging
from urllib import request as urllib_request

from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone

from apps.notifications.models import Notification

logger = logging.getLogger(__name__)


class BaseNotificationProvider:
    name = "base"

    def send(self, notification: Notification) -> None:
        raise NotImplementedError


class ConsoleLogProvider(BaseNotificationProvider):
    name = "console"

    def send(self, notification: Notification) -> None:
        logger.info(
            "[SalonFlow Notification:%s] to=%s event=%s payload=%s",
            notification.channel,
            notification.recipient_contact,
            notification.event_type,
            notification.payload,
        )


class EmailProvider(BaseNotificationProvider):
    name = "email"

    def send(self, notification: Notification) -> None:
        subject = f"SalonFlow — {notification.get_event_type_display()}"
        body = notification.payload.get("message") or json.dumps(notification.payload, indent=2)
        send_mail(
            subject=subject,
            message=body,
            from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "no-reply@salonflow.app"),
            recipient_list=[notification.recipient_contact],
            fail_silently=False,
        )


class WebhookWhatsAppSMSProvider(BaseNotificationProvider):
    name = "webhook"

    def __init__(self, webhook_url: str = ""):
        self.webhook_url = webhook_url or getattr(settings, "NOTIFICATION_WEBHOOK_URL", "")

    def send(self, notification: Notification) -> None:
        if not self.webhook_url:
            raise RuntimeError("NOTIFICATION_WEBHOOK_URL is not configured.")
        body = json.dumps(
            {
                "notification_id": notification.id,
                "channel": notification.channel,
                "event_type": notification.event_type,
                "recipient_contact": notification.recipient_contact,
                "payload": notification.payload,
            }
        ).encode("utf-8")
        req = urllib_request.Request(
            self.webhook_url,
            data=body,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib_request.urlopen(req, timeout=5) as resp:
            if resp.status >= 400:
                raise RuntimeError(f"Webhook returned HTTP {resp.status}")


def get_notification_provider() -> BaseNotificationProvider:
    provider_name = getattr(settings, "NOTIFICATION_PROVIDER", "console").lower()
    if provider_name == "email":
        return EmailProvider()
    if provider_name == "webhook":
        return WebhookWhatsAppSMSProvider()
    return ConsoleLogProvider()


def _deliver(notification: Notification, provider: BaseNotificationProvider | None = None) -> Notification:
    active_provider = provider or get_notification_provider()
    try:
        active_provider.send(notification)
        notification.delivery_status = Notification.DeliveryStatus.SENT
        notification.sent_at = timezone.now()
        notification.error_message = ""
    except Exception as exc:  # noqa: BLE001 — never propagate notification failure to callers
        logger.warning(
            "Notification #%s delivery failed via %s: %s",
            notification.id,
            active_provider.name,
            exc,
        )
        notification.delivery_status = Notification.DeliveryStatus.FAILED
        notification.error_message = str(exc)[:1000]
    notification.save(update_fields=["delivery_status", "sent_at", "error_message", "retry_count"])
    return notification


def dispatch_notification(
    *,
    event_type: str,
    recipient_contact: str,
    payload: dict | None = None,
    recipient=None,
    salon=None,
    channel: str = Notification.Channel.EMAIL,
    provider: BaseNotificationProvider | None = None,
) -> Notification:
    """
    Create a Notification row BEFORE attempting delivery so audit/retry state is
    always persisted. Provider exceptions are safely caught and recorded.
    """
    notification = Notification.objects.create(
        recipient=recipient,
        salon=salon,
        recipient_contact=recipient_contact or "unlisted",
        event_type=event_type,
        payload=payload or {},
        channel=channel,
        delivery_status=Notification.DeliveryStatus.PENDING,
    )
    return _deliver(notification, provider=provider)


def retry_notification(
    notification: Notification,
    provider: BaseNotificationProvider | None = None,
) -> Notification:
    notification.retry_count += 1
    return _deliver(notification, provider=provider)


def retry_failed_notifications(
    *,
    salon=None,
    max_retries: int = 5,
    provider: BaseNotificationProvider | None = None,
) -> list[Notification]:
    qs = Notification.objects.filter(
        delivery_status=Notification.DeliveryStatus.FAILED,
        retry_count__lt=max_retries,
    )
    if salon is not None:
        qs = qs.filter(salon=salon)
    retried = []
    for notif in qs:
        retried.append(retry_notification(notif, provider=provider))
    return retried
