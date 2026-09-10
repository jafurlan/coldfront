# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The forms the SPA can render and submit, and what each one does when it is saved.

This replaces `register_model_view` for the one purpose the SPA had for it. The server-rendered UI
registered eight view classes per model -- list, detail, add, edit, delete, and three bulk views --
because each of them rendered a page. The SPA renders its own pages; what it cannot do for itself
is derive a form. `AllocationBaseForm` builds fields from the selected resource's JSON Schema plus
each extension's `requestable_fields`, gates properties behind `requiredAction` permissions, and
disables a related field when its FK target is unset. That derivation stays on the server, and this
is the whole of what the server has to say about it.

A spec is four facts: which form class, what to fill in before it is bound, and -- for the views
that are workflow transitions rather than plain saves -- which transition to run afterwards.
"""

from dataclasses import dataclass
from typing import Callable, Optional

from coldfront.ras import flows
from coldfront.ras import forms as ras_forms
from coldfront.ras.models import Allocation, Project

__all__ = ("FormSpec", "get_form_spec", "register_form", "registered_forms")


@dataclass(frozen=True)
class FormSpec:
    #: The name the client asks for: `add`, `edit`, `request`.
    name: str
    form: type
    #: Fills in what the form does not ask for. `ProjectForm` has no owner field, so a project
    #: saved without this has none and fails model validation.
    prepare: Optional[Callable] = None
    #: For a form whose save is a workflow transition. Saving without running it produces a record
    #: that looks right while no signal fires and no plugin callback runs.
    flow: Optional[type] = None
    transition: Optional[str] = None


_FORMS: dict[tuple[str, str], FormSpec] = {}


def register_form(model, spec):
    _FORMS[(model._meta.label_lower, spec.name)] = spec


def get_form_spec(model, name):
    return _FORMS.get((model._meta.label_lower, name))


def registered_forms(model):
    """The form names this model offers, which is what a client may ask for."""
    return sorted(name for label, name in _FORMS if label == model._meta.label_lower)


def _own(obj, request):
    """Whoever is asking owns what they create."""
    if obj.pk is None and request is not None:
        obj.owner = request.user
    return obj


register_form(Project, FormSpec(name="add", form=ras_forms.ProjectForm, prepare=_own))
register_form(Project, FormSpec(name="edit", form=ras_forms.ProjectForm, prepare=_own))

register_form(Allocation, FormSpec(name="add", form=ras_forms.AllocationForm, prepare=_own))
register_form(Allocation, FormSpec(name="edit", form=ras_forms.AllocationForm, prepare=_own))
register_form(
    Allocation,
    FormSpec(
        name="request",
        form=ras_forms.AllocationRequestForm,
        prepare=_own,
        flow=flows.AllocationStatusFlow,
        transition="request",
    ),
)
