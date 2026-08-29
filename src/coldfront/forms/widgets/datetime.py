# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""Date / time form widgets."""

from django import forms


class DatePicker(forms.DateInput):
    """Date input rendered as the themed datepicker (date-only)."""

    template_name = "crispy_cotton/widgets/datepicker.html"
