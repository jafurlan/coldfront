# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
What the SPA's project pages read.

The list and detail pages are generic -- columns, tabs and actions all come from ``meta`` -- so
these pin the responses those pages are built from rather than the pages themselves. The three
child tabs (Users, Invites, Allocations) are each a filtered list of another model, and the filter
is the whole of the scoping: if ``?project_id=`` stopped narrowing, a tab would show every row in
the deployment.
"""

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase

from coldfront.ras.models import (
    Allocation,
    Project,
    ProjectInvite,
    ProjectUser,
    Resource,
    ResourceType,
)
from coldfront.users.models import ObjectPermission, User


def grant(user, model, *actions):
    perm = ObjectPermission.objects.create(name=f"{model._meta.model_name}-{'-'.join(actions)}", actions=list(actions))
    perm.object_types.add(ContentType.objects.get_for_model(model))
    perm.users.add(user)


class ProjectPageDataTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="admin")
        cls.member = User.objects.create_user(username="member")
        cls.other_member = User.objects.create_user(username="other-member")

        cls.project = Project.objects.create(name="Project 1", owner=cls.admin)
        cls.other = Project.objects.create(name="Project 2", owner=cls.admin)

        ProjectUser.objects.create(project=cls.project, user=cls.member)
        ProjectUser.objects.create(project=cls.other, user=cls.other_member)

        resource_type = ResourceType.objects.create(name="Cluster")
        cls.resource = Resource.objects.create(name="Resource 1", slug="r-1", resource_type=resource_type)
        cls.allocation = cls.make_allocation(cls.project)
        cls.make_allocation(cls.other)

    @classmethod
    def make_allocation(cls, project):
        return Allocation.objects.create(
            justification="Need resources",
            project=project,
            owner=cls.admin,
            resource_object_type=ContentType.objects.get_for_model(Resource),
            resource_object_id=cls.resource.pk,
        )

    def get(self, url, user=None):
        self.client.force_login(user or self.admin)
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        return response.json()

    def detail(self, user=None):
        return self.get(f"/api/ras/projects/{self.project.pk}/", user)

    #
    # The detail page
    #

    def test_detail_returns_the_full_representation(self):
        """
        Not the brief one.

        This is the response whose OpenAPI component was collapsed to `brief_fields`, so the
        generated client could not see any of these fields. The schema is asserted separately; this
        asserts the server really sends them.
        """
        project = self.detail()

        for name in ("owner", "group", "tenant", "tags", "user_count", "allocation_count"):
            with self.subTest(field=name):
                self.assertIn(name, project)

    def test_counts_are_numbers(self):
        """The detail card renders them, and the table right-aligns them."""
        project = self.detail()

        self.assertEqual(project["user_count"], 1)
        self.assertEqual(project["allocation_count"], 1)
        self.assertIsInstance(project["user_count"], int)

    def test_permitted_actions_are_resolved(self):
        self.assertIsNotNone(self.detail()["permitted_actions"])

    #
    # The child tabs
    #

    def test_users_tab_is_scoped_to_the_project(self):
        page = self.get(f"/api/ras/project-users/?project_id={self.project.pk}")

        self.assertEqual(page["count"], 1)
        self.assertEqual(page["results"][0]["user"]["display"], "member")

    def test_allocations_tab_is_scoped_to_the_project(self):
        page = self.get(f"/api/ras/allocations/?project_id={self.project.pk}")

        self.assertEqual(page["count"], 1)
        self.assertEqual(page["results"][0]["id"], self.allocation.pk)

    def test_invites_tab_is_scoped_to_pending_invites(self):
        """`parent.invites.pending()` on the Django side; `?status=pending` here."""
        pending = ProjectInvite.objects.create(project=self.project, email="invitee@example.org", invited_by=self.admin)
        accepted = ProjectInvite.objects.create(project=self.project, email="joined@example.org", invited_by=self.admin)
        accepted.accepted_at = accepted.created
        accepted.save()

        page = self.get(f"/api/ras/project-invites/?project_id={self.project.pk}&status=pending")

        self.assertEqual([row["id"] for row in page["results"]], [pending.pk])

    def test_an_invite_reports_the_status_the_table_shows(self):
        """Derived from `INVITE_CODE_EXPIRE_SECONDS`, so a client cannot compute it."""
        ProjectInvite.objects.create(project=self.project, email="invitee@example.org", invited_by=self.admin)

        page = self.get(f"/api/ras/project-invites/?project_id={self.project.pk}")

        self.assertEqual(page["results"][0]["status"], "pending")

    #
    # Metadata the page is built from
    #

    def test_object_level_permissions_still_scope_the_child_tabs(self):
        """
        A tab is a list request like any other, so `restrict()` applies to it.

        Worth pinning because the Django tab view filters ``parent.users.restrict(user, "view")``
        explicitly, while the SPA tab relies on the viewset base doing it -- two different code
        paths that have to give the same answer.
        """
        viewer = User.objects.create_user(username="viewer")
        grant(viewer, ProjectUser, "view")

        page = self.get(f"/api/ras/project-users/?project_id={self.project.pk}", user=viewer)

        self.assertEqual(page["count"], 1)

    def test_a_user_who_may_see_the_tab_but_not_its_contents_is_refused(self):
        """
        The Users tab's own permission is ``ras.view_project``, so a user who may view the project
        gets the tab whether or not they may list project users -- and then the API refuses the
        request outright rather than returning an empty page, which is what the Django view shows.
        The SPA's child table renders that 403 as an empty state to match.
        """
        viewer = User.objects.create_user(username="viewer")
        self.client.force_login(viewer)

        response = self.client.get(f"/api/ras/project-users/?project_id={self.project.pk}")

        self.assertEqual(response.status_code, 403)
