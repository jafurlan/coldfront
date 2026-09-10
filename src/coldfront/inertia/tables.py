# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Table serialization: a django-tables2 table as JSON rather than rendered HTML.

Columns in this codebase emit Bootstrap markup, which a React table cannot style, sort or
reuse. Every ColdFront column does however already implement ``value()`` -- the plaintext form
used for CSV export -- so a typed representation is mostly a matter of pairing that value with
the column's *kind*.

Dispatch is by column class through ``functools.singledispatch``. Anything unregistered falls
back to ``{"type": "html", ...}`` and React renders the server's markup verbatim. That keeps
the POC working for all ~21 column classes on day one while the typed ones land incrementally,
and it gives plugins an extension point: ``@serialize_cell.register`` for a custom column.

The HTML fallback is deliberate debt. It is fine for a proof of concept and must be paid down
before this is production: HTML in props cannot be sorted client-side, restyled by a theme, or
consumed by anything other than a browser.
"""

from functools import singledispatch

import django_tables2 as tables
from django.contrib.auth.models import AnonymousUser
from django.urls import reverse
from django.urls.exceptions import NoReverseMatch
from django.utils.encoding import force_str
from django.utils.translation import gettext_lazy as _

from coldfront.tables import columns
from coldfront.users.permissions import get_permission_for_model
from coldfront.views import get_action_url

__all__ = (
    "serialize_cell",
    "serialize_table",
)


def _raw_value(bound_column, record):
    """
    Resolve a column's underlying value, bypassing ``render()``.

    Typed serializers need the real object -- a ``date``, a ``Tag`` queryset, a choice value --
    not the string the column would have rendered.
    """
    accessor = bound_column.accessor
    try:
        return accessor.resolve(record, quiet=True)
    except (TypeError, AttributeError):
        return None


def _link_url(bound_column, record):
    """
    Return the URL a ``linkify=True`` column would have wrapped its cell in, or None.
    """
    link = getattr(bound_column.column, "link", None)
    if link is None:
        return None
    try:
        return link.compose_url(record=record, bound_column=bound_column)
    except (TypeError, AttributeError, NoReverseMatch):
        # compose_url() raises TypeError when the target has no get_absolute_url(), and the
        # reverse() underneath it can raise NoReverseMatch. Neither is worth failing a page over.
        return None


#
# Cell serializers
#


@singledispatch
def serialize_cell(column, bound_column, record, rendered) -> dict:
    """
    Return one table cell as typed data.

    Registered per column class. The base implementation is the HTML passthrough.

    Args:
        column: The ``Column`` instance (the singledispatch key).
        bound_column: The ``BoundColumn`` binding it to this table.
        record: The row's model instance.
        rendered: The column's own rendered output, used by the HTML fallback.
    """
    return {"type": "html", "html": force_str(rendered)}


@serialize_cell.register(tables.Column)
def _serialize_plain_cell(column, bound_column, record, rendered) -> dict:
    """
    Plain column: the value as text, plus a URL when the column is linkified.
    """
    value = _raw_value(bound_column, record)
    cell = {"type": "text", "value": None if value is None else force_str(value)}
    if url := _link_url(bound_column, record):
        cell["type"] = "link"
        cell["url"] = url
    return cell


@serialize_cell.register(columns.DateColumn)
def _serialize_date_cell(column, bound_column, record, rendered) -> dict:
    value = _raw_value(bound_column, record)
    if value is None:
        return {"type": "date", "value": None}
    # DateField gives a date (no .date()); DateTimeField gives a datetime that needs converting.
    date = value.date() if hasattr(value, "date") else value
    return {"type": "date", "value": date.isoformat(), "display": force_str(rendered)}


@serialize_cell.register(columns.DateTimeColumn)
def _serialize_datetime_cell(column, bound_column, record, rendered) -> dict:
    value = _raw_value(bound_column, record)
    if value is None:
        return {"type": "datetime", "value": None}
    return {"type": "datetime", "value": value.isoformat(), "display": force_str(rendered)}


@serialize_cell.register(columns.BooleanColumn)
def _serialize_boolean_cell(column, bound_column, record, rendered) -> dict:
    value = _raw_value(bound_column, record)
    return {"type": "boolean", "value": None if value is None else bool(value)}


@serialize_cell.register(columns.ChoiceFieldColumn)
def _serialize_choice_cell(column, bound_column, record, rendered) -> dict:
    """
    A static choice rendered as a coloured badge. Mirrors the colour resolution in
    ``ChoiceFieldColumn.render()``: an explicit ``color`` callable, else ``get_FOO_color()``.
    """
    value = _raw_value(bound_column, record)
    if value in column.empty_values:
        return {"type": "badge", "value": None, "color": None}

    if column.color:
        color = column.color(record)
    else:
        try:
            color = getattr(record, f"get_{bound_column.name}_color")() or column.DEFAULT_BG_COLOR
        except AttributeError:
            color = column.DEFAULT_BG_COLOR

    display = getattr(record, f"get_{bound_column.name}_display", None)
    return {
        "type": "badge",
        "value": force_str(display() if callable(display) else value),
        "color": color,
    }


@serialize_cell.register(columns.ColoredLabelColumn)
def _serialize_colored_label_cell(column, bound_column, record, rendered) -> dict:
    value = _raw_value(bound_column, record)
    if not value:
        return {"type": "badge", "value": None, "color": None}
    return {
        "type": "badge",
        "value": force_str(value),
        "color": getattr(value, "color", None),
        "url": value.get_absolute_url() if hasattr(value, "get_absolute_url") else None,
    }


@serialize_cell.register(columns.ColorColumn)
def _serialize_color_cell(column, bound_column, record, rendered) -> dict:
    value = _raw_value(bound_column, record)
    return {"type": "color", "value": None if value is None else force_str(value)}


@serialize_cell.register(columns.TagColumn)
def _serialize_tag_cell(column, bound_column, record, rendered) -> dict:
    value = _raw_value(bound_column, record)
    tags = value.all() if hasattr(value, "all") else (value or [])
    return {
        "type": "tags",
        "value": [{"name": tag.name, "slug": tag.slug, "color": tag.color} for tag in tags],
    }


@serialize_cell.register(columns.ContentTypeColumn)
def _serialize_content_type_cell(column, bound_column, record, rendered) -> dict:
    return {"type": "text", "value": force_str(rendered) if rendered else None}


@serialize_cell.register(columns.LinkedCountColumn)
def _serialize_linked_count_cell(column, bound_column, record, rendered) -> dict:
    """
    A count of related objects, linking to the filtered list of them.

    The URL is built by the column's own ``render()``; rather than duplicate that logic here we
    reuse the count and let React link it through the column's ``url`` metadata.
    """
    value = _raw_value(bound_column, record)
    return {"type": "count", "value": value if value is not None else column.default}


@serialize_cell.register(columns.BytesColumn)
def _serialize_bytes_cell(column, bound_column, record, rendered) -> dict:
    value = _raw_value(bound_column, record)
    return {"type": "bytes", "value": value, "display": force_str(rendered)}


@serialize_cell.register(columns.ChoicesColumn)
@serialize_cell.register(columns.ArrayColumn)
def _serialize_multivalue_cell(column, bound_column, record, rendered) -> dict:
    """
    Multi-valued columns. The rendered form already applies ``max_items`` truncation, so the
    plain text is the honest representation of what the server chose to show.
    """
    return {"type": "text", "value": force_str(rendered) if rendered else None}


#
# Table serialization
#


def _serialize_column(bound_column, order_by_field: str) -> dict:
    """
    Return a column header: its label plus the query parameter that toggles its ordering.
    """
    order_by_alias = bound_column.order_by_alias
    return {
        "name": bound_column.name,
        "label": bound_column.verbose_name,
        "orderable": bool(bound_column.orderable),
        "is_ordered": bool(bound_column.is_ordered),
        "direction": ("desc" if order_by_alias.is_descending else "asc") if bound_column.is_ordered else None,
        # The value to send as ?<order_by_field>= to sort by this column next.
        "order_by": str(order_by_alias.next),
        "order_by_field": order_by_field,
    }


def _serialize_row_actions(table, record, request, return_url) -> list[dict]:
    """
    Return the per-row edit/delete/changelog links as data.

    Reproduces the permission filtering in ``ActionsColumn.render()`` without its Bootstrap
    dropdown markup, so React can present the same actions in whatever shape it likes.
    """
    column = table.base_columns.get("actions")
    if not isinstance(column, columns.ActionsColumn):
        return []

    model = table.Meta.model
    if not isinstance(record, model) or not getattr(record, "pk", None):
        # Dummy rows (placeholders standing in for real objects) have no actions.
        return []

    user = getattr(request, "user", AnonymousUser())
    actions = []
    for name, attrs in column.actions.items():
        if attrs.permission is not None and not user.has_perm(get_permission_for_model(model, attrs.permission)):
            continue
        try:
            url = get_action_url(model, action=name, kwargs={"pk": record.pk})
        except Exception:
            continue
        actions.append(
            {
                "name": name,
                "title": attrs.title,
                "icon": attrs.icon,
                "color": attrs.css_class,
                "url": url,
                "return_url": return_url,
            }
        )
    return actions


def _serialize_row_extra_buttons(table, record, request) -> str:
    """
    Render an ``ActionsColumn``'s ``extra_buttons``, if the table defines any.

    These are context-specific links -- allocation approve/deny/activate, for instance -- built
    from a callable or template string the table owns. There is no data contract for them yet,
    so the POC passes the markup through. They are plain anchors, so they work without the
    Bootstrap JS the React layout does not load.
    """
    column = table.base_columns.get("actions")
    extra = getattr(column, "extra_buttons", None)
    if not extra or not callable(extra):
        return ""
    user = getattr(request, "user", AnonymousUser())
    return force_str(extra(record, user, request))


def serialize_table(table, request, return_url=None) -> dict:
    """
    Return a configured table as page props.

    ``table.configure(request)`` must already have run (``TableMixin.get_table()`` does it), so
    column selection, ordering and pagination all reflect the user's saved preferences here
    exactly as they do in the Django-template UI.

    Args:
        table: The configured django-tables2 table.
        request: The current request.
        return_url: Where row actions should return the user to.
    """
    order_by_field = table.prefixed_order_by_field

    # Selection checkboxes and the actions dropdown are rendered by React from the data below,
    # not as cells, so they are excluded from the column list.
    exempt = set(getattr(table, "exempt_columns", ()))
    bound_columns = [column for column in table.columns if column.visible and column.name not in exempt]

    rows = []
    for row in table.paginated_rows:
        record = row.record
        cells = {}
        for bound_column in bound_columns:
            rendered = row.get_cell(bound_column.name)
            cells[bound_column.name] = serialize_cell(bound_column.column, bound_column, record, rendered)

        rows.append(
            {
                "pk": getattr(record, "pk", None),
                "url": record.get_absolute_url() if hasattr(record, "get_absolute_url") else None,
                "cells": cells,
                "actions": _serialize_row_actions(table, record, request, return_url),
                "extra_buttons_html": _serialize_row_extra_buttons(table, record, request),
            }
        )

    props = {
        "name": table.name,
        "columns": [_serialize_column(column, order_by_field) for column in bound_columns],
        # ``available_columns`` is what the user could add; ``selected_columns`` is what is shown.
        # Both are needed to render a column picker, and django-tables2 keeps them separate.
        "available_columns": [{"name": name, "label": label} for name, label in table.available_columns],
        "selected_columns": [{"name": name, "label": label} for name, label in table.selected_columns],
        "rows": rows,
        "ordering": list(table.order_by or []),
        "empty_text": table.empty_text or _("No results found"),
        "params": {
            "order_by": order_by_field,
            "page": table.prefixed_page_field,
            "per_page": table.prefixed_per_page_field,
        },
        # Unlike ordering and pagination, column selection is not a query parameter:
        # ``BaseTable.configure()`` reads it only from the saved user preference. So the client
        # changes it the same way the Django UI does -- PATCH the user-config API, then reload.
        "config_url": reverse("users-api:userconfig-list"),
        "config_root": f"tables.{table.name}",
    }

    page = getattr(table, "page", None)
    if page is not None:
        paginator = page.paginator
        props["pagination"] = {
            "count": paginator.count,
            "num_pages": paginator.num_pages,
            "page": page.number,
            "per_page": paginator.per_page,
            "has_previous": page.has_previous(),
            "has_next": page.has_next(),
            "page_lengths": list(paginator.get_page_lengths()),
            # False marks a gap in the sequence (… between page numbers).
            "smart_pages": [p if p else None for p in page.smart_pages()],
        }
    else:
        props["pagination"] = None

    return props
