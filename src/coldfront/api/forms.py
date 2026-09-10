# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Django forms, described so a React client can render them.

The forms are intricate and they are not going anywhere. `AllocationBaseForm` builds its fields
from the selected resource's JSON Schema plus each extension's `requestable_fields` /
`changeable_fields`, gates properties behind `requiredAction` permissions, and disables a related
field with an explanation when its FK target is unset. Reimplementing that derivation in a
serializer would guarantee drift between the HTMX and SPA paths for the whole strangler window, so
this instantiates the real form and walks `form.fields`.

Two consequences worth stating, because they are the point:

* Field names are byte-identical to the ones the HTMX form posts -- `attr_<name>`,
  `ext_<model>_<token>`, `rel_<model>_<field>` -- so the submit payload has the same shape for both
  frontends and one validation path serves both.
* `$related:<fk>.<field>` never leaves the server as a magic string. It arrives as
  `source: {kind: "related", ...}`, already parsed.

Dynamic fields work the same way they do under HTMX. `HTMXSelectWidget` re-requests the form when
its value changes, sending the current values as query parameters; this endpoint takes the same
query parameters, binds the form to them, and returns the fields that result. The field says
`reloads: true` so the client knows to make that round trip. It is not resolvable in the browser:
which extensions apply depends on the chosen resource, and which objects are choosable depends on
`restrict()`.
"""

from django import forms
from django.core.exceptions import NON_FIELD_ERRORS, PermissionDenied
from django.urls.exceptions import NoReverseMatch
from django.utils.encoding import force_str
from django.utils.module_loading import import_string
from django.utils.translation import gettext_lazy as _

from coldfront.forms.fields import (
    CommentField,
    ContentTypeChoiceField,
    DynamicModelChoiceField,
    DynamicModelMultipleChoiceField,
    MoneyField,
)
from coldfront.forms.fields.bytes import BytesField
from coldfront.forms.model_forms import ColdFrontModelForm
from coldfront.forms.widgets import HTMXSelectWidget
from coldfront.registry import registry
from coldfront.utils.forms import restrict_form_fields
from coldfront.views import get_action_url

__all__ = ("FormInvalid", "UnknownFormError", "get_form_schema", "submit_form")


class UnknownFormError(LookupError):
    """No view is registered under that name for this model, or the one that is has no form."""


class FormInvalid(Exception):
    """
    The form rejected the payload.

    Carries `errors` in DRF's shape -- `{field: [message, ...]}`, with non-field errors under
    `__all__` -- so a caller can raise it straight back at the client and a client can put each
    message against the control it belongs to.
    """

    def __init__(self, errors):
        super().__init__("The submitted form is not valid.")
        self.errors = errors


#: Django form field -> the JSON type its cleaned value serializes to.
#:
#: Checked in order, and a subclass must come before its base. Django's `FloatField` and
#: `DecimalField` both subclass `IntegerField`, which is the trap here: listed the other way round
#: every decimal field reports as an integer and a client's number input rejects "1.5".
FIELD_TYPES = (
    (forms.BooleanField, "boolean"),
    (forms.FloatField, "number"),
    (forms.DecimalField, "number"),
    (forms.IntegerField, "integer"),
    (forms.MultipleChoiceField, "array"),
    (forms.ModelMultipleChoiceField, "array"),
    (forms.JSONField, "object"),
)

#: Django form field -> the control a client should render.
#:
#: The lossy half of the conversion, and the reason this is a table rather than a rule: a
#: `CommentField` is a CharField whose content is markdown, a `BytesField` is a CharField holding
#: "10 GB", and neither is discoverable from the field class alone. Order matters -- most specific
#: first -- and anything unmatched falls back to its type's default control rather than raising,
#: because a plugin's own field class should degrade to a text box, not a 500.
FIELD_WIDGETS = (
    (CommentField, "markdown"),
    (BytesField, "bytes"),
    (MoneyField, "money"),
    (ContentTypeChoiceField, "content-type"),
    (DynamicModelMultipleChoiceField, "reference-multiple"),
    (DynamicModelChoiceField, "reference"),
    (forms.ModelMultipleChoiceField, "reference-multiple"),
    (forms.ModelChoiceField, "reference"),
    (forms.JSONField, "json"),
    (forms.DateTimeField, "datetime"),
    (forms.DateField, "date"),
    (forms.TimeField, "time"),
    (forms.BooleanField, "checkbox"),
    (forms.MultipleChoiceField, "multi-select"),
    (forms.ChoiceField, "select"),
    (forms.EmailField, "email"),
    (forms.URLField, "url"),
    (forms.FileField, "file"),
)

WIDGET_OVERRIDES = (
    (forms.PasswordInput, "password"),
    (forms.Textarea, "textarea"),
)


def _field_type(field):
    for field_class, name in FIELD_TYPES:
        if isinstance(field, field_class):
            return name
    return "string"


def _field_widget(field):
    for field_class, name in FIELD_WIDGETS:
        if isinstance(field, field_class):
            return name
    for widget_class, name in WIDGET_OVERRIDES:
        if isinstance(field.widget, widget_class):
            return name
    return "number" if _field_type(field) in ("integer", "number") else "text"


def _constraints(field):
    """The validation the field already declares, in the client's vocabulary."""
    constraints = {}
    for attribute, key in (
        ("min_length", "min_length"),
        ("max_length", "max_length"),
        ("min_value", "minimum"),
        ("max_value", "maximum"),
        ("step_size", "multiple_of"),
    ):
        value = getattr(field, attribute, None)
        if value is not None:
            constraints[key] = value
    return constraints


