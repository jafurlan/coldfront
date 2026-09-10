# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The detail-page tabs that apply to one specific object.

``meta`` reports the static half of every registered ``ViewTab`` -- label, weight, permission,
path. The other half cannot be answered there: ``visible`` and ``badge`` are callables evaluated
against an instance, and ``hide_if_empty`` depends on what the badge returns. That resolution
happens here, on the object itself, exactly as ``model_view_tabs`` does it for the Django UI.

Detail responses only. A badge callable may query, and core and plugin tabs alike are free to make
them arbitrarily expensive, so resolving them across a page of rows is not something a client
should be able to ask for.
"""

from django.urls.exceptions import NoReverseMatch
from django.utils.encoding import force_str
from django.utils.module_loading import import_string
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from coldfront.registry import registry
from coldfront.views import get_action_url

__all__ = ("TABS_FIELD", "ObjectTabsField", "resolve_tabs")

#: The response key, and the `?include=` token that asks for it.
TABS_FIELD = "tabs"

TABS_SCHEMA = {
    "type": "array",
    "nullable": True,
    "readOnly": True,
    "description": (
        "Detail-page tabs that apply to this object, with per-object visibility and badges "
        "resolved. Null on list responses: a badge may query, so it is answered per object only."
    ),
    "items": {
        "type": "object",
        "properties": {
            "name": {"type": "string"},
            "path": {"type": "string"},
            "label": {"type": "string"},
            "badge": {"nullable": True},
            "weight": {"type": "integer"},
            "legacy_url": {"type": "string", "nullable": True},
        },
    },
}


def resolve_tabs(instance, user):
    """
    The tabs to show for ``instance``, ordered by weight.

    A deliberate re-use of the same registry, the same ``ViewTab.render()`` and the same permission
    check the template tag uses, so the two interfaces cannot show different tabs.
    """
    opts = instance._meta
    views = registry["views"].get(opts.app_label, {}).get(opts.model_name, [])

    tabs = []
    for config in views:
        if not config["detail"] or not config["name"]:
            continue
        view = import_string(config["view"]) if isinstance(config["view"], str) else config["view"]
        tab = getattr(view, "tab", None)
        if tab is None:
            continue
        if tab.permission and not user.has_perm(tab.permission):
            continue

        attrs = tab.render(instance)
        if attrs is None:
            continue

        try:
            legacy_url = get_action_url(instance, action=config["name"], kwargs={"pk": instance.pk})
        except NoReverseMatch:
            continue

        tabs.append(
            {
                "name": config["name"],
                "path": config["path"],
                "label": force_str(attrs["label"]),
                # A badge is whatever the tab returns -- usually a count, sometimes a string.
                "badge": attrs["badge"] if attrs["badge"] is None else force_str(attrs["badge"]),
                "weight": attrs["weight"],
                "legacy_url": legacy_url,
            }
        )

    return sorted(tabs, key=lambda tab: (tab["weight"], tab["label"]))


@extend_schema_field(TABS_SCHEMA)
class ObjectTabsField(serializers.Field):
    """Serializes the resolved tabs for the object being rendered."""

    def __init__(self, **kwargs):
        kwargs.setdefault("read_only", True)
        super().__init__(**kwargs)

    def get_attribute(self, instance):
        return instance

    def to_representation(self, instance):
        if not getattr(self.parent, "_include_tabs", False):
            return None
        request = self.context.get("request")
        if request is None:
            return None
        return resolve_tabs(instance, request.user)
