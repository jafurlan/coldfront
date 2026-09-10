# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
OpenAPI schema generation tuned for ColdFront's serializers.

drf-spectacular names a component after the serializer *class*, and its registry is keyed on that
name. ColdFront chooses the representation per *instance* instead: ``ProjectSerializer(nested=True)``
renders ``Meta.brief_fields`` and drops ``permitted_actions``/``tabs``. Both instances therefore
claim the name ``Project``, and whichever the generator reaches first wins for the whole document.

That is decided by path order, so it is arbitrary and it flips: ``Project``, ``User``, ``Tenant``
and ``Group`` all resolved to their brief form because an app that embeds them sorts before their
own viewset, while ``Resource`` happened to resolve full. The generated TypeScript then said a
project retrieve returns six fields when it returns eighteen -- the client could not see ``owner``
or ``tags`` at all. No warning was emitted, because from drf-spectacular's side nothing collided:
one name, one schema, just the wrong one.

It also names operations after the viewset action rather than the HTTP method, which the default
cannot distinguish. See ``get_operation_id``.
"""

from drf_spectacular.openapi import AutoSchema
from drf_spectacular.settings import spectacular_settings

__all__ = ("ColdFrontAutoSchema",)


class ColdFrontAutoSchema(AutoSchema):
    """Give a serializer's embedded representation its own component, and every operation a name."""

    def get_operation_id(self):
        """
        Name an operation after the action that serves it.

        The default derives the name from the path and the HTTP method, and drops path parameters
        while tokenizing -- so `/api/users/groups/` and `/api/users/groups/{id}/` tokenize
        identically and their PUT, PATCH and DELETE operations all collide. drf-spectacular
        resolves a collision by appending `_2` to whichever it reaches second, which is 108
        operations here, and which half gets the suffix depends on path ordering. An unrelated URL
        change could therefore swap two methods in the generated client without touching either
        endpoint.

        The action name is the fact the default is missing. `ColdFrontRouter` maps the list route's
        PUT/PATCH/DELETE onto `bulk_update`, `bulk_partial_update` and `bulk_destroy`, so those
        become `..._bulk_update` and the detail route keeps `..._update`. Both are now named for
        what they do, which the numeral never was.

        For a custom `@action` the trailing path token is its `url_path`, which a detail and a list
        action may share -- `form-schema` is offered on both. The method name cannot be shared, so
        it replaces that token. An action whose method and `url_path` agree, like `meta`, keeps the
        name it already had.
        """
        action = getattr(self.view, "action", None)
        if action is None:
            # A plain APIView. It has one handler per method, so the default cannot collide with
            # itself, and several here set an explicit `operation_id` anyway.
            return super().get_operation_id()

        tokens = [token.replace("-", "_") for token in self._tokenize_path()]
        if not tokens:
            tokens = ["root"]

        url_path = getattr(getattr(self.view, action, None), "url_path", None)
        if url_path is not None:
            token = url_path.replace("-", "_")
            if tokens[-1] == token:
                tokens[-1] = action
            verb = "list" if self.method == "GET" and self._is_list_view() else self.method_mapping[self.method.lower()]
            return self._join(tokens, verb)

        # A router-generated route. `action` is already the verb -- `retrieve`, `create`,
        # `bulk_destroy` -- so it is used directly rather than re-deriving one from the method.
        return self._join(tokens, action)

    @staticmethod
    def _join(tokens, verb):
        if spectacular_settings.OPERATION_ID_METHOD_POSITION == "PRE":
            return "_".join([verb, *tokens])
        return "_".join([*tokens, verb])

    def get_serializer_name(self, serializer, direction):
        name = serializer.__class__.__name__
        if self._renders_brief(serializer):
            # `_get_serializer_name` strips a trailing "Serializer", so this lands as `ProjectBrief`
            # -- named for `Meta.brief_fields`, the thing that makes it different. Deliberately not
            # `NestedProject`: the `WritableNestedSerializer` subclasses already own that name.
            return f"{name.removesuffix('Serializer')}BriefSerializer"
        return name

    @staticmethod
    def _renders_brief(serializer):
        """
        Whether this instance renders fewer fields than its class would at the top level.

        Being nested is not enough on its own, and neither is having `brief_fields`. A
        `WritableNestedSerializer` subclass exists only to be embedded and is named for it, so it
        has no second form to be confused with -- suffixing it would rename every existing
        `NestedX` component to `NestedXBrief` and say nothing new.

        A serializer with no `brief_fields` still needs the split: nested drops
        `permitted_actions` and `tabs`, so the two forms differ even when the field list does not.
        """
        if not getattr(serializer, "nested", False) or serializer.__class__.__name__.startswith("Nested"):
            return False
        return bool(getattr(serializer.Meta, "brief_fields", None)) or serializer.reports_permitted_actions