def _choices(field):
    """
    The enumerable options, or None when they must be fetched instead.

    A `ModelChoiceField` is deliberately never enumerated. `DynamicModelChoiceMixin` exists to
    avoid the SQL query that rendering its options would cost, and a queryset of every project in
    a deployment is not something to inline into a form description. Those get `reference`.
    """
    if isinstance(field, forms.ModelChoiceField) or not isinstance(field, forms.ChoiceField):
        return None

    options = []
    for value, label in field.choices:
        if isinstance(label, (list, tuple)):
            # A grouped choice: ("Group", [(value, label), ...]). Flattened with the group carried
            # on each option, so a client can group them or ignore them.
            options.extend(
                {"value": inner_value, "label": force_str(inner_label), "group": force_str(value)}
                for inner_value, inner_label in label
            )
        else:
            options.append({"value": value, "label": force_str(label)})
    return options


def _reference(field):
    """Where a client fetches this field's options, for the fields that are a pointer at a model."""
    if not isinstance(field, forms.ModelChoiceField):
        return None

    model = field.queryset.model
    reference = {
        "model": model._meta.label_lower,
        "multiple": isinstance(field, forms.ModelMultipleChoiceField),
        # The extra filtering the Django widget applies to its own API request, so the SPA's
        # options match the ones the server-rendered form would have offered.
        "params": getattr(field, "query_params", {}) or {},
    }

    # The same call `DynamicModelChoiceMixin` makes to fill its widget's `data-url`, so the SPA
    # fetches options from the endpoint the server-rendered form would have used -- BASE_PATH and
    # the plugin namespace included.
    try:
        reference["api"] = get_action_url(model, action="list", rest_api=True)
    except NoReverseMatch:
        # A model with no REST route: the client has nowhere to fetch from and should say so
        # rather than guess a URL.
        reference["api"] = None

    return reference


