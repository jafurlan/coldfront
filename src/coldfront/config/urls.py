# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
ColdFront URL Configuration
"""

import environ
import split_settings
from django.conf import settings
from django.urls import include, path
from django.views.decorators.cache import cache_page
from django.views.generic import RedirectView
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView

from coldfront.account.views import ColdFrontLoginView, HtmxLogoutView
from coldfront.api.views import APIRootView, AuthenticationCheckView, StatusView
from coldfront.config.env import ENV, PROJECT_ROOT
from coldfront.plugins.urls import plugin_api_patterns, plugin_patterns

urlpatterns = [
    # There is no dashboard on this branch -- the home page was a Django template. "/" lands on
    # the first React page instead, so LOGIN_REDIRECT_URL still has somewhere to go.
    path("", RedirectView.as_view(pattern_name="ras:allocation_list"), name="home"),
    # Login/logout
    path(
        "login",
        ColdFrontLoginView.as_view(),
        name="login",
    ),
    path("logout/", HtmxLogoutView.as_view(), name="logout"),
    path("oauth/", include("social_django.urls", namespace="social")),
    # ColdFront core apps. Only ras registers page URLs: the allocation and project views are the
    # ones ported to Inertia, and the slurm/storage/ris tabs hang off ras.Allocation and
    # ras.Project rather than off their own apps' paths.
    path("ras/", include("coldfront.ras.urls")),
    # REST API
    path("api/", APIRootView.as_view(), name="api-root"),
    path("api/status/", StatusView.as_view(), name="api-status"),
    path("api/authentication-check/", AuthenticationCheckView.as_view(), name="api-authentication-check"),
    path("api/users/", include("coldfront.users.api.urls")),
    path("api/tenancy/", include("coldfront.tenancy.api.urls")),
    path("api/core/", include("coldfront.core.api.urls")),
    path("api/ras/", include("coldfront.ras.api.urls")),
    path("api/ris/", include("coldfront.ris.api.urls")),
    path("api/slurm/", include("coldfront.slurm.api.urls")),
    path("api/storage/", include("coldfront.storage.api.urls")),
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
