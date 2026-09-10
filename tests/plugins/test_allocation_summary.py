# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The allocation summary plugin, exercised end to end.

Two claims are under test. The first is the one the whole plugin design rests on: a plugin can
put its own content on a core page and get a configuration UI for it without writing frontend
code. The second is narrower but easier to get wrong -- that the summary counts only what the
person reading it is allowed to see.
"""

import json
from datetime import timedelta
from pathlib import Path

from django.conf import settings
from django.contrib.contenttypes.models import ContentType
from django.urls import reverse
from django.utils import timezone

from coldfront.ras.choices import AllocationStatusChoices
from coldfront.ras.models import Allocation, Project, Resource, ResourceType
from coldfront.registry import registry
from coldfront.users.models import User
from coldfront.utils.testing import TestCase
from tests.allocation_summary_plugin.component_content import ProjectSummaryExtension
from tests.allocation_summary_plugin.models import SINGLETON_PK, SummaryConfig

INERTIA_HEADERS = {"HTTP_X_INERTIA": "true"}


def create_allocations(project, owner):
    """
    Six allocations across four statuses, one of them about to lapse.
    """
    resource_type = ResourceType.objects.create(name="Cluster")
    resource = Resource.objects.create(name="Resource 1", slug="r-1", resource_type=resource_type)
    content_type = ContentType.objects.get_for_model(Resource)
    now = timezone.now()

    def allocation(status, end_date=None):
        return Allocation.objects.create(
            project=project,
            owner=owner,
            status=status,
            end_date=end_date,
            resource_object_type=content_type,
            resource_object_id=resource.pk,
        )

    allocation(AllocationStatusChoices.STATUS_ACTIVE, now + timedelta(days=10))
    allocation(AllocationStatusChoices.STATUS_ACTIVE, now + timedelta(days=200))
    allocation(AllocationStatusChoices.STATUS_ACTIVE)
    allocation(AllocationStatusChoices.STATUS_REQUESTED)
    allocation(AllocationStatusChoices.STATUS_EXPIRED, now - timedelta(days=5))
    allocation(AllocationStatusChoices.STATUS_REVOKED)


class SingletonConfigTestCase(TestCase):
    """
    One row, at a fixed URL, seeded from the settings file.
    """

    def test_load_creates_exactly_one_row_and_reuses_it(self):
        first = SummaryConfig.load()
        second = SummaryConfig.load()

        self.assertEqual(first.pk, SINGLETON_PK)
        self.assertEqual(first.pk, second.pk)
        self.assertEqual(SummaryConfig.objects.count(), 1)

    def test_initial_values_come_from_the_settings_file(self):
        # PluginConfig.default_settings puts this into PLUGINS_CONFIG at startup, which is how an
        # operator ships a default without touching the database.
        self.assertEqual(settings.PLUGINS_CONFIG["tests.allocation_summary_plugin"]["expiring_soon_days"], 30)
        self.assertEqual(SummaryConfig.load().expiring_soon_days, 30)

    def test_the_url_hook_answers_for_the_model_class_too(self):
        """
        ``get_action_url()`` is handed a model class as often as an instance.

        ``serialize_model()`` asks a class for its list and add URLs on every page, so a
        ``_get_action_url`` written as a plain method binds the action name to ``self`` and
        raises. This model declares it as a classmethod; that is the whole content of this test.
        """
        from django.urls import NoReverseMatch

        self.assertEqual(SummaryConfig._get_action_url(), "/plugins/allocation-summary/config/")
        # A singleton has no list page, and the caller relies on that being a NoReverseMatch.
        with self.assertRaises(NoReverseMatch):
            SummaryConfig._get_action_url("list")

    def test_urls_carry_no_primary_key(self):
        config = SummaryConfig.load()

        self.assertEqual(config.get_absolute_url(), "/plugins/allocation-summary/config/")
        # EditObject asks for the URL with kwargs={"pk": ...}; _get_action_url() drops it.
        self.assertEqual(
            config._get_action_url("edit", kwargs={"pk": config.pk}), "/plugins/allocation-summary/config/edit/"
        )


class ConfigPagesTestCase(TestCase):
    """
    The configuration UI, which ships no JavaScript of its own.
    """

    user_permissions = (
        "allocation_summary_plugin.view_summaryconfig",
        "allocation_summary_plugin.change_summaryconfig",
    )

    def inertia_get(self, url):
        response = self.client.get(url, HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION, **INERTIA_HEADERS)
        self.assertEqual(response.status_code, 200)
        return json.loads(response.content)

    def test_detail_page_falls_back_to_the_generic_component(self):
        page = self.inertia_get(reverse("plugins:allocation_summary_plugin:summaryconfig"))

        # No component of this name is shipped by anyone, so the client resolves Generic/Detail.
        # The plugin's own bundle contains nothing for these pages at all.
        self.assertEqual(page["component"], "allocation_summary_plugin/summaryconfig/Detail")
        self.assertEqual(page["props"]["object"]["expiring_soon_days"], 30)
        self.assertIs(page["props"]["object"]["enabled"], True)
        self.assertIs(page["props"]["object"]["alert_on_expiring"], True)
        self.assertIs(page["props"]["object"]["show_closed_statuses"], False)

    def test_the_page_offers_an_edit_button_and_nothing_else(self):
        page = self.inertia_get(reverse("plugins:allocation_summary_plugin:summaryconfig"))
        actions = page["props"]["actions"]

        # A singleton must not offer Clone or Delete: both would succeed and both are wrong.
        self.assertEqual([action["name"] for action in actions], ["edit"])
        self.assertEqual(actions[0]["url"], "/plugins/allocation-summary/config/edit/")

    def test_edit_page_describes_the_form(self):
        page = self.inertia_get(reverse("plugins:allocation_summary_plugin:summaryconfig_edit"))
        form = page["props"]["form"]
        legends = [fieldset["legend"] for fieldset in form["fieldsets"]]

        self.assertEqual(page["component"], "allocation_summary_plugin/summaryconfig/Edit")
        self.assertEqual(legends, ["Display", "Expiring allocations"])

    def test_edit_page_saves_without_a_primary_key_in_the_url(self):
        response = self.client.post(
            reverse("plugins:allocation_summary_plugin:summaryconfig_edit"),
            data={"enabled": "on", "expiring_soon_days": "7", "alert_on_expiring": "on"},
        )

        self.assertEqual(response.status_code, 302)
        self.assertEqual(SummaryConfig.objects.count(), 1)
        config = SummaryConfig.load()
        self.assertEqual(config.expiring_soon_days, 7)
        self.assertIs(config.show_closed_statuses, False)

    def test_the_page_offers_no_tab_it_cannot_render(self):
        """
        The configuration pages are registered ``detail=False`` on purpose.

        ``register_models()`` gives every ChangeLoggingMixin model a Changelog tab, and that view
        renders into "<app_label>/<model_name>.html". ColdFront loads templates only from its own
        directories -- there is no app_directories loader -- so no plugin can supply that file and
        the tab raises TemplateDoesNotExist. Registering these views at the list level keeps the
        tab out of the URL conf, so `serialize_tabs` skips it rather than offering a broken link.
        """
        page = self.inertia_get(reverse("plugins:allocation_summary_plugin:summaryconfig"))

        self.assertEqual([tab["name"] for tab in page["props"]["tabs"]], ["__detail__"])

    def test_the_nav_item_reaches_the_react_shell(self):
        page = self.inertia_get(reverse("plugins:allocation_summary_plugin:summaryconfig"))
        labels = {
            item["label"]: item["url"]
            for menu in page["props"]["nav"]
            for group in menu["groups"]
            for item in group["items"]
        }

        # Registered as menu_items rather than as a PluginMenu, so it lands in the shared
        # "Plugins" menu under the plugin's verbose name.
        self.assertEqual(labels["Configuration"], "/plugins/allocation-summary/config/")

    def test_the_page_is_denied_without_the_view_permission(self):
        self.remove_permissions("allocation_summary_plugin.view_summaryconfig")
        response = self.client.get(reverse("plugins:allocation_summary_plugin:summaryconfig"))

        self.assertEqual(response.status_code, 403)


class ProjectSummaryTestCase(TestCase):
    """
    The card and the banner on a project detail page.
    """

    user_permissions = ("ras.view_project", "ras.view_allocation")

    @classmethod
    def setUpTestData(cls):
        owner = User.objects.create(username="SummaryOwner")
        cls.project = Project.objects.create(name="Project 1", owner=owner)
        create_allocations(cls.project, owner)

    def slots(self):
        response = self.client.get(
            self.project.get_absolute_url(),
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
            **INERTIA_HEADERS,
        )
        self.assertEqual(response.status_code, 200)
        return json.loads(response.content)["props"]["slots"]

    def card(self):
        entries = self.slots().get("right_page", [])
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["component"], "plugins/allocation_summary_plugin/ProjectAllocationSummary")
        return entries[0]["props"]

    def test_open_statuses_are_broken_down_and_closed_ones_are_hidden(self):
        card = self.card()

        self.assertEqual(
            [(status["value"], status["count"]) for status in card["statuses"]],
            [("requested", 1), ("active", 3)],
        )
        # The total still counts the closed ones; only the breakdown hides them.
        self.assertEqual(card["total"], 6)

    def test_closed_statuses_appear_when_the_setting_is_turned_on(self):
        config = SummaryConfig.load()
        config.show_closed_statuses = True
        config.save()

        values = [status["value"] for status in self.card()["statuses"]]
        self.assertEqual(values, ["requested", "active", "expired", "revoked"])

    def test_each_status_carries_a_colour_the_host_can_resolve(self):
        colors = {status["value"]: status["color"] for status in self.card()["statuses"]}

        # Bootstrap colour names, as everything else in ColdFront reports colour. statusColor()
        # in @coldfront/ui maps them to the theme tokens.
        self.assertEqual(colors, {"requested": "info", "active": "success"})

    def test_only_active_allocations_inside_the_window_count_as_expiring(self):
        expiring = self.card()["expiring"]

        # Of three active allocations, one ends in 10 days, one in 200, one never.
        self.assertEqual(expiring["count"], 1)
        self.assertEqual(expiring["days"], 30)

    def test_the_window_follows_the_configured_number_of_days(self):
        config = SummaryConfig.load()
        config.expiring_soon_days = 365
        config.save()

        self.assertEqual(self.card()["expiring"]["count"], 2)

    def test_a_status_link_lands_on_the_allocations_it_counted(self):
        status = next(status for status in self.card()["statuses"] if status["value"] == "active")

        response = self.client.get(status["url"], HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION, **INERTIA_HEADERS)
        table = json.loads(response.content)["props"]["table"]

        # The point of building links out of the real filterset names: the count on the card and
        # the list behind it are the same set, and the reader can carry on filtering from there.
        self.assertEqual(table["pagination"]["count"], status["count"])

    def test_the_expiring_link_lands_on_the_allocations_it_counted(self):
        expiring = self.card()["expiring"]

        response = self.client.get(expiring["url"], HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION, **INERTIA_HEADERS)
        table = json.loads(response.content)["props"]["table"]

        self.assertEqual(table["pagination"]["count"], expiring["count"])

    def test_the_banner_appears_only_while_something_is_expiring(self):
        entries = self.slots()["alerts"]

        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["component"], "plugins/allocation_summary_plugin/ExpiringAllocationsAlert")
        self.assertEqual(entries[0]["props"]["count"], 1)

    def test_the_banner_can_be_switched_off_without_losing_the_card(self):
        config = SummaryConfig.load()
        config.alert_on_expiring = False
        config.save()

        slots = self.slots()
        self.assertNotIn("alerts", slots)
        self.assertIn("right_page", slots)

    def test_disabling_the_plugin_removes_both(self):
        config = SummaryConfig.load()
        config.enabled = False
        config.save()

        self.assertEqual(self.slots(), {})

    def test_the_configure_link_is_offered_only_to_someone_who_may_change_it(self):
        self.assertIsNone(self.card()["config_url"])

        self.add_permissions("allocation_summary_plugin.change_summaryconfig")
        self.assertEqual(self.card()["config_url"], "/plugins/allocation-summary/config/")

    def test_counts_are_restricted_to_what_the_reader_may_see(self):
        self.remove_permissions("ras.view_allocation")
        card = self.card()

        # The project has six allocations. A reader who may not view allocations is told about
        # none of them -- a summary is still a disclosure.
        self.assertEqual(card["total"], 0)
        self.assertEqual(card["statuses"], [])
        self.assertEqual(card["expiring"]["count"], 0)

    def test_the_summary_is_computed_once_for_both_slots(self):
        request = self.client.get(self.project.get_absolute_url()).wsgi_request
        extension = ProjectSummaryExtension({"object": self.project, "request": request})

        # serialize_slots() builds one instance per page and calls each implemented slot on it,
        # so right_page() and alerts() must not count twice: one query for the settings row, one
        # for the status breakdown, one for the expiry count.
        with self.assertNumQueries(3):
            extension.right_page()
            extension.alerts()

    def test_the_extension_does_not_run_on_models_it_does_not_target(self):
        allocation = Allocation.objects.first()
        response = self.client.get(
            allocation.get_absolute_url(),
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
            **INERTIA_HEADERS,
        )
        slots = json.loads(response.content)["props"]["slots"]

        # The demo plugin owns the allocation sidebar; this one must stay off it.
        components = [entry["component"] for entries in slots.values() for entry in entries]
        self.assertNotIn("plugins/allocation_summary_plugin/ProjectAllocationSummary", components)


class PluginAssetsTestCase(TestCase):
    """
    What the plugin ships, and what it deliberately does not.
    """

    def test_bundle_and_stylesheet_are_registered_under_the_plugin_label(self):
        self.assertEqual(
            registry["plugins"]["inertia_bundles"]["allocation_summary_plugin"],
            "allocation_summary_plugin/plugin.js",
        )
        self.assertEqual(
            registry["plugins"]["inertia_stylesheets"]["allocation_summary_plugin"],
            "allocation_summary_plugin/plugin.css",
        )

    def bundle_source(self):
        path = (
            Path(__file__).resolve().parents[1] / "allocation_summary_plugin" / "static" / "allocation_summary_plugin"
        )
        return "\n".join(child.read_text() for child in path.glob("*.js"))

    def test_the_bundle_keeps_the_shared_runtime_external(self):
        source = self.bundle_source()

        # Bare specifiers, resolved by the page's import map to the host's already-loaded copies.
        # A relative or absolute path here would mean a second React and broken hooks.
        for module in ("react/jsx-runtime", "@inertiajs/react", "@coldfront/ui"):
            self.assertIn(f'from "{module}"', source)

    def test_the_stylesheet_carries_utilities_the_host_does_not(self):
        """
        The plugin's raw utility classes exist only because its own build emitted them.

        The witnesses below must stay classes this plugin uses and ColdFront does not. If one
        stops being plugin-exclusive, pick another -- never drop the assertion, because it is the
        only thing standing between this and a plugin whose layout silently collapses.
        """
        static = Path(__file__).resolve().parents[1] / "allocation_summary_plugin" / "static"
        plugin_css = (static / "allocation_summary_plugin" / "plugin.css").read_text()
        # STATICFILES_DIRS[0] is the Vite output directory.
        host_css = (Path(settings.STATICFILES_DIRS[0]) / "inertia.css").read_text()

        for witness in (r".bg-warning\/5", r".border-warning\/40", r".hover\:bg-muted\/60"):
            self.assertIn(witness, plugin_css)
            self.assertNotIn(witness, host_css)

    def test_the_stylesheet_defers_colour_and_type_to_the_host(self):
        static = Path(__file__).resolve().parents[1] / "allocation_summary_plugin" / "static"
        plugin_css = (static / "allocation_summary_plugin" / "plugin.css").read_text()

        # No token values and no Preflight: `@theme inline` substitutes var(--warning) into the
        # utility instead of redeclaring it, so the host's theme -- including dark mode -- still
        # governs this plugin's components after a theme change it never rebuilt for.
        self.assertNotIn("oklch", plugin_css)
        self.assertNotIn("@font-face", plugin_css)
        self.assertIn("var(--warning)", plugin_css)
