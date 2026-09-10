# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The strangler's steering wheel: which models the SPA has taken over.

The registry existed before anything populated it, so every ``ported`` flag in the API read False
and the SPA's own navigation would have routed users back to the Django UI for pages it already
had. These pin the wiring, not just the mechanism.
"""

from django.apps import apps
from django.test import TestCase
from django.urls import reverse

from coldfront.api.meta import is_ported, is_view_ported, spa_ported_models, spa_ported_views


class PortedModelsTest(TestCase):
    def test_the_app_registers_what_it_declares(self):
        config = apps.get_app_config("spa")

        self.assertTrue(set(config.ported_models))
        self.assertLessEqual(set(config.ported_models), spa_ported_models())

    def test_every_declared_model_exists(self):
        """A typo here would silently mark nothing as ported."""
        for label in apps.get_app_config("spa").ported_models:
            with self.subTest(model=label):
                app_label, _, model_name = label.partition(".")
                self.assertIsNotNone(apps.get_model(app_label, model_name))

    def test_every_declared_model_reads_as_ported(self):
        for label in apps.get_app_config("spa").ported_models:
            with self.subTest(model=label):
                app_label, _, model_name = label.partition(".")
                self.assertTrue(is_ported(apps.get_model(app_label, model_name)))

    def test_a_model_without_a_page_is_not(self):
        """
        Derived rather than named.

        Naming one meant this test had to be rewritten each time a page landed -- and rewriting a
        test to make it pass is exactly the moment its meaning gets lost. Whatever is left
        unported still has to read False.
        """
        declared = set(apps.get_app_config("spa").ported_models)
        unported = next(model for model in apps.get_models() if model._meta.label_lower not in declared)

        self.assertFalse(is_ported(unported))


class PortedViewsTest(TestCase):
    """
    The same switch, for the pages that belong to no model.

    A model can be checked against the app registry; a view name can only be checked by reversing
    it, which is also the thing that catches the failure mode -- a renamed or deleted Django view
    would leave an entry here matching nothing and silently un-port the page.
    """

    def test_the_app_registers_what_it_declares(self):
        config = apps.get_app_config("spa")

        self.assertTrue(set(config.ported_views))
        self.assertLessEqual(set(config.ported_views), spa_ported_views())

    def test_every_declared_view_still_exists(self):
        for name in apps.get_app_config("spa").ported_views:
            with self.subTest(view=name):
                self.assertTrue(reverse(name).startswith("/"))

    def test_every_declared_view_reads_as_ported(self):
        for name in apps.get_app_config("spa").ported_views:
            with self.subTest(view=name):
                self.assertTrue(is_view_ported(name))

    def test_a_page_without_an_spa_route_is_not(self):
        self.assertFalse(is_view_ported("core:notification_send"))

    def test_an_item_with_no_view_name_is_not(self):
        """`link` is empty for a menu item whose URL was set directly, and must not read True."""
        self.assertFalse(is_view_ported(""))
        self.assertFalse(is_view_ported(None))
