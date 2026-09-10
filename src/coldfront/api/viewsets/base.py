# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

import logging
from functools import cached_property

from django.conf import settings
from django.core.exceptions import ObjectDoesNotExist, PermissionDenied
from django.db import router, transaction
from django.db.models import ProtectedError, RestrictedError
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins as drf_mixins
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from coldfront.api.filters import get_filter_descriptors
from coldfront.api.forms import FormInvalid, UnknownFormError, get_form_schema, submit_form
from coldfront.api.meta import get_model_meta
from coldfront.api.permissions import PERMITTED_ACTIONS_FIELD
from coldfront.api.serializers.features import ChangeLogMessageSerializer
from coldfront.api.tabs import TABS_FIELD
from coldfront.api.transitions import TRANSITIONS_FIELD
from coldfront.api.utils import get_annotations_for_serializer, get_prefetches_for_serializer
from coldfront.exceptions import AbortRequest
from coldfront.utils.query import reapply_model_ordering
from coldfront.utils.querydict import normalize_querydict

from . import mixins

#: Which of the model's registered views to describe. `add` and `edit` are the defaults for the
#: list and detail routes; naming another registered view is how the allocation request, review and
#: change forms are reached, without this endpoint knowing anything about them.
FORM_VIEW_PARAMETER = OpenApiParameter(
    name="view",
    type=OpenApiTypes.STR,
    location=OpenApiParameter.QUERY,
    description="Name of the registered model view whose form to describe. Defaults to `add` or `edit`.",
)

HTTP_ACTIONS = {
    "GET": "view",
    "OPTIONS": None,
    "HEAD": "view",
    "POST": "add",
    "PUT": "change",
    "PATCH": "change",
    "DELETE": "delete",
}


#: Beyond this page size, resolving optional per-object data is no longer a fixed cost worth
#: paying inside a list response.
MAX_INCLUDE_LIMIT = 100

INCLUDE_PARAMETER = OpenApiParameter(
    name="include",
    type=OpenApiTypes.STR,
    location=OpenApiParameter.QUERY,
    description=(
        "Comma-separated optional data to compute for each object. Supported: "
        "`permitted_actions`, and `transitions` on workflow models. Always present on a "
        "single-object response; on a list they must be requested, and the page limit must be at "
        "most 100. `tabs` is resolved on single objects only."
    ),
)


