# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from crispy_forms.layout import Fieldset
from django.utils.translation import gettext_lazy as _

from coldfront.forms.model_forms import ColdFrontModelForm

from .models import SummaryConfig


class SummaryConfigForm(ColdFrontModelForm):
    """
    The edit form for the configuration page.

    Nothing here is React-aware. ``serialize_form()`` reads the crispy layout this produces and
    the generic Edit screen renders it, so the fieldsets below are the only description of the
    form that exists -- one for both UIs.
    """

    class Meta:
        model = SummaryConfig
        fields = ["enabled", "expiring_soon_days", "alert_on_expiring", "show_closed_statuses"]

    fieldsets = (
        Fieldset(
            _("Display"),
            "enabled",
            "show_closed_statuses",
        ),
        Fieldset(
            _("Expiring allocations"),
            "expiring_soon_days",
            "alert_on_expiring",
        ),
    )
