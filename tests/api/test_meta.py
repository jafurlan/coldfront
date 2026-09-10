# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.apps import apps
from django.contrib.contenttypes.models import ContentType
from django.test import TestCase

from coldfront.api.meta import spa_ported_models
from coldfront.core.models import CustomField
from coldfront.ras.models import Allocation, Project, Resource, ResourceType
from coldfront.users.models import ObjectPermission, User

META_URL = "/api/ras/allocations/meta/"


def grant(user, model, *actions):
    perm = ObjectPermission.objects.create(name=f"{model._meta.model_name}-{'-'.join(actions)}", actions=list(actions))
    perm.object_types.add(ContentType.objects.get_for_model(model))
    perm.users.add(user)


class ModelMetaTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="admin")
        cls.viewer = User.objects.create_user(username="viewer")
        grant(cls.viewer, Allocation, "view")

    def get_meta(self, user=None):
        self.client.force_login(user or self.admin)
        response = self.client.get(META_URL)
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_requires_authentication(self):
        response = self.client.get(META_URL)

        self.assertIn(response.status_code, (401, 403))

    def test_identifies_the_model(self):
        meta = self.get_meta()

        self.assertEqual(meta["model"], "ras.allocation")
        self.assertEqual(meta["app_label"], "ras")
        self.assertEqual(meta["model_name"], "allocation")
        self.assertEqual(meta["verbose_name_plural"], "allocations")

    def test_permissions_include_custom_actions(self):
        """Custom actions come from Meta.permissions, which is also where plugin models declare theirs."""
        meta = self.get_meta()

        self.assertEqual(
            set(meta["permissions"]) & {"view", "add", "change", "delete"}, {"view", "add", "change", "delete"}
        )
        self.assertIn("approve", meta["permissions"])
        self.assertTrue(meta["permissions"]["approve"])

    def test_permissions_reflect_the_requesting_user(self):
        meta = self.get_meta(self.viewer)

        self.assertTrue(meta["permissions"]["view"])
        self.assertFalse(meta["permissions"]["change"])
        self.assertFalse(meta["permissions"]["approve"])

    def test_actions_are_resolved_by_the_same_code_as_the_django_ui(self):
        admin_actions = {a["name"]: a["permitted"] for a in self.get_meta()["actions"]}
        viewer_actions = {a["name"]: a["permitted"] for a in self.get_meta(self.viewer)["actions"]}

        self.assertTrue(admin_actions["bulk_delete"])
        self.assertFalse(viewer_actions["bulk_delete"])
        # Export needs only `view`, so the viewer keeps it.
        self.assertTrue(viewer_actions["export"])
        # The action list itself does not vary by user; only `permitted` does.
        self.assertEqual(set(admin_actions), set(viewer_actions))

    def test_views_include_tabs_registered_by_other_apps(self):
        """Tabs come out of the same registry the Django template reads, so plugin tabs are free."""
        views = {view["name"]: view for view in self.get_meta()["views"]}

        self.assertIn("changelog", views)
        self.assertIn("comments", views)
        # Registered by the storage app against ras.Allocation.
        self.assertIn("storage-quota", views)
        self.assertEqual(views["storage-quota"]["legacy_url"], "/ras/allocations/{pk}/storage-quota/")

    def test_views_are_ordered_by_weight(self):
        weights = [view["weight"] for view in self.get_meta()["views"]]

        self.assertEqual(weights, sorted(weights))

    def test_views_flag_the_ones_that_need_an_instance(self):
        """`visible` and `badge` are callables against an object, so those tabs cannot be resolved here."""
        views = {view["name"]: view for view in self.get_meta()["views"]}

        self.assertFalse(views["changelog"]["dynamic"])
        self.assertTrue(views["storage-quota"]["dynamic"])

    def test_columns_follow_the_tables_own_sequence(self):
        columns = [column["id"] for column in self.get_meta()["columns"]]

        self.assertEqual(columns[:4], ["id", "slug", "project", "owner"])
        # Exempt columns are structural, not user-selectable.
        self.assertNotIn("pk", columns)
        self.assertNotIn("actions", columns)

    def test_default_columns_match_the_table(self):
        defaults = {column["id"] for column in self.get_meta()["columns"] if column["default"]}

        self.assertEqual(defaults, {"slug", "resource_object", "owner", "project", "status", "start_date", "end_date"})

    def test_table_name_is_reported_so_saved_preferences_survive(self):
        """SPA tables are keyed by model, but the stored preference key is the Python class name."""
        self.assertEqual(self.get_meta()["table_name"], "AllocationTable")

    def test_features(self):
        features = self.get_meta()["features"]

        self.assertIn("tags", features)
        self.assertIn("custom_fields", features)

    def test_ported_reflects_the_registry(self):
        """
        Toggled off rather than on: SpaConfig lists Allocation, so the registry is the thing
        under test either way, and this stays meaningful as more models are ported.
        """
        self.assertTrue(self.get_meta()["ported"])

        spa_ported_models().discard("ras.allocation")
        self.addCleanup(spa_ported_models().add, "ras.allocation")

        self.assertFalse(self.get_meta()["ported"])

    def test_available_on_every_model(self):
        """One endpoint, every model -- the point of driving it from the registries."""
        self.client.force_login(self.admin)

        for url in ("/api/ras/projects/meta/", "/api/users/users/meta/", "/api/billing/invoices/meta/"):
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, 200)
                self.assertIn("permissions", response.json())


