# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""Boolean toggle form widgets."""

from django import forms


class Switch(forms.CheckboxInput):
    """
    Boolean checkbox rendered as the toggle switch (``c-ui.switch``). Submits via a
    hidden ``<input type="checkbox">`` exactly like the stock widget, so it's a drop-in
    for any ``BooleanField`` — value handling, ``check_test`` and ``required`` are
    unchanged. Only the presentation differs.

    ``checked`` / ``disabled`` are surfaced to the template as real booleans (not attrs)
    because the kit's Alpine ``switchInput`` initializer needs literal ``true`` / ``false``.
    """

    template_name = "crispy_cotton/widgets/switch.html"
    # Marker read by crispy_cotton/field.html to render the toggle-row layout
    # (label + description via c-ui.field variant="toggle") instead of a plain checkbox row.
    is_switch = True

    def get_context(self, name, value, attrs):
        context = super().get_context(name, value, attrs)
        widget = context["widget"]
        # CheckboxInput.get_context sets attrs["checked"] = True when on; hoist it (and
        # disabled) to real booleans the switch can bind, and drop them from attrs.
        widget["checked"] = bool(widget["attrs"].pop("checked", False))
        widget["disabled"] = bool(widget["attrs"].pop("disabled", False))
        # The switch styles itself; drop crispy's injected input class/style.
        widget["attrs"].pop("class", None)
        widget["attrs"].pop("style", None)
        return context
