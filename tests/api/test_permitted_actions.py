# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext

from coldfront.ras.models import Project
from coldfront.users.models import Group, ObjectPermission, User

LIST_URL = "/api/ras/projects/"


def grant(user, model, *actions, constraints=None):
    perm = ObjectPermission.objects.create(
        name=f"{model._meta.model_name}-{'-'.join(actions)}",
        actions=list(actions),
        constraints=constraints,
    )
    perm.object_types.add(ContentType.objects.get_for_model(model))
    perm.users.add(user)


class PermittedActionsTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = User.objects.create_user(username="owner")
        cls.other = User.objects.create_user(username="other")
        cls.mine = Project.objects.create(name="Mine", owner=cls.owner)
        cls.theirs = Project.objects.create(name="Theirs", owner=cls.other)

        grant(cls.owner, Project, "view")
        # Change is granted only for the project this user owns, so the two rows must differ.
        grant(cls.owner, Project, "change", constraints={"owner": "$user"})

    def setUp(self):
        self.client.force_login(self.owner)

    def rows(self, query=""):
        response = self.client.get(f"{LIST_URL}{query}")
        self.assertEqual(response.status_code, 200)
        return {row["name"]: row for row in response.json()["results"]}

    def test_null_on_a_list_unless_requested(self):
        """The key is always present, so the generated client has a type for it."""
        row = next(iter(self.rows().values()))

        self.assertIsNone(row["permitted_actions"])

    def test_costs_nothing_until_requested(self):
        self.client.get(LIST_URL)  # Warm the object-type and custom-field caches.

        with CaptureQueriesContext(connection) as without:
            self.client.get(LIST_URL)
        with CaptureQueriesContext(connection) as included:
            self.client.get(f"{LIST_URL}?include=permitted_actions")

        self.assertEqual(len(included.captured_queries), len(without.captured_queries) + 1)

    def test_present_on_a_list_when_requested(self):
        rows = self.rows("?include=permitted_actions")

        self.assertIn("permitted_actions", rows["Mine"])

    def test_reflects_object_level_permissions(self):
        """The same constraint that filters the queryset decides the per-row answer."""
        rows = self.rows("?include=permitted_actions")

        self.assertTrue(rows["Mine"]["permitted_actions"]["change"])
        self.assertFalse(rows["Theirs"]["permitted_actions"]["change"])
        self.assertFalse(rows["Mine"]["permitted_actions"]["delete"])

    def test_always_present_on_a_single_object(self):
        """One object costs one query per action, so there is nothing to opt into."""
        response = self.client.get(f"{LIST_URL}{self.mine.pk}/")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["permitted_actions"]["change"])

    def test_cost_does_not_grow_with_the_page(self):
        """
        Resolving per object would mean a query per row. `restrict()` is a queryset filter, so the
        whole page is answered with one query per action however many rows it holds.
        """
        url = f"{LIST_URL}?include=permitted_actions&limit=100"
        self.client.get(url)  # Warm the object-type and custom-field caches.

        with CaptureQueriesContext(connection) as two_rows:
            self.client.get(url)

        Project.objects.bulk_create([Project(name=f"Bulk {i}", owner=self.owner) for i in range(40)])

        with self.assertNumQueries(len(two_rows.captured_queries)):
            response = self.client.get(url)

        self.assertEqual(len(response.json()["results"]), 42)

    def test_unknown_include_is_rejected(self):
        response = self.client.get(f"{LIST_URL}?include=nonsense")

        self.assertEqual(response.status_code, 400)
        self.assertIn("nonsense", str(response.json()))

    def test_unbounded_page_is_rejected(self):
        """`limit=0` means every object; per-object work across an unbounded result set is a trap."""
        response = self.client.get(f"{LIST_URL}?include=permitted_actions&limit=0")

        self.assertEqual(response.status_code, 400)

    def test_oversized_page_is_rejected(self):
        response = self.client.get(f"{LIST_URL}?include=permitted_actions&limit=500")

        self.assertEqual(response.status_code, 400)

    def test_a_bounded_page_is_allowed(self):
        response = self.client.get(f"{LIST_URL}?include=permitted_actions&limit=100")

        self.assertEqual(response.status_code, 200)


class CustomActionTest(TestCase):
    """Actions declared in Meta.permissions are reported per object without further registration."""

    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_superuser(username="admin")

    def test_custom_actions_are_included(self):
        self.client.force_login(self.user)

        response = self.client.get("/api/ras/allocations/?include=permitted_actions&limit=10")

        self.assertEqual(response.status_code, 200)
        # Allocation declares approve/deny/activate/renew/revoke/request/expire in Meta.permissions.
        response = self.client.get("/api/ras/allocations/meta/")
        self.assertIn("approve", response.json()["permissions"])


class FieldNameCollisionTest(TestCase):
    """
    users.Group already has a field called `permissions`, which is why the per-object data is
    called `permitted_actions`. A response that shadowed the real field would corrupt writes.
    """

    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_superuser(username="admin")
        cls.permission = ObjectPermission.objects.create(name="Some permission", actions=["view"])
        cls.group = Group.objects.create(name="Group 1")
        cls.group.object_permissions.add(cls.permission)

    def test_groups_own_permissions_field_is_untouched(self):
        self.client.force_login(self.user)

        response = self.client.get(f"/api/users/groups/{self.group.pk}/")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual([p["id"] for p in body["permissions"]], [self.permission.pk])
        self.assertIn("permitted_actions", body)
        self.assertNotEqual(body["permissions"], body["permitted_actions"])
