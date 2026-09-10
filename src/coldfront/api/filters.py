# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The filters a model's list endpoint accepts, described at runtime.

The generated client is not enough here, and cannot be made enough. A ColdFront filterset is built
per *instance*, not per class: `ColdFrontModelFilterSet.__init__` adds a `cf_<name>` filter for
every custom field defined on the model, which is deployment data rather than code, and
`AttributeFilterSetMixin` accepts open-ended `attr_<lookup>` parameters mapped onto JSON queries
against `attribute_data` -- a set that cannot be enumerated at all, since the lookup is whatever
key a resource's schema happens to define.

drf-spectacular introspects the filterset *class*, so it sees neither. Typed query parameters in
the generated client are therefore complete for the static filters and silently missing the rest.
This endpoint is the other half: instantiate the real filterset, and report what it actually has.

The same rule as `api/forms.py` applies to choices. A filter that points at another model is never
enumerated -- reporting every tag in a deployment as inline options would cost a query here and be
stale by the time it was rendered -- so it gets a `reference` the client fetches from instead.
"""

import django_filters
from django.utils.encoding import force_str

from coldfront.views import get_action_url

__all__ = ("get_filter_descriptors",)


#: django-filter class -> the kind of control the filter wants.
#:
#: Checked in order. Only two subclass relationships exist in django-filter's hierarchy --
#: `ModelChoiceFilter` is a `ChoiceFilter` and `ModelMultipleChoiceFilter` is a
#: `MultipleChoiceFilter` -- and both are covered by listing the model-backed ones first.
FILTER_TYPES = (
    (django_filters.ModelMultipleChoiceFilter, "reference"),
    (django_filters.ModelChoiceFilter, "reference"),
    (django_filters.MultipleChoiceFilter, "choice"),
    (django_filters.ChoiceFilter, "choice"),
    (django_filters.BooleanFilter, "boolean"),
    (django_filters.NumberFilter, "number"),
    (django_filters.DateTimeFilter, "datetime"),
    (django_filters.DateFilter, "date"),
    (django_filters.TimeFilter, "time"),
    (django_filters.UUIDFilter, "uuid"),
)

MULTIPLE_VALUE_FILTERS = (
    django_filters.MultipleChoiceFilter,
    django_filters.ModelMultipleChoiceFilter,
    django_filters.BaseCSVFilter,
)


def _filter_type(filter_instance):
    for filter_class, name in FILTER_TYPES:
        if isinstance(filter_instance, filter_class):
            return name
    return "string"


def _choices(filter_instance):
    """
    The options, when they are a fixed list. None when they must be fetched.

    Read from `extra` rather than from `filter.field`, because building the form field would call
    a `choices` callable, and a callable is exactly the case where the answer is not static.
    """
    if isinstance(filter_instance, django_filters.ModelChoiceFilter):
        return None

    choices = filter_instance.extra.get("choices")
    if choices is None or callable(choices):
        return None

    return [{"value": value, "label": force_str(label)} for value, label in choices]


def _reference(filter_instance):
    """Where to fetch this filter's options, for the filters that point at another model."""
    queryset = getattr(filter_instance, "queryset", None) or filter_instance.extra.get("queryset")
    if queryset is None or callable(queryset):
        # A callable queryset is resolved against the request at filter time, and what it would
        # return for this user is not something a description can promise.
        return None

    model = queryset.model
    reference = {
        "model": model._meta.label_lower,
        # `TagFilter` matches on `slug`, not on the primary key, so a client sending ids would
        # silently match nothing.
        "value_field": filter_instance.extra.get("to_field_name") or "id",
    }
    try:
        reference["api"] = get_action_url(model, action="list", rest_api=True)
    except Exception:  # noqa: BLE001 - a model with no REST route has nowhere to point.
        reference["api"] = None
    return reference


def _describe(name, filter_instance):
    descriptor = {
        "name": name,
        "label": force_str(filter_instance.label) if filter_instance.label else name,
        "type": _filter_type(filter_instance),
        # What the filter does to the queryset, which the name alone does not say: `created` and
        # `created__gte` are different controls.
        "field": filter_instance.field_name,
        "lookup": filter_instance.lookup_expr,
        "exclude": filter_instance.exclude,
        # Repeatable parameters. `?tag=a&tag=b` is a conjunction for TagFilter and a disjunction
        # for most others, which is why `conjoined` is reported rather than assumed.
        "multiple": isinstance(filter_instance, MULTIPLE_VALUE_FILTERS),
        "conjoined": bool(getattr(filter_instance, "conjoined", False)),
        # A filter added by `ColdFrontModelFilterSet.__init__` from a CustomField row: present for
        # this deployment's data, absent from the class, and therefore absent from the schema.
        "custom_field": name.startswith("cf_"),
    }

    if (choices := _choices(filter_instance)) is not None:
        descriptor["choices"] = choices
    if (reference := _reference(filter_instance)) is not None:
        descriptor["reference"] = reference

    return descriptor


def get_filter_descriptors(model, filterset_class, request=None):
    """
    Describe the filters this model's list endpoint accepts.

    The filterset is instantiated, not introspected: the custom-field filters exist only on an
    instance. `data` is deliberately None -- passing the caller's query parameters would let
    `ColdFrontModelFilterSet` merge in a referenced SavedFilter, and this describes what may be
    asked rather than what was.
    """
    if filterset_class is None:
        return {"model": model._meta.label_lower, "filters": [], "attribute_filters": None}

    filterset = filterset_class(data=None, queryset=model.objects.none(), request=request)

    attribute_filters = None
    prefix = getattr(filterset, "attribute_filter_prefix", None)
    if prefix is not None:
        # Not a list of filters, because there is no list: any `attr_<lookup>` is accepted and
        # turned into a JSON query. What can be said is the shape, and where the keys come from.
        attribute_filters = {
            "prefix": prefix,
            "field": filterset.attributes_field_name,
            "description": (
                "Any parameter with this prefix is applied as a JSON lookup against the field, "
                "e.g. `attr_cores__gte=8`. The available keys come from the resource's schema."
            ),
        }

    return {
        "model": model._meta.label_lower,
        "filters": [_describe(name, instance) for name, instance in filterset.filters.items()],
        "attribute_filters": attribute_filters,
    }
