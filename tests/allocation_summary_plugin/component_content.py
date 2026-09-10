# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
React components injected into the project detail page.

Two slots, chosen for two different jobs: ``right_page`` is the summary an operator reads,
``alerts`` is the one thing on the page they may have to act on. The alert is therefore
conditional -- it appears only while something is actually expiring -- and the site can turn it
off from the configuration page without losing the card.
"""

from functools import cached_property

from coldfront.plugins import PluginComponentExtension
from coldfront.users.permissions import get_permission_for_model

from .models import SummaryConfig
from .summary import summarize_project


class ProjectSummaryExtension(PluginComponentExtension):
    """
    Summarise a project's allocations on its detail page.
    """

    models = ["ras.project"]

    @cached_property
    def config(self):
        """
        The configuration row, loaded once per page.

        ``get_or_create`` writes on the very first page view of a fresh install and reads on
        every one after, which is the price of settings an operator can edit in a browser.
        """
        return SummaryConfig.load()

    @cached_property
    def summary(self):
        """
        The numbers, or None when the site has switched the plugin's UI off.

        ``serialize_slots()`` builds one extension instance per page and calls each implemented
        slot on it, so the two methods below share this rather than counting twice.
        """
        if not self.config.enabled:
            return None
        return summarize_project(self.context["object"], self.context["request"].user, self.config)

    def right_page(self):
        if self.summary is None:
            return None
        return self.component(
            "ProjectAllocationSummary",
            {
                **self.summary,
                # The card shows a deadline derived from a setting, so it says where that setting
                # lives -- but only to someone who could change it. A link to a page the reader
                # cannot open is worse than no link at all.
                "config_url": (
                    self.config.get_absolute_url()
                    if self.context["request"].user.has_perm(get_permission_for_model(SummaryConfig, "change"))
                    else None
                ),
            },
        )

    def alerts(self):
        if self.summary is None or not self.config.alert_on_expiring:
            return None
        expiring = self.summary["expiring"]
        if not expiring["count"]:
            return None
        return self.component("ExpiringAllocationsAlert", expiring)


component_extensions = (ProjectSummaryExtension,)
