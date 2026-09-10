# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The bridge from a view's template context to Inertia page props.

The generic views build one context dict and hand it either to a Django template or to here.
That is the whole point of the coexistence design: there is a single code path producing the
data, and the only decision a view makes is which renderer consumes it.

Keys the generic views are known to produce are serialized by type. Anything a subclass added
through ``get_extra_context()`` goes through :func:`serialize_extra`, which handles the shapes
that actually occur -- model instances, querysets, containers and primitives -- and falls back
to ``force_str`` for anything else so that an unexpected object degrades to a readable string
instead of a 500.
"""

from django.db.models import Model, QuerySet
from django.db.models.base import ModelBase
from django.utils.encoding import force_str
from django.utils.functional import Promise

from coldfront.views.object_actions import ObjectAction

from .forms import serialize_form
from .props import serialize_actions, serialize_breadcrumbs, serialize_model, serialize_object, serialize_tabs
from .slots import serialize_slots
from .tables import serialize_table

__all__ = (
    "serialize_context",
    "serialize_extra",
)

# Context entries consumed by the Django template layer that have no meaning to React.
IGNORED_KEYS = frozenset(
    {
        "base_template",  # Template inheritance path
        "tab",  # The ViewTab object; surfaced as tabs[].is_active instead
        "table_config",  # DOM id for the table config modal
        "view",  # Added by Django's ContextMixin
    }
)

# Values these types can be handed to the JSON encoder untouched.
PASSTHROUGH_TYPES = (bool, int, float, str, Promise)


def serialize_extra(value, request, target=None):
    """
    Serialize a value a view added to its context outside the well-known keys.

    Args:
        value: The context value.
        request: The current request, needed by the object serializers.
        target: The page's object, used to resolve URLs for any ObjectAction found here.
    """
    if value is None or isinstance(value, PASSTHROUGH_TYPES):
        return value
    if isinstance(value, type) and issubclass(value, ObjectAction):
        # Views expose extra buttons as ObjectAction classes -- workflow transitions, most often.
        # They carry a URL, so serialize them the way the `actions` key is serialized.
        if target is None:
            return None
        # serialize_actions() drops an action whose URL will not reverse, so this can come back
        # empty -- the button simply is not offered.
        serialized = serialize_actions([value], target, request, return_url=request.get_full_path())
        return serialized[0] if serialized else None
    if isinstance(value, ModelBase):
        return serialize_model(value)
    if isinstance(value, Model):
        return serialize_object(value, request, nested=True)
    if isinstance(value, QuerySet):
        return [serialize_extra(item, request, target) for item in value]
    if isinstance(value, dict):
        return {force_str(key): serialize_extra(item, request, target) for key, item in value.items()}
    if isinstance(value, (list, tuple, set, frozenset)):
        return [item for item in (serialize_extra(v, request, target) for v in value) if item is not None]
    # Dates, Decimal, UUID and Money are all handled by ColdFrontInertiaJsonEncoder; anything
    # else becomes its string form rather than failing the page.
    return value if hasattr(value, "isoformat") else force_str(value)


def serialize_context(context, request, actions_target=None, page_kind=None) -> dict:
    """
    Return a view's context as Inertia page props.

    Args:
        context: The context dict the view built.
        request: The current request.
        actions_target: The object or model that ``context["actions"]`` apply to.
        page_kind: The view's ``component_kind``, which decides which plugin slots apply.
    """
    return_url = context.get("return_url") or request.get_full_path()
    instance = context.get("object")
    props = {}

    for key, value in context.items():
        if key in IGNORED_KEYS:
            continue

        if key == "object":
            props["object"] = serialize_object(value, request) if value is not None else None
        elif key == "record":
            # The object this page is *about*, when that is not the page's own object: a tab
            # showing a related record, such as an allocation's storage quota. The header stays
            # the parent's -- its title, breadcrumbs and tab strip -- while the attribute card
            # and the action buttons belong to the record. Serialized in full rather than
            # nested, because it is the page's content and not a link to somewhere else.
            props["record"] = serialize_object(value, request) if value is not None else None
        elif key in ("model", "child_model", "prerequisite_model"):
            props[key] = serialize_model(value) if value is not None else None
        elif key == "table":
            props["table"] = serialize_table(value, request, return_url=return_url) if value is not None else None
        elif key in ("form", "filter_form"):
            props[key] = serialize_form(value) if value is not None else None
        elif key == "actions":
            # `instance` is the parent on a child-objects page, which is where an action such as
            # "Remove Selected" has to get its project pk from.
            props["actions"] = serialize_actions(value, actions_target, request, return_url=return_url, parent=instance)
        elif key == "table_configs":
            props["table_configs"] = [
                {"id": config.pk, "name": config.name, "description": config.description} for config in value
            ]
        else:
            props[key] = serialize_extra(value, request, target=instance)

    props["return_url"] = return_url

    # Plugin contributions to the page's named slots. The target is the object on a detail page
    # and the model on a list page, matching how the template extensions are filtered.
    slot_target = instance if page_kind == "Detail" else context.get("model")
    props["slots"] = serialize_slots(slot_target, request, kind=page_kind)

    # Detail pages need their tab strip and breadcrumb trail. Both come from registered views
    # and model metadata, so a plugin gets them without doing anything.
    if instance is not None and getattr(instance, "pk", None):
        props["tabs"] = serialize_tabs(instance, request, active_tab=context.get("tab"))
        props["breadcrumbs"] = serialize_breadcrumbs(instance)

    return props
