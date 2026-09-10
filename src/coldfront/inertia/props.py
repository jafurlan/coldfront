# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Page props: the JSON contract between a ColdFront view and its React component.

The design goal is that a plugin author gets a working React page without writing any
JavaScript. That is only possible if the props are *generic* -- describing the model, its
table, its form and its permitted actions -- rather than hand-shaped per page. Everything in
this module therefore derives from metadata the codebase already declares: the model ``_meta``,
the registered views, the ``ObjectAction`` classes and the DRF serializers.

Values are emitted through ``ColdFrontInertiaJsonEncoder``, so lazy translation strings,
dates, ``Decimal`` and ``Money`` may all be passed through untouched.
"""

from django.core.exceptions import ObjectDoesNotExist
from django.urls.exceptions import NoReverseMatch
from django.utils.encoding import force_str
from django.utils.module_loading import import_string
from django.utils.translation import gettext_lazy as _

from coldfront.api.exceptions import SerializerNotFound
from coldfront.api.utils import get_serializer_for_model
from coldfront.registry import registry
from coldfront.views import get_action_url

__all__ = (
    "component_for",
    "serialize_actions",
    "serialize_breadcrumbs",
    "serialize_model",
    "serialize_object",
    "serialize_tabs",
)


def component_for(model, kind: str) -> str:
    """
    Return the component name a view should ask for.

    The name is ``"<app_label>/<model_name>/<Kind>"``. The client tries that first and falls
    back to ``"Generic/<Kind>"``, so a first-party or plugin page only has to exist when the
    generic screen is not good enough. This is what makes "no JavaScript required" the default
    rather than the exception.

    Args:
        model: The model class the view operates on.
        kind: ``"List"``, ``"Detail"`` or ``"Edit"``.
    """
    opts = model._meta
    return f"{opts.app_label}/{opts.model_name}/{kind}"


def serialize_model(model) -> dict:
    """
    Return the model metadata React needs to label and link a generic page.
    """
    opts = model._meta
    props = {
        "app_label": opts.app_label,
        "model_name": opts.model_name,
        "label": opts.label_lower,
        "verbose_name": opts.verbose_name,
        "verbose_name_plural": opts.verbose_name_plural,
        "list_url": None,
        "add_url": None,
    }
    for key, action in (("list_url", "list"), ("add_url", "add")):
        try:
            props[key] = get_action_url(model, action=action)
        except NoReverseMatch:
            pass
    return props


def serialize_object(instance, request=None, serializer=None, nested=False) -> dict:
    """
    Return the object as a dict, reusing the REST API serializer for the model.

    Reusing the DRF serializer means there is exactly one definition of "what an Allocation
    looks like as JSON" rather than a second one that drifts. Models without a serializer --
    every plugin model, since the lookup path lives under ``coldfront.<app_label>`` -- fall back
    to a representation built from the model's own fields, so the generic detail page shows the
    record rather than just its name.

    Args:
        instance: The model instance to serialize.
        request: The current request, needed by the serializer's hyperlinked URL fields.
        serializer: An explicit serializer class, overriding lookup by model.
        nested: Serialize using the serializer's ``brief_fields`` only.
    """
    if instance.pk is None:
        # An unsaved instance -- what ObjectEditView.get_object() returns when adding. Related
        # managers raise on a pk-less instance, so there is nothing to serialize beyond the fact
        # that this is a new object; the Edit page keys off a null id.
        return {"id": None, "display": None, "display_url": None}

    serializer_class = serializer
    if serializer_class is None:
        try:
            serializer_class = get_serializer_for_model(instance)
        except SerializerNotFound:
            return _serialize_object_fallback(instance, nested=nested)

    data = serializer_class(instance, nested=nested, context={"request": request}).data
    # DRF returns OrderedDict / ReturnDict; json.dumps handles those, but a plain dict keeps
    # the prop payload predictable for tests.
    return dict(data)


# Plumbing rather than content. Custom field values get their own rows in the Django detail
# template, and dumping the raw JSON blob as one attribute shows a reader nothing usable.
FALLBACK_EXCLUDED_FIELDS = frozenset({"custom_field_data"})


def _serialize_field_value(instance, field):
    """
    Return one concrete model field's value in the shape the generic detail page renders.
    """
    if field.is_relation:
        try:
            related = getattr(instance, field.name, None)
        except ObjectDoesNotExist:
            # A nullable relation whose target has been deleted out from under it.
            return None
        # The same {display, display_url} shape a nested serializer produces, so that
        # ``Generic/Detail`` renders the related object as a link rather than a repr.
        return None if related is None else _serialize_object_fallback(related, nested=True)

    if field.choices:
        # The label the user picked, not the value stored for it.
        getter = getattr(instance, f"get_{field.name}_display", None)
        if getter is not None:
            return force_str(getter())

    value = field.value_from_object(instance)
    if value is None or isinstance(value, (bool, int, float, str, dict, list)):
        return value
    # Same tail as serialize_extra(): dates pass through to the encoder, everything else
    # (FieldFile, Decimal, Money) becomes its string form rather than failing the page.
    return value if hasattr(value, "isoformat") else force_str(value)


def _serialize_object_fallback(instance, nested=False) -> dict:
    """
    Representation for a model with no REST API serializer, built from its fields.

    Every plugin model lands here. ``get_serializer_for_model()`` looks for
    ``coldfront.<app_label>.api.serializers.<Model>Serializer``, a path an out-of-tree plugin
    cannot occupy, so this is not a rare edge case -- it is what the generic detail page renders
    for any model ColdFront does not ship an API for. Returning only the identity keys left that
    page showing an empty Record card, because those are exactly the keys the page treats as
    already-shown header content.

    Fields come straight off ``_meta``, which keeps the promise that a plugin gets a usable
    detail page with no JavaScript *and* no serializer. Many-to-many fields are deliberately
    left out: each costs a query, and the DRF path does not include them by default either.

    Args:
        instance: The model instance to serialize.
        nested: Return only the identity keys, for an object referenced from another page.
    """
    props = {
        "id": instance.pk,
        "display": force_str(instance),
        "display_url": None,
    }
    if hasattr(instance, "get_absolute_url"):
        try:
            props["display_url"] = instance.get_absolute_url()
        except NoReverseMatch:
            pass

    if nested:
        # A nested value renders as a single link, so its own attributes would be noise.
        return props

    for field in instance._meta.fields:
        if field.primary_key or field.name in props or field.name in FALLBACK_EXCLUDED_FIELDS:
            continue
        props[field.name] = _serialize_field_value(instance, field)

    return props


def serialize_actions(actions, target, request, return_url=None, parent=None) -> list[dict]:
    """
    Return the buttons a user may act on, as data instead of rendered HTML.

    ``ObjectAction`` already carries everything needed (``name``, ``label``, ``multi`` and a
    ``get_url()`` that resolves against the registered views), so this is a straight
    projection. Permission filtering has already happened in ``ActionsMixin`` -- an action
    reaching here is one the user is allowed to perform.

    Args:
        actions: ObjectAction subclasses, from ``get_permitted_actions()``.
        target: The instance (detail views) or model class (list views) the actions apply to.
        request: The current request.
        return_url: Where the action should send the user back to when it completes.
        parent: The parent object on a child-objects view, for actions routed through it.
    """
    if target is None:
        # There is nothing for a button to act on. This is a page whose record does not exist --
        # an allocation with no storage quota, say -- and it is the same conclusion the Django
        # template reaches with the `{% if storage_quota %}` guard around its button group.
        return []

    serialized = []
    for action in actions:
        url = action.get_url_for(target, parent)
        if url is None:
            # No URL registered for this action on this model; nothing to render.
            continue
        serialized.append(
            {
                "name": action.name,
                "label": action.label,
                "url": url,
                "multi": action.multi,
                "return_url": return_url,
            }
        )
    return serialized


#: The synthetic tab standing for the object's own page. Mirrored in ObjectHeader.tsx.
DETAIL_TAB = "__detail__"


def _load_view(config):
    """Return the view class for a registry entry, which may hold a class or a dotted path."""
    return import_string(config["view"]) if type(config["view"]) is str else config["view"]


def renders_react(view) -> bool:
    """
    Whether a registered view answers with an Inertia page.

    Guarded with ``getattr`` because not every registered view is a ColdFront ``BaseView`` --
    the changelog and comments tabs are plain Django ``View`` subclasses, and those are exactly
    the ones a client-side visit must not be used for.
    """
    check = getattr(view, "renders_react", None)
    return bool(check and check())


def _detail_tab(instance, active_tab) -> dict | None:
    """
    The object's own page, as the tab that leads the strip.

    ``model_view_tabs`` leaves this to the surrounding template, but the React header renders one
    list, so the server describes all of it -- including whether the target is a React page.
    """
    if not hasattr(instance, "get_absolute_url"):
        return None
    try:
        url = instance.get_absolute_url()
    except NoReverseMatch:
        return None

    opts = instance._meta
    view = None
    for config in registry["views"].get(opts.app_label, {}).get(opts.model_name, []):
        # The detail view is the one registered with no action name.
        if config["name"] == "" and config["detail"]:
            view = _load_view(config)
            break

    return {
        "name": DETAIL_TAB,
        "url": url,
        "label": _("Detail"),
        "badge": None,
        "weight": 0,
        # Every tab view sets context["tab"]; only the object's own page leaves it None.
        "is_active": active_tab is None,
        "inertia": renders_react(view),
    }


def serialize_tabs(instance, request, active_tab=None) -> list[dict]:
    """
    Return the object's tabs -- a port of the ``model_view_tabs`` template tag.

    Tabs come from ``@register_model_view``, which is also how a plugin adds a tab to a core
    model. Because routing stays in Django there is no client-side route registry, so two
    plugins cannot collide and ordering stays deterministic (by tab weight).

    Args:
        instance: The object being viewed.
        request: The current request.
        active_tab: The ``ViewTab`` for the current view, if any.
    """
    opts = instance._meta
    try:
        views = registry["views"][opts.app_label][opts.model_name]
    except KeyError:
        return []

    user = request.user
    tabs = []

    for config in views:
        view = _load_view(config)
        tab = getattr(view, "tab", None)
        if tab is None:
            continue
        if tab.permission and not user.has_perm(tab.permission):
            continue

        attrs = tab.render(instance)
        if not attrs:
            continue

        try:
            url = get_action_url(instance, action=config["name"], kwargs={"pk": instance.pk})
        except NoReverseMatch:
            # No URL registered for this view; skip it as the template tag does.
            continue

        tabs.append(
            {
                "name": config["name"],
                "url": url,
                "label": attrs["label"],
                "badge": attrs["badge"],
                "weight": attrs["weight"],
                "is_active": bool(active_tab) and active_tab is tab,
                # Lets the client pick a client-side visit over a full page load per target.
                "inertia": renders_react(view),
            }
        )

    tabs = sorted(tabs, key=lambda tab: tab["weight"])

    # Prepended rather than sorted in, so the object's own page always leads regardless of what
    # weight a plugin gives its tab.
    detail = _detail_tab(instance, active_tab)
    return [detail, *tabs] if detail else tabs


def serialize_breadcrumbs(instance) -> list[dict]:
    """
    Return the trail leading to an object: its list view, then the object itself.

    Mirrors the ``breadcrumbs`` block in ``generic/object.html``. Views that need a deeper
    trail (a child object under its parent, say) override ``get_breadcrumbs()``.
    """
    opts = instance._meta
    crumbs = []

    try:
        crumbs.append(
            {
                "label": opts.verbose_name_plural,
                "url": get_action_url(instance, action="list"),
            }
        )
    except NoReverseMatch:
        pass

    crumbs.append({"label": force_str(instance), "url": None})
    return crumbs
