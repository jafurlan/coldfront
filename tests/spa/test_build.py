# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Checks that run against a real `npm run build`.

The bundle is not committed, so these skip on a checkout that has not built the frontend. In CI,
where the build always runs, they are the guard against the Vite config and
``coldfront.spa.manifest`` drifting apart -- a mismatch that would otherwise surface as a plugin
failing to resolve a bare specifier at runtime, far from its cause.
"""

import json
import re
import unittest

from django.test import TestCase

from coldfront.spa.manifest import BUILD_DIR, SHARED_MODULES, SpaManifest
from coldfront.users.models import User

MANIFEST_PATH = BUILD_DIR / "manifest.json"
requires_build = unittest.skipUnless(MANIFEST_PATH.exists(), "the SPA has not been built")

# Names a plugin bundle must be able to import from each shared specifier.
#
# These are spot checks, not the full surface: enough of each package that a shim which silently
# re-exported nothing is caught. React's family is listed most thoroughly because it is the one
# that fails this way -- React ships CommonJS, and `export * from "react"` across that boundary
# compiles to a lone `default`, so `import { useState } from "react"` in a plugin would resolve to
# undefined with nothing in the build output to suggest why.
REQUIRED_EXPORTS = {
    "react": {"useState", "useEffect", "useMemo", "createElement", "Fragment", "memo", "default"},
    "react-dom": {"createPortal", "flushSync"},
    "react-dom/client": {"createRoot", "hydrateRoot"},
    "react/jsx-runtime": {"Fragment", "jsx", "jsxs"},
    "react/jsx-dev-runtime": {"Fragment", "jsxDEV"},
    "@tanstack/react-router": {"Link", "Outlet", "createRouter", "useNavigate"},
    "@tanstack/react-query": {"QueryClient", "QueryClientProvider", "useQuery"},
    "@tanstack/react-table": {"FlexRender"},
    "@tanstack/react-form": {"useForm"},
    "@coldfront/ui": {"Button", "Card", "cn", "ErrorBoundary"},
    "@coldfront/plugin-sdk": {"SDK_VERSION", "satisfies", "assertReactIdentity"},
}

EXPORT_STATEMENT = re.compile(r"export\{([^}]*)\}")


def exported_names(path):
    """The names an emitted ES module exposes, read out of its `export{a as b,...}` clauses."""
    names = set()
    for clause in EXPORT_STATEMENT.findall(path.read_text()):
        for binding in clause.split(","):
            _, _, alias = binding.strip().rpartition(" as ")
            names.add((alias or binding).strip())
    return names


@requires_build
class BuiltBundleTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user(username="spauser")

    def setUp(self):
        self.client.force_login(self.user)

    def test_every_shared_specifier_was_emitted(self):
        manifest = SpaManifest(MANIFEST_PATH)

        for specifier, key in SHARED_MODULES.items():
            with self.subTest(specifier=specifier):
                self.assertIn(key, manifest.chunks, f"{specifier} has no shim entry point")
                self.assertTrue(manifest.chunks[key].get("isEntry"))

    def test_shared_modules_resolve_to_one_react(self):
        """
        The whole scheme rests on the shims being entry points of the host's own build: that is
        what makes Rollup hoist React into a chunk both the app and the shims import. If they were
        ever built separately, each would carry its own React and every plugin hook would break.
        """
        manifest = SpaManifest(MANIFEST_PATH)

        def implementation_chunks(key):
            chunk = manifest.chunks[key]
            return {manifest.chunks[dep]["file"] for dep in chunk.get("imports", []) if dep in manifest.chunks}

        app = implementation_chunks("src/main.tsx")
        shim = implementation_chunks("src/shared/react.ts")

        self.assertTrue(shim, "the react shim was tree-shaken away")
        self.assertTrue(app & shim, "the app and the react shim share no chunk")

    def test_shared_modules_expose_the_names_plugins_import(self):
        """
        A shim that re-exports nothing still builds, still appears in the import map, and still
        loads. It fails only when a plugin destructures it -- which is why this is asserted
        against the emitted bundle rather than the source.
        """
        manifest = SpaManifest(MANIFEST_PATH)

        for specifier, required in REQUIRED_EXPORTS.items():
            with self.subTest(specifier=specifier):
                emitted = BUILD_DIR / manifest.chunks[SHARED_MODULES[specifier]]["file"]
                self.assertLessEqual(required, exported_names(emitted))

    def test_shell_references_only_files_that_exist(self):
        response = self.client.get("/app/")
        html = response.content.decode()

        referenced = set(re.findall(r'(?:src|href)="(/static/spa/[^"]+)"', html))
        import_map = json.loads(re.search(r'<script type="importmap">(.*?)</script>', html, re.S).group(1))
        referenced |= set(import_map["imports"].values())

        missing = sorted(url for url in referenced if not (BUILD_DIR / url.removeprefix("/static/spa/")).exists())
        self.assertEqual(missing, [])
        self.assertGreater(len(referenced), len(SHARED_MODULES))
