# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Tenant-scoping form mixins. Mixed into app model/import forms (and depended on by
:mod:`edit`) to add tenant / tenant-group selection — framework infrastructure for
ColdFront's multi-tenancy, not tenancy-app domain forms.
"""

from django import forms
from django.utils.translation import gettext as _

from coldfront.forms.fields import CSVModelChoiceField, DynamicModelChoiceField
from coldfront.tenancy.models import Tenant, TenantGroup


class TenancyForm(forms.Form):
    tenant_group = DynamicModelChoiceField(
        label=_("Tenant group"),
        queryset=TenantGroup.objects.all(),
        required=False,
        null_option="None",
        initial_params={"tenants": "$tenant"},
    )
    tenant = DynamicModelChoiceField(
        label=_("Tenant"),
        queryset=Tenant.objects.all(),
        required=False,
        quick_add=True,
        query_params={"group_id": "$tenant_group"},
    )


class TenancyImportForm(forms.Form):
    tenant = CSVModelChoiceField(
        label=_("Tenant"),
        queryset=Tenant.objects.all(),
        required=False,
        to_field_name="name",
        help_text=_("Assigned tenant"),
    )
