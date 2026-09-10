# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The navigation menu, filtered per user.

Items name a model and an action, or a page by name. Nothing reverses a URL, so the menu says
nothing about how the server is mounted -- which is what lets the client own its URL space.
"""

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase

from coldfront.ras.models import Allocation, Project
from coldfront.users.models import ObjectPermission, User

NAV_URL = "/api/navigation/"


def grant(user, model, *actions):
    perm = ObjectPermission.objects.create(name=f"{model._meta.model_name}-{'-'.join(actions)}", actions=list(actions))
    perm.object_types.add(ContentType.objects.get_for_model(model))
    perm.users.add(user)


def items_by_label(payload):
    return {item["label"]: item for menu in payload["menus"] for group in menu["groups"] for item in group["items"]}


class NavigationTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="admin")
        cls.limited = User.objects.create_user(username="limited")
        grant(cls.limited, Allocation, "view")

    def get_nav(self, user):
        self.client.force_login(user)
        response = self.client.get(NAV_URL)
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_requires_authentication(self):
        self.assertIn(self.client.get(NAV_URL).status_code, (401, 403))

    def test_an_item_names_a_model(self):
        target = items_by_label(self.get_nav(self.admin))["Allocations"]["target"]

        self.assertEqual(target, {"kind": "model", "app": "ras", "model": "allocation", "action": "list"})

    def test_a_page_that_belongs_to_no_model_is_named(self):
        target = items_by_label(self.get_nav(self.admin))["Plugins"]["target"]

        self.assertEqual(target, {"kind": "page", "page": "plugins"})

    def test_no_item_carries_a_url(self):
        """A server-built path would describe a URL space the client does not use."""
        for item in items_by_label(self.get_nav(self.admin)).values():
            with self.subTest(item=item["label"]):
                self.assertNotIn("url", item["target"])
                self.assertNotIn("legacy_url", item["target"])
                self.assertNotIn("ported", item["target"])

    def test_filtered_per_user(self):
        admin_items = items_by_label(self.get_nav(self.admin))
        limited_items = items_by_label(self.get_nav(self.limited))

        self.assertIn("Projects", admin_items)
        self.assertIn("Allocations", limited_items)
        self.assertNotIn("Projects", limited_items)

    def test_buttons_are_filtered_separately_from_their_item(self):
        """The limited user may view allocations but not add one."""
        self.assertEqual(items_by_label(self.get_nav(self.limited))["Allocations"]["buttons"], [])

    def test_caching_get_menus_does_not_leak_between_users(self):
        """What is cached is the unfiltered structure. Filtering is per request, and must stay so."""
        self.get_nav(self.limited)

        self.assertIn("Projects", items_by_label(self.get_nav(self.admin)))

    def test_empty_groups_and_menus_are_dropped(self):
        for menu in self.get_nav(self.limited)["menus"]:
            self.assertTrue(menu["groups"])
            for group in menu["groups"]:
                self.assertTrue(group["items"])

    def test_a_superuser_only_item_is_hidden(self):
        grant(self.limited, Project, "view")

        self.assertNotIn("Plugins", set(items_by_label(self.get_nav(self.limited))))
