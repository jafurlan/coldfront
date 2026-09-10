# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from crispy_forms.layout import Fieldset
from django import forms
from django.utils.translation import gettext_lazy as _

from coldfront.forms import ColdFrontModelFilterSetForm
from coldfront.ris.models import Funding, Publication

__all__ = (
    "FundingFilterSetForm",
    "PublicationFilterSetForm",
)


class PublicationFilterSetForm(ColdFrontModelFilterSetForm):
    model = Publication
    doi = forms.CharField(required=False, label=_("DOI"))
    title = forms.CharField(required=False, label=_("Title"))
    year = forms.IntegerField(required=False, label=_("Year"))
    journal = forms.CharField(required=False, label=_("Journal"))
    source = forms.CharField(required=False, label=_("Source"))

    fieldsets = (Fieldset(_("Publication"), "doi", "title", "year", "journal", "source"),)


class FundingFilterSetForm(ColdFrontModelFilterSetForm):
    model = Funding
    award_number = forms.CharField(required=False, label=_("Award number"))
    funding_agency = forms.CharField(required=False, label=_("Funding agency"))
    title = forms.CharField(required=False, label=_("Title"))
    status = forms.CharField(required=False, label=_("Status"))

    fieldsets = (Fieldset(_("Funding"), "award_number", "funding_agency", "title", "status"),)
