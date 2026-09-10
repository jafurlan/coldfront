# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Plugin UI entries: how an installed plugin contributes React components to the SPA.

A plugin ships a built ESM bundle in its own ``static/`` directory and names it on its
``PluginConfig``::

    class MyPluginConfig(PluginConfig):
        ui = [PluginUIEntry(module="myplugin/ui/index.js", css=["myplugin/ui/index.css"])]
        ui_settings = ["report_currency"]

``pip install`` plus a restart is the whole deployment story -- the host SPA is not rebuilt, and
the bundle is served by the same ``AppDirectoriesFinder`` that already collects a plugin's other
static files.

Compatibility is checked three times, and this module is the second and most important of them:
the SDK range is compared here, on the server, so an incompatible bundle is never named to the
browser as loadable and the host never issues ``import()`` for it. Zero bytes, zero network.
"""

import re
from dataclasses import dataclass, field

from django.apps import apps
from django.conf import settings
from django.contrib.staticfiles.storage import staticfiles_storage
from django.utils.translation import gettext_lazy as _

from coldfront.registry import registry

__all__ = (
    "SDK_VERSION",
    "PluginUIEntry",
    "get_ui_entries",
    "register_ui_entries",
    "satisfies",
)

#: The SDK version this ColdFront implements.
#:
#: Kept in lockstep with ``SDK_VERSION`` in ``frontend/packages/plugin-sdk/src/version.ts``; a test
#: asserts the two match, because a drift between them means the server advertises compatibility
#: the browser will not honour.
SDK_VERSION = "1.1.0"

#: What a plugin gets if it does not say. Deliberately a caret range: a plugin built against 1.0
#: keeps working across additive SDK releases and stops at the next major.
DEFAULT_SDK_RANGE = "^1.0"

_VERSION_RE = re.compile(r"^(\d+)\.(\d+)(?:\.(\d+))?")
#: A version with components omitted, accepted only after an explicit operator -- `>=1.2`,
#: `<2`, `^1`. A bare `1` stays a parse failure: npm reads it as `1.x` and a reader may well
#: read it as `=1.0.0`, and choosing wrong is worse than asking the author to say which.
_PARTIAL_RE = re.compile(r"^(\d+)(?:\.(\d+))?(?:\.(\d+))?$")
_WILDCARD_RE = re.compile(r"^(\d+)(?:\.(\d+))?\.(?:x|\*)$")
_CLAUSE_RE = re.compile(r"^(>=|<=|>|<|=|\^|~)?\s*(.*)$")


def _parse(version, allow_partial=False):
    pattern = _PARTIAL_RE if allow_partial else _VERSION_RE
    match = pattern.match(version.strip())
    if match is None:
        return None
    return (int(match[1]), int(match[2] or 0), int(match[3] or 0))


def _satisfies_clause(version, clause):
    if clause in ("*", "x", "latest"):
        return True

    match = _CLAUSE_RE.match(clause)
    if match is None:
        return False
    operator, rest = match[1] or "=", match[2]

    wildcard = _WILDCARD_RE.match(rest)
    if wildcard is not None:
        if operator != "=" or int(wildcard[1]) != version[0]:
            return False
        return wildcard[2] is None or int(wildcard[2]) == version[1]

    # A comparator is unambiguous about what an omitted component means; a bare version is not.
    target = _parse(rest, allow_partial=operator != "=")
    if target is None:
        return False

    if operator == "=":
        return version == target
    if operator == ">":
        return version > target
    if operator == ">=":
        return version >= target
    if operator == "<":
        return version < target
    if operator == "<=":
        return version <= target
    if operator == "^":
        # Compatible within the leftmost non-zero component, per semver.
        if version < target:
            return False
        if target[0] > 0:
            return version[0] == target[0]
        if target[1] > 0:
            return version[:2] == (0, target[1])
        return version == (0, 0, target[2])
    if operator == "~":
        # Patch-level changes only.
        return version >= target and version[:2] == target[:2]
    return False


def satisfies(version, range_spec):
    """
    Return True if ``version`` satisfies ``range_spec``.

    Implements the same subset of the semver grammar as the SDK's TypeScript ``satisfies`` --
    ``^1.2.3``, ``~1.2.3``, ``>=1.2``, ``1.x``, ``*`` and exact versions, with whitespace- or
    comma-separated clauses ANDed. The two must agree, so neither may be "improved" alone.

    A range this parser does not recognise is rejected rather than accepted, so a typo in a
    plugin's declaration surfaces as an incompatibility instead of loading an unsupported bundle.
    """
    parsed = _parse(version)
    if parsed is None:
        return False

    clauses = [clause for clause in re.split(r"[\s,]+", range_spec.strip()) if clause]
    if not clauses:
        return False

    return all(_satisfies_clause(parsed, clause) for clause in clauses)


@dataclass(frozen=True)
class PluginUIEntry:
    """
    One React bundle a plugin contributes.

    :param module: Static path of the built ESM entry, as it appears under the plugin's
        ``static/`` directory (e.g. ``"myplugin/ui/index.js"``). Resolved through
        ``staticfiles_storage`` so enabling hashed storage stays a settings change.
    :param css: Static paths of stylesheets the bundle needs. The shell emits these as ordinary
        ``<link>`` elements, which is why the SDK has no ``head()`` slot.
    :param sdk: The SDK range this bundle was built against.
    :param id: Identifier used in diagnostics. Defaults to the plugin's app label.
    """

    module: str
    css: tuple = field(default=())
    sdk: str = DEFAULT_SDK_RANGE
    id: str = ""

    def __post_init__(self):
        if not self.module:
            raise ValueError(_("PluginUIEntry requires a module path."))
        # Frozen, so a list passed for convenience is normalised through the back door.
        object.__setattr__(self, "css", tuple(self.css))

    @property
    def compatible(self):
        return satisfies(SDK_VERSION, self.sdk)

    @property
    def incompatibility(self):
        """Why this entry cannot be loaded, or None when it can."""
        if self.compatible:
            return None
        return _("Requires ColdFront plugin SDK {range}; this ColdFront implements {version}.").format(
            range=self.sdk, version=SDK_VERSION
        )


def register_ui_entries(app_config):
    """
    Record the UI entries declared on a plugin's ``PluginConfig``.

    Called from ``PluginConfig.ready()``, so entries land in ``PLUGINS`` order and the SPA loads
    them in that order -- which is what makes conflicts between two plugins resolve the same way
    on every boot.
    """
    entries = getattr(app_config, "ui", None) or []

    for entry in entries:
        if not isinstance(entry, PluginUIEntry):
            raise TypeError(
                _("{plugin}.ui must contain PluginUIEntry instances, got {value!r}.").format(
                    plugin=app_config.label, value=entry
                )
            )

    if entries:
        registry["plugins"]["ui_entries"][app_config.label] = list(entries)


def _plugin_config(app_config):
    """The ``ui_settings`` allowlisted subset of a plugin's PLUGINS_CONFIG entry.

    Allowlisted rather than filtered: PLUGINS_CONFIG holds ORCID, Crossref and NSF credentials
    today, so the default must be to expose nothing and a plugin must name each key it wants in
    the browser.
    """
    allowed = getattr(app_config, "ui_settings", None) or []
    if not allowed:
        return {}

    config = getattr(settings, "PLUGINS_CONFIG", {}).get(app_config.name, {})
    return {key: config[key] for key in allowed if key in config}


def _serialize(app_config, entry):
    base_url = getattr(app_config, "base_url", None) or app_config.label

    return {
        "id": entry.id or app_config.label,
        "package": app_config.name,
        "label": app_config.label,
        "name": str(app_config.verbose_name),
        "version": app_config.version,
        "base_url": base_url,
        "sdk": entry.sdk,
        "compatible": entry.compatible,
        "reason": str(entry.incompatibility) if entry.incompatibility else None,
        # Reported even when incompatible, so an operator can see what was skipped. The loader
        # gates on `compatible` before it ever reaches this.
        "module": staticfiles_storage.url(entry.module),
        "css": [staticfiles_storage.url(path) for path in entry.css],
        "config": _plugin_config(app_config),
    }


def get_ui_entries():
    """
    Every declared UI entry, serialized, in ``PLUGINS`` order.

    One source for both consumers: the shell inlines this into its bootstrap payload so the
    loader needs no round trip, and ``/api/plugins/ui/`` returns the same list for tooling and
    for an operator checking why a plugin did not appear.
    """
    ui_entries = registry["plugins"]["ui_entries"]

    entries = []
    for plugin_path in registry["plugins"]["installed"]:
        app_config = apps.get_app_config(plugin_path.split(".")[-1])
        for entry in ui_entries.get(app_config.label, []):
            entries.append(_serialize(app_config, entry))

    return entries
