# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""Money (amount + currency) form widget."""

from django import forms
from djmoney.forms.widgets import MoneyWidget as DjangoMoneyWidget

from .select import StyledSelect


class MoneyInput(DjangoMoneyWidget):
    """
    Render a django-money amount + currency pair as a side-by-side row.

    The amount input is themed by crispy's field template; the currency select is
    promoted to :class:`~coldfront.forms.widgets.select.StyledSelect` so it renders as
    the themed native ``<select>`` like every other select.
    """

    template_name = "widgets/money_input.html"

    # Render with a normal <label> like the other form fields instead of
    # Django's default <fieldset>/<legend> wrapper for MultiWidgets.
    use_fieldset = False

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # The currency subwidget is a stock forms.Select; render it themed.
        if len(self.widgets) >= 2 and type(self.widgets[1]) is forms.Select:
            self.widgets[1].__class__ = StyledSelect
