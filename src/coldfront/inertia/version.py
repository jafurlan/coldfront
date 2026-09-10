# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Asset version calculation for Inertia.

Inertia compares the client's ``X-Inertia-Version`` against the server's. On a mismatch the server
replies 409 and the client does a hard reload, picking up fresh assets.

The usual recipe hashes only the bundler manifest. That is not sufficient here: a plugin can ship
its own prebuilt JavaScript, so installing, removing or upgrading a plugin changes the frontend
without changing the host bundle. This module therefore folds installed-plugin state into the hash.

Called while settings are still being assembled, so it must not touch the Django app registry.
"""

import hashlib
import importlib.util
from pathlib import Path

__all__ = ("compute_asset_version",)

# Bundle manifests emitted by the host Vite builds.
MANIFEST_NAMES = ("manifest.json", "manifest.vendor.json")


def _hash_file(digest: "hashlib._Hash", path: Path) -> None:
    try:
        digest.update(path.read_bytes())
    except OSError:
        # A missing manifest is normal before the first build; it just contributes nothing.
        pass


def _hash_plugin_assets(digest: "hashlib._Hash", plugin_name: str) -> None:
    """
    Fold a plugin's shipped frontend assets into the digest.

    Stylesheets count as much as scripts: a plugin that ships its own compiled Tailwind CSS can
    change the page without changing a byte of JavaScript, and stale clients still have to reload.

    Uses size and mtime rather than contents so that a site with many plugins does not read every
    bundle on startup.
    """
    try:
        spec = importlib.util.find_spec(plugin_name)
    except (ImportError, ValueError):
        return
    if spec is None or not spec.origin:
        return

    static_root = Path(spec.origin).parent / "static"
    if not static_root.is_dir():
        return

    for path in sorted(p for pattern in ("*.js", "*.css") for p in static_root.rglob(pattern)):
        try:
            stat = path.stat()
        except OSError:
            continue
        rel = path.relative_to(static_root)
        digest.update(f"{rel}:{stat.st_size}:{stat.st_mtime_ns}".encode())


def compute_asset_version(version: str, bundle_dir: Path, plugins: list[str]) -> str:
    """
    Return a short, stable hash identifying the current frontend build.

    Args:
        version: The running ColdFront version.
        bundle_dir: Directory holding the host Vite output.
        plugins: Installed plugin module names, from ``registry["plugins"]["installed"]``.
    """
    digest = hashlib.sha256()
    digest.update(version.encode())

    for name in MANIFEST_NAMES:
        _hash_file(digest, bundle_dir / name)

    for plugin_name in sorted(plugins):
        digest.update(plugin_name.encode())
        _hash_plugin_assets(digest, plugin_name)

    return digest.hexdigest()[:16]
