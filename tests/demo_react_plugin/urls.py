# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
URL patterns for the demo plugin.

Paths come from the @register_model_view decorators in views.py, resolved by the same
get_model_urls() helper the first-party apps use. Importing views is what triggers those
registrations, so the noqa'd import is load-bearing.
"""

from django.urls import include, path

from coldfront.registry import get_model_urls

from . import views  # noqa: F401

app_name = "demo_react_plugin"

urlpatterns = [
    path("widgets/", include(get_model_urls("demo_react_plugin", "widget", detail=False))),
    path("widgets/<int:pk>/", include(get_model_urls("demo_react_plugin", "widget"))),
]
