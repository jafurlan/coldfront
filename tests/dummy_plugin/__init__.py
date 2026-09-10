# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from coldfront.plugins import PluginConfig, PluginUIEntry


class DummyPluginConfig(PluginConfig):
    name = "tests.dummy_plugin"
    verbose_name = "Dummy plugin"
    version = "0.0"
    description = "For testing purposes only"
    base_url = "dummy-plugin"
    min_version = "2.0"
    max_version = "9.0"
    middleware = ["tests.dummy_plugin.middleware.DummyMiddleware"]

    # The reference React bundle. Hand-written ESM, so it proves the runtime contract without
    # depending on the build tooling that Phase 6 adds.
    ui = [PluginUIEntry(module="dummy_plugin/ui/index.js", sdk="^1.0")]

    # Only this key reaches the browser; anything else in PLUGINS_CONFIG stays server-side.
    ui_settings = ["fail_registration"]

    def ready(self):
        super().ready()
        from . import tables  # noqa: F401


config = DummyPluginConfig