class BaseViewSet(GenericViewSet):
    """
    Base class for all API ViewSets. This is responsible for the enforcement of object-based permissions.
    """

    brief = False

    #: Optional per-object data a caller may ask for on a list with `?include=`.
    available_includes = frozenset({PERMITTED_ACTIONS_FIELD})

    #: Optional data resolved only for a single object, never across a page. A badge callable may
    #: query, and core and plugin tabs alike are free to make them arbitrarily expensive.
    detail_only_includes = frozenset({TABS_FIELD})

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)

        # Restrict the view's QuerySet to allow only the permitted objects
        if request.user.is_authenticated:
            if action := HTTP_ACTIONS[request.method]:
                self.queryset = self.queryset.restrict(request.user, action)

    def initialize_request(self, request, *args, **kwargs):

        # Annotate whether brief mode is active
        self.brief = request.method == "GET" and request.GET.get("brief")

        return super().initialize_request(request, *args, **kwargs)

    def get_queryset(self):
        qs = super().get_queryset()
        serializer_class = self.get_serializer_class()

        # Dynamically resolve prefetches for included serializer fields and attach them to the queryset
        if prefetch := get_prefetches_for_serializer(serializer_class, **self.field_kwargs):
            qs = qs.prefetch_related(*prefetch)

        # Dynamically resolve annotations for RelatedObjectCountFields on the serializer and attach them to the queryset
        if annotations := get_annotations_for_serializer(serializer_class, **self.field_kwargs):
            qs = qs.annotate(**annotations)

        return qs

    def get_serializer(self, *args, **kwargs):
        # Pass the fields/omit kwargs (if specified by the request) to the serializer
        kwargs.update(**self.field_kwargs)
        # Kept out of field_kwargs, which is also consumed by the prefetch and annotation helpers.
        kwargs.setdefault("include_permissions", PERMITTED_ACTIONS_FIELD in self.includes)
        kwargs.setdefault("include_transitions", TRANSITIONS_FIELD in self.includes)
        kwargs.setdefault("include_tabs", TABS_FIELD in self.includes)
        return super().get_serializer(*args, **kwargs)

    @cached_property
    def field_kwargs(self):
        """Return a dictionary of keyword arguments to be passed when instantiating the serializer."""
        # An explicit list of fields was requested
        if requested_fields := self.request.query_params.get("fields"):
            return {"fields": requested_fields.split(",")}

        # An explicit list of fields to omit was requested
        if omit_fields := self.request.query_params.get("omit"):
            return {"omit": omit_fields.split(",")}

        # Brief mode has been enabled for this request
        if self.brief:
            serializer_class = self.get_serializer_class()
            if brief_fields := getattr(serializer_class.Meta, "brief_fields", None):
                return {"fields": brief_fields}

        return {}

    @cached_property
    def includes(self):
        """
        The optional per-object data requested for this response.

        A single object always gets everything: the client is looking at one row and the cost is
        one query per action. A list has to ask, and may not ask for an unbounded page --
        OptionalLimitOffsetPagination accepts `limit=0` meaning "every object", and per-object work
        across an unbounded result set is a foot-gun rather than a feature.
        """
        if self.detail:
            return frozenset(self.available_includes | self.detail_only_includes)

        requested = self.request.query_params.get("include", "")
        includes = {name for name in requested.split(",") if name}
        if unknown := includes - self.available_includes:
            raise ValidationError({"include": f"Unknown include(s): {', '.join(sorted(unknown))}."})

        if includes and not self._include_limit_is_safe():
            raise ValidationError(
                {
                    "include": (
                        f"`include` requires a page limit of at most {MAX_INCLUDE_LIMIT}; "
                        f"pass `limit` to page the results."
                    )
                }
            )

        return frozenset(includes)

    def _include_limit_is_safe(self):
        raw_limit = self.request.query_params.get("limit")
        if raw_limit is None:
            return settings.PAGINATE_COUNT <= MAX_INCLUDE_LIMIT
        try:
            limit = int(raw_limit)
        except ValueError:
            return True  # An unparseable limit is the paginator's error to report, not ours.
        # `limit=0` disables pagination entirely.
        return 0 < limit <= MAX_INCLUDE_LIMIT

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    @action(detail=False, methods=["get"], url_path="meta")
    def meta(self, request):
        """
        Describe this model: its names, what the requesting user may do with it, the tabs on its
        detail page, the columns of its table, and the optional features it supports.

        One endpoint serves every model in every app, including plugin models, because it reads
        the same registries the Django UI drives itself from.
        """
        return Response(get_model_meta(self.queryset.model, request.user, self.get_serializer_class()))

    def _form_schema(self, request, instance=None):
        """
        Describe one of this model's forms by instantiating the real thing.

        Every query parameter other than `view` is handed to the form as its current values. That
        is what drives the dynamic half: which attribute and extension fields exist depends on the
        resource selected so far, exactly as it does when HTMX re-requests the form.
        """
        initial = {key: value for key, value in normalize_querydict(request.query_params).items() if key != "view"}
        view_name = request.query_params.get("view") or ("edit" if instance is not None else "add")

        try:
            schema = get_form_schema(self.queryset.model, request.user, view_name, instance=instance, initial=initial)
        except UnknownFormError as error:
            raise ValidationError({"view": str(error)}) from error

        return Response(schema)

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    @action(detail=False, methods=["get"], url_path="filters")
    def filters(self, request):
        """
        The filters this list endpoint accepts, including the ones the schema cannot describe.

        A filterset is built per instance: `ColdFrontModelFilterSet` adds a filter for every custom
        field defined on the model, and `AttributeFilterSetMixin` accepts open-ended `attr_<lookup>`
        parameters. drf-spectacular introspects the class, so the generated client's typed query
        parameters are complete for the static filters and silently missing both of those.
        """
        return Response(
            get_filter_descriptors(self.queryset.model, getattr(self, "filterset_class", None), request=request)
        )

    @extend_schema(parameters=[FORM_VIEW_PARAMETER], responses={200: OpenApiTypes.OBJECT})
    @action(detail=False, methods=["get"], url_path="form-schema")
    def form_schema(self, request):
        """
        The form for creating one of these, as the requesting user would be shown it.
        """
        return self._form_schema(request)

    @extend_schema(parameters=[FORM_VIEW_PARAMETER], responses={200: OpenApiTypes.OBJECT})
    @action(detail=True, methods=["get"], url_path="form-schema")
    def object_form_schema(self, request, pk=None):
        """
        The form for editing this object, bound to its current values.
        """
        return self._form_schema(request, instance=self.get_object())

    def _submit_form(self, request, instance=None):
        """
        Run the named form over the request body and save what it produces.

        The payload is the one `form-schema` described, field for field, which is what lets the
        same form validate it as validates the server-rendered page. On success the object comes
        back serialized the way every other endpoint returns it, so a client has the new record
        without a second request.
        """
        view_name = request.query_params.get("view") or ("edit" if instance is not None else "add")

        try:
            with transaction.atomic(using=router.db_for_write(self.queryset.model)):
                obj = submit_form(
                    self.queryset.model,
                    request.user,
                    view_name,
                    data=request.data,
                    instance=instance,
                    request=request,
                )
                # The same check `ObjectEditView.post` makes: a user may hold the global permission
                # and still have an ObjectPermission that the saved values fall outside of, which
                # is only knowable after the save.
                if not self.queryset.filter(pk=obj.pk).exists():
                    raise PermissionDenied("The saved object falls outside your permitted objects.")
        except UnknownFormError as error:
            raise ValidationError({"view": str(error)}) from error
        except FormInvalid as error:
            raise ValidationError(error.errors) from error

        created = instance is None
        serializer = self.get_serializer(obj)
        return Response(serializer.data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @extend_schema(parameters=[FORM_VIEW_PARAMETER], request=OpenApiTypes.OBJECT, responses={201: OpenApiTypes.OBJECT})
    @action(detail=False, methods=["post"], url_path="form-submit")
    def form_submit(self, request):
        """
        Create one of these from a payload shaped like the form that described it.
        """
        return self._submit_form(request)

    @extend_schema(parameters=[FORM_VIEW_PARAMETER], request=OpenApiTypes.OBJECT, responses={200: OpenApiTypes.OBJECT})
    @action(detail=True, methods=["put"], url_path="form-submit")
    def object_form_submit(self, request, pk=None):
        """
        Apply a form payload to this object.

        PUT rather than POST so the viewset restricts the queryset for `change` rather than `add`,
        and so `TokenPermissions` asks for `change_<model>`.
        """
        return self._submit_form(request, instance=self.get_object())


class DocumentedIncludeMixin:
    """
    Put `?include=` on the list operation in the OpenAPI schema.

    drf-spectacular reads parameters off the handler, and `list` comes from a DRF mixin nobody
    here owns, so it is re-declared to hang the decorator on.
    """

    @extend_schema(parameters=[INCLUDE_PARAMETER])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)


