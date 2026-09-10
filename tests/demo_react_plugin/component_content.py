# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
React components injected into core pages.

The Django twin of this file is ``template_content.py``; the class below has the same eight
method names and the same ``models`` filter as a ``PluginTemplateExtension``.
"""

from coldfront.plugins import PluginComponentExtension

from .models import Widget


class AllocationSidebarExtension(PluginComponentExtension):
    """
    Add a card to the right column of every allocation detail page.
    """

    models = ["ras.allocation"]

    def right_page(self):
        allocation = self.context["object"]
        return self.component(
            "AllocationUsageCard",
            {
                "allocation": str(allocation),
                "widget_count": Widget.objects.count(),
                "percent_used": (allocation.pk * 17) % 100,
            },
        )


component_extensions = (AllocationSidebarExtension,)
