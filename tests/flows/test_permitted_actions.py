# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase

from coldfront.ras.choices import AllocationStatusChoices
from coldfront.ras.flows import AllocationChangeRequestFlow, AllocationStatusFlow
from coldfront.ras.models import (
    Allocation,
    AllocationChangeRequest,
    Project,
    Resource,
    ResourceType,
)
from coldfront.users.models import ObjectPermission, User


def grant(user, model, *actions):
    """Grant ``user`` the given actions on ``model`` via an ObjectPermission."""
    perm = ObjectPermission.objects.create(name=f"{model._meta.model_name}-{'-'.join(actions)}", actions=list(actions))
    perm.object_types.add(ContentType.objects.get_for_model(model))
    perm.users.add(user)


class GetPermittedActionsTest(TestCase):
    """``ColdFrontFlow.get_permitted_actions`` replaces the per-app copies of this logic."""

    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create(username="User1")
        project = Project.objects.create(name="Project 1", owner=cls.user)
        resource_type = ResourceType.objects.create(name="Cluster")
        resource = Resource.objects.create(name="Resource 1", slug="r-1", resource_type=resource_type)
        cls.allocation = Allocation.objects.create(
            justification="Need resources",
            project=project,
            owner=cls.user,
            resource_object_type=ContentType.objects.get_for_model(Resource),
            resource_object_id=resource.pk,
        )

    def test_no_permissions_yields_no_actions(self):
        flow = AllocationStatusFlow(self.allocation)

        self.assertEqual(flow.get_permitted_actions(self.user), [])

    def test_actions_reflect_the_current_state(self):
        grant(self.user, Allocation, "approve", "deny", "renew")
        self.allocation.status = AllocationStatusChoices.STATUS_REQUESTED

        names = [a.name for a in AllocationStatusFlow(self.allocation).get_permitted_actions(self.user)]
        self.assertIn("approve", names)
        self.assertIn("deny", names)
        self.assertNotIn("renew", names)

        self.allocation.status = AllocationStatusChoices.STATUS_ACTIVE

        names = [a.name for a in AllocationStatusFlow(self.allocation).get_permitted_actions(self.user)]
        self.assertNotIn("approve", names)
        self.assertIn("renew", names)

    def test_plugin_permission_callback_can_veto(self):
        grant(self.user, Allocation, "approve", "deny")
        self.allocation.status = AllocationStatusChoices.STATUS_REQUESTED
        AllocationStatusFlow.register_transition_permission_callback("approve", lambda obj, user: False)
        self.addCleanup(AllocationStatusFlow._transition_permission_callbacks.clear)

        names = [a.name for a in AllocationStatusFlow(self.allocation).get_permitted_actions(self.user)]

        self.assertNotIn("approve", names)
        self.assertIn("deny", names)

    def test_no_object_yields_no_actions(self):
        self.assertEqual(AllocationStatusFlow(None).get_permitted_actions(self.user), [])

    def test_works_for_every_flow(self):
        """The base implementation is generic: each flow only names its own object."""
        grant(self.user, AllocationChangeRequest, "approve", "deny")
        change_request = AllocationChangeRequest.objects.create(
            allocation=self.allocation,
            requested_by=self.user,
            justification="More space",
        )

        names = [a.name for a in AllocationChangeRequestFlow(change_request).get_permitted_actions(self.user)]

        self.assertIn("approve", names)

    def test_object_is_available_as_obj(self):
        """Subclasses keep their named attribute, and the base gets a canonical one."""
        flow = AllocationStatusFlow(self.allocation)

        self.assertIs(flow.obj, self.allocation)
        self.assertIs(flow.allocation, self.allocation)
