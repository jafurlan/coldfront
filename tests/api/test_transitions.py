# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase

from coldfront.ras.choices import AllocationStatusChoices
from coldfront.ras.flows import AllocationStatusFlow
from coldfront.ras.models import Allocation, Project, Resource, ResourceType
from coldfront.users.models import ObjectPermission, User

LIST_URL = "/api/ras/allocations/"


def grant(user, model, *actions):
    perm = ObjectPermission.objects.create(name=f"{model._meta.model_name}-{'-'.join(actions)}", actions=list(actions))
    perm.object_types.add(ContentType.objects.get_for_model(model))
    perm.users.add(user)


class TransitionsFieldTest(TestCase):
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
            status=AllocationStatusChoices.STATUS_REQUESTED,
            resource_object_type=ContentType.objects.get_for_model(Resource),
            resource_object_id=resource.pk,
        )

    def detail(self, user=None):
        self.client.force_login(user or self.admin)
        response = self.client.get(f"{LIST_URL}{self.allocation.pk}/")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_present_on_a_single_object(self):
        names = [t["name"] for t in self.detail()["transitions"]]

        self.assertEqual(sorted(names), ["approve", "deny"])

    def test_reflects_the_objects_current_state(self):
        self.allocation.status = AllocationStatusChoices.STATUS_ACTIVE
        self.allocation.save()

        names = [t["name"] for t in self.detail()["transitions"]]

        self.assertNotIn("approve", names)
        self.assertIn("renew", names)

    def test_carries_the_target_state_and_its_colour(self):
        approve = next(t for t in self.detail()["transitions"] if t["name"] == "approve")

        self.assertEqual(approve["target"], "approved")
        self.assertEqual(approve["target_label"], "Approved")
        self.assertEqual(approve["target_color"], AllocationStatusChoices.colors["approved"])

    def test_url_points_at_an_endpoint_that_performs_the_transition(self):
        """A transition the client cannot POST to is worse than one it is not told about."""
        approve = next(t for t in self.detail()["transitions"] if t["name"] == "approve")
        self.assertEqual(approve["url"], f"/api/ras/allocations/{self.allocation.pk}/approve/")

        response = self.client.post(approve["url"])

        self.assertIn(response.status_code, (200, 201))
        self.allocation.refresh_from_db()
        self.assertEqual(self.allocation.status, AllocationStatusChoices.STATUS_APPROVED)

    def test_a_user_without_the_permission_is_offered_nothing(self):
        self.assertEqual(self.detail(self.viewer)["transitions"], [])

    def test_a_plugin_permission_callback_can_veto_one(self):
        AllocationStatusFlow.register_transition_permission_callback("approve", lambda obj, user: False)
        self.addCleanup(AllocationStatusFlow._transition_permission_callbacks.clear)

        names = [t["name"] for t in self.detail()["transitions"]]

        self.assertNotIn("approve", names)
        self.assertIn("deny", names)

    def test_null_on_a_list_unless_requested(self):
        self.client.force_login(self.admin)

        row = self.client.get(f"{LIST_URL}?limit=10").json()["results"][0]

        self.assertIsNone(row["transitions"])

    def test_available_on_a_list_when_requested(self):
        self.client.force_login(self.admin)

        row = self.client.get(f"{LIST_URL}?limit=10&include=transitions").json()["results"][0]

        self.assertEqual(sorted(t["name"] for t in row["transitions"]), ["approve", "deny"])

    def test_an_unbounded_page_is_refused(self):
        """
        Each transition runs the flow's permission callables, which are plugin code and may query.
        Across `limit=0` -- every object -- that is unbounded work.
        """
        self.client.force_login(self.admin)

        response = self.client.get(f"{LIST_URL}?include=transitions&limit=0")

        self.assertEqual(response.status_code, 400)

    def test_not_offered_on_models_without_a_workflow(self):
        self.client.force_login(self.admin)

        response = self.client.get("/api/ras/projects/?include=transitions&limit=10")

        self.assertEqual(response.status_code, 400)


class WorkflowsEndpointTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user(username="user")

    def setUp(self):
        self.client.force_login(self.user)

    def test_requires_authentication(self):
        self.client.logout()

        self.assertIn(self.client.get("/api/workflows/").status_code, (401, 403))

    def test_lists_every_workflow(self):
        workflows = {flow["name"]: flow for flow in self.client.get("/api/workflows/").json()["workflows"]}

        self.assertIn("AllocationStatusFlow", workflows)
        self.assertIn("InvoiceStatusFlow", workflows)
        self.assertIn("AllocationChangeRequestFlow", workflows)

    def test_states_carry_labels_and_colours(self):
        """
        viewflow's State discards the choices it is built with and Django keeps only
        (value, label), so the colours come from the ChoiceSet the flow declares.
        """
        flow = next(
            f for f in self.client.get("/api/workflows/").json()["workflows"] if f["name"] == "AllocationStatusFlow"
        )

        states = {state["value"]: state for state in flow["states"]}
        self.assertEqual(states["active"]["label"], "Active")
        self.assertEqual(states["active"]["color"], "success")
        self.assertEqual(set(states), set(AllocationStatusChoices.values()))

    def test_transition_graph(self):
        flow = next(
            f for f in self.client.get("/api/workflows/").json()["workflows"] if f["name"] == "AllocationStatusFlow"
        )

        # A transition can be declared from several sources; each is its own edge.
        approvals = [t for t in flow["transitions"] if t["name"] == "approve"]
        self.assertEqual({t["source"] for t in approvals}, {"requested", "renew"})
        self.assertEqual({t["target"] for t in approvals}, {"approved"})
        self.assertEqual({tuple(t["permissions_required"]) for t in approvals}, {("approve",)})

    def test_is_the_same_for_every_user(self):
        """It describes the workflow, not what anyone may do -- that is `transitions` per object."""
        first = self.client.get("/api/workflows/").json()

        self.client.force_login(User.objects.create_superuser(username="admin"))
        second = self.client.get("/api/workflows/").json()

        self.assertEqual(first, second)
