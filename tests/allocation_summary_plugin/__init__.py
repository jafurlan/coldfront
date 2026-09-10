# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
An example plugin that summarises a project's allocations.

Where ``tests.demo_react_plugin`` exists to touch every extension point once, this one is shaped
like a plugin somebody would actually write: it answers a question an operator has ("what state
are this project's allocations in, and is anything about to lapse?") and it lets them tune the
answer without editing a settings file.

=======================================  =================================================  ====
What it adds                             How                                                JS?
=======================================  =================================================  ====
A summary card on every project page     PluginComponentExtension.right_page()              Yes
A banner when allocations are expiring   PluginComponentExtension.alerts()                  Yes
A configuration page under "Plugins"     an ordinary model + the generic React screens      No
=======================================  =================================================  ====

The last row is the interesting one. The configuration page is a singleton model with a detail
view and an edit view, and it renders through ``Generic/Detail`` and ``Generic/Edit`` -- so the
half of this plugin an operator interacts with most has no frontend code at all.
"""

from coldfront.plugins import PluginConfig


class AllocationSummaryPluginConfig(PluginConfig):
    name = "tests.allocation_summary_plugin"
    verbose_name = "Allocation Summary"
    version = "0.1"
    description = "Summarises a project's allocations, with a configurable expiry window"
    base_url = "allocation-summary"
    min_version = "2.0"
    max_version = "9.0"

    # Seeds the settings row the first time it is created; see SummaryConfig.load(). After that
    # the database is the source of truth, because the edit page is what writes to it.
    default_settings = {
        "expiring_soon_days": 30,
    }

    # Prebuilt ES module and stylesheet, built by frontend/ and committed exactly as a real
    # plugin would ship them. Neither requires the host bundle to be rebuilt.
    inertia_bundle = "allocation_summary_plugin/plugin.js"
    inertia_styles = "allocation_summary_plugin/plugin.css"


config = AllocationSummaryPluginConfig