def _sources(form):
    """
    Map each dynamically added field name to what it actually writes.

    The names carry the meaning today -- `attr_`, `ext_`, `rel_` prefixes -- and a client parsing
    those prefixes would be reimplementing the server's naming scheme and would break the first
    time an extension model's name contained an underscore. So the server says it outright.
    """
    sources = {}

    for name in getattr(form, "attr_fields", ()):
        sources[name] = {"kind": "attribute", "name": name.removeprefix("attr_")}

    for entry in getattr(form, "_extension_field_map", ()):
        model = entry["model"]
        for field_name in entry["field_names"]:
            sources[f"ext_{model._meta.model_name}_{field_name}"] = {
                "kind": "extension",
                "model": entry["model_path"],
                "field": field_name,
            }
        for related in entry["related_fields"]:
            sources[related["form_field_name"]] = {
                "kind": "related",
                "model": entry["model_path"],
                "fk": related["fk_name"],
                "field": related["target_field"],
                "target_model": related["target_model"]._meta.label_lower,
            }

    return sources


def _json_safe(value):
    """Initial values reach JSON as themselves or as their string form, never as a model."""
    if value is None or isinstance(value, (bool, int, float, str, list, dict)):
        return value
    if hasattr(value, "pk"):
        return value.pk
    return force_str(value)


def _describe(form, name, field, sources):
    descriptor = {
        "name": name,
        "label": force_str(field.label) if field.label else name,
        "help_text": force_str(field.help_text) if field.help_text else "",
        "required": field.required,
        # Set by the form when a value exists but must not be changed -- a related field whose FK
        # target is unset says why in its help text.
        "disabled": field.disabled,
        "hidden": field.widget.is_hidden,
        "initial": _json_safe(form.get_initial_for_field(field, name)),
        "type": _field_type(field),
        "widget": _field_widget(field),
        # The HTMX round trip, as data: changing this field changes which fields exist, so the
        # client re-requests this endpoint with the form's current values.
        "reloads": isinstance(field.widget, HTMXSelectWidget),
        "constraints": _constraints(field),
    }

    if (choices := _choices(field)) is not None:
        descriptor["choices"] = choices
    if (reference := _reference(field)) is not None:
        descriptor["reference"] = reference
    if (source := sources.get(name)) is not None:
        descriptor["source"] = source

    # The original JSON Schema for a resource attribute, which says more than the Django field
    # built from it: `multipleOf` and `pattern` survive the conversion only as validators.
    if (prop := getattr(form, "attr_properties", {}).get(name.removeprefix("attr_"))) is not None:
        descriptor["schema"] = prop.to_json_schema()

    # The escape hatch, for a field class whose control the table above cannot infer -- including
    # one a plugin defines. Merged last, so a field has the final say about itself.
    if ui_schema := getattr(field, "ui_schema", None):
        descriptor.update(ui_schema)

    return descriptor


def submit_form(model, user, view_name, data, instance=None, request=None):
    """
    Run one of a model's forms against `data` and save what it produces.

    The other half of `get_form_schema`, and the reason the names in that description are the ones
    the HTML form posts: the same form validates both frontends' payloads, so there is no second
    implementation of `attr_`/`ext_`/`rel_` handling, of the `requiredAction` gate, or of the
    concurrency check to drift out of step.

    The caller is responsible for permissions. It has the restricted queryset and this does not,
    which is why the saved object is handed back for the caller to check rather than committed
    here.
    """
    view_class, form_class = _form_class(model, view_name)
    view = view_class()

    obj = model() if instance is None else instance
    # The hook the Django view uses to fill in what the form does not ask for -- `ProjectForm` has
    # no owner field, so a project created without this has none and fails model validation.
    obj = view.alter_object(obj, request, (), {})

    # Some registered views are workflow transitions rather than plain saves: `request`, `approve`
    # and `activate` on an allocation are all `ObjectFlowView`s. Saving their form without running
    # the transition produces a row that looks right -- `Allocation.status` already defaults to
    # "requested" -- while `allocation_status_change` never fires and no plugin callback runs.
    # Checked before the save and against the pre-save object, as `ObjectFlowView.post` does, so a
    # transition the user may not perform is refused rather than rolled back.
    transition = _transition(view, obj, user)

    if issubclass(form_class, ColdFrontModelForm):
        form = form_class(data=data, instance=obj, user=user)
    else:
        form = form_class(data=data, instance=obj)

    restrict_form_fields(form, user)

    if not form.is_valid():
        raise FormInvalid(
            {
                # `NON_FIELD_ERRORS` is Django's name for it, and a client needs somewhere to put
                # a message that belongs to no control.
                field: [force_str(message) for message in messages]
                for field, messages in form.errors.items()
            }
        )

    saved = form.save()

    if transition is not None:
        # Rebuilt from the saved object: the flow reads and writes the row's status, and the
        # pre-save instance is not the thing being transitioned. The Django view runs this after
        # its transaction commits; here it is inside the caller's, because an allocation that was
        # created and not requested is precisely the state worth not having.
        getattr(view.flow(saved), view.action.transition)()

    return saved


