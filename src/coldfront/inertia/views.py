# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""Temporary scaffolding view for bringing up the Inertia frontend. Removed once real pages land."""

from django.views.generic import View
from inertia import render

__all__ = ("InertiaHelloView",)


class InertiaHelloView(View):
    def get(self, request):
        return render(request, "Hello", props={"message": "ColdFront React frontend is live."})
