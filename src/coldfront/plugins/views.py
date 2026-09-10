# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from collections import OrderedDict

from django.apps import apps
from django.urls.exceptions import NoReverseMatch
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.reverse import reverse
from rest_framework.views import APIView

from coldfront.api.utils import IsSuperuser
from coldfront.plugins.ui import SDK_VERSION, get_ui_entries
from coldfront.registry import registry


@extend_schema(exclude=True)
class InstalledPluginsAPIView(APIView):
    """
    API view for listing all installed plugins
    """

    permission_classes = [IsSuperuser]
    _ignore_model_permissions = True
    schema = None

    def get_view_name(self):
        return "Installed Plugins"

    @staticmethod
    def _get_plugin_data(plugin_app_config):
        return {
            "name": plugin_app_config.verbose_name,
            "package": plugin_app_config.name,
            "author": plugin_app_config.author,
            "author_email": plugin_app_config.author_email,
            "description": plugin_app_config.description,
            "version": plugin_app_config.version,
            "release_track": plugin_app_config.release_track,
        }

    def get(self, request, format=None):
        return Response(
            [self._get_plugin_data(apps.get_app_config(plugin)) for plugin in registry["plugins"]["installed"]]
        )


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
