# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Model metadata for the SPA.

A React client needs the same facts the server-rendered UI used to compute in Python: what a model
is called, what this user may do with it, which columns its table offers, which optional features
it supports. It needs them for every model, plugin models included, without a per-model endpoint.

In the SPA-only architecture these come from the API's own definitions rather than from a parallel
presentation layer. Columns are the serializer's fields, because the serializer is what the client
actually receives; actions are the bulk operations the viewsets implement; tabs are the model's
declared features. Nothing here reads a django-tables2 class, a view class or a URL conf, which is
what lets the server-rendered UI be absent rather than merely unused.
"""

from django.utils.encoding import force_str

from coldfront.registry import registry
from coldfront.users.constants import RESERVED_ACTIONS
from coldfront.users.permissions import get_permission_for_model

__all__ = ("get_model_meta", "model_actions")

#: The bulk operations every `ColdFrontModelViewSet` implements, and the permission each needs.
#:
#: A fixed list rather than a registry: these are the viewset's own capabilities, uniform across
#: every model, and a model whose user lacks the permission reports the action as not permitted.
BULK_ACTIONS = (
    ("add", "Add", "add", False),
    ("bulk_edit", "Edit selected", "change", True),
    ("bulk_delete", "Delete selected", "delete", True),
)

#: Features that show up as a detail-page tab, keyed by the feature name the registry uses.
FEATURE_TABS = (
    ("commenting", "comments", "Comments", 9000),
    ("change_logging", "changelog", "Changelog", 10000),
)


def model_actions(model):
    """
    Every action a permission may be granted for on ``model``: the four built-ins plus any custom
    actions declared in ``Meta.permissions``, which is where plugin-declared actions arrive.
    """
    label = f"{model._meta.app_label}.{model._meta.model_name}"
    custom = sorted(action.name for action in registry["model_actions"].get(label, ()))
    return [*RESERVED_ACTIONS, *custom]


def _permissions(model, user):
    return {action: user.has_perm(get_permission_for_model(model, action)) for action in model_actions(model)}


def _actions(model, user):
    """What the list page may offer, which is what the API can actually do."""
    permitted = _permissions(model, user)

    return [
        {"name": name, "label": label, "multi": multi, "permitted": permitted.get(permission, False)}
        for name, label, permission, multi in BULK_ACTIONS
    ]


def _features(model):
    """The optional behaviours this model opts into: changelog, comments, tags, custom fields, ..."""
    return sorted(feature for feature, test in registry["model_features"].items() if test(model))


def _views(model):
    """
    The detail-page tabs the server knows about.

    Only the ones that follow from a model's declared features. Everything else a detail page shows
    is registered in the browser -- by the app for its own models, by a plugin through
    `host.objectTabs.add` -- and the server has no reason to know about either.
    """
    features = set(_features(model))

    return [
        {"name": name, "path": name, "label": label, "weight": weight}
        for feature, name, label, weight in FEATURE_TABS
        if feature in features
    ]


#: Fields every serializer carries that are not data a table shows.
#:
#: `url` is a hyperlink to the object, `display` is its `__str__`, and both are how a client
#: *links* to a row rather than something to put in a cell beside it.
STRUCTURAL_FIELDS = frozenset({"url", "display"})


def _default_columns(serializer_class):
    """
    The columns shown before a user has chosen any.

    ``Meta.brief_fields`` already names the handful that identify an object -- it is what
    ``?brief=1`` returns and what an embedded reference renders -- so it is the honest default for
    a table, and it is declared once beside the serializer rather than in a second place.
    """
    brief = getattr(serializer_class.Meta, "brief_fields", None) or serializer_class.Meta.fields
    return set(brief) - STRUCTURAL_FIELDS


def _columns(model, serializer_class=None):
    """
    The columns a client may show, taken from the serializer.

    The serializer is what the client receives, so its fields are exactly the values there are to
    put in a column -- and a column is sortable when ``OrderingFilter`` will accept its name, which
    is decided against the same field list. A parallel declaration of "what a table shows" would be
    a second place for the two to disagree.
    """
    if serializer_class is None:
        return []

    try:
        fields = serializer_class().fields
    except Exception:  # noqa: BLE001 - a serializer needing context is simply not describable here.
        return []

    defaults = _default_columns(serializer_class)

    return [
        {
            "id": name,
            "label": force_str(field.label) if field.label else name.replace("_", " ").capitalize(),
            "default": name in defaults,
            "ordering": None if field.source == "*" else name,
        }
        for name, field in fields.items()
        if not field.write_only
    ]


def get_model_meta(model, user, serializer_class=None):
    """
    Describe ``model`` for a React client: what it is called, what this user may do with it, the
    tabs on its detail page, the columns of its table, and the optional features it supports.

    One endpoint serves every model in every app, including plugin models.
    """
    opts = model._meta

    return {
        "model": opts.label_lower,
        "app_label": opts.app_label,
        "model_name": opts.model_name,
        "verbose_name": force_str(opts.verbose_name),
        "verbose_name_plural": force_str(opts.verbose_name_plural),
        "permissions": _permissions(model, user),
        "actions": _actions(model, user),
        "views": _views(model),
        "columns": _columns(model, serializer_class),
        "features": _features(model),
    }
