# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The preferences endpoint: one document per user, read and written only by that user.

0A.2. It was registered with the router as a `ViewSet` whose only action was `list`, so the bound
method map was `{"get": "list"}` and `patch` was never routed as an action -- it answered only
because `ViewSetMixin.as_view` leaves the class's own `patch` visible to `View.dispatch`.
drf-spectacular reads the router's mapping, so PATCH never reached the schema and the generated
SPA client had no method for it at all.
"""

from django.test import TestCase

from coldfront.users.models import User, UserConfig

CONFIG_URL = "/api/users/config/"


class UserConfigAPITest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user(username="preferences-user")
        cls.other = User.objects.create_user(username="someone-else")

    def setUp(self):
        self.client.force_login(self.user)

    def config(self, user=None):
        return UserConfig.objects.get(user=user or self.user)

    def patch(self, payload):
        return self.client.patch(CONFIG_URL, payload, content_type="application/json")

    def test_it_requires_authentication(self):
        self.client.logout()

        self.assertIn(self.client.get(CONFIG_URL).status_code, (401, 403))

    def test_writing_a_preference_is_routed_and_persisted(self):
        """The bug: this verb reached the view by accident and was absent from the schema."""
        response = self.patch({"tables": {"AllocationTable": {"columns": ["slug", "status"]}}})

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(self.config().get("tables.AllocationTable.columns"), ["slug", "status"])

    def test_reading_returns_the_whole_tree(self):
        self.patch({"tables": {"AllocationTable": {"columns": ["slug"]}}})

        payload = self.client.get(CONFIG_URL).json()

        self.assertEqual(payload["tables"]["AllocationTable"]["columns"], ["slug"])

    def test_reading_can_be_scoped_to_one_path(self):
        """So a table asking for its own columns does not pull down every preference the user has."""
        self.patch(
            {
                "tables": {
                    "AllocationTable": {"columns": ["slug"]},
                    "ProjectTable": {"columns": ["name"]},
                }
            }
        )

        payload = self.client.get(CONFIG_URL, {"path": "tables.AllocationTable"}).json()

        self.assertEqual(payload, {"path": "tables.AllocationTable", "value": {"columns": ["slug"]}})

    def test_a_scoped_read_of_a_leaf_returns_the_value_itself(self):
        self.patch({"tables": {"AllocationTable": {"columns": ["slug", "status"]}}})

        payload = self.client.get(CONFIG_URL, {"path": "tables.AllocationTable.columns"}).json()

        self.assertEqual(payload["value"], ["slug", "status"])

    def test_an_unset_path_reads_as_null_in_a_body_a_client_can_parse(self):
        """
        DRF renders a bare `None` as a zero-length body with no content type, so returning the
        value alone made "unset" indistinguishable from a broken response and threw in `.json()`.
        """
        response = self.client.get(CONFIG_URL, {"path": "tables.NoSuchTable"})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"path": "tables.NoSuchTable", "value": None})

    def test_writing_one_table_leaves_the_others_alone(self):
        """A deep merge, not a replacement: two tables configured in either order both survive."""
        self.patch({"tables": {"AllocationTable": {"columns": ["slug"]}}})
        self.patch({"tables": {"ProjectTable": {"columns": ["name"]}}})

        tables = self.client.get(CONFIG_URL, {"path": "tables"}).json()["value"]

        self.assertEqual(tables["AllocationTable"]["columns"], ["slug"])
        self.assertEqual(tables["ProjectTable"]["columns"], ["name"])

    def test_a_non_object_body_is_rejected_rather_than_crashing(self):
        """`deepmerge` calls `.items()` on it, so a list used to be a 500."""
        response = self.client.patch(CONFIG_URL, ["nope"], content_type="application/json")

        self.assertEqual(response.status_code, 400)

    #
    # Removing a preference, which PATCH cannot express
    #

    def test_deleting_a_path_removes_it(self):
        self.patch(
            {
                "tables": {
                    "AllocationTable": {"columns": ["slug"]},
                    "ProjectTable": {"columns": ["name"]},
                }
            }
        )

        response = self.client.delete(f"{CONFIG_URL}?path=tables.AllocationTable")

        self.assertEqual(response.status_code, 200, response.content)
        self.assertNotIn("AllocationTable", response.json()["tables"])
        self.assertIn("ProjectTable", response.json()["tables"])

    def test_deleting_reaches_a_single_leaf(self):
        """
        The case PATCH has no answer for.

        An empty dict sent to PATCH blanks a whole subtree, because `deepmerge` treats a falsy
        value as a replacement -- but there is no body that removes one key and keeps its siblings.
        """
        self.patch({"tables": {"AllocationTable": {"columns": ["slug"], "ordering": ["-created"]}}})

        self.client.delete(f"{CONFIG_URL}?path=tables.AllocationTable.columns")

        table = self.client.get(CONFIG_URL, {"path": "tables.AllocationTable"}).json()["value"]
        self.assertNotIn("columns", table)
        self.assertEqual(table["ordering"], ["-created"])

    def test_deleting_without_a_path_is_refused(self):
        """Otherwise the obvious typo wipes every preference the user has."""
        response = self.client.delete(CONFIG_URL)

        self.assertEqual(response.status_code, 400)

    def test_an_unknown_path_deletes_nothing_and_does_not_fail(self):
        self.patch({"tables": {"AllocationTable": {"columns": ["slug"]}}})

        response = self.client.delete(f"{CONFIG_URL}?path=tables.NoSuchTable")

        self.assertEqual(response.status_code, 200)
        self.assertIn("AllocationTable", response.json()["tables"])

    #
    # Nobody else's
    #

    def test_a_user_only_ever_reads_and_writes_their_own(self):
        self.patch({"tables": {"AllocationTable": {"columns": ["slug"]}}})

        self.client.force_login(self.other)
        payload = self.client.get(CONFIG_URL).json()

        self.assertNotIn("AllocationTable", payload.get("tables", {}))

    def test_a_user_with_no_stored_preferences_still_gets_an_answer(self):
        """
        A UserConfig is created with its User by a signal, but one made before that signal existed
        or through `bulk_create` has none -- and reading your own preferences should not 500.
        """
        UserConfig.objects.filter(user=self.user).delete()

        response = self.client.get(CONFIG_URL)

        self.assertEqual(response.status_code, 200, response.content)
