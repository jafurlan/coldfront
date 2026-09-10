# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.conf import settings
from django.db import models
from django.urls import reverse
from django.utils.translation import gettext_lazy as _

from coldfront.models import ColdFrontModel
from coldfront.views import get_viewname

#: The one row's primary key. Configuration is a singleton, not a list of things.
SINGLETON_PK = 1


class SummaryConfig(ColdFrontModel):
    """
    Site-wide settings for the allocation summary card.

    An ordinary ColdFront model, deliberately. It gets object permissions, change logging and --
    the point of this plugin -- a working detail page and edit form from the generic React
    screens without a line of frontend code. The only unusual thing about it is that exactly one
    row is meant to exist, which is what ``load()`` and the pk-less URLs below are for.
    """

    enabled = models.BooleanField(
        verbose_name=_("enabled"),
        default=True,
        help_text=_("Show the allocation summary on project pages."),
    )
    expiring_soon_days = models.PositiveIntegerField(
        verbose_name=_("expiry window"),
        default=30,
        help_text=_("Count an active allocation as expiring when it ends within this many days."),
    )
    alert_on_expiring = models.BooleanField(
        verbose_name=_("alert on expiring allocations"),
        default=True,
        help_text=_("Also show a banner at the top of a project page while allocations are expiring."),
    )
    show_closed_statuses = models.BooleanField(
        verbose_name=_("show closed statuses"),
        default=False,
        help_text=_("Include denied, expired and revoked allocations in the breakdown."),
    )

    class Meta:
        verbose_name = _("summary configuration")
        verbose_name_plural = _("summary configuration")

    def __str__(self):
        return str(_("Allocation summary configuration"))

    @classmethod
    def _get_action_url(cls, action=None, rest_api=False, kwargs=None):
        """
        Resolve this model's URLs without a primary key.

        ``get_action_url()`` looks for this hook before falling back to the usual
        ``reverse(viewname, kwargs={"pk": ...})``. A singleton's pages live at a fixed path, so
        the pk its callers pass -- ``EditObject`` declares ``url_kwargs = ["pk"]`` -- is dropped
        rather than made part of the URL. Actions with no view registered still raise
        NoReverseMatch, which is what every caller already expects.

        A classmethod because ``get_action_url()`` is called with a model *class* as often as
        with an instance -- ``serialize_model()`` asks a class for its list and add URLs. Written
        as a plain method it would bind the action name to ``self`` and fail there, which is a
        trap worth knowing about before implementing this hook.
        """
        return reverse(get_viewname(cls, action, rest_api))

    def get_absolute_url(self):
        return self._get_action_url()

    @classmethod
    def load(cls):
        """
        Return the single configuration row, creating it on first use.

        Initial values come from ``PLUGINS_CONFIG`` where the operator set any, so a site can
        ship a default in configuration.py. Once the row exists the database is the source of
        truth, because that is what the edit page writes to -- a settings file cannot be edited
        from a browser, and being editable from a browser is the whole reason this is a model.
        """
        plugin_settings = settings.PLUGINS_CONFIG.get(cls._meta.app_config.name, {})
        field_names = {field.name for field in cls._meta.fields}
        defaults = {name: value for name, value in plugin_settings.items() if name in field_names}

        instance, _created = cls.objects.get_or_create(pk=SINGLETON_PK, defaults=defaults)
        return instance
