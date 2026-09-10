# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Model metadata for the SPA.

The Django UI computes a lot in Python that never reaches the API: which actions a user may take
on a model, which tabs a detail page has, which columns a table offers, which optional features a
model supports. A React client needs the same facts, and needs them for every model -- including
plugin models -- without a per-model endpoint.

Everything here is read back out of the registries the Django UI already drives itself from, so a
plugin that registers a view, an action or a column gets it in ``meta`` for free.
"""

from django.urls.exceptions import NoReverseMatch
from django.utils.encoding import force_str
from django.utils.module_loading import import_string

from coldfront.registry import registry
from coldfront.users.constants import RESERVED_ACTIONS
from coldfront.users.permissions import get_permission_for_model
from coldfront.views import get_action_url

__all__ = (
    "get_model_meta",
    "is_ported",
    "is_view_ported",
    "model_actions",
    "spa_ported_models",
    "spa_ported_views",
)


def spa_ported_models():
    """
    The models whose SPA pages have replaced their Django pages.

    This is the strangler's steering wheel: navigation items, detail tabs and object links consult
    it to decide between an in-app route and a full page load into the Django UI. One entry is
    added per model as its page lands, and the whole thing is deleted at cutover.
    """
    return registry["plugins"].setdefault("spa_ported_models", set())


def is_ported(model):
    return model._meta.label_lower in spa_ported_models()


def spa_ported_views():
    """
    The same switch, for the pages that are not a model's.

    Most of the UI is one of the eight generic views over a model, and ``spa_ported_models`` covers
    all of it. A handful of pages are not -- the plugins listing, notification sending -- and they
    are identified the only way they can be: by the Django URL name the menu already points at.
    """
    return registry["plugins"].setdefault("spa_ported_views", set())


def is_view_ported(link):
    return bool(link) and link in spa_ported_views()


def model_actions(model):
    """
    Every action a permission may be granted for on ``model``: the four built-ins plus any custom
    actions declared in ``Meta.permissions``, which is where plugin-declared actions arrive.
    """
    label = f"{model._meta.app_label}.{model._meta.model_name}"
    custom = sorted(action.name for action in registry["model_actions"].get(label, ()))
    return [*RESERVED_ACTIONS, *custom]


def _list_view(model):
    """The view class registered as this model's list view, if any."""
    views = registry["views"].get(model._meta.app_label, {}).get(model._meta.model_name, [])
    for config in views:
        if not config["detail"] and config["name"] == "list":
            view = config["view"]
            return import_string(view) if isinstance(view, str) else view
    return None


def _object_actions(model, user):
    """
    The list-view actions this user may perform, resolved by the same code the Django template
    uses, so the two cannot disagree.
    """
    view_class = _list_view(model)
    if view_class is None or not hasattr(view_class, "get_permitted_actions"):
        return []

    view = view_class()
    permitted = {action.name for action in view.get_permitted_actions(user)}

    return [
        {
            "name": action.name,
            "label": force_str(action.label) if action.label else action.name,
            "multi": action.multi,
            "permitted": action.name in permitted,
        }
        for action in view_class.actions
    ]


def _detail_views(model):
    """
    The detail-page tabs registered for this model.

    Only the static half of each ``ViewTab`` is reported. ``visible`` and ``badge`` are callables
    evaluated against a specific instance, so their results belong on the retrieve response, not
    on a description of the model.
    """
    views = registry["views"].get(model._meta.app_label, {}).get(model._meta.model_name, [])
    tabs = []

    for config in views:
        if not config["detail"] or not config["name"]:
            continue
        view = import_string(config["view"]) if isinstance(config["view"], str) else config["view"]
        tab = getattr(view, "tab", None)
        if tab is None:
            continue

        try:
            legacy_url = get_action_url(model, action=config["name"], kwargs={"pk": 0})
        except NoReverseMatch:
            continue

        tabs.append(
            {
                "name": config["name"],
                "path": config["path"],
                "label": force_str(tab.label),
                "weight": tab.weight,
                "permission": tab.permission,
                # A pk of 0 stands in for the real one so the client can substitute; the SPA links
                # here until this model's tabs are ported.
                "legacy_url": legacy_url.replace("/0/", "/{pk}/"),
                "hide_if_empty": tab.hide_if_empty,
                # A tab whose visibility or badge is computed per object cannot be resolved from
                # model-level metadata alone; the client must read the retrieve response.
                "dynamic": tab.visible is not None or tab.badge is not None,
            }
        )

    return sorted(tabs, key=lambda tab: (tab["weight"], tab["label"]))


