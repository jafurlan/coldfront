# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Project membership drives group membership, whoever does the writing.

This lived in four ``post()`` methods of the project views, so the HTML UI synced groups and the
REST API silently did not: a ProjectUser created through the API left the user out of the
project's group, and external sync jobs listening for ``group_membership_changed`` never heard
about it. The tests below write through the model, the HTML views and the API in turn, because
"it works from the UI" is exactly what was true while the bug was live.
"""

from django.test import TestCase

from coldfront.ras.models import Project, ProjectUser
from coldfront.users.models import Group, User

API_URL = "/api/ras/project-users/"


class GroupSyncTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="sync-admin")
        cls.member = User.objects.create_user(username="member")
        cls.other = User.objects.create_user(username="other")
        cls.group = Group.objects.create(name="Research group")
        cls.second_group = Group.objects.create(name="Second group")

    def setUp(self):
        self.project = Project.objects.create(name="Synced project", owner=self.admin, group=self.group)
        self.client.force_login(self.admin)

    def members(self, group):
        return set(group.users.values_list("username", flat=True))

    #
    # The bug: writes that never touched a Django view
    #

    def test_a_membership_created_through_the_api_joins_the_group(self):
        response = self.client.post(
            API_URL,
            {"project": self.project.pk, "user": self.member.pk},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201, response.content)
        self.assertIn("member", self.members(self.group))

    def test_a_membership_deleted_through_the_api_leaves_the_group(self):
        project_user = ProjectUser.objects.create(project=self.project, user=self.member)
        # Seeded explicitly rather than relying on the create above, so this fails for the reason
        # it names -- a test that only passes because nobody was ever added proves nothing.
        self.group.add_member(self.member)

        response = self.client.delete(f"{API_URL}{project_user.pk}/")

        self.assertEqual(response.status_code, 204, response.content)
        self.assertNotIn("member", self.members(self.group))

    def test_a_bulk_delete_through_the_api_syncs_every_row(self):
        first = ProjectUser.objects.create(project=self.project, user=self.member)
        second = ProjectUser.objects.create(project=self.project, user=self.other)
        self.group.add_member(self.member)
        self.group.add_member(self.other)

        response = self.client.delete(
            API_URL,
            [{"id": first.pk}, {"id": second.pk}],
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 204, response.content)
        self.assertEqual(self.members(self.group), set())

    def test_a_membership_created_in_the_shell_joins_the_group(self):
        """The admin, a management command and a data migration all arrive this way."""
        ProjectUser.objects.create(project=self.project, user=self.member)

        self.assertIn("member", self.members(self.group))

    #
    # What the views used to do, which must keep working
    #

    def test_a_membership_created_through_the_html_view_joins_the_group(self):
        """
        Wider than it looks: this never worked either.

        The old sync ran in `post()` against `self.get_object(**kwargs)`, which returns an unsaved
        instance when there are no URL kwargs, so `obj.pk` was None on every add and the sync was
        skipped. Only editing an existing membership through the HTML form ever synced a group.
        """
        response = self.client.post(
            "/ras/project-users/add/",
            {"project": self.project.pk, "user": self.member.pk},
        )

        self.assertIn(response.status_code, (200, 302), response.content)
        self.assertIn("member", self.members(self.group))

    #
    # Two projects sharing one group: where a per-caller delta goes wrong
    #

    def test_a_user_in_two_projects_sharing_a_group_keeps_it(self):
        shared = Project.objects.create(name="Shared", owner=self.admin, group=self.group)
        ProjectUser.objects.create(project=self.project, user=self.member)
        other_membership = ProjectUser.objects.create(project=shared, user=self.member)

        ProjectUser.objects.get(project=self.project, user=self.member).delete()

        self.assertIn("member", self.members(self.group))

        other_membership.delete()

        self.assertNotIn("member", self.members(self.group))

    #
    # Either side of the membership can move
    #

    def test_moving_a_membership_to_a_project_with_another_group_moves_the_user(self):
        elsewhere = Project.objects.create(name="Elsewhere", owner=self.admin, group=self.second_group)
        membership = ProjectUser.objects.create(project=self.project, user=self.member)

        membership.project = elsewhere
        membership.save()

        self.assertNotIn("member", self.members(self.group))
        self.assertIn("member", self.members(self.second_group))

    def test_pointing_a_membership_at_a_different_user_moves_the_group(self):
        membership = ProjectUser.objects.create(project=self.project, user=self.member)

        membership.user = self.other
        membership.save()

        self.assertEqual(self.members(self.group), {"other"})

    def test_changing_a_projects_group_moves_every_member(self):
        ProjectUser.objects.create(project=self.project, user=self.member)
        ProjectUser.objects.create(project=self.project, user=self.other)

        self.project.group = self.second_group
        self.project.save()

        self.assertEqual(self.members(self.group), set())
        self.assertEqual(self.members(self.second_group), {"member", "other"})

    def test_deleting_the_project_releases_its_members(self):
        """
        New: the cascade reaches the same receiver, where four view methods never could.

        Django removes the child rows before it signals, so by the time this is reconciled the
        memberships are already gone and the user is correctly released.
        """
        ProjectUser.objects.create(project=self.project, user=self.member)
        self.group.add_member(self.member)

        self.project.delete()

        self.assertNotIn("member", self.members(self.group))

    def test_a_project_with_no_group_is_a_no_op(self):
        groupless = Project.objects.create(name="Groupless", owner=self.admin)

        ProjectUser.objects.create(project=groupless, user=self.member)

        self.assertEqual(self.member.groups.count(), 0)
