# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Inertia.js settings.

Included after ``plugins.py`` so that installed-plugin state is available when the asset version
is computed.

``INSTALLED_APPS`` and ``MIDDLEWARE`` come from the shared split-settings namespace rather than
being re-imported from ``coldfront.config.base``: ``plugins.py`` rebinds ``INSTALLED_APPS`` to a
de-duplicated copy, so importing the module attribute again would discard that work.
"""

from pathlib import Path

import coldfront
from coldfront.config.env import PROJECT_ROOT
from coldfront.inertia.encoder import ColdFrontInertiaJsonEncoder
from coldfront.inertia.version import compute_asset_version
from coldfront.registry import registry

INSTALLED_APPS = INSTALLED_APPS + ["inertia"]  # noqa: F821

# Appended last so that, on the response path (which runs in reverse), Inertia sees the view's
# response first and can rewrite redirects before anything else touches them.
MIDDLEWARE = MIDDLEWARE + ["inertia.middleware.InertiaMiddleware"]  # noqa: F821

# Outer template for the first (non-XHR) page load. The adapter's own inertia/inertia.html
# extends this and fills in {% block inertia %}.
INERTIA_LAYOUT = "inertia/layout.html"

# Must be a class: the adapter passes it straight to json.dumps(cls=...).
INERTIA_JSON_ENCODER = ColdFrontInertiaJsonEncoder

INERTIA_VERSION = compute_asset_version(
    coldfront.VERSION,
    Path(PROJECT_ROOT("coldfront/static/bundles")),
    registry["plugins"]["installed"],
)
