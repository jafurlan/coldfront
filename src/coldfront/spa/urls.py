# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.urls import path, re_path

from .views import SPAShellView

app_name = "spa"

urlpatterns = [
    # Named separately so it can be reversed without a path -- a login redirect and the site root
    # both need "the app", not "the app at some route".
    path("", SPAShellView.as_view(), name="root", kwargs={"path": ""}),
    # The SPA owns every path below its mount point: the router, not Django, decides what a given
    # URL means, and an unknown one renders the app's own not-found page.
    re_path(r"^(?P<path>.*)$", SPAShellView.as_view(), name="shell"),
]
