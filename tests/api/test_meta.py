# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
What the client is told about a model.

Everything here comes from the API's own definitions. Columns are the serializer's fields, actions
are the bulk operations the viewsets implement, tabs are the model's declared features. There is no
presentation layer to read from and no second declaration to drift against, which is the point of
this architecture rather than an accident of it.
"""

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase

from coldfront.ras.models import Allocation
from coldfront.users.models import ObjectPermission, User

META_URL = "/api/ras/allocations/meta/"


def grant(user, model, *actions):
    perm = ObjectPermission.objects.create(name=f"{model._meta.model_name}-{'-'.join(actions)}", actions=list(actions))
    perm.object_types.add(ContentType.objects.get_for_model(model))
    perm.users.add(user)


class ModelMetaTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="admin")
        cls.viewer = User.objects.create_user(username="viewer")
        grant(cls.viewer, Allocation, "view")

    def get_meta(self, user=None, url=META_URL):
        self.client.force_login(user or self.admin)
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def test_requires_authentication(self):
        self.assertIn(self.client.get(META_URL).status_code, (401, 403))

    def test_identifies_the_model(self):
        meta = self.get_meta()

        self.assertEqual(meta["model"], "ras.allocation")
        self.assertEqual(meta["app_label"], "ras")
        self.assertEqual(meta["verbose_name_plural"], "allocations")

    def test_permissions_are_per_user(self):
        self.assertTrue(self.get_meta()["permissions"]["delete"])
        self.assertFalse(self.get_meta(self.viewer)["permissions"]["delete"])

    def test_columns_are_the_serializers_fields(self):
        """
        The serializer is what the client receives, so its fields are exactly the values there are
        to put in a column. A separate declaration of "what a table shows" would be a second place
        for the two to disagree.
        """
        columns = {column["id"] for column in self.get_meta()["columns"]}

        self.assertIn("slug", columns)
        self.assertIn("status", columns)
        self.assertIn("project", columns)

    def test_default_columns_are_the_brief_fields(self):
        """`brief_fields` already names the handful that identify an object, declared once."""
        meta = self.get_meta()
        defaults = {column["id"] for column in meta["columns"] if column["default"]}

        self.assertIn("slug", defaults)
        self.assertLess(defaults, {column["id"] for column in meta["columns"]})

    def test_actions_are_what_the_api_can_do(self):
        actions = {action["name"]: action for action in self.get_meta()["actions"]}

        self.assertTrue(actions["bulk_edit"]["permitted"])
        self.assertTrue(actions["bulk_delete"]["multi"])

    def test_an_action_the_user_lacks_is_reported_as_not_permitted(self):
        actions = {action["name"]: action for action in self.get_meta(self.viewer)["actions"]}

        self.assertFalse(actions["bulk_delete"]["permitted"])

    def test_tabs_follow_from_declared_features(self):
        """
        Only the ones the server knows about. Everything else a detail page shows is registered in
        the browser, by the app or by a plugin, and the server has no reason to know about either.
        """
        tabs = {view["name"] for view in self.get_meta()["views"]}

        self.assertIn("changelog", tabs)
        self.assertIn("comments", tabs)

    def test_features(self):
        features = self.get_meta()["features"]

        self.assertIn("tags", features)
        self.assertIn("custom_fields", features)

    def test_available_on_every_model(self):
        """One endpoint, every model."""
        for url in ("/api/ras/projects/meta/", "/api/users/users/meta/", "/api/storage/quotas/meta/"):
            with self.subTest(url=url):
                self.assertIn("permissions", self.get_meta(url=url))

    def test_nothing_refers_to_a_server_rendered_page(self):
        """
        The tell that the presentation layer is really gone: no legacy URL, no ported flag, no
        table class name. A client that found one would be describing a URL space that does not
        exist.
        """
        meta = self.get_meta()

        for absent in ("legacy_list_url", "ported", "table_name"):
            with self.subTest(key=absent):
                self.assertNotIn(absent, meta)
