# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase

from coldfront.api.meta import spa_ported_models, spa_ported_views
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
        response = self.client.get(NAV_URL)

        self.assertIn(response.status_code, (401, 403))

    def test_core_items_carry_the_model_they_point_at(self):
        """Serializing intent, not a URL, is what lets the SPA route to its own page."""
        item = items_by_label(self.get_nav(self.admin))["Allocations"]

        self.assertEqual(item["target"]["kind"], "model")
        self.assertEqual(item["target"]["app"], "ras")
        self.assertEqual(item["target"]["model"], "allocation")
        self.assertEqual(item["target"]["action"], "list")
        self.assertEqual(item["target"]["legacy_url"], "/ras/allocations/")

    def test_buttons_carry_their_own_target(self):
        buttons = items_by_label(self.get_nav(self.admin))["Allocations"]["buttons"]

        add = next(button for button in buttons if button["label"] == "Add")
        self.assertEqual(add["target"]["action"], "add")
        self.assertEqual(add["target"]["legacy_url"], "/ras/allocations/add/")

    def test_ported_says_which_link_to_use(self):
        self.assertTrue(items_by_label(self.get_nav(self.admin))["Allocations"]["target"]["ported"])

        spa_ported_models().discard("ras.allocation")
        self.addCleanup(spa_ported_models().add, "ras.allocation")

        self.assertFalse(items_by_label(self.get_nav(self.admin))["Allocations"]["target"]["ported"])

    def test_an_unported_model_keeps_its_django_link(self):
        """
        Most of the menu is still the Django UI, and has to say so.

        The model is found rather than named: naming one meant this test had to be pointed at a
        different model each time a page landed, which is the moment a test quietly stops meaning
        what it did.
        """
        items = items_by_label(self.get_nav(self.admin))
        unported = next(
            item
            for item in items.values()
            # Only a model target has `legacy_url`; a url target carries `url`. Without the kind
            # check this walks off the end of the model items into a KeyError.
            if item["target"]["kind"] == "model" and not item["target"]["ported"] and item["target"]["legacy_url"]
        )

        self.assertFalse(unported["target"]["ported"])
        self.assertTrue(unported["target"]["legacy_url"].startswith("/"))

    def test_a_page_that_belongs_to_no_model_names_the_view_behind_it(self):
        """
        The handful of pages that are not one of the eight generic views over a model.

        There is no app/model pair to match on, so the SPA matches on the Django view name -- and
        the URL cannot stand in for it, being the one string BASE_PATH and the strangler are both
        in the business of rewriting.
        """
        item = items_by_label(self.get_nav(self.admin))["Plugins"]

        self.assertEqual(item["target"]["kind"], "url")
        self.assertEqual(item["target"]["view"], "core:plugin_list")
        self.assertEqual(item["target"]["url"], "/core/plugins/")
        self.assertTrue(item["target"]["ported"])

    def test_a_page_without_an_spa_route_still_links_out(self):
        item = items_by_label(self.get_nav(self.admin))["Notifications"]

        self.assertEqual(item["target"]["kind"], "url")
        self.assertFalse(item["target"]["ported"])
        self.assertEqual(item["target"]["url"], "/core/notifications/send/")

    def test_ported_says_which_link_to_use_for_a_view_too(self):
        spa_ported_views().discard("core:plugin_list")
        self.addCleanup(spa_ported_views().add, "core:plugin_list")

        self.assertFalse(items_by_label(self.get_nav(self.admin))["Plugins"]["target"]["ported"])

    def test_filtered_per_user(self):
        admin_items = items_by_label(self.get_nav(self.admin))
        limited_items = items_by_label(self.get_nav(self.limited))

        self.assertIn("Allocations", admin_items)
        self.assertIn("Projects", admin_items)
        self.assertIn("Allocations", limited_items)
        self.assertNotIn("Projects", limited_items)

    def test_buttons_are_filtered_separately_from_their_item(self):
        """The limited user may view allocations but not add one."""
        item = items_by_label(self.get_nav(self.limited))["Allocations"]

        self.assertEqual(item["buttons"], [])

    def test_caching_get_menus_does_not_leak_between_users(self):
        """
        get_menus() is @cache'd, which is safe only because what it caches is unfiltered. Reading
        it for one user must not narrow what the next one sees.
        """
        self.get_nav(self.limited)
        admin_items = items_by_label(self.get_nav(self.admin))

        self.assertIn("Projects", admin_items)

    def test_empty_groups_and_menus_are_dropped(self):
        payload = self.get_nav(self.limited)

        for menu in payload["menus"]:
            self.assertTrue(menu["groups"])
            for group in menu["groups"]:
                self.assertTrue(group["items"])

    def test_a_superuser_only_item_is_hidden(self):
        grant(self.limited, Project, "view")

        labels = items_by_label(self.get_nav(self.limited))

        self.assertIn("Projects", labels)
        # The admin menu's items are staff_only.
        admin_labels = set(items_by_label(self.get_nav(self.admin)))
        self.assertTrue(admin_labels - set(labels))
