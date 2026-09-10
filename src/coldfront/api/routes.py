# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Where a model's REST endpoints live.

The only URL derivation left on the server. There was a second kind -- the server-rendered page for
an object -- and it is gone with the pages: the client owns that URL space and builds those links
from the model and the id it already has.
"""

from django.urls import reverse

from coldfront.plugins import PluginConfig

__all__ = ("get_action_url", "get_viewname")


def get_viewname(model, action=None):
    """The URL name of one of ``model``'s REST routes."""
    viewname = f"{model._meta.app_label}-api:{model._meta.model_name}"
    if isinstance(model._meta.app_config, PluginConfig):
        viewname = f"plugins-api:{viewname}"
    if action:
        viewname = f"{viewname}-{action}"
    return viewname


def get_action_url(model, action=None, kwargs=None):
    return reverse(get_viewname(model, action), kwargs=kwargs)
