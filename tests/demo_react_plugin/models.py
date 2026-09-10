# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.db import models
from django.utils.translation import gettext_lazy as _

from coldfront.models import PrimaryModel


class Widget(PrimaryModel):
    """
    A plugin-owned model. Nothing about it is special: it is an ordinary ColdFront model, which is
    the whole point -- the React page it gets is the one every model gets.
    """

    name = models.CharField(
        verbose_name=_("name"),
        max_length=100,
        unique=True,
    )
    size = models.PositiveIntegerField(
        verbose_name=_("size"),
        default=1,
    )
    enabled = models.BooleanField(
        verbose_name=_("enabled"),
        default=True,
    )

    class Meta:
        ordering = ["name"]
        verbose_name = _("widget")
        verbose_name_plural = _("widgets")

    def __str__(self):
        return self.name
