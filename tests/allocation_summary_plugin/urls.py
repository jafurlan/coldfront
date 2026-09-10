# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
URL patterns for the allocation summary plugin.

The configuration pages are registered with ``detail=False`` and mounted at a fixed path, because
the model is a singleton and its pages have no pk to carry. ``get_model_urls()`` needs no special
support for that -- it emits paths relative to whatever prefix they are included under -- and
``SummaryConfig._get_action_url()`` is the other half, dropping the pk that ``EditObject`` would
otherwise hand to ``reverse()``.

``detail=False`` also keeps the auto-registered Changelog tab out of the URL conf, which is
deliberate: ``ObjectChangeLogView`` renders into "<app_label>/<model_name>.html" and ColdFront
loads templates only from its own directories, never from an app's, so no plugin model can supply
that file. Offering the tab would mean shipping a link that raises TemplateDoesNotExist. See the
note in docs/plugins/react-frontend.md.
"""

from django.urls import include, path

from coldfront.registry import get_model_urls

from . import views  # noqa: F401

app_name = "allocation_summary_plugin"

urlpatterns = [
    path("config/", include(get_model_urls("allocation_summary_plugin", "summaryconfig", detail=False))),
]
