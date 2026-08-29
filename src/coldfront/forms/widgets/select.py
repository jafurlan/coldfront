# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Select-family form widgets — every choice/dropdown control the app renders.

- ``StyledSelect`` / ``StyledSelectMultiple`` render the themed **native** ``<select>``
  by default; pass ``searchable=True`` for the searchable JS listbox.
- ``ComboBox`` — a tag-style, searchable multi-select that displays labels but submits
  values (PK-capable); ``TagComboBox`` is the tag-picker preset.
- ``APISelect`` / ``APISelectMultiple`` — options fetched on demand from the REST API.
- ``HTMXSelect`` — a select that reloads the form on change.
- ``TriStateSelect`` — the yes/no/any select used by bulk-edit.

``StyledSelect``/``StyledSelectMultiple``/``DatePicker``/``Switch`` are applied to stock
widgets automatically by :func:`coldfront.forms.widgets.swaps.apply_default_widgets`
(the custom widgets here declare their own template, so they're never auto-swapped).
Declare a widget explicitly to opt into options, e.g.
``forms.ChoiceField(widget=StyledSelect(searchable=True))``.
"""

import json

from django import forms
from django.conf import settings
from django.utils.translation import gettext_lazy as _


class StyledSelectMixin:
    """
    Shared behavior for the themed select widgets. Exposes ``searchable`` to the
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
        # The control styles itself; discard any styling class/style so it isn't
        # rendered twice (crispy appends its field input-class here on render).
        widget["attrs"].pop("class", None)
        widget["attrs"].pop("style", None)
        return context


class StyledSelect(StyledSelectMixin, forms.Select):
    """Single ``<select>`` — themed native by default, searchable listbox when ``searchable``."""

    template_name = "crispy_cotton/widgets/select.html"


class StyledSelectMultiple(StyledSelectMixin, forms.SelectMultiple):
    """
    Multiple ``<select>`` — themed native multi-select. ``searchable`` is accepted for
    API symmetry but rich multi-select is served by ``TagComboBox`` / ``APISelectMultiple``;
    this renders the native list either way.
    """

    template_name = "crispy_cotton/widgets/select_multiple.html"


class ComboBox(forms.SelectMultiple):
    """
    Multi-select rendered as a tag-style, searchable input that **displays option labels
    but submits option values**, so it backs both string-choice fields and primary-key-based
    ones: it's a drop-in for a ``ModelMultipleChoiceField`` (values are PKs) or a plain
    ``MultipleChoiceField``. With ``writable=True`` users can also create new entries by
    typing (free tagging); leave it False for a fixed choice list. Selection is submitted
    through a hidden ``<select multiple>``.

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
        # The control styles itself; drop crispy's injected input class/style.
        widget["attrs"].pop("class", None)
        widget["attrs"].pop("style", None)
        return context


class HTMXSelect(StyledSelect):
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


class TagComboBox(ComboBox):
    """
    Multi-select for tags: the searchable :class:`ComboBox`, a chip trigger with a
    checkmark dropdown. Displays tag names but submits tag PKs, so it is a drop-in for
    any ``ModelMultipleChoiceField`` (e.g. Tags). Fixed choice list (``writable=False``)
    — users pick from existing tags, they don't free-type new ones.
    """

    def __init__(self, *args, **kwargs):
        kwargs.setdefault("searchable", True)
        kwargs.setdefault("writable", False)
        kwargs.setdefault("placeholder", _("Select tags…"))
        super().__init__(*args, **kwargs)


class TriStateSelect(StyledSelect, forms.NullBooleanSelect):
    """
    A themed yes / no / any (null) select for ``NullBooleanField`` — the tri-state
    control used by bulk-edit forms.
    """

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

        # Override the built-in choice labels
        self.choices = (
            ("1", "---------"),
            ("2", "Yes"),
            ("3", "No"),
        )


class APISelect(forms.Select):
    """
    A select widget populated via an API call

    :param api_url: API endpoint URL. Required if not set automatically by the parent field.
    """

    template_name = "widgets/apiselect.html"
    option_template_name = "widgets/select_option.html"
    dynamic_params: dict[str, str]
    static_params: dict[str, list[str]]

    def get_context(self, name, value, attrs):
        context = super().get_context(name, value, attrs)

        # Add quick-add context data, if enabled for the widget
        if hasattr(self, "quick_add_context"):
            context["quick_add"] = self.quick_add_context

        # Assemble the JSON config consumed by the `apiSelect` Alpine component
        # (cotton/cf/apiselect.html). Options are loaded on demand from the REST
        # API; only the currently-selected ones are rendered server-side, so seed
        # the component with those as its initial value.
        widget_ctx = context["widget"]
        widget_attrs = widget_ctx["attrs"]

        initial = []
        for _group, options, _index in widget_ctx["optgroups"]:
            for option in options:
                if option["selected"]:
                    initial.append({"value": str(option["value"]), "label": str(option["label"])})

        context["config_json"] = json.dumps(
            {
                "url": widget_attrs.get("data-url", ""),
                "name": widget_ctx["name"],
                "multiple": bool(self.allow_multiple_selected),
                "placeholder": str(widget_attrs.get("placeholder", "")),
                "nullOption": widget_attrs.get("data-null-option"),
                "staticParams": json.loads(widget_attrs.get("data-static-params", "[]")),
                "dynamicParams": json.loads(widget_attrs.get("data-dynamic-params", "[]")),
                "initial": initial,
                "limit": 100,
            }
        )
        return context

    def __init__(self, api_url=None, full=False, *args, **kwargs):
        super().__init__(*args, **kwargs)

        self.attrs["class"] = "api-select"
        self.dynamic_params: dict[str, list[str]] = {}
        self.static_params: dict[str, list[str]] = {}

        if api_url:
            self.attrs["data-url"] = "/{}{}".format(settings.BASE_PATH, api_url.lstrip("/"))  # Inject BASE_PATH

    def __deepcopy__(self, memo):
        """Reset `static_params` and `dynamic_params` when APISelect is deepcopied."""
        result = super().__deepcopy__(memo)
        result.dynamic_params = {}
        result.static_params = {}
        return result

    def _process_query_param(self, key, value) -> None:
        """
        Based on query param value's type and value, update instance's dynamic/static params.
        """
        if isinstance(value, str):
            # Coerce `True` boolean.
            if value.lower() == "true":
                value = True
            # Coerce `False` boolean.
            elif value.lower() == "false":
                value = False
            # Query parameters cannot have a `None` (or `null` in JSON) type, convert
            # `None` types to `'null'` so that ?key=null is used in the query URL.
            elif value is None:
                value = "null"

        # Check type of `value` again, since it may have changed.
        if isinstance(value, str):
            if value.startswith("$"):
                # A value starting with `$` indicates a dynamic query param, where the
                # initial value is unknown and will be updated at the JavaScript layer
                # as the related form field's value changes.
                field_name = value.strip("$")
                self.dynamic_params[field_name] = key
            else:
                # A value _not_ starting with `$` indicates a static query param, where
                # the value is already known and should not be changed at the JavaScript
                # layer.
                if key in self.static_params:
                    current = self.static_params[key]
                    self.static_params[key] = [v for v in set([*current, value])]
                else:
                    self.static_params[key] = [value]
        else:
            # Any non-string values are passed through as static query params, since
            # dynamic query param values have to be a string (in order to start with
            # `$`).
            if key in self.static_params:
                current = self.static_params[key]
                self.static_params[key] = [v for v in set([*current, value])]
            else:
                self.static_params[key] = [value]

    def _process_query_params(self, query_params):
        """
        Process an entire query_params dictionary, and handle primitive or list values.
        """
        for key, value in query_params.items():
            if isinstance(value, (list, tuple)):
                # If value is a list/tuple, iterate through each item.
                for item in value:
                    self._process_query_param(key, item)
            else:
                self._process_query_param(key, value)

    def _serialize_params(self, key, params):
        """
        Serialize dynamic or static query params to JSON and add the serialized value to
        the widget attributes by `key`.
        """
        # Deserialize the current serialized value from the widget, using an empty JSON
        # array as a fallback in the event one is not defined.
        current = json.loads(self.attrs.get(key, "[]"))

        # Combine the current values with the updated values and serialize the result as
        # JSON. Note: the `separators` kwarg effectively removes extra whitespace from
        # the serialized JSON string, which is ideal since these will be passed as
        # attributes to HTML elements and parsed on the client.
        self.attrs[key] = json.dumps([*current, *params], separators=(",", ":"))

    def _add_dynamic_params(self):
        """
        Convert post-processed dynamic query params to data structure expected by front-
        end, serialize the value to JSON, and add it to the widget attributes.
        """
        key = "data-dynamic-params"
        if len(self.dynamic_params) > 0:
            try:
                update = [{"fieldName": f, "queryParam": q} for (f, q) in self.dynamic_params.items()]
                self._serialize_params(key, update)
            except IndexError as error:
                raise RuntimeError(
                    _("Missing required value for dynamic query param: '{dynamic_params}'").format(
                        dynamic_params=self.dynamic_params
                    )
                ) from error

    def _add_static_params(self):
        """
        Convert post-processed static query params to data structure expected by front-
        end, serialize the value to JSON, and add it to the widget attributes.
        """
        key = "data-static-params"
        if len(self.static_params) > 0:
            try:
                update = [{"queryParam": k, "queryValue": v} for (k, v) in self.static_params.items()]
                self._serialize_params(key, update)
            except IndexError as error:
                raise RuntimeError(
                    _("Missing required value for static query param: '{static_params}'").format(
                        static_params=self.static_params
                    )
                ) from error

    def add_query_params(self, query_params):
        """
        Proccess & add a dictionary of URL query parameters to the widget attributes.
        """
        # Process query parameters. This populates `self.dynamic_params` and `self.static_params`.
        self._process_query_params(query_params)
        # Add processed dynamic parameters to widget attributes.
        self._add_dynamic_params()
        # Add processed static parameters to widget attributes.
        self._add_static_params()

    def add_query_param(self, key, value) -> None:
        """
        Process & add a key/value pair of URL query parameters to the widget attributes.
        """
        self.add_query_params({key: value})


class APISelectMultiple(APISelect, forms.SelectMultiple):
    pass
