# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Cotton UI kit form control widgets.

These replace the former global ``django/forms/widgets/`` template overrides (which
implicitly restyled *every* ``<select>``/date field by type) with explicit, opt-in
widget classes — the same pattern ColdFront already uses for ``APISelectWidget``,
``TagSelectMultiple`` and ``MarkdownWidget``.

- ``KitSelect`` / ``KitSelectMultiple`` render the kit's styled **native** ``<select>``
  by default; pass ``searchable=True`` for the kit's searchable JS listbox.
- ``KitDatePicker`` renders the kit datepicker (date-only; a ``DateTimeField`` keeps
  parity with the old override and drops time-of-day).
- ``KitSwitch`` renders a boolean checkbox as the kit toggle switch.

Fields get these automatically: ``HorizontalFormMixin`` promotes stock
``forms.Select`` / ``SelectMultiple`` / ``DateInput`` / ``DateTimeInput`` /
``CheckboxInput`` widgets to the kit equivalents via :func:`apply_kit_widgets` (custom
widget subclasses are left untouched). Declare a widget explicitly to opt into options, e.g.
``forms.ChoiceField(widget=KitSelect(searchable=True))``.
"""

from django import forms


class KitSelectMixin:
    """
    Shared behavior for the kit select widgets. Exposes ``searchable`` to the
    template and drops ``class``/``style`` from the rendered control so the widget
    self-styles (and crispy's injected input class doesn't double up).
    """

    searchable = False

    def __init__(self, *args, searchable=False, **kwargs):
        self.searchable = searchable
        super().__init__(*args, **kwargs)

    def get_context(self, name, value, attrs):
        context = super().get_context(name, value, attrs)
        widget = context["widget"]
        widget["searchable"] = self.searchable
        # The kit control styles itself; discard any styling class/style so it isn't
        # rendered twice (crispy appends its field input-class here on render).
        widget["attrs"].pop("class", None)
        widget["attrs"].pop("style", None)
        return context


class KitSelect(KitSelectMixin, forms.Select):
    """Single ``<select>`` — styled native by default, kit listbox when ``searchable``."""

    template_name = "crispy_cotton/widgets/select.html"


class KitSelectMultiple(KitSelectMixin, forms.SelectMultiple):
    """
    Multiple ``<select>`` — styled native multi-select. ``searchable`` is accepted for
    API symmetry but rich multi-select is served by ``TagSelectMultiple`` /
    ``APISelectMultipleWidget``; this renders the native list either way.
    """

    template_name = "crispy_cotton/widgets/select_multiple.html"


class KitDatePicker(forms.DateInput):
    """Date input rendered as the kit datepicker (date-only)."""

    template_name = "crispy_cotton/widgets/datepicker.html"


class KitSwitch(forms.CheckboxInput):
    """
    Boolean checkbox rendered as the kit toggle switch (``c-ui.switch``). Submits via a
    hidden ``<input type="checkbox">`` exactly like the stock widget, so it's a drop-in
    for any ``BooleanField`` — value handling, ``check_test`` and ``required`` are
    unchanged. Only the presentation differs.

    ``checked`` / ``disabled`` are surfaced to the template as real booleans (not attrs)
    because the kit's Alpine ``switchInput`` initializer needs literal ``true`` / ``false``.
    """

    template_name = "crispy_cotton/widgets/switch.html"
    # Marker read by crispy_cotton/field.html to render the kit's toggle-row layout
    # (label + description via c-ui.field variant="toggle") instead of a plain checkbox row.
    is_kit_switch = True

    def get_context(self, name, value, attrs):
        context = super().get_context(name, value, attrs)
        widget = context["widget"]
        # CheckboxInput.get_context sets attrs["checked"] = True when on; hoist it (and
        # disabled) to real booleans the kit switch can bind, and drop them from attrs.
        widget["checked"] = bool(widget["attrs"].pop("checked", False))
        widget["disabled"] = bool(widget["attrs"].pop("disabled", False))
        # The switch styles itself; drop crispy's injected input class/style.
        widget["attrs"].pop("class", None)
        widget["attrs"].pop("style", None)
        return context


class KitComboBox(forms.SelectMultiple):
    """
    Multi-select rendered as the kit combobox — a tag-style, searchable input that
    **displays option labels but submits option values**, so it backs both string-choice
    fields and primary-key-based ones: it's a drop-in for a ``ModelMultipleChoiceField``
    (values are PKs) or a plain ``MultipleChoiceField``. With ``writable=True`` users can
    also create new entries by typing (free tagging); leave it False for a fixed choice
    list. Selection is submitted through a hidden ``<select multiple>``.

    The value≠label separation is why this can't reuse the kit's own ``combobox`` Alpine
    component (string-only — the tag is the value); it's driven by ColdFront's
    ``cfComboBox`` component (``static/src/select/comboBox.ts``) instead, which renders the
    same kit markup.

    Options: ``searchable`` (default True), ``writable`` (default False),
    ``max_tags`` (default -1 = unlimited), ``placeholder``.
    """

    template_name = "crispy_cotton/widgets/combobox.html"
    searchable = True
    writable = False
    max_tags = -1
    placeholder = ""

    def __init__(self, *args, searchable=True, writable=False, max_tags=-1, placeholder="", **kwargs):
        self.searchable = searchable
        self.writable = writable
        self.max_tags = max_tags
        self.placeholder = placeholder
        super().__init__(*args, **kwargs)

    def get_context(self, name, value, attrs):
        context = super().get_context(name, value, attrs)
        widget = context["widget"]
        # {value, label, selected} triples — the template renders labels and a hidden
        # <select multiple> of the selected values (PKs for a ModelMultipleChoiceField).
        selected = {str(v) for v in value} if value else set()
        widget["options"] = [
            {"value": str(option_value), "label": str(label), "selected": str(option_value) in selected}
            for option_value, label in self.choices
        ]
        widget["searchable"] = self.searchable
        widget["writable"] = self.writable
        widget["max_tags"] = self.max_tags
        widget["placeholder"] = self.placeholder
        # The kit control styles itself; drop crispy's injected input class/style.
        widget["attrs"].pop("class", None)
        widget["attrs"].pop("style", None)
        return context


class KitComposer(forms.Textarea):
    """
    Textarea rendered as the kit composer — a focus-ring shell around an auto-growing,
    transparent textarea. A nicer single-control text input than a bare ``<textarea>``.
    """

    template_name = "crispy_cotton/widgets/composer.html"

    def __init__(self, attrs=None):
        # A short starting height; the composer auto-grows with content.
        default_attrs = {"rows": 2}
        if attrs:
            default_attrs.update(attrs)
        super().__init__(default_attrs)

    def get_context(self, name, value, attrs):
        context = super().get_context(name, value, attrs)
        # The composer shell styles itself; drop crispy's injected input class/style.
        context["widget"]["attrs"].pop("class", None)
        context["widget"]["attrs"].pop("style", None)
        return context


# Stock Django widget type -> kit replacement, applied by HorizontalFormMixin. Keyed on
# EXACT type so custom widget subclasses (APISelect*, Tag*, HTMX*, Money*, …) are never
# promoted — they already declare their own template.
STOCK_WIDGET_SWAPS = {
    forms.Select: KitSelect,
    forms.SelectMultiple: KitSelectMultiple,
    forms.DateInput: KitDatePicker,
    forms.DateTimeInput: KitDatePicker,
    # Plain boolean checkbox -> toggle switch. NullBooleanSelect (tri-state, used by
    # bulk-edit) is a Select, not a CheckboxInput, so it is untouched.
    forms.CheckboxInput: KitSwitch,
}


def apply_kit_widgets(fields):
    """
    Promote stock select/date widgets on ``fields`` (a form's ``self.fields``) to their
    kit equivalents in place. Reassigns ``__class__`` so all widget state (choices,
    attrs, format, the ModelChoiceIterator wiring) is preserved untouched.
    """
    for field in fields.values():
        replacement = STOCK_WIDGET_SWAPS.get(type(field.widget))
        if replacement is not None:
            field.widget.__class__ = replacement
