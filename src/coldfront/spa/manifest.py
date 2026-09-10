# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Reads the SPA's Vite build manifest and turns it into the pieces the shell template needs: the
entry script, its stylesheets, the preload list, and the import map that lets plugin bundles
resolve shared dependencies to the host's own chunks.
"""

import json
from functools import cached_property
from pathlib import Path

from django.conf import settings
from django.contrib.staticfiles.storage import staticfiles_storage
from django.core.exceptions import ImproperlyConfigured

# The bare specifiers plugin bundles may import, mapped to the shim that re-exports each one.
#
# This is the SDK's ABI. Every entry needs a matching shim under ``frontend/app/src/shared/``, an
# entry in the Vite config's ``sharedEntries``, and an ``external`` entry in the plugin build
# preset. Adding one is a minor SDK version; removing one is a major.
SHARED_MODULES = {
    "react": "src/shared/react.ts",
    "react-dom": "src/shared/react-dom.ts",
    "react-dom/client": "src/shared/react-dom-client.ts",
    "react/jsx-runtime": "src/shared/react-jsx-runtime.ts",
    "react/jsx-dev-runtime": "src/shared/react-jsx-dev-runtime.ts",
    "@tanstack/react-router": "src/shared/router.ts",
    "@tanstack/react-query": "src/shared/query.ts",
    "@tanstack/react-table": "src/shared/table.ts",
    "@tanstack/react-form": "src/shared/form.ts",
    "@coldfront/ui": "src/shared/ui.ts",
    "@coldfront/plugin-sdk": "src/shared/sdk.ts",
}

ENTRY = "src/main.tsx"

#: Where ``vite build`` writes, relative to this package.
BUILD_DIR = Path(__file__).resolve().parent / "static" / "spa"

BUILD_MISSING_MESSAGE = (
    "The ColdFront SPA has not been built. Run `npm install && npm run build` in frontend/ "
    "(the bundle is not committed; CI builds it)."
)


class SpaManifest:
    """A parsed Vite manifest, resolved to URLs through the staticfiles storage."""

    def __init__(self, path=None):
        self.path = Path(path or BUILD_DIR / "manifest.json")

    @cached_property
    def chunks(self):
        try:
            with self.path.open() as f:
                return json.load(f)
        except FileNotFoundError as exc:
            raise ImproperlyConfigured(BUILD_MISSING_MESSAGE) from exc

    def _chunk(self, key):
        try:
            return self.chunks[key]
        except KeyError as exc:
            raise ImproperlyConfigured(
                f"The SPA manifest has no entry for {key!r}. The Vite config and "
                f"coldfront.spa.manifest have drifted apart; rebuild the frontend."
            ) from exc

    def url(self, key):
        """Return the served URL for a manifest key."""
        return staticfiles_storage.url(f"spa/{self._chunk(key)['file']}")

    def _url_for_file(self, file):
        return staticfiles_storage.url(f"spa/{file}")

    @property
    def entry_url(self):
        return self.url(ENTRY)

    @property
    def stylesheets(self):
        """Stylesheets emitted for the entry, in manifest order."""
        return [self._url_for_file(css) for css in self._chunk(ENTRY).get("css", [])]

    @property
    def preloads(self):
        """
        Every chunk the entry pulls in, transitively.

        Vite's own HTML plugin emits these; the shell is rendered by Django instead, so without
        this the browser discovers each chunk only after parsing the one that imports it.
        """
        seen = []
        pending = list(self._chunk(ENTRY).get("imports", []))
        while pending:
            key = pending.pop(0)
            chunk = self.chunks.get(key)
            if chunk is None or chunk["file"] in seen:
                continue
            seen.append(chunk["file"])
            pending.extend(chunk.get("imports", []))
        return [self._url_for_file(file) for file in seen]

    def import_map(self, extra_imports=None):
        """
        Build the page's single import map.

        Only one ``<script type="importmap">`` may be emitted: support for multiple maps is
        Chrome 133+ and absent from Safari and Firefox, so plugin entries must be merged in here
        rather than appended as a second map.
        """
        imports = {specifier: self.url(key) for specifier, key in SHARED_MODULES.items()}
        imports.update(extra_imports or {})
        return {"imports": imports}


_cache = {}


def get_manifest():
    """
    Return the parsed manifest, reading it at most once per path per process.

    A rebuild therefore needs a restart, matching how ColdFront treats its other static assets;
    the dev server path below bypasses the manifest entirely.
    """
    path = Path(getattr(settings, "SPA_MANIFEST_PATH", "") or BUILD_DIR / "manifest.json")
    if path not in _cache:
        _cache[path] = SpaManifest(path)
    return _cache[path]


def dev_server_url():
    """The Vite dev server origin, when one is configured, else None."""
    url = getattr(settings, "SPA_DEV_SERVER_URL", "")
    return url.rstrip("/") if url else None


def dev_import_map(dev_server):
    """
    The import map for a page served against the Vite dev server.

    A plugin bundle is a built file whatever mode the host is in: it imports ``react`` and
    ``@coldfront/ui`` by bare specifier, and the browser can only resolve those through an import
    map. Without one, every plugin fails to import under ``vite dev`` -- correctly quarantined, but
    it means plugin UI could only ever be tested against a production build.

    The targets are the shim modules themselves, served by the dev server. Vite resolves each
    shim's own ``export * from "react"`` to the same pre-bundled dependency the app gets, so both
    halves of the page end up on one copy of React -- which is the property the whole shared-module
    scheme exists to preserve.
    """
    return {"imports": {specifier: f"{dev_server}/{path}" for specifier, path in SHARED_MODULES.items()}}
