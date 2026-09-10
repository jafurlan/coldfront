# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The configuration pages.

Two four-line views over the generic base classes, and `inertia = True` is the only line about
React in the file. Both render through ``Generic/Detail`` and ``Generic/Edit``, so the plugin's
configuration UI ships no frontend code -- the components in ``frontend/`` are only for the card
and the banner on the project page.
"""

from coldfront.registry import register_model_view
from coldfront.users.permissions import get_permission_for_model
from coldfront.views import generic
from coldfront.views.object_actions import EditObject

from . import forms
from .models import SummaryConfig


class SingletonMixin:
    """
    Point a generic view at the one configuration row instead of at a pk from the URL.

    ``get_object()`` is the single hook both ``ObjectView`` and ``ObjectEditView`` use to find
    what they are working on, which is why a singleton needs no other changes: permissions,
    change logging, the form round trip and the tab strip all carry on as they are.
    """

    def get_object(self, **kwargs):
        return SummaryConfig.load()


@register_model_view(SummaryConfig, path="", detail=False)
class SummaryConfigView(SingletonMixin, generic.ObjectView):
    inertia = True
    queryset = SummaryConfig.objects.all()

    # A singleton is never added, cloned or deleted, so the page offers exactly one thing: the
    # edit button the operator came for. The default (Clone, Edit, Delete) would offer two
    # actions that must not succeed.
    actions = (EditObject,)


@register_model_view(SummaryConfig, "edit", detail=False)
class SummaryConfigEditView(SingletonMixin, generic.ObjectEditView):
    inertia = True
    queryset = SummaryConfig.objects.all()
    form = forms.SummaryConfigForm

    def get_required_permission(self):
        # The URL carries no pk, so ObjectEditView.dispatch() reads the request as an "add" and
        # would ask for add_summaryconfig. There is nothing to add -- get_object() returns the
        # existing row -- so this is only ever a change.
        return get_permission_for_model(self.queryset.model, "change")
