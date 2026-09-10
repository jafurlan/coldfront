# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.urls.exceptions import NoReverseMatch
from django.utils.translation import gettext_lazy as _

from coldfront.core.models import ObjectType

from .utils import get_action_url

__all__ = (
    "AddObject",
    "BulkExport",
    "EditObject",
    "ObjectAction",
)


class ObjectAction:
    """
    Base class for single- and multi-object operations.

    Params:
        name: The action name appended to the module for view resolution
        transition: The transition name if this action is associated with a workflow
        label: Human-friendly label for the rendered button
        multi: Set to True if this action is performed by selecting multiple objects (i.e. using a table)
        permissions_required: The set of permissions a user must have to perform the action
        url_kwargs: The set of URL keyword arguments to pass when resolving the view's URL
    """

    name = ""
    transition = None
    label = None
    multi = False
    permissions_required = set()
    url_kwargs = []

    @classmethod
    def get_url(cls, obj):
        kwargs = {kwarg: getattr(obj, kwarg) for kwarg in cls.url_kwargs}
        try:
            return get_action_url(obj, action=cls.name, kwargs=kwargs)
        except NoReverseMatch:
            return

    @classmethod
    def get_url_for(cls, target, parent=None):
        """
        Return this action's URL, given what it acts on and (on a child tab) the parent object.

        Most actions resolve from the target alone, so this just defers to ``get_url()``. An
        action whose route is scoped to the parent -- unlinking a project's publications, say --
        overrides this instead of ``get_url()``, because the parent is the only place its pk
        can come from.

        Args:
            target: The instance or model class the action applies to.
            parent: The parent object, on a child-objects view.
        """
        return cls.get_url(target)

    @classmethod
    def get_url_params(cls, context):
        request = context["request"]
        params = request.GET.copy()
        if "return_url" in context:
            params["return_url"] = context["return_url"]
        return params


class AddObject(ObjectAction):
    """
    Create a new object.
    """

    name = "add"
    label = _("Add")
    permissions_required = {"add"}


class EditObject(ObjectAction):
    """
    Edit a single object.
    """

    name = "edit"
    label = _("Edit")
    permissions_required = {"change"}
    url_kwargs = ["pk"]


class BulkExport(ObjectAction):
    """
    Export multiple objects at once.
    """

    name = "export"
    label = _("Export")
    permissions_required = {"view"}

    @classmethod
    def get_context(cls, context, model):
        object_type = ObjectType.objects.get_for_model(model)

        # Determine if the "all data" export returns CSV or YAML
        data_format = "YAML" if hasattr(object_type.model_class(), "to_yaml") else "CSV"

        return {
            "object_type": object_type,
            "url_params": context["request"].GET.urlencode() if context["request"].GET else "",
            "data_format": data_format,
        }
