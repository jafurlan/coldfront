# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.utils.translation import gettext_lazy as _

from coldfront.ras import filtersets, forms, tables
from coldfront.ras.models import Allocation, Project, ProjectUser
from coldfront.registry import register_model_view
from coldfront.utils.query import count_related
from coldfront.views import ViewTab, generic
from coldfront.views.mixins import GetRelatedModelsMixin
from coldfront.views.object_actions import BulkExport


class ProjectTabMixin:
    """
    Shared chrome for a project's child-object tabs.

    Each tab used to add its own header buttons -- "Add User", "Invite User", "Add Publication"
    -- built with ``header_action()`` from what the Django templates declared in an
    ``extra_controls`` block. Every one of those buttons opened an add form that was a Django
    template page, so none of them are offered here. ``header_action()`` itself is still part of
    the props contract; it just has no caller left in this tree.
    """

    inertia = True


def _sync_add_member(project, user):
    """If the project has a group FK set, add the user to it."""
    if project.group:
        project.group.add_member(user)


def _sync_remove_member(project, user):
    """If the project has a group FK set, remove the user from it."""
    if project.group:
        project.group.remove_member(user)


#
# Projects
#


@register_model_view(Project, "list", path="", detail=False)
class ProjectListView(generic.ObjectListView):
    inertia = True
    queryset = Project.objects.annotate(
        user_count=count_related(ProjectUser, "project"),
        allocation_count=count_related(Allocation, "project"),
    )
    filterset = filtersets.ProjectFilterSet
    filterset_form = forms.ProjectFilterSetForm
    table = tables.ProjectTable


@register_model_view(Project)
class ProjectView(GetRelatedModelsMixin, generic.ObjectView):
    inertia = True
    queryset = Project.objects.all()

    def get_extra_context(self, request, instance):
        return {"related_models": self.get_related_models(request, instance)}


@register_model_view(Project, "add", detail=False)
@register_model_view(Project, "edit")
class ProjectEditView(generic.ObjectEditView):
    inertia = True
    queryset = Project.objects.all()
    form = forms.ProjectForm

    def alter_object(self, obj, request, url_args, url_kwargs):
        if not obj.pk:
            obj.owner = request.user

        return super().alter_object(obj, request, url_args, url_kwargs)


@register_model_view(Project, "users")
class ProjectUserTabView(ProjectTabMixin, generic.ObjectChildrenView):
    actions = (BulkExport,)
    queryset = Project.objects.all()
    child_model = ProjectUser
    table = tables.ProjectUserTable
    filterset = filtersets.ProjectUserFilterSet
    filterset_form = forms.ProjectUserFilterSetForm
    template_name = "ras/project/users.html"
    tab = ViewTab(
        label=_("Users"),
        badge=lambda obj: obj.users.count(),
        permission="ras.view_project",
        weight=100,
    )

    def get_children(self, request, parent):
        return parent.users.restrict(request.user, "view")

    def get_table(self, *args, **kwargs):
        table = super().get_table(*args, **kwargs)
        # TODO: hide this column by default? add created?
        table.columns.hide("project")
        table.columns.show("created")
        return table


@register_model_view(Project, "allocations")
class ProjectAllocationTabView(ProjectTabMixin, generic.ObjectChildrenView):
    actions = (BulkExport,)
    queryset = Project.objects.all()
    child_model = Allocation
    table = tables.AllocationTable
    filterset = filtersets.AllocationFilterSet
    filterset_form = forms.AllocationFilterSetForm
    template_name = "ras/project/allocations.html"
    tab = ViewTab(
        label=_("Allocations"),
        badge=lambda obj: obj.allocations.count(),
        permission="ras.view_allocation",
        weight=200,
    )

    def get_children(self, request, parent):
        return parent.allocations.restrict(request.user, "view")


#
# Project bulk-unlink views: remove child records' links to the current project.
#


#
# Project Users
#
