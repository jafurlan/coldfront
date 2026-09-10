# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.utils.translation import gettext_lazy as _

from coldfront.plugins.navigation import PluginMenuItem

# Registered as menu *items* rather than as a PluginMenu, so the entry lands in the shared
# "Plugins" menu under this plugin's verbose name. A plugin earns a top-level menu of its own
# when it has a section of the application; one settings page is not that.
items = (
    PluginMenuItem(
        link="plugins:allocation_summary_plugin:summaryconfig",
        link_text=_("Configuration"),
        permissions=["allocation_summary_plugin.view_summaryconfig"],
    ),
)

menu_items = items
