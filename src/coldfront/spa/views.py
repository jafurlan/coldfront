# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

import json

from django.conf import settings
from django.contrib.auth.mixins import LoginRequiredMixin
from django.middleware.csrf import get_token
from django.utils.cache import patch_vary_headers
from django.utils.safestring import mark_safe
from django.views.generic import TemplateView

from coldfront.plugins.ui import SDK_VERSION, get_ui_entries

from .manifest import dev_import_map, dev_server_url, get_manifest

__all__ = ("SPAShellView",)

# The three characters that could end a <script> block early. Escaping them as \uXXXX is valid
# inside a JSON string and they cannot appear outside one, so this is lossless. Django's
# json_script filter does the same, but hardcodes type="application/json" and so cannot render an
# import map.
_SCRIPT_ESCAPES = {
    ord(">"): "\\u003E",
    ord("<"): "\\u003C",
    ord("&"): "\\u0026",
}


def script_json(value):
    """Serialize ``value`` for embedding directly in a ``<script>`` element."""
    return mark_safe(json.dumps(value, separators=(",", ":")).translate(_SCRIPT_ESCAPES))


class SPAShellView(LoginRequiredMixin, TemplateView):
    """
    Serve the SPA's HTML shell for every URL under ``/app/``.

    Django renders the shell rather than Vite emitting a static ``index.html`` because two of its
    parts depend on runtime state: the import map is built from the installed plugins, and the
    bootstrap payload carries the session's user and CSRF token.

    Authentication is enforced here rather than in the browser. ``SESSION_COOKIE_SAMESITE`` is
    ``Strict``, so a cross-site link into ``/app/...`` arrives with no session cookie at all;
    bouncing through ``/login?next=`` -- a same-site request, which does carry the cookie -- gets
    the user back with one extra hop. Rendering the shell anonymously and repairing it client-side
    would instead flash a logged-out interface on every inbound link.
    """

    template_name = "spa/index.html"

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        dev_server = dev_server_url()

        plugins = get_ui_entries()
        loadable = [plugin for plugin in plugins if plugin["compatible"]]

        context["bootstrap"] = self.get_bootstrap(plugins)
        context["base_path"] = f"/{settings.BASE_PATH}"
        context["dev_server"] = dev_server

        # Stylesheets come from the shell rather than the loader so a plugin's components are
        # never painted unstyled, and so a plugin needs no `head()` slot to ship CSS.
        context["plugin_stylesheets"] = [href for plugin in loadable for href in plugin["css"]]

        # This preload is the reason blocking boot on plugin loading is acceptable: the bundles
        # download in parallel with the app's own chunks, so by the time main.tsx calls import()
        # they are already in the module map.
        context["plugin_preloads"] = [plugin["module"] for plugin in loadable]

        if dev_server is None:
            manifest = get_manifest()
            context["entry_url"] = manifest.entry_url
            context["stylesheets"] = manifest.stylesheets
            context["preloads"] = manifest.preloads
            context["import_map_json"] = script_json(manifest.import_map())
        else:
            # Plugin bundles are built files in either mode, so they need the map here too.
            context["import_map_json"] = script_json(dev_import_map(dev_server))

        return context

    def get_bootstrap(self, plugins):
        """
        The payload inlined into the shell.

        Inlined rather than fetched: the router needs ``appPath`` before it can resolve the first
        match, so a round trip here would blank the page on every entry into the app.
        """
        request = self.request
        user = request.user
        base_path = f"/{settings.BASE_PATH}"

        return {
            "basePath": base_path,
            "appPath": f"{base_path}app",
            "apiRoot": f"{base_path}api/",
            "staticUrl": settings.STATIC_URL,
            "csrfToken": get_token(request),
            "user": {
                "id": user.pk,
                "username": user.get_username(),
                "display": str(user),
                "email": user.email,
                "is_staff": user.is_staff,
                "is_superuser": user.is_superuser,
            },
            "version": settings.VERSION,
            "debug": settings.DEBUG,
            "sdk": SDK_VERSION,
            "pluginTimeouts": {
                "import": settings.SPA_PLUGIN_IMPORT_TIMEOUT,
                "register": settings.SPA_PLUGIN_REGISTER_TIMEOUT,
            },
            # Inlined rather than fetched from /api/plugins/ui/: the loader runs before the first
            # route resolves, and a round trip there would blank the page on every entry.
            "plugins": plugins,
        }

    def render_to_response(self, context, **response_kwargs):
        response = super().render_to_response(context, **response_kwargs)

        # The shell embeds a CSRF token and the current user, so it must never be stored by a
        # shared cache. ColdFrontMiddleware assigns Vary wholesale on the way out, but
        # SessionMiddleware re-patches "Cookie" afterwards because the session was read here.
        response["Cache-Control"] = "no-store"
        patch_vary_headers(response, ("Cookie",))
        return response
