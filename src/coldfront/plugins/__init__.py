# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

import collections
from importlib import import_module

from django.apps import AppConfig
from django.core.exceptions import ImproperlyConfigured
from django.utils.module_loading import import_string
from packaging import version

from coldfront.exceptions import IncompatiblePluginError
from coldfront.registry import registry

from .components import PluginComponentExtension
from .registration import (
    register_component_extensions,
    register_menu,
    register_menu_items,
    register_template_extensions,
)
from .templates import PluginTemplateExtension

# Initialize plugin registry
registry["plugins"].update(
    {
        "installed": [],
        "menus": [],
        "menu_items": {},
        "template_extensions": collections.defaultdict(list),
        # React components contributed to page slots, keyed by model label (None = all models).
        "component_extensions": collections.defaultdict(list),
        # Prebuilt frontend bundles contributed by plugins, as {plugin_label: static_path}.
        "inertia_bundles": {},
        # Prebuilt stylesheets contributed by plugins, as {plugin_label: static_path}.
        "inertia_stylesheets": {},
    }
)

DEFAULT_RESOURCE_PATHS = {
    "menu": "navigation.menu",
    "menu_items": "navigation.menu_items",
    "template_extensions": "template_content.template_extensions",
    "component_extensions": "component_content.component_extensions",
}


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
    menu = None
    menu_items = None
    template_extensions = None
    component_extensions = None

    # Path (relative to a static files directory) of a prebuilt ES module contributing React
    # pages and components to the Inertia frontend, e.g. "myplugin/inertia/pages.js". The
    # module must default-export a mapping of component name to a lazy import function.
    inertia_bundle = None

    # Path (relative to a static files directory) of a prebuilt stylesheet for the components in
    # `inertia_bundle`, e.g. "myplugin/inertia/plugin.css". Only needed if the plugin writes its
    # own Tailwind utility classes: components imported from `@coldfront/ui` are already covered
    # by the host stylesheet. See docs/plugins/react-frontend.md.
    inertia_styles = None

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

        # Register template content (if defined)
        if template_extensions := self._load_resource("template_extensions"):
            register_template_extensions(template_extensions)

        # Register React slot content (if defined)
        if component_extensions := self._load_resource("component_extensions"):
            register_component_extensions(component_extensions)

        # Register navigation menu and/or menu items (if defined)
        if menu := self._load_resource("menu"):
            register_menu(menu)
        if menu_items := self._load_resource("menu_items"):
            register_menu_items(self.verbose_name, menu_items)

        # Register a prebuilt Inertia bundle and stylesheet (if defined)
        if self.inertia_bundle:
            registry["plugins"]["inertia_bundles"][self.label] = self.inertia_bundle
        if self.inertia_styles:
            registry["plugins"]["inertia_stylesheets"][self.label] = self.inertia_styles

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
    "PluginComponentExtension",
    "PluginTemplateExtension",
    "PluginConfig",
)
