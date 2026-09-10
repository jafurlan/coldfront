# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Where the client keeps each model's pages.

The server needs this for exactly one thing: `get_absolute_url`. Django uses it for the admin's
"view on site" link, and the change log stores it so an entry still points somewhere after the
object is gone. Everything else that links to an object is the client, which has this table too
and does not ask.

A model missing here has no page yet, and `get_absolute_url` says so by returning None rather than
by inventing a path that would 404.
"""

from django.conf import settings

__all__ = ("SPA_ROUTES", "spa_path", "spa_url")

#: `app_label.model_name` -> the client's path for that model's list, without the /app prefix.
SPA_ROUTES = {
    "ras.allocation": "ras/allocations",
    "ras.project": "ras/projects",
}


def spa_url(instance):
    """The client-side URL for this object, or None if the client has no page for its model."""
    path = SPA_ROUTES.get(instance._meta.label_lower)
    if path is None or instance.pk is None:
        return None
    return f"/{settings.BASE_PATH}app/{path}/{instance.pk}"


def spa_path(*segments):
    """A client-side path, for the few places the server has to name one -- an email link."""
    return "/{}app/{}".format(settings.BASE_PATH, "/".join(str(segment) for segment in segments))
