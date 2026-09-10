# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from crispy_forms.layout import Fieldset
from django.utils.translation import gettext_lazy as _

from coldfront.forms.filterset_forms import PrimaryModelFilterSetForm
from coldfront.forms.model_forms import PrimaryModelForm

from .models import Widget


class WidgetForm(PrimaryModelForm):
    class Meta:
        model = Widget
        fields = ["name", "size", "enabled", "description", "tags"]

    fieldsets = (
        Fieldset(
            _("Widget"),
            "name",
            "size",
            "enabled",
            "description",
        ),
    )


class WidgetFilterSetForm(PrimaryModelFilterSetForm):
    model = Widget

    fieldsets = (Fieldset(_("Widget"), "name", "enabled"),)
