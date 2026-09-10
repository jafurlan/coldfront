# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

import django_filters
from django.utils.translation import gettext_lazy as _

from coldfront.views.filtersets import PrimaryModelFilterSet

from .models import Widget


class WidgetFilterSet(PrimaryModelFilterSet):
    enabled = django_filters.BooleanFilter(
        label=_("Enabled"),
    )

    class Meta:
        model = Widget
        fields = ("id", "name", "size", "enabled", "description")

    def search(self, queryset, name, value):
        if not value.strip():
            return queryset
        return queryset.filter(name__icontains=value)
