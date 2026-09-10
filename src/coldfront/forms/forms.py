# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0


from django import forms
from django.utils.translation import gettext as _

from coldfront.forms.fields import DynamicModelChoiceField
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
