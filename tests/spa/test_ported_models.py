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

from coldfront.api.meta import is_ported, spa_ported_models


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

    def test_allocation_is_ported(self):
        self.assertTrue(is_ported(apps.get_model("ras", "allocation")))

    def test_a_model_without_a_page_is_not(self):
        self.assertFalse(is_ported(apps.get_model("ras", "project")))
