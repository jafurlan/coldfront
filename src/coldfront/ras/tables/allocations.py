# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from urllib.parse import quote

import django_tables2 as tables
from django.template.loader import render_to_string
from django.utils.translation import gettext_lazy as _

from coldfront.ras.flows import get_permitted_transition_actions
from coldfront.ras.models import Allocation
from coldfront.tables import PrimaryModelTable, columns
from coldfront.tenancy.tables import TenancyColumnsMixin

# Table transition buttons rendered as c-ui.buttons: (font-awesome icon suffix, kit variant,
# color-override class). The kit has no green variant, so approve uses the primary variant
# repainted green by the !important .btn-success class; deny's danger variant is already red.
TABLE_BUTTON_STYLES = {
    "approve": ("circle-check", "primary", "btn-success"),
    "deny": ("ban", "danger", ""),
    "activate": ("bolt", "primary", ""),
}


def _render_table_action_buttons(record, user, request):
    """
    Render the permitted approve/deny/activate transition buttons for an allocation row.

    The permission/URL work happens here; the markup lives in the template fragment,
    which renders each button as a c-ui.button from the icon/variant mapped by action name.
    """
    return_url = quote(request.get_full_path())
    buttons = []
    for action in get_permitted_transition_actions(record, user):
        style = TABLE_BUTTON_STYLES.get(action.name)
        if style is None:
            continue
        url = action.get_url(record)
        if not url:
            continue
        icon, variant, btn_class = style
        buttons.append(
            {
                "url": f"{url}?return_url={return_url}",
                "label": action.label,
                "icon": icon,
                "variant": variant,
                "btn_class": btn_class,
            }
        )

    if not buttons:
        return ""

    return render_to_string("ras/tables/allocation_action_buttons.html", {"buttons": buttons})


class AllocationTable(TenancyColumnsMixin, PrimaryModelTable):
    actions = columns.ActionsColumn(
        extra_buttons=_render_table_action_buttons,
    )

    slug = tables.Column(
        verbose_name=_("Allocation"),
        linkify=True,
    )

    project = tables.Column(
        verbose_name=_("Project"),
        linkify=True,
    )
    owner = tables.Column(
        verbose_name=_("Owner"),
    )

    resource_object = tables.Column(
        verbose_name=_("Resource"),
        linkify=True,
        accessor=tables.A("resource_object"),
        order_by=("resource_object_type__model", "resource_object_id"),
    )

    start_date = columns.DateColumn(
        verbose_name=_("Start Date"),
    )

    end_date = columns.DateColumn(
        verbose_name=_("End Date"),
    )

    status = columns.ChoiceFieldColumn(
        verbose_name=_("Status"),
    )

    tags = columns.TagColumn(
        url_name="ras:allocation_list",
    )

    class Meta(PrimaryModelTable.Meta):
        model = Allocation
        fields = (
            "pk",
            "id",
            "slug",
            "project",
            "owner",
            "resource_object",
            "status",
            "description",
            "justification",
            "tags",
            "tenant_group",
            "tenant",
            "start_date",
            "end_date",
            "created",
            "last_updated",
        )
        default_columns = ("pk", "slug", "resource_object", "owner", "project", "status", "start_date", "end_date")
