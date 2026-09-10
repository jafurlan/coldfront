# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The navigation menu, as data.

Every item names a model and an action, or a page by name. The client maps those onto its own
routes. Nothing here reverses a URL, so the menu says nothing about how the server is mounted --
which is what lets the same menu drive a client that owns its URL space.
"""

from django.utils.encoding import force_str

from coldfront.navigation.menu import get_menus

__all__ = ("get_navigation",)


def _target(item):
    if item.model is not None:
        app_label, __, model_name = item.model.partition(".")
        return {"kind": "model", "app": app_label, "model": model_name, "action": "list"}
    return {"kind": "page", "page": item.page}


def _visible(item, user):
    if not user.has_perms(item.permissions):
        return False
    return not (item.staff_only and not user.is_superuser)


def _serialize(item, user):
    app_label, __, model_name = (item.model or "").partition(".")

    return {
        "label": force_str(item.label),
        "target": _target(item),
        # Secondary actions, filtered separately: a user may list a model without being able to add
        # one, and offering the button anyway is a link to a permission error.
        "buttons": [
            {"label": action.replace("_", " ").capitalize(), "action": action}
            for action in item.actions
            if item.model is not None and user.has_perm(f"{app_label}.add_{model_name}")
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
            items = [_serialize(item, user) for item in group.items if _visible(item, user)]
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
