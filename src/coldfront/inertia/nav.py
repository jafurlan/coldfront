# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Navigation serialization.

A direct port of the filtering in ``coldfront.core.templatetags.navigation.nav`` so that the React
shell and the Django-template sidebar show the same items to the same user. Because it reads from
``get_menus()``, plugin menus registered through ``PluginMenu``/``PluginMenuItem`` are included
with no extra work.
"""

from django.utils.encoding import force_str

from coldfront.navigation.menu import get_menus

__all__ = ("serialize_nav",)


def _serialize_button(button) -> dict:
    return {
        "url": force_str(button.url or ""),
        "title": force_str(button.title),
        "icon": button.icon_class,
        "color": button.color or "secondary",
    }


def serialize_nav(user, current_path: str = "") -> list[dict]:
    """
    Return the menus visible to ``user`` as JSON-safe data.

    Args:
        user: The requesting user.
        current_path: Request path, used to mark the active item.
    """
    menus = []

    for menu in get_menus():
        groups = []
        for group in menu.groups:
            items = []
            for item in group.items:
                if getattr(item, "auth_required", False) and not user.is_authenticated:
                    continue
                if not user.has_perms(item.permissions):
                    continue
                if item.staff_only and not user.is_superuser:
                    continue

                url = force_str(item.url or "")
                items.append(
                    {
                        "label": force_str(item.link_text),
                        "url": url,
                        "active": bool(url) and current_path == url,
                        "buttons": [
                            _serialize_button(button) for button in item.buttons if user.has_perms(button.permissions)
                        ],
                    }
                )
            if items:
                groups.append({"label": force_str(group.label), "items": items})
        if groups:
            menus.append(
                {
                    "label": force_str(menu.label),
                    "icon": menu.icon_class,
                    "groups": groups,
                }
            )

    return menus
