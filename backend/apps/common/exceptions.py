"""
Standardized API exception classes and global DRF exception handler.

Every API error normalizes to:
{
  "code": "slot_unavailable",
  "detail": "Selected slot is no longer available. Please refresh slots.",
  "errors": {}
}
"""

from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler


class SalonFlowAPIException(APIException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "api_error"
    default_detail = "An error occurred."

    def __init__(self, detail=None, code=None, status_code=None, errors=None):
        if status_code is not None:
            self.status_code = status_code
        self.error_code = code or self.default_code
        self.extra_errors = errors or {}
        super().__init__(detail=detail or self.default_detail, code=self.error_code)


class SlotUnavailableError(SalonFlowAPIException):
    status_code = status.HTTP_409_CONFLICT
    default_code = "slot_unavailable"
    default_detail = "Selected slot is no longer available. Please refresh slots."


class ConflictError(SalonFlowAPIException):
    status_code = status.HTTP_409_CONFLICT
    default_code = "conflict"
    default_detail = "Resource conflict."


class InvalidStateTransitionError(SalonFlowAPIException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "invalid_state_transition"
    default_detail = "This state transition is not permitted."


class TenantPermissionDenied(SalonFlowAPIException):
    status_code = status.HTTP_403_FORBIDDEN
    default_code = "tenant_permission_denied"
    default_detail = "You do not have permission to access this salon resource."


def _extract_error_code(exc, response):
    if isinstance(exc, SalonFlowAPIException):
        return exc.error_code
    if hasattr(exc, "get_codes"):
        codes = exc.get_codes()
        if isinstance(codes, str):
            return codes
        if isinstance(codes, list) and codes:
            return str(codes[0])
        if isinstance(codes, dict):
            return "validation_error"
    default_map = {
        400: "bad_request",
        401: "not_authenticated",
        403: "permission_denied",
        404: "not_found",
        405: "method_not_allowed",
        409: "conflict",
        429: "throttled",
    }
    return default_map.get(response.status_code, "error")


def _extract_detail_and_errors(exc, data):
    if isinstance(exc, SalonFlowAPIException):
        detail = str(exc.detail)
        return detail, exc.extra_errors

    if isinstance(exc, ValidationError):
        if isinstance(data, dict):
            non_field = data.get("non_field_errors") or data.get("detail")
            if isinstance(non_field, list) and non_field:
                detail = str(non_field[0])
            elif isinstance(non_field, str):
                detail = non_field
            else:
                # Pick first field error message for helpful top-level detail
                first_msg = "Validation failed."
                for field_name, val in data.items():
                    if isinstance(val, list) and val:
                        first_msg = f"{field_name}: {val[0]}"
                        break
                    if isinstance(val, str):
                        first_msg = f"{field_name}: {val}"
                        break
                detail = first_msg
            return detail, data
        if isinstance(data, list) and data:
            return str(data[0]), {"non_field_errors": data}
        return str(data), {}

    if isinstance(data, dict):
        detail = str(data.get("detail", "Request failed."))
        errors = {k: v for k, v in data.items() if k != "detail"}
        return detail, errors

    if isinstance(data, list) and data:
        return str(data[0]), {"non_field_errors": data}

    return str(data), {}


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return None

    code = _extract_error_code(exc, response)
    detail, errors = _extract_detail_and_errors(exc, response.data)

    return Response(
        {
            "code": code,
            "detail": detail,
            "errors": errors,
        },
        status=response.status_code,
        headers=dict(response.headers),
    )
