# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Plugin UI entries: what a plugin declares, and what the browser is told about it.

The load-bearing property is the compatibility gate. An incompatible bundle must be described as
such by the server so the host never issues ``import()`` for it -- zero bytes, zero network. A
check that only happened in the browser would already have paid for the download.
"""

import json
import re
from pathlib import Path

from django.apps import apps
from django.test import TestCase, override_settings

from coldfront.plugins.ui import (
    SDK_VERSION,
    PluginUIEntry,
    get_ui_entries,
    register_ui_entries,
    satisfies,
)
from coldfront.registry import registry
from coldfront.users.models import User

UI_URL = "/api/plugins/ui/"
SHELL_URL = "/app/"

REPO = Path(__file__).resolve().parents[2]
SDK_TS = REPO / "frontend" / "packages" / "plugin-sdk" / "src" / "version.ts"
PRESET_TS = REPO / "frontend" / "packages" / "vite-preset" / "src" / "index.ts"


def bundle_path(plugin, name):
    """The built ESM file a plugin's ``PluginUIEntry`` names."""
    return Path(apps.get_app_config(plugin).path) / "static" / name / "ui" / "index.js"


class SatisfiesTest(TestCase):
    """The Python and TypeScript implementations must agree; these are the cases that pin both."""

    def test_caret_allows_minor_and_patch(self):
        for version in ("1.0.0", "1.0.5", "1.9.9"):
            with self.subTest(version=version):
                self.assertTrue(satisfies(version, "^1.0"))

    def test_caret_stops_at_the_next_major(self):
        self.assertFalse(satisfies("2.0.0", "^1.0"))
        self.assertFalse(satisfies("0.9.0", "^1.0"))

    def test_tilde_allows_patch_only(self):
        self.assertTrue(satisfies("1.2.9", "~1.2"))
        self.assertFalse(satisfies("1.3.0", "~1.2"))

    def test_comparators_and_wildcards(self):
        self.assertTrue(satisfies("1.4.0", ">=1.2"))
        self.assertTrue(satisfies("1.4.0", "1.x"))
        self.assertTrue(satisfies("1.4.0", "*"))
        self.assertFalse(satisfies("2.0.0", "1.x"))

    def test_clauses_are_anded(self):
        self.assertTrue(satisfies("1.5.0", ">=1.2 <2"))
        self.assertFalse(satisfies("2.1.0", ">=1.2 <2"))

    def test_an_unparseable_range_is_rejected_not_accepted(self):
        """A typo must read as incompatible, never as 'load it anyway'."""
        for bad in ("", "not-a-range", "^^1.0", "1"):
            with self.subTest(range=bad):
                self.assertFalse(satisfies("1.0.0", bad))


class SdkVersionSyncTest(TestCase):
    def test_python_and_typescript_declare_the_same_sdk_version(self):
        """
        A drift here means the server advertises compatibility the browser will not honour: the
        server would mark a bundle loadable, and the loader's post-import re-check would reject it
        after paying for the download.
        """
        source = SDK_TS.read_text()
        match = re.search(r"export const SDK_VERSION = '([^']+)'", source)

        self.assertIsNotNone(match, f"SDK_VERSION not found in {SDK_TS}")
        self.assertEqual(match.group(1), SDK_VERSION)


