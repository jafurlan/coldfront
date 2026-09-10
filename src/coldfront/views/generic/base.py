# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.apps import apps
from django.core.exceptions import ImproperlyConfigured
from django.shortcuts import get_object_or_404, render
from django.views.generic import View

from coldfront.auth.mixins import ObjectPermissionRequiredMixin

__all__ = (
    "BaseObjectView",
    "BaseMultiObjectView",
)


class BaseView(View):
    """
    Base class for all generic views

    Attributes:
        queryset: Django QuerySet from which the object(s) will be fetched
        template_name: The name of the HTML template file to render
        inertia: Set True to render this view as a React page instead of a Django template
        component: The React component name, overriding the default derived from the model
        component_kind: "List", "Detail" or "Edit"; set by each generic subclass
        component_model: The model the component name derives from, when it is not the view's own
    """

    queryset = None
    template_name = None

    # Inertia opt-in. A view renders its Django template until one of `inertia` or `component`
    # is set, so the React frontend can be adopted a view at a time with no risk to the rest.
    inertia = False
    component = None
    component_kind = None
    # Set only by a view whose page is about a *related* record -- an allocation's storage quota,
    # shown as a tab of the allocation. Without it that tab would ask for the same component name
    # as the allocation's own detail page, and a bespoke component written for one would silently
    # render for the other.
    component_model = None

    def get_prerequisite_model(self):
        """
        Return any prerequisite model that must be created prior to creating
        an instance of the current model.
        """
        if not self.queryset.exists():
            for prereq in getattr(self.queryset.model, "prerequisite_models", []):
                model = apps.get_model(prereq)
                if not model.objects.exists():
                    return model

    #
    # Rendering
    #

    def get_component(self):
        """
        Return the React component name for this view, or None to render the Django template.

        When `inertia` is set but no explicit `component` is given, the name is derived from the
        model as "<app_label>/<model_name>/<Kind>". The client falls back to "Generic/<Kind>"
        when no such component exists, which is what lets a plugin register a model, table and
        filterset and get a working React page without writing any JavaScript.
        """
        if not self.renders_react():
            return None
        if self.component:
            return self.component

        from coldfront.inertia.props import component_for

        return component_for(self.component_model or self.queryset.model, self.component_kind)

    @classmethod
    def renders_react(cls) -> bool:
        """
        Whether this view answers with an Inertia page rather than a Django template.

        Answerable from the class alone, which is what lets *other* pages ask the question about
        a view they only hold a reference to -- the tab strip needs it to decide between a
        client-side visit and a full page load for each of its targets.
        """
        return bool(cls.component or (cls.inertia and cls.component_kind))

    def get_props(self, request, context):
        """
        Convert a view's template context into Inertia page props.

        The well-known keys produced by the generic views are serialized by type; anything a
        subclass added through `get_extra_context()` is passed through `serialize_extra()`.

        Args:
            request: The current request
            context: The context dict the view would have rendered its template with
        """
        from coldfront.inertia.context import serialize_context

        return serialize_context(
            context,
            request,
            actions_target=self.get_actions_target(context),
            page_kind=self.component_kind,
        )

    def get_actions_target(self, context):
        """
        Return the object or model that the view's `actions` apply to.

        List views and child-object views act on a model ("model" is the child model in the
        latter case); detail views act on the object itself. A view showing a *related* record
        in one of an object's tabs sets "record", and its buttons act on that -- which is the
        same thing its Django template says by passing the related object to `action_buttons`
        rather than the page's `object`. The key is read with `in` rather than `get()` because
        a missing record is meaningful: there is then no target, and no buttons.
        """
        if "record" in context:
            return context["record"]
        return context.get("model") or context.get("object")

    def render_page(self, request, context, template_name=None):
        """
        Render the view, as either a React page or the Django template.

        This is the entire migration surface: generic views call this instead of `render()`, and
        which UI a request gets is decided by `get_component()` alone.

        Args:
            request: The current request
            context: The template context / source of the page props
            template_name: Overrides the view's own template (used for special-case templates)
        """
        component = self.get_component()
        if component is None:
            return render(request, template_name or self.get_template_name(), context)

        from inertia import render as inertia_render

        return inertia_render(request, component, props=self.get_props(request, context))

    def get_template_name(self):
        """
        Return the template used to render this view.
        """
        return self.template_name


class BaseObjectView(ObjectPermissionRequiredMixin, BaseView):
    """
    Base class for generic views which display or manipulate a single object.

    Attributes:
        queryset: Django QuerySet from which the object(s) will be fetched
        template_name: The name of the HTML template file to render
    """

    def dispatch(self, request, *args, **kwargs):
        self.queryset = self.get_queryset(request)
        return super().dispatch(request, *args, **kwargs)

    def get_queryset(self, request):
        """
        Return the base queryset for the view. By default, this returns `self.queryset.all()`.

        Args:
            request: The current request
        """
        if self.queryset is None:
            raise ImproperlyConfigured(
                f"{self.__class__.__name__} does not define a queryset. Set queryset on the class or "
                f"override its get_queryset() method."
            )
        return self.queryset.all()

    def get_object(self, **kwargs):
        """
        Return the object being viewed or modified. The object is identified by an arbitrary set of keyword arguments
        gleaned from the URL, which are passed to `get_object_or_404()`. (Typically, only a primary key is needed.)

        If no matching object is found, return a 404 response.
        """
        return get_object_or_404(self.queryset, **kwargs)

    def get_extra_context(self, request, instance):
        """
        Return any additional context data to include when rendering the template.

        Args:
            request: The current request
            instance: The object being viewed
        """
        return {}


class BaseMultiObjectView(ObjectPermissionRequiredMixin, BaseView):
    """
    Base class for generic views which display or manipulate multiple objects.

    Attributes:
        queryset: Django QuerySet from which the object(s) will be fetched
        table: The django-tables2 Table class used to render the objects list
        template_name: The name of the HTML template file to render
    """

    table = None

    def dispatch(self, request, *args, **kwargs):
        self.queryset = self.get_queryset(request)
        return super().dispatch(request, *args, **kwargs)

    def get_queryset(self, request):
        """
        Return the base queryset for the view. By default, this returns `self.queryset.all()`.

        Args:
            request: The current request
        """
        if self.queryset is None:
            raise ImproperlyConfigured(
                f"{self.__class__.__name__} does not define a queryset. Set queryset on the class or "
                f"override its get_queryset() method."
            )
        return self.queryset.all()

    def get_extra_context(self, request):
        """
        Return any additional context data to include when rendering the template.

        Args:
            request: The current request
        """
        return {}
