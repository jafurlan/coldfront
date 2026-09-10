# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

import django_tables2 as tables
from django.utils.translation import gettext_lazy as _

from coldfront.ris.models import Funding, Publication
from coldfront.tables import ColdFrontTable, columns

__all__ = (
    "FundingTable",
    "PublicationTable",
)


class PublicationTable(ColdFrontTable):
    doi = tables.Column(
        verbose_name=_("DOI"),
        linkify=True,
    )
    title = tables.Column(
        verbose_name=_("Title"),
    )
    year = tables.Column(
        verbose_name=_("Year"),
    )
    journal = tables.Column(
        verbose_name=_("Journal"),
    )
    source = tables.Column(
        verbose_name=_("Source"),
    )
    projects = tables.ManyToManyColumn(
        verbose_name=_("Projects"),
        linkify_item=True,
    )
    tags = columns.TagColumn(
        url_name="ris:publication_list",
    )

    class Meta(ColdFrontTable.Meta):
        model = Publication
        fields = (
            "pk",
            "id",
            "doi",
            "title",
            "year",
            "journal",
            "source",
            "projects",
            "tags",
            "created",
            "last_updated",
        )
        default_columns = ("pk", "doi", "title", "year", "journal")


class FundingTable(ColdFrontTable):
    award_number = tables.Column(
        verbose_name=_("Award number"),
    )
    funding_agency = tables.Column(
        verbose_name=_("Funding agency"),
    )
    title = tables.Column(
        verbose_name=_("Title"),
        linkify=True,
    )
    status = tables.Column(
        verbose_name=_("Status"),
    )
    amount_awarded = columns.TemplateColumn(
        template_code="""
            {% load djmoney %}
            {% if record.amount_awarded %}{% money_localize record.amount_awarded %} {% else %}—{% endif %}
        """,
        verbose_name=_("Amount"),
    )
    start_date = columns.DateColumn(
        verbose_name=_("Start Date"),
    )
    end_date = columns.DateColumn(
        verbose_name=_("End Date"),
    )
    source = tables.Column(
        verbose_name=_("Source"),
    )
    projects = tables.ManyToManyColumn(
        verbose_name=_("Projects"),
        linkify_item=True,
    )
    tags = columns.TagColumn(
        url_name="ris:funding_list",
    )

    class Meta(ColdFrontTable.Meta):
        model = Funding
        fields = (
            "pk",
            "id",
            "award_number",
            "funding_agency",
            "title",
            "status",
            "amount_awarded",
            "start_date",
            "end_date",
            "source",
            "projects",
            "tags",
            "created",
            "last_updated",
        )
        default_columns = ("pk", "award_number", "funding_agency", "title", "amount_awarded", "status")
