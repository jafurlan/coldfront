# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from .datetime import DatePicker
from .money import MoneyInput
from .select import (
    APISelect,
    APISelectMultiple,
    ComboBox,
    HTMXSelect,
    StyledSelect,
    StyledSelectMixin,
    StyledSelectMultiple,
    TagComboBox,
    TriStateSelect,
)
from .swaps import WIDGET_SWAPS, apply_default_widgets
from .text import Composer, MarkdownTextarea
from .toggle import Switch

__all__ = (
    # select family
    "StyledSelect",
    "StyledSelectMultiple",
    "StyledSelectMixin",
    "ComboBox",
    "TagComboBox",
    "APISelect",
    "APISelectMultiple",
    "HTMXSelect",
    "TriStateSelect",
    # other controls
    "DatePicker",
    "Switch",
    "Composer",
    "MarkdownTextarea",
    "MoneyInput",
    # auto-promotion
    "apply_default_widgets",
    "WIDGET_SWAPS",
)
