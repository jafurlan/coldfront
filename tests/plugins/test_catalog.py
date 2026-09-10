# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The API behind the admin plugins page.

The page answers one question -- is what I installed actually running -- so these pin the three
states a plugin can be in and the one join that makes the answer complete: the React bundles it
offers, which live in a different registry from the plugin itself.
"""

from django.conf import settings
from django.test import TestCase, override_settings

from coldfront.registry import registry
from coldfront.users.models import User

CATALOG_URL = "/api/plugins/installed-plugins/"
DUMMY = "tests.dummy_plugin"
ORCID = "coldfront.ris.plugins.orcid"


class InstalledPluginsAPITest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="admin")
        cls.user = User.objects.create_user(username="user")

    def get(self, url, user):
        self.client.force_login(user)
        return self.client.get(url)

    def catalog(self):
        response = self.get(CATALOG_URL, self.admin)
        self.assertEqual(response.status_code, 200)
        return {entry["name"]: entry for entry in response.json()}

    def test_only_a_superuser_may_see_which_plugins_run(self):
        """Which plugins a deployment runs, at which versions, is deployment detail."""
        self.assertEqual(self.get(CATALOG_URL, self.user).status_code, 403)
        self.assertEqual(self.get(CATALOG_URL, self.admin).status_code, 200)

    def test_it_lists_every_configured_plugin_in_load_order(self):
        """
        PLUGINS order is not cosmetic: it is the order plugins register in, and so the order that
        decides which of two of them wins a contested slot.
        """
        response = self.get(CATALOG_URL, self.admin)

        self.assertEqual([entry["name"] for entry in response.json()], list(settings.PLUGINS))

    def test_a_plugin_reports_what_it_is(self):
        entry = self.catalog()[DUMMY]

        self.assertEqual(entry["title"], "Dummy plugin")
        self.assertEqual(entry["summary"], "For testing purposes only")
        self.assertEqual(entry["installed_version"], "0.0")
        self.assertEqual(entry["coldfront_min_version"], "2.0")
        self.assertEqual(entry["coldfront_max_version"], "9.0")

    def test_a_running_plugin_reads_as_running(self):
        entry = self.catalog()[DUMMY]

        self.assertTrue(entry["is_local"])
        self.assertTrue(entry["is_loaded"])

    def test_a_plugin_that_was_configured_and_then_refused_is_still_listed(self):
        """
        The state the page exists for.

        A version mismatch warns at startup and moves on, leaving the plugin in PLUGINS, out of
        the installed registry and out of INSTALLED_APPS -- so it has no app config to walk. Built
        from the app registry instead of from settings, this page would show nothing at all and an
        operator would have no way to tell a refused plugin from one they never configured.
        """
        installed = registry["plugins"]["installed"]
        index = installed.index(DUMMY)
        installed.remove(DUMMY)
        self.addCleanup(installed.insert, index, DUMMY)

        entry = self.catalog()[DUMMY]

        self.assertTrue(entry["is_local"])
        self.assertFalse(entry["is_loaded"])

    def test_react_bundles_are_attached_to_the_plugin_that_ships_them(self):
        [bundle] = self.catalog()[DUMMY]["ui"]

        self.assertEqual(bundle["id"], "dummy_plugin")
        self.assertTrue(bundle["module"].endswith("dummy_plugin/ui/index.js"))
        self.assertEqual(bundle["sdk"], "^1.0")
        self.assertTrue(bundle["compatible"])
        self.assertIsNone(bundle["reason"])

    def test_a_plugin_with_no_react_bundle_says_so_rather_than_being_left_out(self):
        entry = self.catalog()[ORCID]

        self.assertEqual(entry["ui"], [])
        self.assertTrue(entry["is_loaded"])

    def test_a_hidden_plugin_is_left_out_of_the_listing(self):
        with override_settings(PLUGINS_CATALOG_CONFIG={"hidden": [DUMMY]}):
            catalog = self.catalog()

        self.assertNotIn(DUMMY, catalog)
        self.assertIn(ORCID, catalog)


class InstalledPluginDetailAPITest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="admin")
        cls.user = User.objects.create_user(username="user")

    def get(self, name, user):
        self.client.force_login(user)
        return self.client.get(f"{CATALOG_URL}{name}/")

    def test_a_plugin_is_addressed_by_its_dotted_import_path(self):
        """The identifier a plugin actually has: the string a deployment puts in PLUGINS."""
        response = self.get(DUMMY, self.admin)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["name"], DUMMY)

    def test_it_carries_the_same_bundles_as_the_listing(self):
        [bundle] = self.get(DUMMY, self.admin).json()["ui"]

        self.assertEqual(bundle["id"], "dummy_plugin")

    def test_an_unknown_plugin_is_not_found(self):
        self.assertEqual(self.get("tests.no_such_plugin", self.admin).status_code, 404)

    def test_a_hidden_plugin_is_still_reachable_by_name(self):
        """Hiding a plugin keeps it out of browsing. It does not make it secret."""
        with override_settings(PLUGINS_CATALOG_CONFIG={"hidden": [DUMMY]}):
            response = self.get(DUMMY, self.admin)

        self.assertEqual(response.status_code, 200)

    def test_only_a_superuser_may_read_it(self):
        self.assertEqual(self.get(DUMMY, self.user).status_code, 403)
