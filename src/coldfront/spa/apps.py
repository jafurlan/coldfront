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

    #: The models whose SPA pages have replaced their Django ones.
    #:
    #: This is the strangler's steering wheel, and this list is the whole of it: navigation items,
    #: object links and detail tabs consult it to choose between an in-app route and a full page
    #: load. Add a model here in the same change that lands its page -- a model listed without a
    #: page routes users to a 404, and a page that lands without being listed is unreachable from
    #: anywhere but its own URL. The attribute and its registry entry both go at cutover.
    ported_models = (
        "ras.allocation",
        "ras.project",
    )

    def ready(self):
        # Imported here rather than at module scope: apps.py is loaded before the app registry is
        # populated, and coldfront.api.meta reaches models through coldfront.views.
        from coldfront.api.meta import spa_ported_models

        spa_ported_models().update(self.ported_models)