class ColumnOrderingTest(TestCase):
    """The `ordering` term reported for a column has to be one the API actually sorts by."""

    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="admin")
        project = Project.objects.create(name="Project 1", owner=cls.admin)
        resource_type = ResourceType.objects.create(name="Cluster")
        resource = Resource.objects.create(name="Resource 1", slug="r-1", resource_type=resource_type)
        resource_ct = ContentType.objects.get_for_model(Resource)
        for description in ("charlie", "alpha", "bravo"):
            Allocation.objects.create(
                justification="Need resources",
                description=description,
                project=project,
                owner=cls.admin,
                resource_object_type=resource_ct,
                resource_object_id=resource.pk,
            )

    def setUp(self):
        self.client.force_login(self.admin)

    def descriptions(self, query):
        response = self.client.get(f"/api/ras/allocations/?{query}")
        self.assertEqual(response.status_code, 200)
        return [row["description"] for row in response.json()["results"]]

    def test_a_reported_ordering_term_actually_sorts(self):
        self.assertEqual(self.descriptions("ordering=description"), ["alpha", "bravo", "charlie"])
        self.assertEqual(self.descriptions("ordering=-description"), ["charlie", "bravo", "alpha"])

    def test_a_column_reported_as_unsortable_is_ignored_rather_than_rejected(self):
        """
        DRF drops an unknown ordering term silently, so a column wrongly advertised as sortable
        would render a control that quietly does nothing -- which is why `ordering` is resolved
        against the serializer's fields rather than the table's columns.
        """
        meta = self.client.get(META_URL).json()
        unsortable = next(c["id"] for c in meta["columns"] if c["ordering"] is None)

        response = self.client.get(f"/api/ras/allocations/?ordering={unsortable}")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["results"]), 3)


class ExtraColumnsTest(TestCase):
    """
    Columns a table only gains once it is built.

    `register_table_column` and the model's custom fields are both applied in
    `BaseTable.__init__` as `extra_columns`, so they exist on a table instance and not on the
    class. Reading the class reported neither, which meant a plugin could add a column to the
    Django table and it would never reach the SPA, and no custom field ever did.
    """

    PROJECT_META_URL = "/api/ras/projects/meta/"

    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="extra-columns-admin")

    def columns(self):
        self.client.force_login(self.admin)
        response = self.client.get(self.PROJECT_META_URL)
        self.assertEqual(response.status_code, 200)
        return {column["id"]: column for column in response.json()["columns"]}

    def test_a_plugin_registered_column_is_reported(self):
        """`tests.dummy_plugin` registers `foo` on ProjectTable."""
        column = self.columns()["foo"]

        self.assertEqual(column["label"], "My column")

    def test_a_custom_field_gets_a_column(self):
        field = CustomField.objects.create(name="grant_code", label="Grant code", type="text")
        field.object_types.add(ContentType.objects.get_for_model(Project))

        column = self.columns()["cf_grant_code"]

        self.assertEqual(column["label"], "Grant code")

    def test_neither_is_shown_by_default(self):
        """
        They are absent from `Meta.default_columns`, so `configure()` starts them hidden in the
        Django UI. Reporting them as defaults would put the SPA's table out of step with it.
        """
        field = CustomField.objects.create(name="grant_code", label="Grant code", type="text")
        field.object_types.add(ContentType.objects.get_for_model(Project))

        columns = self.columns()

        self.assertFalse(columns["foo"]["default"])
        self.assertFalse(columns["cf_grant_code"]["default"])

    def test_neither_is_advertised_as_sortable(self):
        """Neither is a serializer field, so `?ordering=` would drop the term silently."""
        self.assertIsNone(self.columns()["foo"]["ordering"])

    def test_every_model_with_a_table_can_be_described(self):
        """
        Building the table is what makes the extra columns visible, so every table has to survive
        being built with no rows -- a table that does not would 500 its model's meta endpoint.
        """
        from coldfront.api.meta import _columns

        described = 0
        for model in apps.get_models():
            columns, table_name = _columns(model)
            if table_name is not None:
                described += 1
                self.assertTrue(columns, msg=f"{table_name} reported no columns")

        self.assertGreater(described, 20)
