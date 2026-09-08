# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from crispy_forms.layout import Fieldset
from django import forms
from django.utils.translation import gettext_lazy as _

from coldfront.forms import (
    AllocatableResourceBulkEditForm,
    GridFormMixin,
    OrganizationalModelBulkEditForm,
    PrimaryModelBulkEditForm,
)
from coldfront.ras.choices import AllocationStatusChoices, ResourceStatusChoices
from coldfront.ras.models import Allocation, Project, ProjectUser, Resource, ResourceType
from coldfront.users.models import Group, User
from coldfront.utils.forms import add_blank_choice

#
# Resource Types
#


class ResourceTypeBulkEditForm(GridFormMixin, OrganizationalModelBulkEditForm):
    # Responsive 2-column grid (GridFormMixin); the description spans the row.
    grid_full_width = ("description",)

    color = forms.CharField(
        max_length=100,
        required=False,
        label=_("Color"),
    )

    model = ResourceType
    nullable_fields = (
        "description",
        "color",
    )

    @property
    def fieldsets(self):
        return [
            Fieldset(
                _("Resource Type"),
                "description",
                "color",
            ),
        ]


#
# Resources
#


class ResourceBulkEditForm(GridFormMixin, AllocatableResourceBulkEditForm, PrimaryModelBulkEditForm):
    # Responsive 2-column grid (GridFormMixin); the description and JSON schema span the row.
    grid_full_width = ("description", "schema")

    resource_type = forms.ModelChoiceField(
        queryset=ResourceType.objects.all(),
        required=False,
        label=_("Resource Type"),
    )
    status = forms.ChoiceField(
        choices=add_blank_choice(ResourceStatusChoices),
        required=False,
        label=_("Status"),
    )
    parent = forms.ModelChoiceField(
        queryset=Resource.objects.all(),
        required=False,
        label=_("Parent"),
    )

    model = Resource
    nullable_fields = (
        "tenant_group",
        "tenant",
        "description",
        "locked",
        "schema",
        "resource_type",
        "status",
        "parent",
    )

    @property
    def fieldsets(self):
        return [
            Fieldset(
                _("Resource"),
                "description",
                "locked",
                "schema",
            ),
            Fieldset(
                _("Resource Type & Status"),
                "resource_type",
                "status",
                "parent",
            ),
        ]


#
# Projects
#


class ProjectBulkEditForm(GridFormMixin, OrganizationalModelBulkEditForm):
    # Responsive 2-column grid (GridFormMixin); the description spans the row.
    grid_full_width = ("description",)

    owner = forms.ModelChoiceField(
        queryset=User.objects.all(),
        required=False,
        label=_("Owner"),
    )
    group = forms.ModelChoiceField(
        queryset=Group.objects.all(),
        required=False,
        label=_("Group"),
    )

    model = Project
    nullable_fields = (
        "tenant_group",
        "tenant",
        "description",
        "owner",
        "group",
    )

    @property
    def fieldsets(self):
        return [
            Fieldset(
                _("Project"),
                "description",
                "owner",
                "group",
            ),
        ]


#
# Project Users
#


class ProjectUserBulkEditForm(GridFormMixin, PrimaryModelBulkEditForm):
    # Responsive 2-column grid (GridFormMixin).
    project = forms.ModelChoiceField(
        queryset=Project.objects.all(),
        required=False,
        label=_("Project"),
    )

    model = ProjectUser

    @property
    def fieldsets(self):
        return [
            Fieldset(
                _("Project User"),
                "project",
            ),
        ]


#
# Allocations
#


class AllocationBulkEditForm(GridFormMixin, PrimaryModelBulkEditForm):
    # Responsive 2-column grid (GridFormMixin); the description and justification span the row.
    grid_full_width = ("description", "justification")

    project = forms.ModelChoiceField(
        queryset=Project.objects.all(),
        required=False,
        label=_("Project"),
    )
    owner = forms.ModelChoiceField(
        queryset=User.objects.all(),
        required=False,
        label=_("Owner"),
    )
    status = forms.ChoiceField(
        choices=add_blank_choice(AllocationStatusChoices),
        required=False,
        label=_("Status"),
    )
    start_date = forms.DateTimeField(
        required=False,
        label=_("Start Date"),
    )
    end_date = forms.DateTimeField(
        required=False,
        label=_("End Date"),
    )
    justification = forms.CharField(
        widget=forms.Textarea(attrs={"rows": 3}),
        required=False,
        label=_("Justification"),
    )
    model = Allocation
    nullable_fields = (
        "tenant_group",
        "tenant",
        "description",
        "project",
        "owner",
        "status",
        "start_date",
        "end_date",
        "justification",
    )

    @property
    def fieldsets(self):
        return [
            Fieldset(
                _("Allocation"),
                "description",
                "project",
                "owner",
                "status",
            ),
            Fieldset(
                _("Dates"),
                "start_date",
                "end_date",
            ),
            Fieldset(
                _("Text"),
                "justification",
            ),
        ]
