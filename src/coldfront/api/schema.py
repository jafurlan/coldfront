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
"""

from drf_spectacular.openapi import AutoSchema

__all__ = ("ColdFrontAutoSchema",)


class ColdFrontAutoSchema(AutoSchema):
    """Give a serializer's embedded representation its own component."""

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
