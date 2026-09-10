# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

import json
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from django.test import TestCase, override_settings
from django.urls import reverse

from coldfront.spa.manifest import SHARED_MODULES, SpaManifest, get_manifest
from coldfront.users.models import User

FIXTURE_MANIFEST = Path(__file__).parent / "fixtures" / "manifest.json"

with_manifest = override_settings(SPA_MANIFEST_PATH=str(FIXTURE_MANIFEST))


def bootstrap_from(html):
    """Pull the inlined bootstrap payload back out of a rendered shell."""
    marker = '<script id="coldfront-bootstrap" type="application/json">'
    start = html.index(marker) + len(marker)
    return json.loads(html[start : html.index("</script>", start)])


def import_map_from(html):
    marker = '<script type="importmap">'
    start = html.index(marker) + len(marker)
    return json.loads(html[start : html.index("</script>", start)])


@with_manifest
class SPAShellViewTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user(username="spauser", password="secret")

    def setUp(self):
        self.client.force_login(self.user)

    def test_anonymous_is_sent_to_login(self):
        """A cross-site link arrives with no session cookie under SAMESITE=Strict; the bounce
        through /login is same-site and does carry it."""
        self.client.logout()

        response = self.client.get("/app/ras/allocations")

        self.assertEqual(response.status_code, 302)
        self.assertIn("/login", response.url)
        self.assertIn("next=/app/ras/allocations", response.url)

    def test_renders_the_shell(self):
        response = self.client.get(reverse("spa:shell", kwargs={"path": ""}))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, '<div id="root">')
        self.assertContains(response, "assets/main-TEST.js")

    def test_every_path_below_the_mount_renders_the_same_shell(self):
        """The router, not Django, decides what a URL under /app means."""
        deep = self.client.get("/app/ras/allocations/1/changelog")
        root = self.client.get("/app/")

        self.assertEqual(deep.status_code, 200)
        self.assertContains(deep, "assets/main-TEST.js")
        self.assertEqual(
            bootstrap_from(deep.content.decode())["appPath"],
            bootstrap_from(root.content.decode())["appPath"],
        )

    def test_shell_is_never_stored_by_a_cache(self):
        response = self.client.get("/app/")

        self.assertEqual(response["Cache-Control"], "no-store")
        self.assertIn("Cookie", response["Vary"])

    def test_bootstrap_payload(self):
        response = self.client.get("/app/")

        payload = bootstrap_from(response.content.decode())
        self.assertEqual(payload["basePath"], "/")
        self.assertEqual(payload["appPath"], "/app")
        self.assertEqual(payload["apiRoot"], "/api/")
        self.assertEqual(payload["user"]["username"], "spauser")
        self.assertEqual(payload["user"]["id"], self.user.pk)
        self.assertTrue(payload["csrfToken"])

    def test_bootstrap_carries_what_the_plugin_loader_reads(self):
        """
        Inlined rather than fetched from /api/plugins/ui/: the loader runs before the first route
        resolves, so a round trip there would blank the page on every entry into the app.
        """
        response = self.client.get("/app/")

        payload = bootstrap_from(response.content.decode())
        dummy = next(plugin for plugin in payload["plugins"] if plugin["id"] == "dummy_plugin")
        for key in ("module", "css", "sdk", "compatible", "base_url", "config"):
            with self.subTest(key=key):
                self.assertIn(key, dummy)

    @override_settings(BASE_PATH="cf/")
    def test_bootstrap_honours_base_path(self):
        """A sub-path deployment is the kind of thing that only breaks in production."""
        response = self.client.get("/app/")

        payload = bootstrap_from(response.content.decode())
        self.assertEqual(payload["basePath"], "/cf/")
        self.assertEqual(payload["appPath"], "/cf/app")
        self.assertEqual(payload["apiRoot"], "/cf/api/")

    def test_import_map_covers_every_shared_module(self):
        response = self.client.get("/app/")

        imports = import_map_from(response.content.decode())["imports"]
        self.assertEqual(sorted(imports), sorted(SHARED_MODULES))
        self.assertEqual(imports["react"], "/static/spa/assets/shared/react-TEST.js")

    def test_exactly_one_import_map_is_emitted(self):
        """Multiple import maps are Chrome 133+ only, so plugin entries must merge into this one."""
        response = self.client.get("/app/")

        self.assertEqual(response.content.decode().count('<script type="importmap">'), 1)

    def test_entry_assets_are_preloaded(self):
        response = self.client.get("/app/")

        html = response.content.decode()
        self.assertIn('<link rel="stylesheet" href="/static/spa/assets/main-TEST.css">', html)
        # Transitively, through _vendor-TEST.js.
        self.assertIn('<link rel="modulepreload" href="/static/spa/assets/react-TEST.js">', html)

    @override_settings(SPA_DEV_SERVER_URL="http://localhost:5273/")
    def test_dev_server_replaces_the_built_bundle(self):
        response = self.client.get("/app/")

        html = response.content.decode()
        self.assertIn("http://localhost:5273/src/main.tsx", html)
        self.assertIn("http://localhost:5273/@vite/client", html)
        self.assertNotIn("/static/spa/assets/", html)

    @override_settings(SPA_DEV_SERVER_URL="http://localhost:5273/")
    def test_the_dev_server_still_gets_an_import_map(self):
        """
        Without one, no plugin can load under `vite dev`.

        A plugin bundle is a built file in either mode: it imports `react` and `@coldfront/ui` by
        bare specifier, and only an import map can resolve those. This used to be emitted for
        production builds alone, so plugin UI could not be developed against the dev server at all
        -- every bundle failed to import and was quarantined.

        The targets are the shim modules, served by Vite. Each shim re-exports the real package,
        which Vite resolves to the same pre-bundled dependency the app itself imports, so the page
        still ends up with one React.
        """
        html = self.client.get("/app/").content.decode()

        self.assertIn('<script type="importmap">', html)
        self.assertIn('"react":"http://localhost:5273/src/shared/react.ts"', html)
        self.assertIn('"@coldfront/ui":"http://localhost:5273/src/shared/ui.ts"', html)

    @override_settings(SPA_DEV_SERVER_URL="http://localhost:5273/")
    def test_plugin_bundles_are_preloaded_in_both_modes(self):
        html = self.client.get("/app/").content.decode()

        self.assertIn('<link rel="modulepreload" href="/static/dummy_plugin/ui/index.js">', html)

    @override_settings(SPA_MANIFEST_PATH="/nonexistent/manifest.json")
    def test_missing_build_says_how_to_fix_it(self):
        with self.assertRaisesMessage(ImproperlyConfigured, "npm run build"):
            self.client.get("/app/")


class SpaManifestTest(TestCase):
    def test_drift_between_the_vite_config_and_python_is_an_error(self):
        """A shim renamed on one side only must fail loudly, not emit a half-built import map."""
        manifest = SpaManifest(FIXTURE_MANIFEST)
        manifest.chunks.pop("src/shared/ui.ts")

        with self.assertRaisesMessage(ImproperlyConfigured, "src/shared/ui.ts"):
            manifest.import_map()

    def test_extra_imports_are_merged(self):
        manifest = SpaManifest(FIXTURE_MANIFEST)

        imports = manifest.import_map({"myplugin/ui": "/static/myplugin/ui/index.js"})["imports"]

        self.assertEqual(imports["myplugin/ui"], "/static/myplugin/ui/index.js")
        self.assertIn("react", imports)

    @override_settings(SPA_MANIFEST_PATH=str(FIXTURE_MANIFEST))
    def test_get_manifest_is_cached_per_path(self):
        self.assertIs(get_manifest(), get_manifest())
