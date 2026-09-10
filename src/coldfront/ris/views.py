# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.utils.translation import gettext_lazy as _

from coldfront.ras.models import Project
from coldfront.ras.views.projects import ProjectTabMixin
from coldfront.registry import register_model_view
from coldfront.ris import filtersets, forms, tables
from coldfront.ris.models import Funding, Publication
from coldfront.views import ViewTab, generic
from coldfront.views.object_actions import BulkExport

__all__ = (
    "ProjectFundingTabView",
    "ProjectPublicationTabView",
)


#
# Project tabs: publications and funding linked to a project
#


@register_model_view(Project, "publications", path="publications")
class ProjectPublicationTabView(ProjectTabMixin, generic.ObjectChildrenView):
    actions = (BulkExport,)
    queryset = Project.objects.all()
    child_model = Publication
    table = tables.PublicationTable
    filterset = filtersets.PublicationFilterSet
    filterset_form = forms.PublicationFilterSetForm
    tab = ViewTab(
        label=_("Publications"),
        badge=lambda obj: obj.publications.count(),
        permission="ris.view_publication",
        weight=300,
    )

    def get_children(self, request, parent):
        return Publication.objects.restrict(request.user, "view").filter(projects=parent)


@register_model_view(Project, "funding", path="funding")
class ProjectFundingTabView(ProjectTabMixin, generic.ObjectChildrenView):
    actions = (BulkExport,)
    queryset = Project.objects.all()
    child_model = Funding
    table = tables.FundingTable
    filterset = filtersets.FundingFilterSet
    filterset_form = forms.FundingFilterSetForm
    tab = ViewTab(
        label=_("Funding"),
        badge=lambda obj: obj.funding.count(),
        permission="ris.view_funding",
        weight=700,
    )

    def get_children(self, request, parent):
        return Funding.objects.restrict(request.user, "view").filter(projects=parent)
