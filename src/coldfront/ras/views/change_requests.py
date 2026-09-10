# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0


from django.utils.translation import gettext_lazy as _

from coldfront.ras import filtersets, forms, tables
from coldfront.ras.models import Allocation
from coldfront.ras.models.change_requests import AllocationChangeRequest
from coldfront.registry import register_model_view
from coldfront.views import ViewTab, generic

#
# AllocationChangeRequest list + detail
#


#
# AllocationChangeRequest flow views
#


#
# Allocation tab: show change requests for a given allocation
#


@register_model_view(Allocation, "change_requests", path="change-requests")
class AllocationChangeRequestTabView(generic.ObjectChildrenView):
    inertia = True
    actions = ()
    queryset = Allocation.objects.all()
    child_model = AllocationChangeRequest
    table = tables.AllocationChangeRequestTable
    filterset = filtersets.AllocationChangeRequestFilterSet
    filterset_form = forms.AllocationChangeRequestFilterSetForm
    template_name = "ras/allocation/change_requests.html"
    tab = ViewTab(
        label=_("Change Requests"),
        badge=lambda obj: obj.change_requests.count(),
        permission="ras.view_allocationchangerequest",
        weight=500,
    )

    def get_children(self, request, parent):
        return parent.change_requests.restrict(request.user, "view")
