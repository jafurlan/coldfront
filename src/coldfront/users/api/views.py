# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

import logging

from django.db.models import Count
from django.utils.translation import gettext_lazy as _
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.routers import APIRootView
from rest_framework.status import HTTP_201_CREATED
from rest_framework.views import APIView

from coldfront.api.viewsets import ColdFrontModelViewSet
from coldfront.users import filtersets
from coldfront.users.models import Group, ObjectPermission, Role, Token, User, UserConfig
from coldfront.users.querysets import RestrictedQuerySet
from coldfront.utils.data import deepmerge

from . import serializers


class UsersRootView(APIRootView):
    """
    Users API root view
    """

    def get_view_name(self):
        return "Users"


#
# Users and groups
#


class UserViewSet(ColdFrontModelViewSet):
    queryset = RestrictedQuerySet(model=User).order_by("username")
    serializer_class = serializers.UserSerializer
    filterset_class = filtersets.UserFilterSet


class GroupViewSet(ColdFrontModelViewSet):
    queryset = Group.objects.annotate(user_count=Count("user"))
    serializer_class = serializers.GroupSerializer
    filterset_class = filtersets.GroupFilterSet


#
# REST API tokens
#


class TokenViewSet(ColdFrontModelViewSet):
    queryset = Token.objects.all()
    serializer_class = serializers.TokenSerializer
    filterset_class = filtersets.TokenFilterSet


class TokenProvisionView(APIView):
    """
    Non-authenticated REST API endpoint via which a user may create a Token.
    """

    permission_classes = []

    @extend_schema(
        request=serializers.TokenProvisionSerializer,
        responses={
            201: serializers.TokenProvisionSerializer,
            401: OpenApiTypes.OBJECT,
        },
    )
    def post(self, request):
        serializer = serializers.TokenProvisionSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        return Response(serializer.data, status=HTTP_201_CREATED)

    def perform_create(self, serializer):
        model = serializer.Meta.model
        logger = logging.getLogger("coldfront.users.api.views.TokenProvisionView")
        logger.info(f"Creating new {model._meta.verbose_name}")
        serializer.save()


#
# User preferences
#


#: Scopes a read or a reset to one branch of the preference tree, dotted as the model stores it.
PATH_PARAMETER = OpenApiParameter(
    name="path",
    type=OpenApiTypes.STR,
    location=OpenApiParameter.QUERY,
    description=(
        "Dotted path of the preference to act on, e.g. `tables.AllocationTable`. Optional on GET, "
        "where omitting it returns the whole tree. Required on DELETE."
    ),
)


class UserConfigView(APIView):
    """
    The requesting user's own preferences. Nobody can read or write anyone else's.

    An APIView rather than a viewset because the router could not express this one. ColdFrontRouter
    rewrites the list route's method map for bulk operations, and `SimpleRouter.get_method_map`
    drops every action the viewset does not define, so a plain ViewSet offering only `list` bound
    `{"get": "list"}` and nothing else. The `patch` method was never routed as an action at all --
    it answered only because `ViewSetMixin.as_view` leaves the class's own `patch` visible to
    `View.dispatch`. drf-spectacular reads the router's mapping, so PATCH never reached the schema
    and the generated client had no method for it.
    """

    permission_classes = [IsAuthenticated]

    def get_config(self):
        # get_or_create rather than first(): a UserConfig is created with its User by a signal, so
        # a missing one means a user made before that signal, or one made by bulk_create. Either
        # way this is a read of the user's own preferences and should answer with the defaults.
        config, __ = UserConfig.objects.get_or_create(user=self.request.user)
        return config

    @extend_schema(
        parameters=[PATH_PARAMETER],
        responses={200: OpenApiTypes.OBJECT},
        operation_id="users_config_retrieve",
    )
    def get(self, request):
        """
        Return the requesting user's preferences, or just the one at `path`.

        A scoped read answers `{"path": ..., "value": ...}` rather than the value alone. The value
        may be an object, a list of column names, a scalar, or nothing at all -- and DRF renders a
        bare `None` as a zero-length body with no content type, which is not something a browser
        client can call `.json()` on. The envelope makes "this preference is unset" expressible,
        and keeps both forms of this response an object.
        """
        config = self.get_config()
        path = request.query_params.get("path")

        if path is None:
            return Response(config.data)

        return Response({"path": path, "value": config.get(path)})

    @extend_schema(
        request=OpenApiTypes.OBJECT,
        responses={200: OpenApiTypes.OBJECT},
        operation_id="users_config_partial_update",
    )
    def patch(self, request):
        """
        Merge the request body into the requesting user's preferences.

        A deep merge, so writing one table's columns leaves every other table alone. It can only
        add or replace keys; removing one is what DELETE is for.
        """
        if not isinstance(request.data, dict):
            raise ValidationError(_("Preferences must be sent as an object of paths and values."))

        config = self.get_config()
        config.data = deepmerge(config.data, request.data)
        config.save()

        return Response(config.data)

    @extend_schema(
        parameters=[PATH_PARAMETER],
        responses={200: OpenApiTypes.OBJECT},
        operation_id="users_config_destroy",
    )
    def delete(self, request):
        """
        Remove the preference at `path`, along with anything beneath it.

        PATCH can only blank a whole subtree, and only by accident: `deepmerge` treats an empty
        dict as a replacement rather than a merge, which is what the Django table-config form
        leans on to reset a table. It cannot remove a single key, and nothing says that quirk is
        load-bearing. This does it explicitly. Returns what is left rather than an empty 204, so a
        caller that just reset one key does not have to ask again for the rest.
        """
        path = request.query_params.get("path")
        if not path:
            raise ValidationError(_("A `path` is required; it says which preference to remove."))

        config = self.get_config()
        config.clear(path, commit=True)

        return Response(config.data)


#
# Roles
#


class RoleViewSet(ColdFrontModelViewSet):
    queryset = Role.objects.all()
    serializer_class = serializers.RoleSerializer
    filterset_class = filtersets.RoleFilterSet


#
# ObjectPermissions
#


class ObjectPermissionViewSet(ColdFrontModelViewSet):
    queryset = ObjectPermission.objects.all()
    serializer_class = serializers.ObjectPermissionSerializer
    filterset_class = filtersets.ObjectPermissionFilterSet
