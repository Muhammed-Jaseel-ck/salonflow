"""
Multi-tenant authorization helpers and DRF permission classes.

Enforces strict tenant isolation (zero IDOR) across all protected endpoints.
"""

from django.db.models import Q
from django.http import Http404
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission


def is_super_admin(user) -> bool:
    return bool(
        user
        and user.is_authenticated
        and (user.role == "super_admin" or user.is_superuser)
    )


def get_user_owner_salon_ids(user) -> set[int]:
    """Return all salon IDs where user is primary owner or active owner member."""
    if not user or not user.is_authenticated:
        return set()
    from apps.accounts.models import SalonMembership
    from apps.salons.models import Salon

    owned = set(Salon.objects.filter(owner=user).values_list("id", flat=True))
    memberships = set(
        SalonMembership.objects.filter(
            user=user, role=SalonMembership.Role.OWNER, is_active=True
        ).values_list("salon_id", flat=True)
    )
    return owned | memberships


def get_user_staff_salon_ids(user) -> set[int]:
    """Return all salon IDs where user is an active staff member."""
    if not user or not user.is_authenticated:
        return set()
    from apps.accounts.models import SalonMembership, StaffProfile

    mem_ids = set(
        SalonMembership.objects.filter(
            user=user, role=SalonMembership.Role.STAFF, is_active=True
        ).values_list("salon_id", flat=True)
    )
    profile_ids = set(
        StaffProfile.objects.filter(user=user, is_active=True).values_list(
            "salon_id", flat=True
        )
    )
    return mem_ids & profile_ids if mem_ids else profile_ids


def get_user_member_salon_ids(user) -> set[int]:
    """Return all salon IDs where user is an active owner OR active staff member."""
    return get_user_owner_salon_ids(user) | get_user_staff_salon_ids(user)


def user_is_salon_owner(user, salon_id: int) -> bool:
    if is_super_admin(user):
        return True
    return salon_id in get_user_owner_salon_ids(user)


def user_is_salon_member(user, salon_id: int) -> bool:
    if is_super_admin(user):
        return True
    return salon_id in get_user_member_salon_ids(user)


def resolve_salon_by_id_or_slug(id_or_slug):
    from apps.salons.models import Salon

    if id_or_slug is None:
        raise Http404("Salon not found.")
    raw = str(id_or_slug).strip()
    if raw.isdigit():
        salon = Salon.objects.filter(pk=int(raw)).first()
    else:
        salon = Salon.objects.filter(slug=raw).first()
    if not salon:
        raise Http404("Salon not found.")
    return salon


def get_authorized_salon_or_404(user, id_or_slug, *, require_owner: bool = False):
    """
    Resolve a salon by ID or slug and enforce strict tenant authorization.
    Raises 403 PermissionDenied if the user is authenticated but unauthorized
    for another tenant's salon (prevents cross-tenant IDOR).
    """
    salon = resolve_salon_by_id_or_slug(id_or_slug)
    if is_super_admin(user):
        return salon
    allowed_ids = (
        get_user_owner_salon_ids(user)
        if require_owner
        else get_user_member_salon_ids(user)
    )
    if salon.id not in allowed_ids:
        raise PermissionDenied("You do not have access to this salon.")
    return salon


class IsSuperAdmin(BasePermission):
    def has_permission(self, request, view):
        return is_super_admin(request.user)


class IsSalonOwner(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if is_super_admin(user):
            return True
        return user.role == "salon_owner" or bool(get_user_owner_salon_ids(user))


class IsSalonStaffOrOwner(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if is_super_admin(user):
            return True
        return bool(get_user_member_salon_ids(user))


class TenantScopedViewSetMixin:
    """
    Reusable ViewSet mixin scoping queryset to the authenticated user's authorized salons.
    Subclasses set `salon_field = "salon"` and `owner_only_scope = True/False`.
    """

    salon_field = "salon"
    owner_only_scope = True

    def filter_queryset_by_tenant(self, queryset):
        user = self.request.user
        if is_super_admin(user):
            return queryset
        salon_ids = (
            get_user_owner_salon_ids(user)
            if self.owner_only_scope
            else get_user_member_salon_ids(user)
        )
        if not salon_ids:
            return queryset.none()
        return queryset.filter(**{f"{self.salon_field}_id__in": salon_ids})
