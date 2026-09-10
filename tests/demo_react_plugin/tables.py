# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

import django_tables2 as tables
from django.utils.translation import gettext_lazy as _

from coldfront.tables import PrimaryModelTable, columns

from .models import Widget


class WidgetTable(PrimaryModelTable):
    name = tables.Column(
        verbose_name=_("Name"),
        linkify=True,
    )
    enabled = columns.BooleanColumn(
        verbose_name=_("Enabled"),
    )
    tags = columns.TagColumn(
        url_name="plugins:demo_react_plugin:widget_list",
    )

    class Meta(PrimaryModelTable.Meta):
        model = Widget
        fields = ("pk", "id", "name", "size", "enabled", "description", "tags", "created", "last_updated")
        default_columns = ("pk", "name", "size", "enabled", "description")
