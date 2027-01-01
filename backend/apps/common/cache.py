"""Lightweight public API response caching with safe tenant-scoped invalidation."""

from django.conf import settings
from django.core.cache import cache

PUBLIC_CACHE_VERSION_KEY = "sf_pub_cache_ver"


def get_cache_version() -> int:
    ver = cache.get(PUBLIC_CACHE_VERSION_KEY)
    if ver is None:
        ver = 1
        cache.set(PUBLIC_CACHE_VERSION_KEY, ver, timeout=None)
    return int(ver)


def bump_public_cache() -> None:
    """Invalidate all public catalog/summary cache entries in O(1) on LocMemCache."""
    try:
        cache.incr(PUBLIC_CACHE_VERSION_KEY)
    except ValueError:
        cache.set(PUBLIC_CACHE_VERSION_KEY, 2, timeout=None)


def make_public_cache_key(prefix: str, *parts) -> str:
    ver = get_cache_version()
    suffix = ":".join(str(p or "").strip().lower() for p in parts)
    return f"sf:v{ver}:{prefix}:{suffix}"


def get_public_cached(key: str):
    if getattr(settings, "PUBLIC_CACHE_TTL", 0) <= 0:
        return None
    return cache.get(key)


def set_public_cached(key: str, value, ttl: int | None = None) -> None:
    effective_ttl = (
        getattr(settings, "PUBLIC_CACHE_TTL", 0) if ttl is None else int(ttl)
    )
    if effective_ttl > 0:
        cache.set(key, value, timeout=effective_ttl)
