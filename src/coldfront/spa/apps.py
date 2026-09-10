# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.apps import AppConfig


class SpaConfig(AppConfig):
    """The React single-page interface served at ``/app/``.

    This is an app rather than a bare module so that ``AppDirectoriesFinder`` collects the built
    bundle from ``spa/static/spa/`` -- the same mechanism a plugin's ``static/<plugin>/ui/`` will
    use, so the host proves the delivery path plugins depend on.
    """

    name = "coldfront.spa"
    label = "spa"
    verbose_name = "ColdFront SPA"

    def ready(self):
        # Imported here rather than at module scope: apps.py is loaded before the app registry is
        # populated.
        from coldfront.spa import forms  # noqa: F401  (registers the SPA's form specs)
