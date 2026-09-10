# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Form serialization: a Django form as JSON that React can render and submit.

Validation stays entirely on the server. ``ObjectEditView.post()`` binds and validates exactly
as it does today; on failure the same component is re-rendered with the errors in props, which
is the shape ``useForm()`` already expects. Nothing is reimplemented client-side, so the two
UIs can never disagree about what is valid.

Two details matter for correctness:

* The layout comes from ``form.helper.layout`` (what ``{% crispy form %}`` renders), never from
  ``form.fieldsets``. ``ColdFrontModelForm.get_layout()`` appends permission-dependent Tenant
  and Tags fieldsets, and reading ``fieldsets`` directly would silently drop them.
* Fields are read as ``form[name]`` so that ``get_bound_field()`` runs.
  ``DynamicModelChoiceMixin`` populates the widget's ``data-url`` and narrows its choices to
  the bound value there; skipping it would yield a select with either no options or every row
  in the table.
"""

from crispy_forms.layout import Fieldset
from django import forms
from django.utils.encoding import force_str
from django.utils.translation import gettext_lazy as _

from coldfront.forms.widgets import APISelectMultipleWidget, APISelectWidget, MarkdownWidget, MoneyWidget

__all__ = (
    "serialize_field",
    "serialize_form",
)

# Cap on how many options are inlined for a non-API select. Dynamic fields narrow their own
# choices to the bound value and fetch the rest from the REST API, but a plain ModelChoiceField
# over a large table would otherwise put every row into the page props.
MAX_INLINE_CHOICES = 200

# Widget class -> the type string React switches on. Ordered most specific first, because these
# are matched with isinstance() and the widget hierarchy overlaps (APISelectWidget is a Select,
# MarkdownWidget is a Textarea, and so on).
WIDGET_TYPES = (
    (APISelectMultipleWidget, "api-select-multiple"),
    (APISelectWidget, "api-select"),
    (MoneyWidget, "money"),
    (MarkdownWidget, "markdown"),
    (forms.HiddenInput, "hidden"),
    (forms.CheckboxSelectMultiple, "checkbox-multiple"),
    (forms.RadioSelect, "radio"),
    (forms.NullBooleanSelect, "select"),
    (forms.SelectMultiple, "select-multiple"),
    (forms.Select, "select"),
    (forms.CheckboxInput, "checkbox"),
    (forms.Textarea, "textarea"),
    (forms.DateTimeInput, "datetime"),
    (forms.DateInput, "date"),
    (forms.TimeInput, "time"),
    (forms.ClearableFileInput, "file"),
    (forms.FileInput, "file"),
    (forms.NumberInput, "number"),
    (forms.EmailInput, "email"),
    (forms.URLInput, "url"),
    (forms.PasswordInput, "password"),
)


def widget_type(widget) -> str:
    """
    Return the type string identifying which React field component to render.
    """
    for widget_class, name in WIDGET_TYPES:
        if isinstance(widget, widget_class):
            return name
    return "text"


def _choice_value(value):
    """
    Normalise a choice's value into something JSON can carry.

    ``ModelChoiceField`` yields ``ModelChoiceIteratorValue`` rather than a bare primary key, and
    enum-backed choices yield the enum member. Both need unwrapping before encoding.
    """
    # ModelChoiceIteratorValue wraps the pk it renders as an option value.
    value = getattr(value, "value", value)
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    return force_str(value)


def _serialize_choices(widget) -> tuple[list[dict] | None, bool]:
    """
    Return ``(choices, truncated)`` for a select-style widget, or ``(None, False)``.

    Grouped choices are flattened; React renders a flat option list for the POC.
    """
    choices = getattr(widget, "choices", None)
    if choices is None:
        return None, False

    options = []
    truncated = False
    for value, label in choices:
        if isinstance(label, (list, tuple)):
            # An optgroup: (group_label, [(value, label), ...])
            for sub_value, sub_label in label:
                options.append({"value": _choice_value(sub_value), "label": force_str(sub_label)})
        else:
            options.append({"value": _choice_value(value), "label": force_str(label)})
        if len(options) > MAX_INLINE_CHOICES:
            truncated = True
            options = options[:MAX_INLINE_CHOICES]
            break

    return options, truncated


def _field_value(value):
    """
    Normalise a bound field's current value for the browser.

    Most fields return a primitive from ``prepare_value()``, but list-valued fields (multiple
    choice) and fields whose initial is still a model instance need flattening.
    """
    if isinstance(value, (list, tuple)):
        return [_field_value(item) for item in value]
    value = getattr(value, "value", value)
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    # Dates, Decimal and Money are understood by ColdFrontInertiaJsonEncoder.
    if hasattr(value, "isoformat") or hasattr(value, "quantize") or hasattr(value, "currency"):
        return value
    return force_str(value)


def serialize_field(bound_field) -> dict:
    """
    Return one form field as props.

    Args:
        bound_field: A ``BoundField``, obtained as ``form[name]`` so that any custom
            ``get_bound_field()`` has run.
    """
    field = bound_field.field
    widget = field.widget
    kind = widget_type(widget)

    props = {
        "name": bound_field.name,
        "html_name": bound_field.html_name,
        "label": bound_field.label,
        "help_text": field.help_text or "",
        "required": bool(field.required),
        "disabled": bool(field.disabled),
        "type": kind,
        "value": _field_value(bound_field.value()),
        "errors": [force_str(error) for error in bound_field.errors],
        "attrs": {key: force_str(value) for key, value in widget.attrs.items() if value is not True},
        # The REST API endpoint an async select fetches its options from.
        "api_url": widget.attrs.get("data-url") if kind.startswith("api-select") else None,
    }

    if kind in ("select", "select-multiple", "radio", "checkbox-multiple", "api-select", "api-select-multiple"):
        props["choices"], props["choices_truncated"] = _serialize_choices(widget)

    return props


def _layout_field_names(node) -> list[str]:
    """
    Flatten a crispy layout node into the field names it renders, in order.
    """
    if isinstance(node, str):
        return [node]
    names = []
    for child in getattr(node, "fields", []):
        names.extend(_layout_field_names(child))
    return names


def _layout_fieldsets(form) -> list[dict]:
    """
    Turn ``form.helper.layout`` into ``[{legend, fields}]``.

    Anything sitting outside a ``Fieldset`` -- a bare field name, a ``Div``, a ``Row`` -- is
    collected into a leading unlabelled group so no field is lost, though its finer layout
    (columns, rows) is flattened. Rich layout is out of scope for the POC.
    """
    helper = getattr(form, "helper", None)
    layout = getattr(helper, "layout", None)
    if layout is None:
        return [{"legend": None, "fields": [name for name in form.fields]}]

    fieldsets = []
    loose = []

    for node in layout.fields:
        if isinstance(node, Fieldset):
            fields = [name for name in _layout_field_names(node) if name in form.fields]
            if fields:
                fieldsets.append({"legend": node.legend, "fields": fields})
        else:
            loose.extend(name for name in _layout_field_names(node) if name in form.fields)

    if loose:
        fieldsets.insert(0, {"legend": None, "fields": loose})

    return fieldsets


def _custom_field_fieldsets(form, laid_out) -> list[dict]:
    """
    Return fieldsets for custom fields the crispy layout does not already place.

    ``cotton/form/index.html`` renders custom fields outside the layout, from
    ``form.custom_field_groups``, so model forms need them added here. FilterSet forms are the
    exception -- ``BaseModelFilterSetForm.get_layout()`` puts them in the layout itself -- hence
    the check against what the layout already covered.

    Args:
        form: The form being serialized.
        laid_out: Field names the crispy layout already placed.
    """
    groups = getattr(form, "custom_field_groups", None)
    if not groups:
        return []

    fieldsets = []
    for group, fields in groups.items():
        names = [name for name in fields if name in form.fields and name not in laid_out]
        if names:
            fieldsets.append({"legend": group or _("Custom Fields"), "fields": names})
    return fieldsets


def serialize_form(form) -> dict:
    """
    Return a bound or unbound form as page props.

    Args:
        form: The Django form instance held in the view's context.
    """
    fieldsets = _layout_fieldsets(form)
    laid_out = {name for fieldset in fieldsets for name in fieldset["fields"]}
    fieldsets += _custom_field_fieldsets(form, laid_out)

    # Fields the layout never mentions still have to reach the browser: hidden state such as
    # `_init_time` (CheckLastUpdatedMixin) is what makes concurrent-edit detection work.
    laid_out = {name for fieldset in fieldsets for name in fieldset["fields"]}
    meta_fields = list(getattr(form, "meta_fields", ()))

    return {
        "fieldsets": fieldsets,
        "fields": {name: serialize_field(form[name]) for name in form.fields},
        "field_order": list(form.fields),
        "unlisted_fields": [name for name in form.fields if name not in laid_out],
        # Rendered apart from the layout by the Django UI; React does the same.
        "meta_fields": meta_fields,
        # Fields offering an explicit "set to null" toggle (bulk edit forms).
        "nullable_fields": list(getattr(form, "nullable_fields", ())),
        "errors": {name: [force_str(error) for error in errors] for name, errors in form.errors.items()},
        "non_field_errors": [force_str(error) for error in form.non_field_errors()],
        "is_bound": form.is_bound,
    }
