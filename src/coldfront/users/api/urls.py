# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.urls import include, path

from coldfront.api.routers import ColdFrontRouter

from . import views

router = ColdFrontRouter()
router.APIRootView = views.UsersRootView

router.register("users", views.UserViewSet)
router.register("groups", views.GroupViewSet)
router.register("roles", views.RoleViewSet)
router.register("tokens", views.TokenViewSet)
router.register("permissions", views.ObjectPermissionViewSet)

app_name = "users-api"
urlpatterns = [
    path("tokens/provision/", views.TokenProvisionView.as_view(), name="token_provision"),
    # Ahead of the router include, and no longer registered with it: preferences are one singleton
    # document per user with no list, no detail and no bulk routes, which is not a shape the router
    # can bind. Registering it there left PATCH unrouted and invisible to the schema generator.
    path("config/", views.UserConfigView.as_view(), name="userconfig"),
    path("", include(router.urls)),
]
