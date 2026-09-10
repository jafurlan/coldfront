# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
ColdFront URL Configuration
"""

import environ
import split_settings
from django.conf import settings
from django.contrib import admin
from django.contrib.auth.views import LogoutView
from django.core import serializers
from django.http import HttpResponse
from django.urls import include, path
from django.views.decorators.cache import cache_page
from django.views.generic import RedirectView, TemplateView
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView

from coldfront.api.views import (
    APIRootView,
    AuthenticationCheckView,
    NavigationView,
    StatusView,
    WorkflowsView,
)
from coldfront.auth.views import ColdFrontLoginView
from coldfront.config.env import ENV, PROJECT_ROOT
from coldfront.plugins.urls import plugin_api_patterns, plugin_patterns

admin.site.site_header = "ColdFront Administration"
admin.site.site_title = "ColdFront Administration"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("robots.txt", TemplateView.as_view(template_name="robots.txt", content_type="text/plain"), name="robots"),
    # There is one interface, and it is the SPA. The root exists so a bookmark, a login redirect
    # or a link from an email lands somewhere rather than 404ing.
    path("", RedirectView.as_view(pattern_name="spa:root", permanent=False), name="home"),
    # Login/logout
    path(
        "login",
        ColdFrontLoginView.as_view(),
        name="login",
    ),
    path("logout/", LogoutView.as_view(), name="logout"),
    path("oauth/", include("social_django.urls", namespace="social")),
    # React single-page interface. Everything a person sees is under here: the server serves one
    # shell and the client routes within it.
    path("app/", include("coldfront.spa.urls")),
    # REST API
    path("api/", APIRootView.as_view(), name="api-root"),
    path("api/status/", StatusView.as_view(), name="api-status"),
    path("api/authentication-check/", AuthenticationCheckView.as_view(), name="api-authentication-check"),
    path("api/navigation/", NavigationView.as_view(), name="api-navigation"),
    path("api/workflows/", WorkflowsView.as_view(), name="api-workflows"),
    path("api/users/", include("coldfront.users.api.urls")),
    path("api/tenancy/", include("coldfront.tenancy.api.urls")),
    path("api/core/", include("coldfront.core.api.urls")),
    path("api/storage/", include("coldfront.storage.api.urls")),
    path("api/ras/", include("coldfront.ras.api.urls")),
    # REST API schema
    path(
        "api/schema/",
        cache_page(timeout=86400, key_prefix=f"api_schema_{settings.VERSION}")(SpectacularAPIView.as_view()),
        name="schema",
    ),
    path("api/schema/swagger-ui/", SpectacularSwaggerView.as_view(url_name="schema"), name="api_docs"),
    path("api/schema/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="api_redocs"),
    # Plugins
    path("plugins/", include((plugin_patterns, "plugins"))),
    path("api/plugins/", include((plugin_api_patterns, "plugins-api"))),
]

if "mozilla_django_oidc" in settings.INSTALLED_APPS:
    urlpatterns.append(path("oidc/", include("mozilla_django_oidc.urls")))


def export_as_json(modeladmin, request, queryset):
    response = HttpResponse(content_type="application/json")
    serializers.serialize("json", queryset, stream=response)
    return response


admin.site.add_action(export_as_json, "export_as_json")

# Local urls overrides
local_urls = [
    # Local urls relative to coldfront.config package
    "local_urls.py",
    # System wide urls for production deployments
    "/etc/coldfront/local_urls.py",
    # Local urls relative to coldfront project root
    PROJECT_ROOT("local_urls.py"),
]

if ENV.str("COLDFRONT_URLS", default="") != "":
    # Local urls from path specified via environment variable
    local_urls.append(environ.Path(ENV.str("COLDFRONT_URLS"))())

for lu in local_urls:
    split_settings.tools.include(split_settings.tools.optional(lu))
