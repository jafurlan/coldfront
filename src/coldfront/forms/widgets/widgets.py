# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django import forms
from djmoney.forms.widgets import MoneyWidget

from .kit import KitSelect


class MarkdownWidget(forms.Textarea):
    """
    Provide a live preview for Markdown-formatted content.
    """

    template_name = "widgets/markdown_input.html"

    def __init__(self, attrs=None):
        # Markdown fields should use monospace font
        default_attrs = {
            "class": "font-monospace",
        }
        if attrs:
            default_attrs.update(attrs)

        super().__init__(default_attrs)


class MoneyWidget(MoneyWidget):
    """
    Render a django-money amount + currency pair as a side-by-side row.

    The amount input is kit-styled by crispy's field template; the currency select
    is promoted to :class:`~coldfront.forms.widgets.kit.KitSelect` so it renders as
    the kit's styled native ``<select>`` like every other select.
    """

    template_name = "widgets/money_input.html"

    # Render with a normal <label> like the other form fields instead of
    # Django's default <fieldset>/<legend> wrapper for MultiWidgets.
    use_fieldset = False

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # The currency subwidget is a stock forms.Select; render it kit-styled.
        if len(self.widgets) >= 2 and type(self.widgets[1]) is forms.Select:
            self.widgets[1].__class__ = KitSelect
