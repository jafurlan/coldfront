# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from importlib import import_module

from django.apps import AppConfig
from django.core.exceptions import ImproperlyConfigured
from django.utils.module_loading import import_string
from packaging import version

from coldfront.exceptions import IncompatiblePluginError
from coldfront.registry import registry

from .ui import PluginUIEntry, register_ui_entries

# Initialize plugin registry
registry["plugins"].update(
    {
        "installed": [],
        "ui_entries": {},
    }
)

DEFAULT_RESOURCE_PATHS = {}


class PluginConfig(AppConfig):
    """
    Subclass of Django's built-in AppConfig class, to be used for ColdFront plugins.
    """

    # Plugin metadata
    author = ""
    author_email = ""
    description = ""
    version = ""
    release_track = ""

    # Root URL path under /plugins. If not set, the plugin's label will be used.
    base_url = None

    # Minimum/maximum compatible versions of ColdFront
    min_version = None
    max_version = None

    # Default configuration parameters
    default_settings = {}

    # Mandatory configuration parameters
    required_settings = []

    # Middleware classes provided by the plugin
    middleware = []

    # Django apps to append to INSTALLED_APPS when plugin requires them.
    django_apps = []

    # Optional plugin resources
    # React bundles this plugin contributes to the SPA, as PluginUIEntry instances.
    ui = []

    # Keys of this plugin's PLUGINS_CONFIG entry to expose to its browser code. Empty by default:
    # PLUGINS_CONFIG is where credentials live, so nothing reaches the browser unless it is named.
    ui_settings = []

    def _load_resource(self, name):
        # Import from the configured path, if defined.
        if path := getattr(self, name, None):
            return import_string(f"{self.__module__}.{path}")

        # Fall back to the resource's default path. Return None if the module has not been provided.
        default_path = f"{self.__module__}.{DEFAULT_RESOURCE_PATHS[name]}"
        default_module, resource_name = default_path.rsplit(".", 1)
        try:
            module = import_module(default_module)
            return getattr(module, resource_name, None)
        except ModuleNotFoundError:
            pass

    def ready(self):
        from coldfront.models.features import register_models

        # Register models
        register_models(*self.get_models())

        # Register React UI entries (if defined). The only extension surface left: a plugin
        # contributes UI as a bundle the browser loads, not as templates and menus the server
        # renders. Its React equivalents are `host.slots.add` and `host.nav.addMenu`.
        register_ui_entries(self)

    @classmethod
    def validate(cls, user_config, coldfront_version):

        # Enforce version constraints
        current_version = version.parse(coldfront_version)
        if cls.min_version is not None:
            min_version = version.parse(cls.min_version)
            if current_version < min_version:
                raise IncompatiblePluginError(
                    f"Plugin {cls.__module__} requires ColdFront minimum version {cls.min_version} (current: "
                    f"{coldfront_version})."
                )
        if cls.max_version is not None:
            max_version = version.parse(cls.max_version)
            if current_version > max_version:
                raise IncompatiblePluginError(
                    f"Plugin {cls.__module__} requires ColdFront maximum version {cls.max_version} (current: "
                    f"{coldfront_version})."
                )

        # Verify required configuration settings
        for setting in cls.required_settings:
            if setting not in user_config:
                raise ImproperlyConfigured(
                    f"Plugin {cls.__module__} requires '{setting}' to be present in the PLUGINS_CONFIG section of "
                    f"configuration.py."
                )

        # Apply default configuration values
        for setting, value in cls.default_settings.items():
            if setting not in user_config:
                user_config[setting] = value


__all__ = (
    "PluginConfig",
    "PluginUIEntry",
)
