# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.utils.translation import gettext_lazy as _

from coldfront.plugins.navigation import PluginMenu, PluginMenuButton, PluginMenuItem

items = (
    PluginMenuItem(
        link="plugins:demo_react_plugin:widget_list",
        link_text=_("Widgets"),
        buttons=(
            PluginMenuButton(
                link="plugins:demo_react_plugin:widget_add",
                title=_("Add"),
                icon_class="fa-solid fa-plus",
            ),
        ),
    ),
)

# Serialized straight into the React shell's `nav` prop by coldfront.inertia.nav -- no
# frontend registration and no plugin JavaScript involved.
menu = PluginMenu(
    label=_("Demo React"),
    icon_class="fa-solid fa-cubes",
    groups=((_("Demo"), items),),
)
menu_items = items
