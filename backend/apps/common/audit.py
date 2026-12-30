from datetime import date, datetime
from decimal import Decimal

from apps.common.models import AuditLog


def _json_safe(value):
    if isinstance(value, dict):
        return {str(k): _json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(v) for v in value]
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


def get_client_ip(request):
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def log_audit_event(
    *,
    actor=None,
    salon=None,
    action: str,
    target_model: str,
    target_id,
    before_data=None,
    after_data=None,
    request=None,
):
    return AuditLog.objects.create(
        actor=actor if getattr(actor, "is_authenticated", False) else None,
        salon=salon,
        action=action,
        target_model=target_model,
        target_id=str(target_id),
        before_data=_json_safe(before_data or {}),
        after_data=_json_safe(after_data or {}),
        ip_address=get_client_ip(request),
    )
