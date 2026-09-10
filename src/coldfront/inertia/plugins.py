# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""Plugin contributions to the Inertia frontend."""

from django.templatetags.static import static

from coldfront.registry import registry

__all__ = ("get_plugin_bundles", "get_plugin_styles")


def get_plugin_bundles() -> list[dict]:
    """
    Return the prebuilt frontend bundles contributed by installed plugins.

    Resolved through ``static()`` so STATIC_URL, BASE_PATH and any static files storage are all
    honoured. The client imports these at boot; they resolve React and ``@coldfront/ui`` through
    the page's import map, so the host bundle never needs rebuilding when a plugin changes.
    """
    return [
        {"name": label, "url": static(path)} for label, path in sorted(registry["plugins"]["inertia_bundles"].items())
    ]


def get_plugin_styles() -> list[dict]:
    """
    Return the prebuilt stylesheets contributed by installed plugins.

    Linked from the Inertia layout's ``<head>`` rather than injected by the client: a plugin's
    card would otherwise paint unstyled for a frame before its CSS arrived.

    A plugin only needs one of these if it writes its own Tailwind utility classes. Tailwind emits
    only the utilities it can see at build time, and the host build never scans plugin source --
    so a plugin's ``className="flex gap-2"`` is styled by the plugin's own compiled CSS, not the
    host's. Components imported from ``@coldfront/ui`` need nothing: their classes are already in
    the host stylesheet.
    """
    return [
        {"name": label, "url": static(path)}
        for label, path in sorted(registry["plugins"]["inertia_stylesheets"].items())
    ]
