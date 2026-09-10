# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

import json

from django import template
from django.conf import settings
from django.templatetags.static import static
from django.utils.html import format_html, format_html_join
from django.utils.safestring import mark_safe

__all__ = ("inertia_importmap", "inertia_plugin_styles")

register = template.Library()

# Bare specifiers the host resolves for both its own bundle and any prebuilt plugin bundle.
# Keep in sync with SHARED in src/coldfront/static/vite.config.js.
SHARED_MODULES = {
    "react": "vendor.react.js",
    "react-dom": "vendor.react-dom.js",
    "react-dom/client": "vendor.react-dom-client.js",
    "react/jsx-runtime": "vendor.jsx-runtime.js",
    "@inertiajs/react": "vendor.inertia.js",
    "@coldfront/ui": "vendor.ui.js",
}


# Source paths, relative to the Vite root (static/src), for the same six specifiers. In dev mode
# Vite serves these directly; `ui/index.ts` is the real @coldfront/ui module, and the vendor/*
# barrels re-export the host's copy of each shared dependency.
DEV_MODULES = {
    "react": "inertia/vendor/react.js",
    "react-dom": "inertia/vendor/react-dom.js",
    "react-dom/client": "inertia/vendor/react-dom-client.js",
    "react/jsx-runtime": "inertia/vendor/jsx-runtime.js",
    "@inertiajs/react": "inertia/vendor/inertia.js",
    "@coldfront/ui": "inertia/ui/index.ts",
}


def _dev_imports():
    """Absolute URLs into the running Vite dev server, matching how django-vite builds its tags."""
    config = settings.DJANGO_VITE["default"]
    host = config.get("dev_server_host", "localhost")
    port = config.get("dev_server_port", 5173)
    protocol = config.get("dev_server_protocol", "http")
    origin = f"{protocol}://{host}:{port}"
    return {specifier: f"{origin}{settings.STATIC_URL}{path}" for specifier, path in DEV_MODULES.items()}


@register.simple_tag
def inertia_importmap():
    """
    Emit the import map that lets prebuilt plugin bundles share the host's runtime.

    A plugin bundle is built with these specifiers marked external, so it ships bare
    ``import ... from "react"`` statements that the browser resolves here — to the same modules the
    host already loaded. That is what allows a plugin to add pages without the host being rebuilt,
    and it is what keeps exactly one React instance on the page.

    Must appear before the first module script in the document.

    In Vite dev mode the built bundles are stale or absent, so the map points at the same modules
    the dev server is serving to the host. Those go through Vite's dependency optimiser exactly as
    the host's own imports do, which is what keeps a plugin on the *same* React instance -- pointing
    dev mode at the built vendor files instead would load a second copy and break hooks.
    """
    if settings.DJANGO_VITE["default"]["dev_mode"]:
        return format_html(
            '<script type="importmap">{}</script>',
            mark_safe(json.dumps({"imports": _dev_imports()})),  # noqa: S308 - keys and values are ours
        )

    imports = {specifier: static(filename) for specifier, filename in SHARED_MODULES.items()}
    return format_html(
        '<script type="importmap">{}</script>',
        mark_safe(json.dumps({"imports": imports})),  # noqa: S308 - keys and values are ours
    )


@register.simple_tag
def inertia_plugin_styles():
    """
    Emit ``<link>`` tags for the stylesheets installed plugins ship.

    Rendered server-side, in ``<head>``, for the same reason the import map is: the alternative is
    the client discovering them after mount, which paints plugin components unstyled for a frame.

    A plugin needs a stylesheet only when it writes its own Tailwind utility classes. Tailwind
    generates only what it can see at build time and the host build never scans plugin source, so
    a plugin's own utilities have to be compiled by the plugin. Components imported from
    ``@coldfront/ui`` are already covered by the host stylesheet.
    """
    from coldfront.inertia.plugins import get_plugin_styles

    return format_html_join(
        "\n", '<link rel="stylesheet" href="{}">', ((sheet["url"],) for sheet in get_plugin_styles())
    )
