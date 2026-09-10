# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The workflow transitions a user may perform on a specific object.

This is deliberately more expensive than it looks, and deliberately opt-in on lists. Resolving it
runs two gates per candidate transition: a Django permission check, which is cheap, and the
transition's own ``permission`` callable, which invokes **arbitrary plugin callbacks** against the
object. Those are unbounded -- a plugin may query per call -- so this must never be resolved across
an unbounded page.
"""

from django.urls.exceptions import NoReverseMatch
from django.utils.encoding import force_str
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from coldfront.views import get_action_url

__all__ = ("TRANSITIONS_FIELD", "TransitionsField", "WorkflowSerializerMixin")

#: The response key, and the `?include=` token that asks for it.
TRANSITIONS_FIELD = "transitions"

TRANSITION_SCHEMA = {
    "type": "array",
    "nullable": True,
    "readOnly": True,
    "description": (
        "Workflow transitions the requesting user may perform on this object, given its current "
        "state. Null unless asked for: always present on a single object, and on a list only with "
        "`?include=transitions`."
    ),
    "items": {
        "type": "object",
        "properties": {
            "name": {"type": "string"},
            "label": {"type": "string"},
            "transition": {"type": "string"},
            "target": {"type": "string", "nullable": True},
            "target_label": {"type": "string", "nullable": True},
            "target_color": {"type": "string", "nullable": True},
            "url": {"type": "string", "nullable": True},
        },
    },
}


@extend_schema_field(TRANSITION_SCHEMA)
class TransitionsField(serializers.Field):
    """Serializes the permitted transitions for the object being rendered."""

    def __init__(self, **kwargs):
        kwargs.setdefault("read_only", True)
        super().__init__(**kwargs)

    def get_attribute(self, instance):
        return instance

    def to_representation(self, instance):
        if not getattr(self.parent, "_include_transitions", False):
            return None

        request = self.context.get("request")
        view = self.context.get("view")
        flow_class = getattr(view, "flow_class", None)
        if request is None or flow_class is None:
            return None

        flow = flow_class(instance)
        targets = _transition_targets(flow_class)
        states = {state["value"]: state for state in flow_class.get_states()}

        transitions = []
        for action in flow.get_permitted_actions(request.user):
            target = targets.get(action.transition)
            state = states.get(target, {})
            transitions.append(
                {
                    "name": action.name,
                    "label": force_str(action.label) if action.label else action.name,
                    "transition": action.transition,
                    "target": target,
                    "target_label": state.get("label"),
                    "target_color": state.get("color"),
                    "url": _transition_url(instance, action.name),
                }
            )

        return transitions


def _transition_targets(flow_class):
    """
    The state each transition leads to, keyed by transition name.

    A transition declared from several sources reaches the same target from each, so one mapping
    describes them all.
    """
    return {item["name"]: item["target"] for item in flow_class.get_transition_graph()}


def _transition_url(instance, action_name):
    """
    The API endpoint that performs the transition.

    WorkflowViewSetMixin registers `POST /{pk}/{name}/` for each of the flow's actions, so this is
    a reverse of a route that already exists rather than a URL assembled by hand.
    """
    try:
        return get_action_url(instance, action=action_name, rest_api=True, kwargs={"pk": instance.pk})
    except NoReverseMatch:
        return None


class WorkflowSerializerMixin:
    """
    Adds ``transitions`` to a serializer whose model is driven by a workflow.

    Opting in explicitly, rather than detecting it, keeps the field out of the schema for the
    models that have no workflow -- a `transitions` key that is always null would be worse than no
    key at all.
    """

    # DRF's metaclass collects declared fields from `attrs` and from bases that already have
    # `_declared_fields`; a plain mixin's attributes are invisible to it, and the field would be
    # built from the model instead -- which fails, because no model has a `transitions` field.
    # Serializer.get_fields() deep-copies these, so one instance is safely shared.
    _declared_fields = {TRANSITIONS_FIELD: TransitionsField()}

    def get_field_names(self, declared_fields, info):
        names = super().get_field_names(declared_fields, info)
        if self.nested or TRANSITIONS_FIELD in names:
            return names
        return [*names, TRANSITIONS_FIELD]
