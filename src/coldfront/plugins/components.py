# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The React twin of :class:`~coldfront.plugins.templates.PluginTemplateExtension`.

A plugin author who already knows how to inject content into a ColdFront page should not have to
learn a second model to do it on a React page. So this class has the **same eight method names**
and the same ``models`` filter; the only difference is what the methods return -- a reference to a
component in the plugin's prebuilt bundle rather than an HTML string.

    class UsageExtension(PluginComponentExtension):
        models = ["ras.allocation"]

        def right_page(self):
            return self.component("AllocationUsage", {"pk": self.context["object"].pk})

The component name is namespaced by the plugin, so two plugins may both ship a component called
``AllocationUsage`` without colliding.
"""

from django.apps import apps
from django.utils.translation import gettext as _

__all__ = ("PluginComponentExtension",)


class PluginComponentExtension:
    """
    Register React components to be rendered into named slots on ColdFront pages.

    ``models`` names the model detail/list pages this extension contributes to::

        models = ["<app_label>.<model_name>", ...]

    Leaving it None registers the extension for every model.

    ``self.context`` provides:

    * ``object`` -- the object being viewed (detail views) or the model class (list views)
    * ``request`` -- the current request
    * ``settings`` -- global ColdFront settings
    * ``config`` -- this plugin's configuration parameters

    ``object`` is the Django instance, not its serialized form, so an extension can read any field
    it likes -- exactly as a ``PluginTemplateExtension`` would. Whatever it puts in a component's
    props must be JSON-serializable.
    """

    models = None

    def __init__(self, context):
        self.context = context

    @classmethod
    def plugin_label(cls):
        """
        Return the app label of the plugin this extension belongs to.

        This is the same label the plugin's bundle is registered under, which is what lets the
        client find the component's code.
        """
        app_config = apps.get_containing_app_config(cls.__module__)
        if app_config is None:
            raise RuntimeError(_("{cls} is not inside an installed application.").format(cls=cls.__name__))
        return app_config.label

    def component(self, name, props=None) -> dict:
        """
        Return a reference to a component in this plugin's Inertia bundle.

        Args:
            name: The key the component is exported under in the bundle.
            props: Props to pass it. Must be JSON-serializable.
        """
        if props is not None and not isinstance(props, dict):
            raise TypeError(_("component props must be a dictionary"))

        return {
            "component": f"plugins/{self.plugin_label()}/{name}",
            "props": props or {},
        }

    #
    # Global slots
    #

    def head(self):
        """
        Components rendered into the page head area. Rarely needed; prefer a real slot.
        """
        raise NotImplementedError

    def navbar(self):
        """
        Components rendered into the top navigation bar.
        """
        raise NotImplementedError

    #
    # Object list views
    #

    def list_buttons(self):
        """
        Components rendered alongside the action buttons on a list page.
        """
        raise NotImplementedError

    #
    # Object detail views
    #

    def buttons(self):
        """
        Components rendered alongside the action buttons on a detail page.
        """
        raise NotImplementedError

    def alerts(self):
        """
        Components rendered at the top of a detail page.
        """
        raise NotImplementedError

    def left_page(self):
        """
        Components rendered in the left column of a detail page.
        """
        raise NotImplementedError

    def right_page(self):
        """
        Components rendered in the right column of a detail page.
        """
        raise NotImplementedError

    def full_width_page(self):
        """
        Components rendered across the full width of a detail page.
        """
        raise NotImplementedError
