# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.urls import re_path

from .views import SPAShellView

app_name = "spa"

urlpatterns = [
    # The SPA owns every path below its mount point: the router, not Django, decides what a
    # given URL means, and an unknown one renders the app's own not-found page.
    re_path(r"^(?P<path>.*)$", SPAShellView.as_view(), name="shell"),
]