class PluginUIEntryTest(TestCase):
    def test_css_is_normalised_to_a_tuple(self):
        entry = PluginUIEntry(module="p/ui/index.js", css=["p/ui/index.css"])

        self.assertEqual(entry.css, ("p/ui/index.css",))

    def test_a_module_is_required(self):
        with self.assertRaises(ValueError):
            PluginUIEntry(module="")

    def test_compatibility_is_computed_from_the_declared_range(self):
        self.assertTrue(PluginUIEntry(module="p.js", sdk="^1.0").compatible)
        self.assertFalse(PluginUIEntry(module="p.js", sdk="^99.0").compatible)

    def test_an_incompatible_entry_explains_itself(self):
        entry = PluginUIEntry(module="p.js", sdk="^99.0")

        self.assertIn("99", str(entry.incompatibility))
        self.assertIn(SDK_VERSION, str(entry.incompatibility))

    def test_registration_rejects_a_non_entry(self):
        class Bogus:
            ui = ["not-an-entry"]
            label = "bogus"

        with self.assertRaises(TypeError):
            register_ui_entries(Bogus())

    def test_nothing_is_registered_when_the_list_is_rejected(self):
        """Validation runs over the whole list first, so a bad entry does not half-register."""

        class Bogus:
            ui = [PluginUIEntry(module="good.js"), "not-an-entry"]
            label = "bogus-partial"

        with self.assertRaises(TypeError):
            register_ui_entries(Bogus())

        self.assertNotIn("bogus-partial", registry["plugins"]["ui_entries"])


class UIEntryPayloadTest(TestCase):
    """What the dummy plugin -- the reference implementation -- produces."""

    def entry(self):
        return next(entry for entry in get_ui_entries() if entry["id"] == "dummy_plugin")

    def test_the_dummy_plugin_offers_a_bundle(self):
        entry = self.entry()

        self.assertTrue(entry["compatible"])
        self.assertIsNone(entry["reason"])
        self.assertTrue(entry["module"].endswith("dummy_plugin/ui/index.js"))

    def test_the_base_url_matches_the_django_one(self):
        """SPA namespaces line up with the Django ones, so /app/plugins/<x>/ mirrors /plugins/<x>/."""
        self.assertEqual(self.entry()["base_url"], apps.get_app_config("dummy_plugin").base_url)

    def test_the_bundle_exists_where_it_says(self):
        """A path that does not resolve would be a 404 the loader could only report at runtime."""
        module = Path(apps.get_app_config("dummy_plugin").path) / "static" / "dummy_plugin" / "ui" / "index.js"

        self.assertTrue(module.is_file())

    @override_settings(PLUGINS_CONFIG={"tests.dummy_plugin": {"fail_registration": True, "api_key": "secret"}})
    def test_only_allowlisted_settings_reach_the_browser(self):
        """PLUGINS_CONFIG holds credentials, so exposure is opt-in per key."""
        config = self.entry()["config"]

        self.assertEqual(config, {"fail_registration": True})
        self.assertNotIn("api_key", config)

    @override_settings(PLUGINS_CONFIG={"tests.dummy_plugin": {"api_key": "secret"}})
    def test_a_plugin_config_is_empty_when_nothing_is_allowlisted(self):
        self.assertEqual(self.entry()["config"], {})


class UIEndpointTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user(username="member")
        cls.superuser = User.objects.create_superuser(username="admin")

    def test_requires_authentication(self):
        response = self.client.get(UI_URL)

        self.assertIn(response.status_code, (401, 403))

    def test_any_authenticated_user_may_read_it(self):
        """Every user of the SPA loads these bundles, so every user may see what was offered."""
        self.client.force_login(self.user)

        response = self.client.get(UI_URL)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["sdk"], SDK_VERSION)

    def test_it_lists_the_dummy_plugin(self):
        self.client.force_login(self.user)

        plugins = self.client.get(UI_URL).json()["plugins"]

        self.assertIn("dummy_plugin", [plugin["id"] for plugin in plugins])


