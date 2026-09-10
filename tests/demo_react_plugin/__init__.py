# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
A plugin that exercises every React frontend extension point.

Four extension points, only two of which need any JavaScript:

===========================================  ==================================================  ====
Extension point                              How                                                 JS?
===========================================  ==================================================  ====
A list/detail/edit page for its own model    model + table + filterset + form, inertia = True  No
A navigation item                            the existing PluginMenuItem API                  No
A card in Allocation's right column          PluginComponentExtension.right_page()            Yes
A tab on Allocation                          register_model_view(Allocation, "usage")         Yes

The first row is the point of the whole exercise: a plugin page rendered by React with no frontend
code at all, because the client falls back to the generic screen for any component it cannot find.
"""

from coldfront.plugins import PluginConfig


class DemoReactPluginConfig(PluginConfig):
    name = "tests.demo_react_plugin"
    verbose_name = "Demo React plugin"
    version = "0.1"
    description = "Demonstrates the React frontend plugin contract"
    base_url = "demo-react"
    min_version = "2.0"
    max_version = "9.0"

    # Prebuilt ES module, resolved through the static files finders. Built by frontend/ and
    # committed, exactly as a real plugin would ship it -- the host bundle is never rebuilt.
    inertia_bundle = "demo_react_plugin/plugin.js"

    # This plugin's own compiled Tailwind, for the utility classes it writes itself. Components it
    # imports from `@coldfront/ui` are already covered by the host stylesheet; only raw utilities
    # need this, because the host's Tailwind build never scans plugin source.
    inertia_styles = "demo_react_plugin/plugin.css"


config = DemoReactPluginConfig
