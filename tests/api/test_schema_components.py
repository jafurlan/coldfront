# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The embedded and full representations of a serializer are different OpenAPI components.

ColdFront picks a representation per *instance*: ``ProjectSerializer(nested=True)`` renders
``Meta.brief_fields``, the same class at the top level renders everything. drf-spectacular names
components per *class*, so without ``ColdFrontAutoSchema`` both claimed the name ``Project`` and
the first one the generator reached won for the whole document.

Nothing warned: from drf-spectacular's side there was one name and one schema, just the wrong one.
The generated TypeScript said a project retrieve returns six fields when it returns eighteen, so
the SPA could not see ``owner`` or ``tags`` at all. Which form won depended on path ordering, so
adding an unrelated app could flip it back.

A ``TestCase`` rather than a ``SimpleTestCase``: several serializers query ``core_objecttype``
while being built, and without a database the generator quietly emits a schema missing whichever
components those serializers reach.
"""

from django.test import TestCase
from drf_spectacular.drainage import GENERATOR_STATS
from drf_spectacular.generators import SchemaGenerator


class SchemaComponentTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        GENERATOR_STATS.reset()
        with GENERATOR_STATS.silence():
            schema = SchemaGenerator().get_schema(request=None, public=True)
        cls.components = schema["components"]["schemas"]
        cls.warnings = list(GENERATOR_STATS._warn_cache)

    def test_a_nested_serializer_gets_its_own_component(self):
        self.assertIn("Project", self.components)
        self.assertIn("ProjectBrief", self.components)

    def test_the_full_component_is_not_the_brief_one(self):
        full = set(self.components["Project"]["properties"])
        brief = set(self.components["ProjectBrief"]["properties"])

        # The bug was that these were equal.
        self.assertNotEqual(full, brief)
        self.assertLess(brief, full)

    def test_the_full_component_carries_what_only_it_renders(self):
        """The fields a client actually reaches for, and the ones the base serializer appends."""
        properties = self.components["Project"]["properties"]

        for name in ("owner", "group", "tenant", "tags", "user_count", "allocation_count"):
            with self.subTest(field=name):
                self.assertIn(name, properties)

        self.assertIn("permitted_actions", properties)
        self.assertIn("tabs", properties)

    def test_the_brief_component_is_the_brief_fields(self):
        self.assertEqual(
            set(self.components["ProjectBrief"]["properties"]),
            {"id", "url", "display", "name", "slug", "description"},
        )

    def test_an_embedded_reference_points_at_the_brief_component(self):
        """What an allocation embeds is the brief project, and the schema has to say which."""
        self.assertEqual(
            self.components["Allocation"]["properties"]["project"],
            {"$ref": "#/components/schemas/ProjectBrief"},
        )

    def test_every_model_that_is_embedded_somewhere_is_split(self):
        """
        Not only Project. ``User``, ``Tenant`` and ``Group`` were collapsed the same way, and
        ``Resource`` was full only by accident of path ordering.
        """
        for name in ("User", "Tenant", "Group", "Resource"):
            with self.subTest(model=name):
                self.assertIn("permitted_actions", self.components[name]["properties"])

    def test_writable_nested_serializers_are_left_alone(self):
        """
        A ``WritableNestedSerializer`` subclass exists only to be embedded, so it has no second
        form to be confused with. Suffixing it would rename every existing component for nothing.
        """
        self.assertIn("NestedGroup", self.components)
        self.assertNotIn("NestedGroupBrief", self.components)

    def test_no_two_serializers_claim_one_component_name(self):
        """
        Splitting the names is only safe while they stay distinct.

        Naming the embedded form ``NestedProject`` was the obvious first choice and it collided
        with the hand-written ``NestedGroupSerializer``, ``NestedTagSerializer`` and
        ``NestedTenantGroupSerializer``. drf-spectacular reports that as a warning and carries on
        emitting a wrong schema, so the warning is the thing to assert on.
        """
        collisions = [warning for warning in self.warnings if "identical names" in warning]

        self.assertEqual(collisions, [])

    def test_a_related_object_count_is_typed_as_a_number(self):
        """
        ``RelatedObjectCountField`` is a ``ReadOnlyField``, which carries no type, and was
        annotated as a string from its first commit -- matching the ``ContentTypeField`` above it
        in the file. It renders a ``Count`` annotation.
        """
        self.assertEqual(self.components["Project"]["properties"]["user_count"]["type"], "integer")

    def test_a_computed_invite_status_is_described(self):
        """Shown as a badge in the Django table, and not derivable client-side: expiry is a setting."""
        status = self.components["ProjectInvite"]["properties"]["status"]

        self.assertEqual(set(status["enum"]), {"pending", "expired", "accepted"})
