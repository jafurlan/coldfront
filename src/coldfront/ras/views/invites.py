# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0


from django.utils.translation import gettext_lazy as _

from coldfront.ras import filtersets, forms, tables
from coldfront.ras.models import Project, ProjectInvite
from coldfront.ras.views.projects import ProjectTabMixin
from coldfront.registry import register_model_view
from coldfront.views import ViewTab, generic
from coldfront.views.object_actions import BulkExport

#
# Project Invites
#


#
# Project "Invites" tab
#


@register_model_view(Project, "invites")
class ProjectInviteTabView(ProjectTabMixin, generic.ObjectChildrenView):
    actions = (BulkExport,)
    queryset = Project.objects.all()
    child_model = ProjectInvite
    table = tables.ProjectInviteTable
    filterset = filtersets.ProjectInviteFilterSet
    filterset_form = forms.ProjectInviteFilterSetForm
    template_name = "ras/project/invites.html"
    tab = ViewTab(
        label=_("Invites"),
        visible=lambda obj: obj.invites.pending().exists(),
        badge=lambda obj: obj.invites.pending().count(),
        permission="ras.view_projectinvite",
        weight=150,
    )

    def get_children(self, request, parent):
        return parent.invites.pending().restrict(request.user, "view")


#
# Public invite acceptance
#
