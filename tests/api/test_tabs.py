# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase

from coldfront.ras.models import Allocation, Project, Resource, ResourceType
from coldfront.users.models import ObjectPermission, User


def grant(user, model, *actions):
    perm = ObjectPermission.objects.create(name=f"{model._meta.model_name}-{'-'.join(actions)}", actions=list(actions))
    perm.object_types.add(ContentType.objects.get_for_model(model))
    perm.users.add(user)


class ResolvedTabsTest(TestCase):
    """
    `meta` describes the tabs a model has; this describes the tabs a given object shows.

    The difference is `ViewTab.visible` and `ViewTab.badge`, which are callables against an
    instance -- so a tab registered for allocations may or may not appear on any given one.
    """

    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="admin")
        cls.viewer = User.objects.create_user(username="viewer")
        grant(cls.viewer, Allocation, "view")

        project = Project.objects.create(name="Project 1", owner=cls.admin)
        resource_type = ResourceType.objects.create(name="Cluster")
        resource = Resource.objects.create(name="Resource 1", slug="r-1", resource_type=resource_type)
        cls.allocation = Allocation.objects.create(
            justification="Need resources",
            project=project,
            owner=cls.admin,
            resource_object_type=ContentType.objects.get_for_model(Resource),
            resource_object_id=resource.pk,
        )

    def detail(self, user=None):
        self.client.force_login(user or self.admin)
        response = self.client.get(f"/api/ras/allocations/{self.allocation.pk}/")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_resolved_on_a_single_object(self):
        tabs = {tab["name"]: tab for tab in self.detail()["tabs"]}

        self.assertIn("changelog", tabs)
        self.assertIn("comments", tabs)
        self.assertEqual(tabs["changelog"]["legacy_url"], f"/ras/allocations/{self.allocation.pk}/changelog/")

    def test_ordered_by_weight(self):
        weights = [tab["weight"] for tab in self.detail()["tabs"]]

        self.assertEqual(weights, sorted(weights))

    def test_badges_are_evaluated_against_the_object(self):
        comments = next(tab for tab in self.detail()["tabs"] if tab["name"] == "comments")

        self.assertEqual(comments["badge"], "0")

    def test_a_tab_whose_visible_callable_says_no_is_absent(self):
        """
        The storage app registers a storage-quota tab against every allocation, shown only when
        one exists. `meta` lists it; this allocation has none, so it must not appear here.
        """
        self.client.force_login(self.admin)
        meta = self.client.get("/api/ras/allocations/meta/").json()
        self.assertIn("storage-quota", {view["name"] for view in meta["views"]})

        self.assertNotIn("storage-quota", {tab["name"] for tab in self.detail()["tabs"]})

    def test_filtered_by_the_tabs_permission(self):
        admin_tabs = {tab["name"] for tab in self.detail()["tabs"]}
        viewer_tabs = {tab["name"] for tab in self.detail(self.viewer)["tabs"]}

        self.assertIn("changelog", admin_tabs)
        self.assertNotIn("changelog", viewer_tabs)

    def test_null_on_a_list(self):
        """A badge may query, so tabs are never resolved across a page -- not even on request."""
        self.client.force_login(self.admin)

        row = self.client.get("/api/ras/allocations/?limit=10").json()["results"][0]

        self.assertIsNone(row["tabs"])

    def test_cannot_be_requested_on_a_list(self):
        self.client.force_login(self.admin)

        response = self.client.get("/api/ras/allocations/?limit=10&include=tabs")

        self.assertEqual(response.status_code, 400)

    def test_available_on_every_model(self):
        self.client.force_login(self.admin)
        project = Project.objects.first()

        response = self.client.get(f"/api/ras/projects/{project.pk}/")

        self.assertEqual(response.status_code, 200)
        self.assertIn("changelog", {tab["name"] for tab in response.json()["tabs"]})
