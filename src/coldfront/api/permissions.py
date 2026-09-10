# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Per-object permissions on API responses.

The Django UI decides per row whether to render an edit or delete button. A React client needs the
same answer, and the naive way to give it -- asking ``restrict()`` once per object -- would issue a
query per row.

``restrict()`` is a queryset filter, so the whole page can be answered with one query per action
instead: filter the page's primary keys by each action and keep the set that survives.
"""

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from coldfront.api.meta import model_actions
from coldfront.users.constants import RESERVED_ACTIONS

__all__ = ("PERMITTED_ACTIONS_FIELD", "ObjectPermissionsField", "PagePermissions", "checked_actions")

#: The response key. Deliberately not `permissions`: users.Group already has a field by that name
#: for its own ObjectPermission relation, and silently shadowing a real field would corrupt writes.
PERMITTED_ACTIONS_FIELD = "permitted_actions"

# `view` is left out: an object the user cannot view is not in the response to begin with. `add`
# is not about an existing object at all, and is reported by the model meta endpoint instead.
BUILTIN_ACTIONS = ("change", "delete")


def checked_actions(model):
    """The actions reported per object: the two that apply to an existing row, plus custom ones.

    Custom actions come from ``Meta.permissions`` via ``registry["model_actions"]``, so an action a
    plugin declares on its own model is reported without any further registration.
    """
    custom = [action for action in model_actions(model) if action not in RESERVED_ACTIONS]
    return [*BUILTIN_ACTIONS, *custom]


class PagePermissions:
    """
    Which of a page's objects the user may act on, resolved one action at a time.

    Built once per serialized page and shared by every row, so the cost is a fixed handful of
    queries regardless of page size. Superusers short-circuit inside ``restrict()``, so admin pages
    cost one trivial query per action.
    """

    def __init__(self, model, user, pks):
        self.model = model
        self.user = user
        self.pks = list(pks)
        self.actions = checked_actions(model)
        self._cache = {}

    def _permitted_pks(self, action):
        if action not in self._cache:
            self._cache[action] = (
                set(self.model.objects.restrict(self.user, action).filter(pk__in=self.pks).values_list("pk", flat=True))
                if self.pks
                else set()
            )
        return self._cache[action]

    def for_object(self, obj):
        return {action: obj.pk in self._permitted_pks(action) for action in self.actions}


@extend_schema_field(
    {
        "type": "object",
        "nullable": True,
        "readOnly": True,
        "additionalProperties": {"type": "boolean"},
        "description": (
            "What the requesting user may do with this object. Null unless asked for: always "
            "present on a single object, and on a list only with `?include=permitted_actions`."
        ),
    }
)
class ObjectPermissionsField(serializers.Field):
    """
    Serializes ``{"change": true, "delete": false, ...}`` for the object being rendered.

    The primary keys are taken from the root serializer's instance, so a list response resolves the
    whole page while rendering its first row and every later row is answered from memory.

    The field is always declared, so the generated OpenAPI client has a type for it, but it
    resolves to null -- and issues no queries at all -- unless the caller asked for it.
    """

    def __init__(self, **kwargs):
        kwargs.setdefault("read_only", True)
        super().__init__(**kwargs)

    def get_attribute(self, instance):
        # The field describes the object itself rather than one of its attributes.
        return instance

    def to_representation(self, instance):
        if not getattr(self.parent, "_include_permissions", False):
            return None
        # Serializing outside a request -- an internal caller, a fixture dump -- has no user to
        # answer for, and must not be a hard error.
        if self.context.get("request") is None:
            return None
        return self._page_permissions().for_object(instance)

    def _page_permissions(self):
        # `root` is the ListSerializer for a page and the object serializer for a single object,
        # so the cache lands in the right place either way.
        root = self.root
        cached = getattr(root, "_page_permissions", None)
        if cached is None:
            objects = _as_list(root.instance)
            cached = PagePermissions(
                self.parent.Meta.model,
                self.context["request"].user,
                [obj.pk for obj in objects if getattr(obj, "pk", None) is not None],
            )
            root._page_permissions = cached
        return cached


def _as_list(instance):
    """A serializer's instance, whether it is one object, a page, or nothing at all."""
    if instance is None:
        return []
    if hasattr(instance, "_meta"):
        return [instance]
    return list(instance)
