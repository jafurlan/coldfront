# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Automatic promotion of stock Django widgets to the app's themed defaults.

``apply_default_widgets`` is called by ``CrispyFormMixin.__init__`` (the near-universal
base form mixin), replacing plain ``forms.Select`` / date / checkbox widgets with the
themed equivalents so every form is styled without per-field declarations.
"""

from django import forms

from .datetime import DatePicker
from .select import StyledSelect, StyledSelectMultiple
from .toggle import Switch

# Stock Django widget type -> themed replacement. Keyed on EXACT type so custom widget
# subclasses (APISelect*, Tag*, HTMX*, Money*, …) are never promoted — they already
# declare their own template.
WIDGET_SWAPS = {
    forms.Select: StyledSelect,
    forms.SelectMultiple: StyledSelectMultiple,
    forms.DateInput: DatePicker,
    forms.DateTimeInput: DatePicker,
    # Plain boolean checkbox -> toggle switch. NullBooleanSelect (tri-state, used by
    # bulk-edit) is a Select, not a CheckboxInput, so it is untouched.
    forms.CheckboxInput: Switch,
}


def apply_default_widgets(fields):
    """
    Promote stock select/date/checkbox widgets on ``fields`` (a form's ``self.fields``)
    to their themed equivalents in place. Reassigns ``__class__`` so all widget state
    (choices, attrs, format, the ModelChoiceIterator wiring) is preserved untouched.
    """
    for field in fields.values():
        replacement = WIDGET_SWAPS.get(type(field.widget))
        if replacement is not None:
            field.widget.__class__ = replacement
