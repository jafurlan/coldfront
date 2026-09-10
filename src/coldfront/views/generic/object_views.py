# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

import logging

from django.contrib import messages
from django.db import router, transaction
from django.shortcuts import redirect
from django.urls import reverse
from django.utils.html import escape, format_html
from django.utils.translation import gettext_lazy as _

from coldfront.exceptions import AbortRequest, PermissionsViolation
from coldfront.forms import ColdFrontModelForm
from coldfront.tables import get_table_configs
from coldfront.users.permissions import get_permission_for_model
from coldfront.utils.forms import restrict_form_fields
from coldfront.utils.querydict import normalize_querydict, prepare_cloned_fields
from coldfront.utils.request import safe_for_redirect
from coldfront.views.mixins import GetReturnURLMixin
from coldfront.views.object_actions import EditObject

from .base import BaseObjectView
from .mixins import ActionsMixin, TableMixin

__all__ = (
    "ObjectEditView",
    "ObjectView",
    "ObjectChildrenView",
)


class ObjectView(ActionsMixin, BaseObjectView):
    """
    Retrieve a single object for display.

    Note: If `template_name` is not specified, it will be determined automatically based on the queryset model.

    Attributes:
        tab: A ViewTab instance for the view
        actions: An iterable of ObjectAction subclasses (see ActionsMixin)
    """

    tab = None
    actions = (EditObject,)
    component_kind = "Detail"

    def get_required_permission(self):
        return get_permission_for_model(self.queryset.model, "view")

    def get_template_name(self):
        """
        Return self.template_name if defined. Otherwise, dynamically resolve the template name using the queryset
        model's `app_label` and `model_name`.
        """
        if self.template_name is not None:
            return self.template_name
        model_opts = self.queryset.model._meta
        return f"{model_opts.app_label}/{model_opts.model_name}.html"

    #
    # Request handlers
    #

    def get(self, request, **kwargs):
        """
        GET request handler. `*args` and `**kwargs` are passed to identify the object being queried.

        Args:
            request: The current request
        """
        instance = self.get_object(**kwargs)
        actions = self.get_permitted_actions(request.user, model=instance)

        return self.render_page(
            request,
            {
                "object": instance,
                "actions": actions,
                "tab": self.tab,
                **self.get_extra_context(request, instance),
            },
        )


class ObjectEditView(GetReturnURLMixin, BaseObjectView):
    """
    Create or edit a single object.

    Attributes:
        form: The form used to create or edit the object
    """

    template_name = "generic/object_edit.html"
    form = None
    form_component_name = "form"
    component_kind = "Edit"

    def dispatch(self, request, *args, **kwargs):
        # Determine required permission based on whether we are editing an existing object
        self._permission_action = "change" if kwargs else "add"

        return super().dispatch(request, *args, **kwargs)

    def get_required_permission(self):
        # self._permission_action is set by dispatch() to either "add" or "change" depending on whether
        # we are modifying an existing object or creating a new one.
        return get_permission_for_model(self.queryset.model, self._permission_action)

    def get_object(self, **kwargs):
        """
        Return an object for editing. If no keyword arguments have been specified, this will be a new instance.
        """
        if not kwargs:
            # We're creating a new object
            return self.queryset.model()
        return super().get_object(**kwargs)

    def alter_object(self, obj, request, url_args, url_kwargs):
        """
        Provides a hook for views to modify an object before it is processed. For example, a parent object can be
        defined given some parameter from the request URL.

        Args:
            obj: The object being edited
            request: The current request
            url_args: URL path args
            url_kwargs: URL path kwargs
        """
        return obj

    def get_extra_addanother_params(self, request):
        """
        Return a dictionary of extra parameters to use on the Add Another button.
        """
        return {}

    def alter_form(self, form, request, obj):
        """
        Provides a hook for views to modify the form after it is created but
        before it is rendered or validated. For example, fields can be disabled
        based on the object's state.

        Args:
            form: The form being processed
            request: The current request
            obj: The object being edited
        """
        pass

    #
    # Request handlers
    #

    def get(self, request, *args, **kwargs):
        """
        GET request handler.

        Args:
            request: The current request
        """
        obj = self.get_object(**kwargs)
        obj = self.alter_object(obj, request, args, kwargs)
        model = self.queryset.model

        initial_data = normalize_querydict(request.GET)
        form_prefix = "quickadd" if request.GET.get("_quickadd") else None
        if issubclass(self.form, ColdFrontModelForm):
            form = self.form(instance=obj, initial=initial_data, prefix=form_prefix, user=request.user)
        else:
            form = self.form(instance=obj, initial=initial_data, prefix=form_prefix)

        restrict_form_fields(form, request.user)
        self.alter_form(form, request, obj)

        context = {
            "model": model,
            "object": obj,
            "form": form,
        }

        return self.render_page(
            request,
            {
                **context,
                "return_url": self.get_return_url(request, obj),
                "prerequisite_model": self.get_prerequisite_model(),
                **self.get_extra_context(request, obj),
            },
        )

    def post(self, request, *args, **kwargs):
        """
        POST request handler.

        Args:
            request: The current request
        """
        logger = logging.getLogger("coldfront.views.ObjectEditView")
        obj = self.get_object(**kwargs)
        model = self.queryset.model

        # Take a snapshot for change logging (if editing an existing object)
        if obj.pk and hasattr(obj, "snapshot"):
            obj.snapshot()

        obj = self.alter_object(obj, request, args, kwargs)

        form_prefix = "quickadd" if request.GET.get("_quickadd") else None
        if issubclass(self.form, ColdFrontModelForm):
            form = self.form(
                data=request.POST, files=request.FILES, instance=obj, prefix=form_prefix, user=request.user
            )
        else:
            form = self.form(data=request.POST, files=request.FILES, instance=obj, prefix=form_prefix)

        restrict_form_fields(form, request.user)
        self.alter_form(form, request, obj)

        if form.is_valid():
            logger.debug("Form validation was successful")

            # Record changelog message (if any)
            obj._changelog_message = form.cleaned_data.pop("changelog_message", "")

            try:
                with transaction.atomic(using=router.db_for_write(model)):
                    object_created = form.instance.pk is None
                    obj = form.save()

                    # Check that the new object conforms with any assigned object-level permissions
                    if not self.queryset.filter(pk=obj.pk).exists():
                        raise PermissionsViolation()

                msg = "{} {}".format(
                    "Created" if object_created else "Modified", self.queryset.model._meta.verbose_name
                )
                logger.info(f"{msg} {obj} (PK: {obj.pk})")
                if hasattr(obj, "get_absolute_url"):
                    msg = format_html('{} <a href="{}">{}</a>', msg, obj.get_absolute_url(), escape(obj))
                else:
                    msg = f"{msg} {obj}"
                messages.success(request, msg)

                # If adding another object, redirect back to the edit form
                if "_addanother" in request.POST:
                    redirect_url = request.path

                    # If cloning is supported, pre-populate a new instance of the form
                    params = prepare_cloned_fields(obj)
                    params.update(self.get_extra_addanother_params(request))
                    if params:
                        if "return_url" in request.GET:
                            params["return_url"] = request.GET.get("return_url")
                        redirect_url += f"?{params.urlencode()}"
                        if not safe_for_redirect(redirect_url):
                            redirect_url = reverse("home")

                    return redirect(redirect_url)

                return_url = self.get_return_url(request, obj)

                return redirect(return_url)

            except (AbortRequest, PermissionsViolation) as e:
                logger.debug(e.message)
                form.add_error(None, e.message)

        else:
            logger.debug("Form validation failed")

        context = {
            "model": model,
            "object": obj,
            "form": form,
            "return_url": self.get_return_url(request, obj),
            **self.get_extra_context(request, obj),
        }

        return self.render_page(request, context)