class ShellBootstrapTest(TestCase):
    """The shell inlines the same payload, so the loader needs no round trip before routing."""

    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user(username="member")

    def setUp(self):
        self.client.force_login(self.user)

    def bootstrap(self):
        response = self.client.get(SHELL_URL)
        self.assertEqual(response.status_code, 200)
        content = response.content.decode()
        payload = re.search(
            r'<script id="coldfront-bootstrap" type="application/json">(.*?)</script>',
            content,
            re.S,
        )
        self.assertIsNotNone(payload, "bootstrap payload not found in the shell")
        return json.loads(payload.group(1).replace("\\u005C", "\\")), content

    def test_the_bootstrap_carries_the_plugin_list(self):
        bootstrap, _ = self.bootstrap()

        self.assertEqual(bootstrap["sdk"], SDK_VERSION)
        self.assertIn("dummy_plugin", [plugin["id"] for plugin in bootstrap["plugins"]])

    def test_the_bootstrap_carries_the_loader_timeouts(self):
        bootstrap, _ = self.bootstrap()

        self.assertEqual(set(bootstrap["pluginTimeouts"]), {"import", "register"})

    def test_a_compatible_bundle_is_preloaded(self):
        """
        The modulepreload is why blocking boot on plugin loading is affordable: the bundle
        downloads alongside the app's own chunks instead of after them.
        """
        _, content = self.bootstrap()

        self.assertIn('rel="modulepreload"', content)
        self.assertRegex(content, r'<link rel="modulepreload" href="[^"]*dummy_plugin/ui/index\.js">')


class ReferenceBundleTest(TestCase):
    """
    The dummy plugin's bundle: what its source registers, and what its build emits.

    Two halves on purpose. The extension points are asserted against the TypeScript, because that
    is where they are written and a minified bundle is a poor thing to grep. Everything the *host*
    requires -- resolvable specifiers, the two exports, valid ESM -- is asserted against the file
    the host actually serves, because a build that dropped one of those would pass a source check
    and then fail as a quarantined plugin in the browser.
    """

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.bundle = bundle_path("dummy_plugin", "dummy_plugin")
        cls.built = cls.bundle.read_text()
        cls.source = (Path(apps.get_app_config("dummy_plugin").path) / "ui" / "src" / "index.tsx").read_text()

    def imported_specifiers(self, source):
        return set(re.findall(r"""^import[^'"]*['"]([^'"]+)['"]""", source, re.M))

    def test_every_import_resolves_through_the_host_import_map(self):
        """
        A plugin may only import what the host shares. Anything else has to be bundled, because
        the browser resolves these against the import map and nothing else.
        """
        from coldfront.spa.manifest import SHARED_MODULES

        specifiers = self.imported_specifiers(self.built)

        self.assertTrue(specifiers, "the built bundle imports nothing, so it proves nothing")
        self.assertEqual(specifiers - set(SHARED_MODULES), set())

    def test_the_build_leaves_the_shared_modules_external(self):
        """
        The whole point of the preset. A bundled React is a second React, and the symptom is
        "Invalid hook call" thrown from inside React with nothing naming the plugin.
        """
        self.assertIn("react/jsx-runtime", self.imported_specifiers(self.built))
        self.assertIn("@coldfront/ui", self.imported_specifiers(self.built))

    def test_it_exercises_every_extension_point(self):
        """The point of the fixture: if an extension point is not used here, it is not proven."""
        for call in (
            "host.routes.add",
            "host.objectTabs.add",
            "host.slots.add",
            "host.tables.addColumn",
            "host.nav.addMenu",
            "host.nav.addItem",
        ):
            with self.subTest(call=call):
                self.assertIn(call, self.source)

    def test_it_is_written_as_react_rather_than_createElement_calls(self):
        """
        Plugins are TypeScript built by the preset, not hand-written ESM.

        The bundle was hand-written `createElement` calls back when there was no build tooling for
        plugins. There is now, so a plugin is ordinary JSX -- and this is the fixture other plugin
        authors will copy.
        """
        self.assertNotIn("createElement", self.source)
        self.assertIn("<div", self.source)

    def test_it_exports_a_manifest_and_a_register_function(self):
        """The two names the loader reaches for, asserted on what the build actually emitted."""
        module = re.search(r"export \{([^}]*)\}", self.built)

        self.assertIsNotNone(module, "the built bundle exports nothing")
        exported = {part.split(" as ")[-1].strip() for part in module.group(1).split(",")}
        self.assertEqual(exported, {"default", "manifest"})

    def test_the_manifest_id_matches_the_python_app_label(self):
        """Diagnostics name one plugin, so the two halves have to agree on what it is called."""
        match = re.search(r"id:\s*'([^']+)'", self.source)

        self.assertIsNotNone(match)
        self.assertEqual(match.group(1), apps.get_app_config("dummy_plugin").label)

    def test_it_is_valid_ecmascript_modules(self):
        import subprocess

        result = subprocess.run(
            ["node", "--check", str(self.bundle)],
            capture_output=True,
            text=True,
        )

        self.assertEqual(result.returncode, 0, result.stderr)


