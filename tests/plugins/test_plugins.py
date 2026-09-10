# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from unittest import skipIf

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.test import TestCase, override_settings
from django.urls import reverse

from coldfront.core.models import ObjectType
from coldfront.plugins.utils import get_plugin_config
from coldfront.utils.testing import APITestCase
from tests.dummy_plugin import config as dummy_config


@skipIf("tests.dummy_plugin" not in settings.PLUGINS, "dummy_plugin not in settings.PLUGINS")
class PluginTest(TestCase):
    def test_config(self):

        self.assertIn("tests.dummy_plugin.DummyPluginConfig", settings.INSTALLED_APPS)

    def test_model_registration(self):
        self.assertTrue(ObjectType.objects.filter(app_label="dummy_plugin", model="dummymodel").exists())

    def test_models(self):
        from tests.dummy_plugin.models import DummyModel

        # Test saving an instance
        instance = DummyModel(name="Instance 1", number=100)
        instance.save()
        self.assertIsNotNone(instance.pk)

        # Test deleting an instance
        instance.delete()
        self.assertIsNone(instance.pk)

    def test_middleware(self):
        """
        Check that plugin middleware is registered.
        """
        self.assertIn("tests.dummy_plugin.middleware.DummyMiddleware", settings.MIDDLEWARE)

    def test_min_version(self):
        """
        Check enforcement of minimum ColdFront version.
        """
        with self.assertRaises(ImproperlyConfigured):
            dummy_config.validate({}, "0.9")

    def test_max_version(self):
        """
        Check enforcement of maximum ColdFront version.
        """
        with self.assertRaises(ImproperlyConfigured):
            dummy_config.validate({}, "10.0")

    def test_required_settings(self):
        """
        Validate enforcement of required settings.
        """

        class DummyConfigWithRequiredSettings(dummy_config):
            required_settings = ["foo"]

        # Validation should pass when all required settings are present
        DummyConfigWithRequiredSettings.validate({"foo": True}, settings.VERSION)

        # Validation should fail when a required setting is missing
        with self.assertRaises(ImproperlyConfigured):
            DummyConfigWithRequiredSettings.validate({}, settings.VERSION)

    def test_default_settings(self):
        """
        Validate population of default config settings.
        """

        class DummyConfigWithDefaultSettings(dummy_config):
            default_settings = {
                "bar": 123,
            }

        # Populate the default value if setting has not been specified
        user_config = {}
        DummyConfigWithDefaultSettings.validate(user_config, settings.VERSION)
        self.assertEqual(user_config["bar"], 123)

        # Don't overwrite specified values
        user_config = {"bar": 456}
        DummyConfigWithDefaultSettings.validate(user_config, settings.VERSION)
        self.assertEqual(user_config["bar"], 456)

    @override_settings(PLUGINS_CONFIG={"tests.dummy_plugin": {"foo": 123}})
    def test_get_plugin_config(self):
        """
        Validate that get_plugin_config() returns config parameters correctly.
        """
        plugin = "tests.dummy_plugin"
        self.assertEqual(get_plugin_config(plugin, "foo"), 123)
        self.assertEqual(get_plugin_config(plugin, "bar"), None)
        self.assertEqual(get_plugin_config(plugin, "bar", default=456), 456)


class PluginAPITest(APITestCase):
    @override_settings(EXEMPT_VIEW_PERMISSIONS=["*"])
    def test_api_views(self):

        # Test URL resolution
        url = reverse("plugins-api:dummy_plugin-api:dummymodel-list")
        self.assertEqual(url, "/api/plugins/dummy-plugin/dummy-models/")

        # Test GET request
        response = self.client.get(url, **self.header)
        self.assertEqual(response.status_code, 200)
