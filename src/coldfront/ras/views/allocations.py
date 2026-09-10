# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0


from coldfront.ras import filtersets, forms, tables
from coldfront.ras.models import Allocation
from coldfront.registry import register_model_view
from coldfront.views import generic
from coldfront.views.mixins import GetRelatedModelsMixin

#
# Allocations
#


@register_model_view(Allocation, "list", path="", detail=False)
class AllocationListView(generic.ObjectListView):
    inertia = True
    queryset = Allocation.objects.all()
    filterset = filtersets.AllocationFilterSet
    filterset_form = forms.AllocationFilterSetForm
    table = tables.AllocationTable


@register_model_view(Allocation)
class AllocationView(GetRelatedModelsMixin, generic.ObjectView):
    inertia = True
    queryset = Allocation.objects.all()

    def get_extra_context(self, request, instance):
        # No `transitions` key: the workflow transition buttons pointed at ObjectFlowView pages,
        # which were Django templates. The state machine itself is untouched -- the API and the
        # slurm/storage listeners still drive it.
        return {"related_models": self.get_related_models(request, instance)}


@register_model_view(Allocation, "add", detail=False)
@register_model_view(Allocation, "edit")
class AllocationEditView(generic.ObjectEditView):
    inertia = True
    queryset = Allocation.objects.all()
    form = forms.AllocationForm

    def alter_object(self, obj, request, url_args, url_kwargs):
        if not obj.pk:
            obj.owner = request.user

        return super().alter_object(obj, request, url_args, url_kwargs)


#
# Allocation status workflow
#


# Allocations requested from a project
