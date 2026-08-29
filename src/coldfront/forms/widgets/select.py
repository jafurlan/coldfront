# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django import forms
from django.utils.translation import gettext_lazy as _

from .kit import KitComboBox, KitSelect


class HTMXSelectWidget(KitSelect):
    """
    Selection widget that will re-generate the HTML form upon the selection of a new option.
    """

    def __init__(self, method="get", hx_url=".", hx_target_id="form_fields", attrs=None, **kwargs):
        method = method.lower()
        if method not in ("delete", "get", "patch", "post", "put"):
            raise ValueError(f"Unsupported HTTP method: {method}")
        _attrs = {
            f"hx-{method}": hx_url,
            "hx-include": f"#{hx_target_id}",
            "hx-params": "not csrfmiddlewaretoken",
            "hx-target": f"#{hx_target_id}",
            # A native <select> fires a native `change` on selection, so the form reload
            # triggers directly (no listbox event-bridge needed).
            "hx-trigger": "change",
        }
        if attrs:
            _attrs.update(attrs)

        super().__init__(attrs=_attrs, **kwargs)


class TagSelectMultiple(KitComboBox):
    """
    Multi-select for tags: the kit-styled searchable combobox (:class:`KitComboBox`),
    a chip trigger with a checkmark dropdown. Displays tag names but submits tag PKs,
    so it is a drop-in for any ``ModelMultipleChoiceField`` (e.g. Tags). Fixed choice
    list (``writable=False``) — users pick from existing tags, they don't free-type new ones.
    """

    def __init__(self, *args, **kwargs):
        kwargs.setdefault("searchable", True)
        kwargs.setdefault("writable", False)
        kwargs.setdefault("placeholder", _("Select tags…"))
        super().__init__(*args, **kwargs)


class BulkEditNullBooleanSelect(KitSelect, forms.NullBooleanSelect):
    """
    A Select widget for NullBooleanFields, kit-styled.
    """

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

        # Override the built-in choice labels
        self.choices = (
            ("1", "---------"),
            ("2", "Yes"),
            ("3", "No"),
        )