def _transition(view, obj, user):
    """
    The workflow transition this view performs, or None when it just saves.

    Returns the bound transition so the caller can see there is one; the permission and
    can-proceed checks happen here, before anything is written.
    """
    flow_class = getattr(view, "flow", None)
    action = getattr(view, "action", None)
    if flow_class is None or action is None or not getattr(action, "transition", None):
        return None

    bound = getattr(flow_class(obj), action.transition, None)
    if bound is None:
        raise UnknownFormError(
            f"{view.__class__.__name__} names the transition '{action.transition}', "
            f"which {flow_class.__name__} does not define."
        )

    if not bound.can_proceed():
        raise FormInvalid(
            {NON_FIELD_ERRORS: [force_str(_("This transition is not available from the current state."))]}
        )
    if not bound.has_perm(user):
        raise PermissionDenied(force_str(_("You may not perform this transition.")))

    return bound


def _form_class(model, view_name):
    """
    The form the named registered view uses, resolved the way the Django URL conf resolves it.

    Reading `registry["views"]` rather than taking a dotted path from the client: the registry is
    what the Django UI is driven from, so a plugin that registers a view with a form gets this
    endpoint for free, and a client cannot name an arbitrary importable class.
    """
    views = registry["views"].get(model._meta.app_label, {}).get(model._meta.model_name, [])
    for config in views:
        if config["name"] != view_name:
            continue
        view = config["view"]
        view_class = import_string(view) if isinstance(view, str) else view
        form = getattr(view_class, "form", None)
        if form is None:
            raise UnknownFormError(f"The '{view_name}' view of {model._meta.label_lower} has no form.")
        return view_class, form

    raise UnknownFormError(f"{model._meta.label_lower} has no view named '{view_name}'.")


def get_form_schema(model, user, view_name, instance=None, initial=None):
    """
    Describe one of a model's forms, as the requesting user would be shown it.

    `initial` is the form's current values, and is what makes the dynamic half work: the form
    reads them back through `get_field_value` to decide which resource is selected, and therefore
    which attribute and extension fields exist. Passed as `initial` rather than `data` because
    that is what `ObjectEditView.get` does -- the HTMX reload is a GET carrying the current values
    as query parameters, so an unbound form with initial data is the state this is describing.
    Nothing here validates anything: the question is "what would you ask me", not "is this right".
    """
    __, form_class = _form_class(model, view_name)

    # Mirrors `ObjectEditView.get`: a plain ModelForm does not take `user`, and passing it anyway
    # is a TypeError rather than anything useful.
    if issubclass(form_class, ColdFrontModelForm):
        form = form_class(instance=instance, initial=initial or {}, user=user)
    else:
        form = form_class(instance=instance, initial=initial or {})

    # The same call the generic views make, so a user is offered the same choices here as they
    # would be on the server-rendered page.
    restrict_form_fields(form, user)

    sources = _sources(form)

    return {
        "model": model._meta.label_lower,
        "view": view_name,
        "object_id": instance.pk if instance is not None else None,
        "fields": [_describe(form, name, field, sources) for name, field in form.fields.items()],
    }
