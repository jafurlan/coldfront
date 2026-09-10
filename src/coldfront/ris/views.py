# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.utils.translation import gettext_lazy as _

from coldfront.ras.models import Project
from coldfront.ras.views.projects import ProjectTabMixin
from coldfront.registry import register_model_view
from coldfront.ris import filtersets, forms, tables
from coldfront.ris.models import Funding, Publication
from coldfront.views import ViewTab, generic
from coldfront.views.object_actions import BulkExport

__all__ = (
    "ProjectFundingTabView",
    "ProjectPublicationTabView",
)


#
# Publications
#


#
# Funding
#


#
# Project tabs: publications & funding linked to a project
#


@register_model_view(Project, "publications", path="publications")
class ProjectPublicationTabView(ProjectTabMixin, generic.ObjectChildrenView):
    actions = (BulkExport,)
    queryset = Project.objects.all()
    child_model = Publication
    table = tables.PublicationTable
    filterset = filtersets.PublicationFilterSet
    filterset_form = forms.PublicationFilterSetForm
    template_name = "ras/project/publications.html"
    tab = ViewTab(
        label=_("Publications"),
        badge=lambda obj: obj.publications.count(),
        permission="ris.view_publication",
        weight=300,
    )

    def get_children(self, request, parent):
        return Publication.objects.restrict(request.user, "view").filter(projects=parent)


@register_model_view(Project, "funding", path="funding")
class ProjectFundingTabView(ProjectTabMixin, generic.ObjectChildrenView):
    actions = (BulkExport,)
    queryset = Project.objects.all()
    child_model = Funding
    table = tables.FundingTable
    filterset = filtersets.FundingFilterSet
    filterset_form = forms.FundingFilterSetForm
    template_name = "ras/project/funding.html"
    tab = ViewTab(
        label=_("Funding"),
        badge=lambda obj: obj.funding.count(),
        permission="ris.view_funding",
        weight=700,
    )

    def get_children(self, request, parent):
        return Funding.objects.restrict(request.user, "view").filter(projects=parent)


#
# Project bulk-unlink views: remove child records' links to the current project.
#
# The generic base view lives in ``coldfront.ras.views.projects``; the concrete
# subclasses here wire in the ris-specific queryset/filterset/table for each model.
#


#
# Project link views: add publications/funding from local records + providers
#


def _get_or_create_publication(fetched, source, external_id):
    """
    Persist a re-fetched publication, updating its fields in place if it
    already exists. Returns (obj, created).
    """
    obj, created = Publication.objects.get_or_create(
        doi=fetched.doi,
        defaults={
            "title": fetched.title,
            "authors": fetched.authors,
            "year": fetched.year,
            "journal": fetched.journal,
            "source": source,
            "external_id": external_id,
        },
    )
    if not created:
        obj.title = fetched.title
        obj.authors = fetched.authors
        obj.year = fetched.year
        obj.journal = fetched.journal
        obj.source = source
        obj.external_id = external_id
        obj.save()
    return obj, created


def _get_or_create_funding(fetched, source, external_id):
    """
    Persist a re-fetched funding record, updating its fields in place if it
    already exists. Returns (obj, created).
    """
    obj, created = Funding.objects.get_or_create(
        award_number=fetched.award_number,
        funding_agency=fetched.funding_agency,
        defaults={
            "title": fetched.title,
            "amount_awarded": fetched.amount_awarded,
            "start_date": fetched.start_date,
            "end_date": fetched.end_date,
            "status": fetched.status,
            "source": source,
            "external_id": external_id,
        },
    )
    if not created:
        obj.title = fetched.title
        obj.amount_awarded = fetched.amount_awarded
        obj.start_date = fetched.start_date
        obj.end_date = fetched.end_date
        obj.status = fetched.status
        obj.source = source
        obj.external_id = external_id
        obj.save()
    return obj, created