class PresetAbiTest(TestCase):
    """
    ``@coldfront/vite-preset`` decides what a plugin does not bundle; the host decides what it
    serves. The two lists are the same list, and a drift between them is silent: a specifier the
    preset externalises but the host does not share fails to resolve in the browser, and one the
    host shares but the preset does not externalise gets a duplicate copy compiled in.
    """

    def test_the_preset_externalises_exactly_what_the_host_shares(self):
        from coldfront.spa.manifest import SHARED_MODULES

        block = re.search(r"SHARED_SPECIFIERS = \[(.*?)\]", PRESET_TS.read_text(), re.S)
        self.assertIsNotNone(block, f"SHARED_SPECIFIERS not found in {PRESET_TS}")

        specifiers = set(re.findall(r"'([^']+)'", block.group(1)))

        self.assertEqual(specifiers, set(SHARED_MODULES))


class ProjectSummaryPluginTest(TestCase):
    """
    The worked example. ``dummy_plugin`` proves each extension point exists; this proves they add
    up to something a plugin author would recognise as a feature.
    """

    def entry(self):
        return next(entry for entry in get_ui_entries() if entry["id"] == "project_summary_plugin")

    def test_it_offers_a_compatible_bundle(self):
        entry = self.entry()

        self.assertTrue(entry["compatible"])
        self.assertIsNone(entry["reason"])
        self.assertTrue(bundle_path("project_summary_plugin", "project_summary").is_file())

    def test_the_expiry_window_reaches_the_browser(self):
        """The card cannot render without it, and it is the only key allowlisted."""
        self.assertEqual(self.entry()["config"], {"expiring_within_days": 30})

    @override_settings(
        PLUGINS_CONFIG={"tests.project_summary_plugin": {"expiring_within_days": 14, "api_key": "secret"}}
    )
    def test_a_deployment_can_change_it_without_touching_the_bundle(self):
        config = self.entry()["config"]

        self.assertEqual(config["expiring_within_days"], 14)
        self.assertNotIn("api_key", config)

    def test_its_bundle_imports_only_shared_modules(self):
        from coldfront.spa.manifest import SHARED_MODULES

        source = bundle_path("project_summary_plugin", "project_summary").read_text()
        specifiers = set(re.findall(r"""^import[^'"]*['"]([^'"]+)['"]""", source, re.M))

        self.assertTrue(specifiers)
        self.assertEqual(specifiers - set(SHARED_MODULES), set())

    def test_it_is_built_from_typescript_in_its_own_npm_project(self):
        """
        Installing a plugin must not mean rebuilding ColdFront.

        The plugin's UI is its own npm project, with its own lockfile and node_modules, building
        into its own `static/` directory. Nothing in `frontend/` refers to it -- if it ever did,
        a deployment would need the host's toolchain to install a plugin.
        """
        ui = Path(apps.get_app_config("project_summary_plugin").path) / "ui"

        self.assertTrue((ui / "package.json").is_file())
        self.assertTrue((ui / "vite.config.ts").is_file())

        workspaces = json.loads((REPO / "frontend" / "package.json").read_text())["workspaces"]
        self.assertEqual(workspaces, ["packages/*", "app"])
