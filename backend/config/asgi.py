"""ASGI config for SalonFlow (HTTP + Django Channels WebSockets)."""
import os
from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from channels.routing import ProtocolTypeRouter, URLRouter
from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

django_asgi_app = get_asgi_application()


@database_sync_to_async
def _get_user_for_token(raw_token: str):
    from django.contrib.auth import get_user_model
    from django.contrib.auth.models import AnonymousUser
    from rest_framework_simplejwt.tokens import AccessToken

    if not raw_token:
        return AnonymousUser()
    try:
        token = AccessToken(raw_token)
        user_id = token.get("user_id")
        User = get_user_model()
        return User.objects.filter(pk=user_id, is_active=True).first() or AnonymousUser()
    except Exception:
        return AnonymousUser()


class OptionalJWTAuthMiddleware(BaseMiddleware):
    """Attaches authenticated JWT user when ?token=<access> is passed, else AnonymousUser."""

    async def __call__(self, scope, receive, send):
        query_string = scope.get("query_string", b"").decode("utf-8")
        params = parse_qs(query_string)
        raw_token = (params.get("token") or [""])[0]
        scope["user"] = await _get_user_for_token(raw_token)
        return await super().__call__(scope, receive, send)


from apps.queue_management.routing import websocket_urlpatterns  # noqa: E402

application = ProtocolTypeRouter(
    {
        "http": django_asgi_app,
        "websocket": OptionalJWTAuthMiddleware(URLRouter(websocket_urlpatterns)),
    }
)
