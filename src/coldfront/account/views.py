# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

import logging

from django.conf import settings
from django.contrib import messages
from django.contrib.auth import login as auth_login
from django.contrib.auth import logout as auth_logout
from django.contrib.auth.views import LoginView, LogoutView
from django.http import HttpResponse, HttpResponseRedirect
from django.urls import reverse
from django.utils.http import urlencode
from django.utils.translation import gettext_lazy as _
from social_core.backends.utils import load_backends

#
# Login/logout


class ColdFrontLoginView(LoginView):
    """
    ColdFront custom LoginView
    """

    template_name = "auth/login.html"
    redirect_authenticated_user = True

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context["auth_backends"] = self.get_auth_backends()
        return context

    def gen_auth_data(self, name, url, params):
        return {
            "display_name": settings.SOCIAL_AUTH_BACKEND_ATTRS.get(name, name),
            "url": f"{url}?{urlencode(params)}",
        }

    def form_valid(self, form):
        """Security check complete. Log the user in."""
        logger = logging.getLogger("coldfront.auth.login")
        auth_login(self.request, form.get_user())

        logger.info(f"User {self.request.user} successfully authenticated")
        messages.success(self.request, _("Logged in as {user}.").format(user=self.request.user))

        # Ensure the user has a UserConfig defined. (This should normally be handled by
        # create_userconfig() on user creation.)
        if not hasattr(self.request.user, "config"):
            from coldfront.users.models import UserConfig

            UserConfig(user=self.request.user, data=settings.DEFAULT_USER_PREFERENCES).save()

        return HttpResponseRedirect(self.get_success_url())

    def get_auth_backends(self):
        """
        Return a list of configured auth backends from SOCIAL_AUTH settings.
        """

        auth_backends = []
        saml_idps = getattr(settings, "SOCIAL_AUTH_SAML_ENABLED_IDPS", {}).keys()

        for name in load_backends(settings.AUTHENTICATION_BACKENDS).keys():
            url = reverse("social:begin", args=[name])
            params = {}
            if next := self.request.GET.get("next"):
                params["next"] = next
            if name.lower() == "saml" and saml_idps:
                for idp in saml_idps:
                    params["idp"] = idp
                    data = self.gen_auth_data(name, url, params)
                    data["display_name"] = f"{data['display_name']} ({idp})"
                    auth_backends.append(data)
            else:
                auth_backends.append(self.gen_auth_data(name, url, params))

        return auth_backends


class HtmxLogoutView(LogoutView):
    """
    LogoutView that uses htmx
    """

    def post(self, request, *args, **kwargs):
        logger = logging.getLogger("coldfront.auth.logout")
        auth_logout(request)
        logger.info(f"User {request.user} has logged out")
        messages.info(request, _("You have logged out."))
        redirect_to = self.get_success_url()
        if redirect_to != request.get_full_path():
            response = HttpResponse(status=204)
            response["HX-Redirect"] = redirect_to
            return response
        return super().get(request, *args, **kwargs)


#
# User profiles
#


#
# User views for token management
#


#
# Notification views
#
