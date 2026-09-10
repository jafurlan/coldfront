# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The worked example of a React plugin: an allocation summary on the project detail page.

Out of tree on purpose, beside ``tests/dummy_plugin``. It is a third-party plugin as far as
ColdFront is concerned -- reached only through ``PLUGINS``, importing nothing private -- and that
is exactly what makes it evidence: if it can do these things, so can a plugin someone installs
with ``pip``. ``dummy_plugin`` exercises every extension point once to prove the mechanism; this
one is a plausible feature, to show what the mechanism is for.

Everything it does, it does through the public contract:

- a **summary card** injected into the project detail page, via the ``object.detail.right`` slot
- a **settings page** of its own, at ``/app/plugins/project-summary/settings``
- a **sidebar entry** for it, in the shared Plugins menu
- a **deployment default** read from ``PLUGINS_CONFIG`` through the ``ui_settings`` allowlist

There is no Python view, URL or template here. The whole UI is the bundle in ``static/``, built
from the TypeScript in ``ui/`` by ``@coldfront/vite-preset`` and shipped inside the distribution.

That is the part worth being strict about: **installing this plugin does not rebuild ColdFront.**
``ui/`` is its own npm project with its own ``node_modules``; it is not a workspace of the host's
frontend, and nothing in ``frontend/`` refers to it. A deployment runs ``pip install``,
``collectstatic`` and a restart. The host SPA is untouched, and every module the bundle imports --
React, TanStack, ``@coldfront/ui`` -- is resolved at runtime through the import map the shell
emits, so the plugin links against the host's copies rather than carrying its own.

Enable it with ``PLUGINS=examples.project_summary_plugin`` and, optionally,
``PLUGINS_CONFIG={"examples.project_summary_plugin": {"expiring_within_days": 14}}``.

Rebuild the bundle after changing ``ui/``::

    npm --prefix examples/project_summary_plugin/ui install
    npm --prefix examples/project_summary_plugin/ui run build
"""

from coldfront.plugins import PluginConfig, PluginUIEntry


class ProjectSummaryConfig(PluginConfig):
    name = "examples.project_summary_plugin"
    verbose_name = "Project allocation summary"
    version = "1.0"
    description = "Adds an allocation summary card and expiry warnings to the project detail page."
    base_url = "project-summary"
    min_version = "2.0"

    #: How soon an allocation counts as "expiring". The deployment's default; a user can override
    #: it for themselves on the plugin's settings page.
    default_settings = {"expiring_within_days": 30}

    #: Only this key reaches the browser. `PLUGINS_CONFIG` holds ORCID and Crossref credentials on
    #: the same deployment, so the allowlist is a security boundary, not a convenience.
    ui_settings = ["expiring_within_days"]

    #: Hand-written ESM, for the same reason `tests/dummy_plugin`'s bundle is: a build step would
    #: make this example depend on tooling that Phase 6 has not shipped yet, and the point is to
    #: show what the runtime contract actually requires of a bundle.
    ui = [
        PluginUIEntry(
            module="project_summary/ui/index.js",
            # Emitted by the plugin's own Tailwind build. The shell links it, rather than the
            # loader injecting it, so a plugin's components are never painted unstyled.
            css=["project_summary/ui/index.css"],
            sdk="^1.1",
        )
    ]


config = ProjectSummaryConfig
