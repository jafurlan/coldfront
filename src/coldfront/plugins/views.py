# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from collections import OrderedDict, defaultdict

from django.apps import apps
from django.http import Http404
from django.urls.exceptions import NoReverseMatch
from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.reverse import reverse
from rest_framework.views import APIView

from coldfront.api.utils import IsSuperuser
from coldfront.core.plugins import get_local_plugins
from coldfront.plugins.serializers import InstalledPluginSerializer
from coldfront.plugins.ui import SDK_VERSION, get_ui_entries
from coldfront.registry import registry


def get_plugin_catalog():
    """
    Every configured plugin, with the React bundles it offers attached.

    Built from ``settings.PLUGINS`` rather than from the app registry, because the interesting
    case is a plugin that is configured and *not* running: a version mismatch leaves it out of
    ``registry["plugins"]["installed"]`` and out of ``INSTALLED_APPS``, so it has no app config to
    walk -- and an admin page that silently omitted it would hide the one fact worth showing.

    ``get_ui_entries`` covers only plugins that did load, which is why the join is by package name
    and a missing entry means no bundle rather than no plugin.
    """
    bundles = defaultdict(list)
    for entry in get_ui_entries():
        bundles[entry["package"]].append(entry)

    plugins = get_local_plugins()
    for name, plugin in plugins.items():
        plugin.ui = bundles[name]

    return plugins


class InstalledPluginsAPIView(APIView):
    """
    The plugins this deployment is configured with, whether or not they are running.

    Backs the admin plugins page. Superuser-only, matching the page: which plugins a deployment
    runs, at which versions, is deployment detail rather than something every user needs.
    """

    permission_classes = [IsSuperuser]
    _ignore_model_permissions = True

    def get_view_name(self):
        return "Installed Plugins"

    @extend_schema(responses=InstalledPluginSerializer(many=True), operation_id="plugins_installed_list")
    def get(self, request, format=None):
        # Hidden plugins are dropped from the listing but stay reachable by name, as on the Django
        # page: PLUGINS_CATALOG_CONFIG hides them from browsing, it does not make them secret.
        plugins = [plugin for plugin in get_plugin_catalog().values() if not plugin.hidden]

        return Response(InstalledPluginSerializer(plugins, many=True).data)


class InstalledPluginAPIView(APIView):
    """
    One configured plugin, addressed by the dotted import path it is listed under in ``PLUGINS``.
    """

    permission_classes = [IsSuperuser]
    _ignore_model_permissions = True

    def get_view_name(self):
        return "Installed Plugin"

    @extend_schema(responses=InstalledPluginSerializer, operation_id="plugins_installed_retrieve")
    def get(self, request, name, format=None):
        plugins = get_plugin_catalog()
        if name not in plugins:
            raise Http404(_("Plugin {name} not found").format(name=name))

        return Response(InstalledPluginSerializer(plugins[name]).data)


@extend_schema(exclude=True)
class PluginsAPIRootView(APIView):
    _ignore_model_permissions = True
    schema = None

    def get_view_name(self):
        return "Plugins"

    @staticmethod
    def _get_plugin_entry(plugin, app_config, request, format):
        # Check if the plugin specifies any API URLs
        api_app_name = f"{app_config.name}-api"
        try:
            entry = (
                getattr(app_config, "base_url", app_config.label),
                reverse(f"plugins-api:{api_app_name}:api-root", request=request, format=format),
            )
        except NoReverseMatch:
            # The plugin does not include an api-root url
            entry = None

        return entry

    def get(self, request, format=None):

        entries = []
        for plugin in registry["plugins"]["installed"]:
            app_config = apps.get_app_config(plugin)
            entry = self._get_plugin_entry(plugin, app_config, request, format)
            if entry is not None:
                entries.append(entry)

        return Response(
            OrderedDict(
                (("installed-plugins", reverse("plugins-api:plugins-list", request=request, format=format)), *entries)
            )
        )


PLUGIN_UI_SCHEMA = {
    "type": "object",
    "properties": {
        "sdk": {"type": "string", "description": "The plugin SDK version this ColdFront implements."},
        "plugins": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "string"},
                    "package": {"type": "string"},
                    "label": {"type": "string"},
                    "name": {"type": "string"},
                    "version": {"type": "string"},
                    "base_url": {"type": "string"},
                    "sdk": {"type": "string"},
                    "compatible": {"type": "boolean"},
                    "reason": {"type": "string", "nullable": True},
                    "module": {"type": "string"},
                    "css": {"type": "array", "items": {"type": "string"}},
                    "config": {"type": "object", "additionalProperties": True},
                },
            },
        },
    },
}


class PluginUIView(APIView):
    """
    The React bundles installed plugins contribute to the SPA.

    Authenticated rather than superuser-only, unlike the installed-plugins view above: every user
    of the SPA loads these, so every user must be able to see what was offered and why something
    was skipped.

    The shell inlines this same payload, so the SPA does not call this endpoint during boot -- a
    round trip before `createRouter` would blank the page on every entry into the app. It exists
    for tooling and for an operator asking why a plugin did not appear.
    """

    permission_classes = [IsAuthenticated]
    _ignore_model_permissions = True

    def get_view_name(self):
        return "Plugin UI"

    @extend_schema(responses={200: PLUGIN_UI_SCHEMA}, operation_id="plugins_ui_retrieve")
    def get(self, request, format=None):
        return Response({"sdk": SDK_VERSION, "plugins": get_ui_entries()})
