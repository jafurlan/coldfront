# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from crispy_forms.layout import Fieldset
from django.core.exceptions import ObjectDoesNotExist
from django.utils.translation import gettext_lazy as _

from coldfront.forms import (
    OrganizationalModelForm,
    PrimaryModelForm,
    TenancyForm,
)
from coldfront.forms.fields import DynamicModelChoiceField
from coldfront.ras.models import Project, ProjectUser
from coldfront.users.models import User
from coldfront.utils.forms import get_field_value


class ProjectForm(TenancyForm, OrganizationalModelForm):
    class Meta:
        model = Project
        fields = [
            "name",
            "slug",
            "description",
            "group",
            "tags",
            "tenant",
            "tenant_group",
        ]

    fieldsets = (
        Fieldset(
            _("Project"),
            "name",
            "slug",
            "description",
            "group",
        ),
    )

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # Only admins can modify slug
        if hasattr(self, "user") and self.user and self.user.is_authenticated and self.user.is_superuser:
            return

        self.fields["slug"].widget.attrs["disabled"] = "disabled"
        self.fields["slug"].required = False
        self.fields["slug"].disabled = True


class ProjectUserForm(PrimaryModelForm):
    user = DynamicModelChoiceField(
        label=_("User"),
        queryset=User.objects.all(),
        required=True,
        selector=True,
        context={
            "label": "username",
            "title": "Username,First Name,Last Name,Email",
            "extra-columns": "first_name,last_name,email",
        },
    )

    class Meta:
        model = ProjectUser
        fields = [
            "project",
            "user",
        ]

    fieldsets = (
        Fieldset(
            _("Project User"),
            "project",
            "user",
        ),
    )

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if project_id := get_field_value(self, "project"):
            try:
                Project.objects.get(pk=project_id)
                self.fields["project"].widget.attrs["data-readonly"] = "readonly"
            except ObjectDoesNotExist:
                pass
