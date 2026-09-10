# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from functools import cache

from django.utils.translation import gettext_lazy as _

from coldfront.registry import registry

from . import Menu, MenuGroup, get_model_item

#
# Nav menus
#
# Only the models whose pages this branch actually serves appear here. A menu item is a
# `reverse()` on a list view, so an entry for a model with no list view is not a dead link but
# a 500 on every page render.

ALLOCATIONS_MENU = Menu(
    label=_("Allocations"),
    icon_class="fa-solid fa-list-check",
    groups=(
        MenuGroup(
            label=_("Projects"),
            items=(get_model_item("ras", "project", _("Projects")),),
        ),
        MenuGroup(
            label=_("Allocations"),
            items=(get_model_item("ras", "allocation", _("Allocations")),),
        ),
    ),
)


@cache
def get_menus():
    """
    Dynamically build and return the list of navigation menus.
    This ensures plugin menus registered during app initialization are included.
    The result is cached since menus don't change without a Django restart.
    """
    menus = [ALLOCATIONS_MENU]

    # Add top-level plugin menus
    for menu in registry["plugins"]["menus"]:
        menus.append(menu)

    # Add the default "plugins" menu
    if registry["plugins"]["menu_items"]:
        # Build the default plugins menu
        groups = [MenuGroup(label=label, items=items) for label, items in registry["plugins"]["menu_items"].items()]
        plugins_menu = Menu(label=_("Plugins"), icon_class="fa-solid fa-puzzle-piece", groups=groups)
        menus.append(plugins_menu)

    return menus