def _orderable_fields(serializer_class):
    """
    The values DRF's OrderingFilter will accept in ``?ordering=``.

    No view in the project sets ``ordering_fields``, so the filter falls back to the serializer's
    own fields. Anything else is dropped silently rather than rejected, so reporting a column as
    sortable when it is not would give the client a control that does nothing.
    """
    if serializer_class is None:
        return set()
    try:
        fields = serializer_class().fields
    except Exception:  # A serializer that cannot be built without context is simply not sortable.
        return set()
    return {name for name, field in fields.items() if not getattr(field, "write_only", False) and field.source != "*"}


def _columns(model, serializer_class=None):
    """
    The columns this model's table offers, which are shown by default, and which can be sorted.

    Read from an *instance* of the django-tables2 class, not from the class. The class carries
    only its declared columns; a plugin's ``register_table_column`` column and one column per
    custom field defined on the model are added in ``BaseTable.__init__`` as ``extra_columns``.
    Reading ``base_columns`` therefore reported neither, so a plugin could add a column to the
    Django table and it would silently never reach the SPA -- and no custom field ever did.

    The table class is also what ``tables.<TableName>.columns`` in the user's preferences refers
    to, so the SPA has to speak the same column ids for saved preferences to survive the port.
    """
    from coldfront.tables.utils import get_table_for_model

    table_class = get_table_for_model(model)
    if table_class is None:
        return [], None

    meta = table_class.Meta
    declared = tuple(getattr(meta, "fields", None) or ())
    # What `configure()` falls back to when the user has expressed no column preference. A column
    # added at instantiation is never in it, and should not be: the Django UI starts those hidden
    # and offers them in its column picker.
    default_columns = set(getattr(meta, "default_columns", None) or declared)
    exempt = set(getattr(table_class, "exempt_columns", ()))
    orderable = _orderable_fields(serializer_class)

    # Built over no rows: this describes the table rather than rendering one, and a queryset here
    # would cost a query per request to reach exactly the same columns.
    table = table_class([])

    columns = []
    # `.items()` yields every column in the table's own sequence, hidden ones included -- which is
    # what a client needs to offer a column picker. Iterating the container itself would yield
    # only the visible ones.
    for name, column in table.columns.items():
        if name in exempt:
            continue
        columns.append(
            {
                "id": name,
                "label": force_str(column.verbose_name or name),
                "default": name in default_columns,
                # Resolved against the table, so a table declared non-orderable reports no
                # sortable columns rather than advertising controls that do nothing.
                "ordering": name if column.orderable and name in orderable else None,
            }
        )

    return columns, table_class.__name__


def _features(model):
    """The optional behaviours this model opts into: changelog, comments, tags, custom fields, ..."""

    return sorted(feature for feature, test in registry["model_features"].items() if test(model))


def get_model_meta(model, user, serializer_class=None):
    """
    Describe ``model`` for a React client: what it is called, what this user may do with it, what
    its detail page and table look like, and whether the SPA has taken it over yet.
    """
    opts = model._meta

    try:
        list_url = get_action_url(model, action="list")
    except NoReverseMatch:
        list_url = None

    columns, table_name = _columns(model, serializer_class)

    return {
        "model": opts.label_lower,
        "app_label": opts.app_label,
        "model_name": opts.model_name,
        "verbose_name": force_str(opts.verbose_name),
        "verbose_name_plural": force_str(opts.verbose_name_plural),
        "permissions": {
            action: user.has_perm(get_permission_for_model(model, action)) for action in model_actions(model)
        },
        "actions": _object_actions(model, user),
        "views": _detail_views(model),
        "columns": columns,
        "table_name": table_name,
        "features": _features(model),
        "legacy_list_url": list_url,
        "ported": is_ported(model),
    }
