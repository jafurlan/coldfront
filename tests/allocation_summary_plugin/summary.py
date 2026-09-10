# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The numbers behind the card.

Kept apart from the extension class so it can be tested directly, and so it is obvious that the
only ColdFront APIs a plugin needs for this are the ones any Django app would use: a related
manager, a ChoiceSet and ``reverse()``.
"""

from datetime import timedelta
from urllib.parse import urlencode

from django.db.models import Count
from django.urls import reverse
from django.utils import timezone
from django.utils.encoding import force_str

from coldfront.ras.choices import AllocationStatusChoices

__all__ = ("summarize_project",)

# Statuses that mean the allocation is finished with. Hidden from the breakdown by default,
# because a project accumulates them forever and they are not what an operator opens a project
# page to find out. A site that adds its own statuses through FIELD_CHOICES gets them treated as
# open, which is the safer default: an unfamiliar status is worth showing.
CLOSED_STATUSES = frozenset(
    {
        AllocationStatusChoices.STATUS_DENIED,
        AllocationStatusChoices.STATUS_EXPIRED,
        AllocationStatusChoices.STATUS_REVOKED,
    }
)


def _allocations_url(project, params=None):
    """
    Return the project's Allocations tab, optionally filtered.

    The filter names are ``AllocationFilterSet``'s own, so a reader who follows one of these
    links lands on a list they can carry on filtering, rather than on a dead end that happens to
    show the right rows.
    """
    url = reverse("ras:project_allocations", kwargs={"pk": project.pk})
    return f"{url}?{urlencode(params)}" if params else url


def summarize_project(project, user, config) -> dict:
    """
    Return the allocation summary for one project.

    Args:
        project: The project being viewed.
        user: The viewer. Counts are restricted to the allocations this user may see, exactly as
            the project's own Allocations tab restricts its queryset -- a summary that counted
            rows the reader cannot open would be a permission leak dressed up as a statistic.
        config: The :class:`~tests.allocation_summary_plugin.models.SummaryConfig` row.
    """
    allocations = project.allocations.restrict(user, "view")
    counts = dict(allocations.values_list("status").annotate(total=Count("pk")))

    statuses = []
    for value, label in AllocationStatusChoices:
        count = counts.get(value, 0)
        if not count:
            continue
        if value in CLOSED_STATUSES and not config.show_closed_statuses:
            continue
        statuses.append(
            {
                "value": value,
                "label": force_str(label),
                # A Bootstrap colour name, as everything else in ColdFront reports colour;
                # `statusColor()` from @coldfront/ui resolves it to the theme's token.
                "color": AllocationStatusChoices.colors.get(value),
                "count": count,
                "url": _allocations_url(project, {"status": value}),
            }
        )

    # "On or before" rather than "between now and then", so the count and the list behind the
    # link are the same set. The filterset's end_date filter is an `lte`, and an active
    # allocation whose end date has already passed is the one an operator most wants to see.
    deadline = (timezone.now() + timedelta(days=config.expiring_soon_days)).date()
    expiring = allocations.filter(
        status=AllocationStatusChoices.STATUS_ACTIVE,
        end_date__isnull=False,
        end_date__date__lte=deadline,
    )

    return {
        "total": sum(counts.values()),
        "statuses": statuses,
        "expiring": {
            "count": expiring.count(),
            "days": config.expiring_soon_days,
            "deadline": deadline.isoformat(),
            "url": _allocations_url(
                project,
                {"status": AllocationStatusChoices.STATUS_ACTIVE, "end_date": deadline.isoformat()},
            ),
        },
        "all_url": _allocations_url(project),
    }
