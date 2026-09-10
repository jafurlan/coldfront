# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Props shared with every Inertia page.

Registered through the existing ``@register_request_processor`` hook rather than new middleware.
Every value is a callable, and the adapter only resolves callables when it actually builds an
Inertia response, so Django-template pages, HTMX partials and REST API calls pay nothing for this.

Flash messages are not included: the adapter emits Django's ``messages`` framework as
``page.flash.messages`` on its own.
"""

from contextlib import contextmanager

from django.conf import settings
from inertia import share

from coldfront.registry import register_request_processor

from .nav import serialize_nav
from .plugins import get_plugin_bundles, get_plugin_styles

__all__ = ("inertia_shared_props",)


def serialize_auth(request) -> dict:
    user = request.user
    if not user.is_authenticated:
        return {"user": None}
    return {
        "user": {
            "id": user.pk,
            "username": user.username,
            "display": str(user),
            "is_staff": user.is_staff,
            "is_superuser": user.is_superuser,
        }
    }


@register_request_processor
@contextmanager
def inertia_shared_props(request):
    share(
        request,
        auth=lambda: serialize_auth(request),
        nav=lambda: serialize_nav(request.user, request.path),
        site=lambda: {
            "version": settings.VERSION,
            "static_url": settings.STATIC_URL,
        },
        plugins=lambda: {"bundles": get_plugin_bundles(), "stylesheets": get_plugin_styles()},
    )
    yield
