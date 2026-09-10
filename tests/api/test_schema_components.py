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

import re
from collections import Counter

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


class OperationIdTest(TestCase):
    """
    Every operation has its own name, and the name says what the operation does.

    drf-spectacular derives an operation id from the path and the HTTP method, and drops path
    parameters while tokenizing -- so `/api/users/groups/` and `/api/users/groups/{id}/` tokenize
    identically and their PUT, PATCH and DELETE operations collided. The resolution is a `_2`
    suffix on whichever the generator reaches second, which was 108 operations, and which half of
    each pair got the suffix depended on path ordering. An unrelated URL change could swap two
    methods in the generated client without either endpoint being touched.
    """

    @classmethod
    def setUpTestData(cls):
        with GENERATOR_STATS.silence():
            schema = SchemaGenerator().get_schema(request=None, public=True)
        cls.schema = schema
        cls.operations = {
            (path, method): operation["operationId"]
            for path, item in schema["paths"].items()
            for method, operation in item.items()
            if isinstance(operation, dict) and "operationId" in operation
        }

    def test_no_operation_id_is_used_twice(self):
        counts = Counter(self.operations.values())
        duplicates = {name: count for name, count in counts.items() if count > 1}

        self.assertEqual(duplicates, {})

    def test_nothing_is_disambiguated_by_a_numeral(self):
        """`_2` is not a name. It says only that something else got there first."""
        suffixed = sorted(name for name in self.operations.values() if re.search(r"_\d+$", name))

        self.assertEqual(suffixed, [])

    def test_a_bulk_operation_is_named_for_being_one(self):
        """
        The list route's PUT/PATCH/DELETE are `ColdFrontRouter`'s bulk actions. The HTTP method
        cannot tell them from the detail route's, and the action name can.
        """
        self.assertEqual(self.operations[("/api/users/groups/", "put")], "users_groups_bulk_update")
        self.assertEqual(self.operations[("/api/users/groups/", "patch")], "users_groups_bulk_partial_update")
        self.assertEqual(self.operations[("/api/users/groups/", "delete")], "users_groups_bulk_destroy")

    def test_the_single_object_operation_keeps_the_plain_name(self):
        self.assertEqual(self.operations[("/api/users/groups/{id}/", "put")], "users_groups_update")
        self.assertEqual(self.operations[("/api/users/groups/{id}/", "get")], "users_groups_retrieve")

    def test_an_action_offered_on_both_routes_is_told_apart_by_its_method_name(self):
        """
        A custom action's trailing path token is its `url_path`, which a list and a detail action
        may share -- `form-schema` is offered on both. Their Python method names cannot be shared.
        """
        self.assertEqual(
            self.operations[("/api/ras/allocations/form-schema/", "get")],
            "ras_allocations_form_schema_retrieve",
        )
        self.assertEqual(
            self.operations[("/api/ras/allocations/{id}/form-schema/", "get")],
            "ras_allocations_object_form_schema_retrieve",
        )

    def test_an_action_offered_on_one_route_keeps_the_name_it_had(self):
        """`meta` needed no disambiguation and should not have been renamed to get it."""
        self.assertEqual(self.operations[("/api/ras/allocations/meta/", "get")], "ras_allocations_meta_retrieve")

    def test_a_plain_apiview_is_left_to_the_default(self):
        """No viewset action to read, one handler per method, so nothing can collide with itself."""
        self.assertEqual(self.operations[("/api/users/config/", "patch")], "users_config_partial_update")
        self.assertEqual(self.operations[("/api/navigation/", "get")], "navigation_retrieve")