class ObjectChildrenView(ObjectView, ActionsMixin, TableMixin):
    """
    Display a table of child objects associated with the parent object. For example, ColdFront uses this to display
    the set of allocations for a project.

    Attributes:
        child_model: The model class which represents the child objects
        table: The django-tables2 Table class used to render the child objects list
        filterset: A django-filter FilterSet that is applied to the queryset
        filterset_form: The form class used to render filter options
        actions: An iterable of ObjectAction subclasses (see ActionsMixin)
    """

    child_model = None
    table = None
    filterset = None
    filterset_form = None
    actions = (EditObject,)
    template_name = "generic/object_children.html"
    component_kind = "Children"

    def get_children(self, request, parent):
        """
        Return a QuerySet of child objects.

        Args:
            request: The current request
            parent: The parent object
        """
        raise NotImplementedError(
            _("{class_name} must implement get_children()").format(class_name=self.__class__.__name__)
        )

    def prep_table_data(self, request, queryset, parent):
        """
        Provides a hook for subclassed views to modify data before initializing the table.

        Args:
            request: The current request
            queryset: The filtered queryset of child objects
            parent: The parent object
        """
        return queryset

    #
    # Request handlers
    #

    def get(self, request, *args, **kwargs):
        """
        GET handler for rendering child objects.
        """
        instance = self.get_object(**kwargs)
        child_objects = self.get_children(request, instance)

        if self.filterset:
            child_objects = self.filterset(request.GET, child_objects, request=request).qs

        # Determine the available actions
        actions = self.get_permitted_actions(request.user, model=self.child_model)
        has_table_actions = any(action.multi for action in actions)

        table_data = self.prep_table_data(request, child_objects, instance)
        table = self.get_table(table_data, request, has_table_actions)

        return self.render_page(
            request,
            {
                "object": instance,
                "model": self.child_model,
                "child_model": self.child_model,
                "base_template": f"{instance._meta.app_label}/{instance._meta.model_name}.html",
                "table": table,
                "table_config": f"{table.name}_config",
                "table_configs": get_table_configs(table, request.user),
                "filter_form": self.filterset_form(request.GET) if self.filterset_form else None,
                "actions": actions,
                "tab": self.tab,
                "return_url": request.get_full_path(),
                **self.get_extra_context(request, instance),
            },
        )
