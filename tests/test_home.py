# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0
"""Smoke test for the migrated (Tailwind / Cotton UI) home dashboard.

The chrome (base/layout/sidebar/nav) and the home page have been migrated in
place to Tailwind + the Cotton UI kit. This verifies the home page renders on
the migrated chain with the kit chrome present.
"""

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

User = get_user_model()


class HomeMigrationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_superuser(username="pilot-admin")

    def setUp(self):
        self.client.force_login(self.user)

    def test_home_renders_on_migrated_chain(self):
        response = self.client.get(reverse("home"))
        self.assertEqual(response.status_code, 200)
        body = response.content.decode()

        self.assertTemplateUsed(response, "home.html")
        self.assertTemplateUsed(response, "base/layout.html")
        self.assertTemplateUsed(response, "base/base.html")

        # Migrated chrome: the sidebar nav rendered and a kit card is present.
        self.assertIn("data-sidebar-nav", body)
        self.assertIn("rounded-box", body)
