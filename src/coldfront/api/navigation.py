# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The navigation menu, as data.

``get_menus()`` builds Django URL names and reverses them at import time, which is exactly what a
React client cannot use: it needs to know *what* an item points at, so it can route to its own page
when the model has been ported and fall back to a full page load when it has not.

Every core menu item is produced by ``get_model_item``, so the intent is recoverable: an item is a
model and an action. Plugin items and the few hand-written entries have no model behind them and
are emitted as plain URLs.
"""

from django.apps import apps
from django.utils.encoding import force_str

from coldfront.api.meta import is_ported, is_view_ported
from coldfront.navigation.menu import get_menus

__all__ = ("get_navigation",)


def _model_for_url_name(url_name):
    """
    Recover ``(app_label, model_name, action)`` from a view name like ``ras:allocation_list``.

    ``get_model_item`` builds these names from a model, so this reverses that construction rather
    than guessing. A name that does not resolve to an installed model is not a model item.
    """
    namespace, _, view_name = url_name.rpartition(":")
    if not namespace or "_" not in view_name:
        return None

    model_name, _, action = view_name.partition("_")
    try:
        model = apps.get_model(namespace, model_name)
    except (LookupError, ValueError):
        return None

    return model, action


def _target(link, url):
    """
    Describe where an item points.

    A `model` target lets the SPA build its own route; a `url` target names the Django view behind
    it, which for the few pages that belong to no model is the only durable way to identify one.
    `ported` says which of the two links the client should actually use, and is the switch that
    gets flipped as each page lands.
    """
    resolved = _model_for_url_name(link) if link else None
    if resolved is None:
        # `view` is to a url target what app/model is to a model one: the thing the SPA matches on
        # to find its own route. Without it a ported page could only be recognised by its URL,
        # which is the string BASE_PATH and the strangler are both in the business of changing.
        return {
            "kind": "url",
            "view": link or None,
            "url": force_str(url) if url else None,
            "ported": is_view_ported(link),
        }

    model, action = resolved
    return {
        "kind": "model",
        "app": model._meta.app_label,
        "model": model._meta.model_name,
        "action": action,
        "legacy_url": force_str(url) if url else None,
        "ported": is_ported(model),
    }


def _visible_item(item, user):
    if getattr(item, "auth_required", False) and not user.is_authenticated:
        return False
    if not user.has_perms(item.permissions):
        return False
    if getattr(item, "staff_only", False) and not user.is_superuser:
        return False
    return True


def _serialize_item(item, user):
    return {
        "label": force_str(item.link_text),
        "target": _target(item.link, item.url),
        "buttons": [
            {
                "label": force_str(button.title),
                "icon": button.icon_class,
                "color": getattr(button, "color", None),
                "target": _target(button.link, button.url),
            }
            for button in item.buttons
            if user.has_perms(button.permissions)
        ],
    }


def get_navigation(user):
    """
    The menus this user may see, filtered per request.

    ``get_menus()`` is ``@cache``d, and deliberately so: what it caches is the unfiltered structure,
    which does not vary. Filtering happens here, per user, and must never be cached alongside it --
    a cached filtered menu would leak one user's visible items to another.
    """
    menus = []

    for menu in get_menus():
        groups = []
        for group in menu.groups:
            items = [_serialize_item(item, user) for item in group.items if _visible_item(item, user)]
            if items:
                groups.append({"label": force_str(group.label), "items": items})
        if groups:
            menus.append(
                {
                    "label": force_str(menu.label),
                    "name": menu.name,
                    "icon": menu.icon_class,
                    "groups": groups,
                }
            )

    return {"menus": menus}
