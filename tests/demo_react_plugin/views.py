# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Views for the demo plugin.

Note how little there is. The Widget views are four-line declarations over the generic base
classes -- the same shape as ColdFront's own ~340 views -- and inertia = True is the only
line that has anything to do with React.
"""

from django.utils.translation import gettext_lazy as _

from coldfront.ras.models import Allocation
from coldfront.registry import register_model_view
from coldfront.views import ViewTab, generic

from . import filtersets, forms, tables
from .models import Widget

#
# Widget: a plugin-owned model, rendered entirely by the generic React screens.
#


@register_model_view(Widget, "list", path="", detail=False)
class WidgetListView(generic.ObjectListView):
    inertia = True
    queryset = Widget.objects.all()
    filterset = filtersets.WidgetFilterSet
    filterset_form = forms.WidgetFilterSetForm
    table = tables.WidgetTable


@register_model_view(Widget)
class WidgetView(generic.ObjectView):
    inertia = True
    queryset = Widget.objects.all()


@register_model_view(Widget, "add", detail=False)
@register_model_view(Widget, "edit")
class WidgetEditView(generic.ObjectEditView):
    inertia = True
    queryset = Widget.objects.all()
    form = forms.WidgetForm


@register_model_view(Widget, "delete")
class WidgetDeleteView(generic.ObjectDeleteView):
    queryset = Widget.objects.all()


#
# A tab on a core model. Routing stays in Django, so there is no client-side route registry and
# no way for two plugins to collide.
#


@register_model_view(Allocation, "demo_usage", path="demo-usage")
class AllocationUsageView(generic.ObjectView):
    queryset = Allocation.objects.all()
    tab = ViewTab(label=_("Demo Usage"), weight=5000)

    # An explicit component name, resolved from this plugin's bundle rather than by the
    # <app>/<model>/<Kind> convention.
    component = "plugins/demo_react_plugin/AllocationUsagePage"

    def get_extra_context(self, request, instance):
        return {
            "usage": {
                "allocation": str(instance),
                "percent_used": (instance.pk * 17) % 100,
                "note": _("Synthetic data: this plugin only exists to exercise the extension points."),
            }
        }
