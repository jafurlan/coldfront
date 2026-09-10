# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Slot serialization: which plugin components render where on a page.

This is the React side of ColdFront's existing template-extension system. The template UI calls
``{% plugin_right_page object %}`` and gets HTML; a React page receives::

    "slots": {"right_page": [{"component": "plugins/demo/Usage", "props": {"pk": 1}}]}

and renders ``<Slot name="right_page" />``. The filtering logic below is deliberately the same
shape as ``coldfront.core.templatetags.plugins._get_registered_content``, including the trick of
skipping methods a subclass never overrode.
"""

from django.conf import settings

from coldfront.plugins.components import PluginComponentExtension
from coldfront.registry import registry

__all__ = (
    "SLOT_NAMES",
    "slots_for_kind",
    "serialize_slots",
)

# Rendered on every page, as base/base.html does for the template equivalents.
GLOBAL_SLOTS = ("head", "navbar")

# Object list pages only.
LIST_SLOTS = ("list_buttons",)

# Object detail pages only.
DETAIL_SLOTS = ("buttons", "alerts", "left_page", "right_page", "full_width_page")

# The eight extension points, matching PluginTemplateExtension's method names exactly so plugin
# authors do not have to learn a second vocabulary.
SLOT_NAMES = GLOBAL_SLOTS + LIST_SLOTS + DETAIL_SLOTS


def slots_for_kind(kind) -> tuple[str, ...]:
    """
    Return the slots a page of the given kind renders.

    List and detail pages get different slots, exactly as the Django templates do -- a detail-only
    method such as ``right_page()`` must never be called with a model class in ``context["object"]``,
    because an extension quite reasonably expects an instance there. Edit pages get only the global
    slots, matching ``generic/object_edit.html``, which includes no plugin content.

    Args:
        kind: The view's ``component_kind`` ("List", "Detail", "Edit", "Children").
    """
    if kind in ("List", "Children"):
        return GLOBAL_SLOTS + LIST_SLOTS
    if kind == "Detail":
        return GLOBAL_SLOTS + DETAIL_SLOTS
    return GLOBAL_SLOTS


def _extensions_for(target):
    """
    Return the extension classes that apply to ``target``: the global ones plus any registered
    for its model.
    """
    extensions = list(registry["plugins"]["component_extensions"].get(None, []))
    if target is not None and hasattr(target, "_meta"):
        extensions.extend(registry["plugins"]["component_extensions"].get(target._meta.label_lower, []))
    return extensions


def _as_list(result) -> list[dict]:
    """
    Normalise a slot method's return value. A method may return one component, several, or None.
    """
    if result is None:
        return []
    if isinstance(result, dict):
        return [result]
    return list(result)


def serialize_slots(target, request, kind=None) -> dict[str, list[dict]]:
    """
    Return the plugin components to render on this page, keyed by slot name.

    Slots with no contributions are omitted, so a site with no plugins pays a couple of dict
    lookups and adds nothing to the payload.

    Args:
        target: The object being viewed, or the model class for a list page.
        request: The current request.
        kind: The page kind, which decides which slots apply. See :func:`slots_for_kind`.
    """
    extensions = _extensions_for(target)
    slot_names = slots_for_kind(kind)
    if not extensions or not slot_names:
        return {}

    slots: dict[str, list[dict]] = {}

    for extension_class in extensions:
        # Plugin config is keyed by the top-level module, matching the template-tag behaviour.
        plugin_name = extension_class.__module__.split(".")[0]
        context = {
            "object": target,
            "request": request,
            "settings": settings,
            "config": settings.PLUGINS_CONFIG.get(plugin_name, {}),
        }
        instance = extension_class(context)

        for slot in slot_names:
            # A method the subclass did not override would only raise NotImplementedError.
            if getattr(extension_class, slot) is getattr(PluginComponentExtension, slot):
                continue
            components = _as_list(getattr(instance, slot)())
            if components:
                slots.setdefault(slot, []).extend(components)

    return slots
