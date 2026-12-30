from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from django.core.exceptions import ValidationError


def validate_iana_timezone(value: str):
    """Ensure the provided timezone string is a valid IANA timezone identifier."""
    try:
        ZoneInfo(value)
    except (ZoneInfoNotFoundError, KeyError, ValueError) as exc:
        raise ValidationError(f"'{value}' is not a valid IANA timezone.") from exc
