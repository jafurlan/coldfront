# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.urls import include, path

from coldfront.registry import get_model_urls

from . import views  # noqa F401

app_name = "ras"
urlpatterns = [
    path("projects/", include(get_model_urls("ras", "project", detail=False))),
    path("projects/<int:pk>/", include(get_model_urls("ras", "project"))),
    path("allocations/", include(get_model_urls("ras", "allocation", detail=False))),
    path("allocations/<int:pk>/", include(get_model_urls("ras", "allocation"))),
]
