# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The exact requests the SPA's allocation list issues.

The page is assembled from `meta` plus a list call and renders nothing it hardcodes, so these
assertions are the contract between the two halves. A change that breaks the page but not these
tests would be one worth knowing about.
"""

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase

from coldfront.ras.choices import AllocationStatusChoices
from coldfront.ras.models import Allocation, Project, Resource, ResourceType
from coldfront.users.models import ObjectPermission, User

LIST_URL = "/api/ras/allocations/"
META_URL = "/api/ras/allocations/meta/"

#: What frontend/app/src/features/allocations/columns.tsx knows how to render.
RENDERED_COLUMNS = {
    "id",
    "slug",
    "project",
    "owner",
    "resource_object",
    "status",
    "description",
    "justification",
    "start_date",
    "end_date",
    "created",
    "last_updated",
    "tags",
}


class AllocationListContractTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user(username="pi")
        project = Project.objects.create(name="Project 1", owner=cls.user)
        resource_type = ResourceType.objects.create(name="Cluster")
        resource = Resource.objects.create(name="Resource 1", slug="r-1", resource_type=resource_type)
        resource_ct = ContentType.objects.get_for_model(Resource)
        for description in ("charlie", "alpha", "bravo"):
            Allocation.objects.create(
                justification="Need resources",
                description=description,
                project=project,
                owner=cls.user,
                status=AllocationStatusChoices.STATUS_ACTIVE,
                resource_object_type=resource_ct,
                resource_object_id=resource.pk,
            )

        view = ObjectPermission.objects.create(name="view allocations", actions=["view"])
        view.object_types.add(ContentType.objects.get_for_model(Allocation))
        view.users.add(cls.user)

    def setUp(self):
        self.client.force_login(self.user)

    def test_the_page_can_render_every_default_column(self):
        """
        The page maps column ids to renderers; a default column with no renderer would show up
        blank in the UI and nowhere else.
        """
        meta = self.client.get(META_URL).json()

        defaults = {column["id"] for column in meta["columns"] if column["default"]}
        self.assertTrue(defaults)
        self.assertEqual(defaults - RENDERED_COLUMNS, set())

    def test_the_request_the_page_makes(self):
        response = self.client.get(f"{LIST_URL}?limit=50&offset=0&ordering=description&include=permitted_actions")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["count"], 3)
        self.assertEqual([row["description"] for row in body["results"]], ["alpha", "bravo", "charlie"])

    def test_every_field_the_cells_read_is_present(self):
        row = self.client.get(f"{LIST_URL}?limit=50&include=permitted_actions").json()["results"][0]

        for field in ("id", "slug", "display", "display_url", "status", "permitted_actions"):
            with self.subTest(field=field):
                self.assertIn(field, row)
        # Nested objects are rendered by their `display`, which is what the API returns for them.
        self.assertIn("display", row["owner"])
        self.assertIn("display", row["project"])

    def test_the_row_links_to_the_django_page_until_the_detail_route_lands(self):
        row = self.client.get(f"{LIST_URL}?limit=50").json()["results"][0]

        self.assertTrue(row["display_url"].endswith(f"/ras/allocations/{row['id']}/"))

    def test_search_narrows_the_result(self):
        response = self.client.get(f"{LIST_URL}?limit=50&q=alpha")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([row["description"] for row in response.json()["results"]], ["alpha"])

    def test_paging_matches_what_the_footer_claims(self):
        first = self.client.get(f"{LIST_URL}?limit=2&offset=0").json()
        second = self.client.get(f"{LIST_URL}?limit=2&offset=2").json()

        self.assertEqual(first["count"], 3)
        self.assertEqual(len(first["results"]), 2)
        self.assertEqual(len(second["results"]), 1)

    def test_a_user_without_the_permission_is_refused_outright(self):
        """
        Not an empty list: DRF denies the view before the queryset is touched. The page renders
        its error state for this, which is why the list error is surfaced rather than swallowed.
        """
        stranger = User.objects.create_user(username="stranger")
        self.client.force_login(stranger)

        response = self.client.get(f"{LIST_URL}?limit=50")

        self.assertEqual(response.status_code, 403)

    def test_a_constrained_permission_narrows_the_list_rather_than_refusing_it(self):
        constrained = User.objects.create_user(username="constrained")
        permission = ObjectPermission.objects.create(
            name="view own allocations",
            actions=["view"],
            constraints={"owner": "$user"},
        )
        permission.object_types.add(ContentType.objects.get_for_model(Allocation))
        permission.users.add(constrained)
        self.client.force_login(constrained)

        response = self.client.get(f"{LIST_URL}?limit=50")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["count"], 0)