class ColdFrontReadOnlyModelViewSet(
    mixins.CustomFieldsMixin,
    DocumentedIncludeMixin,
    drf_mixins.RetrieveModelMixin,
    drf_mixins.ListModelMixin,
    BaseViewSet,
):
    pass


class ColdFrontModelViewSet(
    mixins.BulkUpdateModelMixin,
    mixins.BulkDestroyModelMixin,
    mixins.ObjectValidationMixin,
    mixins.CustomFieldsMixin,
    DocumentedIncludeMixin,
    drf_mixins.CreateModelMixin,
    drf_mixins.RetrieveModelMixin,
    drf_mixins.UpdateModelMixin,
    drf_mixins.DestroyModelMixin,
    drf_mixins.ListModelMixin,
    BaseViewSet,
):
    """
    Extend DRF's ModelViewSet to support bulk update and delete functions.
    """

    def get_object_with_snapshot(self):
        """
        Save a pre-change snapshot of the object immediately after retrieving it. This snapshot will be used to
        record the "before" data in the changelog.
        """
        obj = super().get_object()
        if hasattr(obj, "snapshot"):
            obj.snapshot()
        return obj

    def get_queryset(self):
        qs = super().get_queryset()
        return reapply_model_ordering(qs)

    def get_serializer(self, *args, **kwargs):
        # If a list of objects has been provided, initialize the serializer with many=True
        if isinstance(kwargs.get("data", {}), list):
            kwargs["many"] = True

        return super().get_serializer(*args, **kwargs)

    def dispatch(self, request, *args, **kwargs):
        logger = logging.getLogger(f"coldfront.api.views.{self.__class__.__name__}")

        try:
            return super().dispatch(request, *args, **kwargs)
        except (ProtectedError, RestrictedError) as e:
            if type(e) is ProtectedError:
                protected_objects = list(e.protected_objects)
            else:
                protected_objects = list(e.restricted_objects)
            msg = f"Unable to delete object. {len(protected_objects)} dependent objects were found: "
            msg += ", ".join([f"{obj} ({obj.pk})" for obj in protected_objects])
            logger.warning(msg)
            return self.finalize_response(request, Response({"detail": msg}, status=409), *args, **kwargs)
        except AbortRequest as e:
            logger.debug(e.message)
            return self.finalize_response(request, Response({"detail": e.message}, status=400), *args, **kwargs)

    # Creates

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        bulk_create = getattr(serializer, "many", False)
        self.perform_create(serializer)

        # After creating the instance(s), re-initialize the serializer with a queryset
        # to ensure related objects are prefetched.
        if bulk_create:
            instance_pks = [obj.pk for obj in serializer.instance]
            # Order by PK to ensure that the ordering of objects in the response
            # matches the ordering of those in the request.
            qs = self.get_queryset().filter(pk__in=instance_pks).order_by("pk")
        else:
            qs = self.get_queryset().get(pk=serializer.instance.pk)

        # Re-serialize the instance(s) with prefetched data
        serializer = self.get_serializer(qs, many=bulk_create)

        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)

    def perform_create(self, serializer):
        model = self.queryset.model
        logger = logging.getLogger(f"coldfront.api.views.{self.__class__.__name__}")
        logger.info(f"Creating new {model._meta.verbose_name}")

        # Enforce object-level permissions on save()
        try:
            with transaction.atomic(using=router.db_for_write(model)):
                instance = serializer.save()
                self._validate_objects(instance)
        except ObjectDoesNotExist:
            raise PermissionDenied()

    # Updates

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object_with_snapshot()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)

        # After updating the instance, re-initialize the serializer with a queryset
        # to ensure related objects are prefetched.
        qs = self.get_queryset().get(pk=serializer.instance.pk)

        # Re-serialize the instance(s) with prefetched data
        serializer = self.get_serializer(qs)

        return Response(serializer.data)

    def perform_update(self, serializer):
        model = self.queryset.model
        logger = logging.getLogger(f"coldfront.api.views.{self.__class__.__name__}")
        logger.info(f"Updating {model._meta.verbose_name} {serializer.instance} (PK: {serializer.instance.pk})")

        # Enforce object-level permissions on save()
        try:
            with transaction.atomic(using=router.db_for_write(model)):
                instance = serializer.save()
                self._validate_objects(instance)
        except ObjectDoesNotExist:
            raise PermissionDenied()

    # Deletes

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object_with_snapshot()

        # Attach changelog message (if any)
        serializer = ChangeLogMessageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        instance._changelog_message = serializer.validated_data.get("changelog_message")

        self.perform_destroy(instance)

        return Response(status=status.HTTP_204_NO_CONTENT)

    def perform_destroy(self, instance):
        model = self.queryset.model
        logger = logging.getLogger(f"coldfront.api.views.{self.__class__.__name__}")
        logger.info(f"Deleting {model._meta.verbose_name} {instance} (PK: {instance.pk})")

        return super().perform_destroy(instance)
