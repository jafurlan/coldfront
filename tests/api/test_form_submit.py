# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Writing through the same form that described itself.

`form-schema` describes the real Django form; this runs it. That pairing is what keeps one
validation path serving both frontends: the SPA posts the field names the HTML form posts, and
`AllocationBaseForm`'s attribute and extension handling, the `requiredAction` gate, the
concurrency check and every `clean()` apply to both without a second implementation.
"""

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase

from coldfront.ras.models import Allocation, Project
from coldfront.ras.signals import allocation_status_change
from coldfront.slurm.models import SlurmAssociation, SlurmCluster
from coldfront.users.models import ObjectPermission, User

#: Signals hold weak references, so a receiver has to outlive the test method that connects it --
#: a lambda is collected before the signal is ever sent, and the test passes for the wrong reason.
TRANSITIONS: list[tuple[str, str]] = []


def record_transition(**kwargs):
    TRANSITIONS.append((kwargs.get("source"), kwargs.get("target")))


CREATE_URL = "/api/ras/projects/form-submit/"
SCHEMA_URL = "/api/ras/projects/form-schema/"


class FormSubmitTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="submit-admin")

    def setUp(self):
        self.client.force_login(self.admin)

    def initials(self, url=SCHEMA_URL):
        """The values the form was rendered with, which a client posts back unchanged."""
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200, response.content)
        return {field["name"]: field["initial"] for field in response.json()["fields"]}

    def create(self, **overrides):
        payload = {"name": "Submitted", "slug": "submitted", "_init_time": self.initials()["_init_time"]}
        payload.update(overrides)
        return self.client.post(CREATE_URL, payload, content_type="application/json")

    def test_it_requires_authentication(self):
        self.client.logout()

        self.assertIn(self.client.post(CREATE_URL, {}, content_type="application/json").status_code, (401, 403))

    def test_a_valid_payload_creates_the_object(self):
        response = self.create()

        self.assertEqual(response.status_code, 201, response.content)
        self.assertTrue(Project.objects.filter(name="Submitted").exists())

    def test_the_created_object_comes_back_serialized(self):
        """So a client has the new record without a second request, and can route straight to it."""
        body = self.create().json()

        self.assertEqual(body["name"], "Submitted")
        self.assertIn("display_url", body)

    def test_the_views_alter_object_hook_still_runs(self):
        """
        `ProjectForm` has no owner field. Without `alter_object` the project is saved with none
        and fails model validation, so this is not decoration.
        """
        self.assertEqual(self.create().json()["owner"]["username"], "submit-admin")

    def test_field_errors_come_back_against_their_field(self):
        response = self.client.post(CREATE_URL, {}, content_type="application/json")

        self.assertEqual(response.status_code, 400)
        self.assertIn("name", response.json())

    def test_the_concurrency_check_applies_to_this_path_too(self):
        """
        `CheckLastUpdatedMixin` refuses a form rendered before someone else's change. It is one of
        several things the form does that a serializer write would simply not do.
        """
        project = Project.objects.create(name="Contended", owner=self.admin)
        stale = self.initials()["_init_time"]
        project.name = "Changed underneath"
        project.save()

        response = self.client.put(
            f"/api/ras/projects/{project.pk}/form-submit/",
            {"name": "Mine", "slug": project.slug, "_init_time": stale},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("__all__", response.json())

    def test_editing_round_trips_through_the_forms_own_initials(self):
        project = Project.objects.create(name="Editable", owner=self.admin)
        initials = self.initials(f"/api/ras/projects/{project.pk}/form-schema/")

        response = self.client.put(
            f"/api/ras/projects/{project.pk}/form-submit/",
            {**{k: v for k, v in initials.items() if v is not None}, "name": "Edited"},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200, response.content)
        project.refresh_from_db()
        self.assertEqual(project.name, "Edited")

    def test_an_unknown_view_is_refused(self):
        response = self.client.post(f"{CREATE_URL}?view=nope", {}, content_type="application/json")

        self.assertEqual(response.status_code, 400)
        self.assertIn("view", response.json())


class AllocationRequestSubmitTest(TestCase):
    """
    The form whose derivation is the reason `form-schema` describes a real form rather than a
    serializer mimicking one.

    `AllocationSerializer` has no notion of extensions -- `_create_extensions` lives on the form --
    so writing an allocation request through the REST API would have needed a second implementation
    of `ext_<model>_<field>` handling, and the two would have drifted for the length of the
    migration. Here the same form that listed the fields is the one that saves them.
    """

    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="request-admin")
        cls.project = Project.objects.create(name="Requesting", owner=cls.admin)
        cluster = SlurmCluster.objects.create(name="Request cluster")
        cls.resource = f"{ContentType.objects.get_for_model(SlurmCluster).pk}:{cluster.pk}"

    def setUp(self):
        self.client.force_login(self.admin)

    def schema(self, **params):
        response = self.client.get("/api/ras/allocations/form-schema/", {"view": "request", **params})
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def test_choosing_a_resource_is_what_makes_the_extension_fields_exist(self):
        """The round trip HTMX makes, and the reason the resource field reports `reloads`."""
        before = {field["name"] for field in self.schema()["fields"]}
        after = {field["name"] for field in self.schema(resource_object=self.resource)["fields"]}

        self.assertNotIn("ext_slurmassociation_fairshare", before)
        self.assertIn("ext_slurmassociation_fairshare", after)

    def test_submitting_an_extension_field_creates_the_extension(self):
        response = self.client.post(
            "/api/ras/allocations/form-submit/?view=request",
            {
                "project": self.project.pk,
                "resource_object": self.resource,
                "justification": "Because the science needs it",
                "ext_slurmassociation_fairshare": 42,
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201, response.content)
        allocation = Allocation.objects.get(pk=response.json()["id"])
        association = SlurmAssociation.objects.get(allocation=allocation)
        self.assertEqual(association.fairshare, 42)

    def test_the_request_forms_own_rules_apply(self):
        """`justification` is required on the request form and optional on the edit form."""
        response = self.client.post(
            "/api/ras/allocations/form-submit/?view=request",
            {"project": self.project.pk, "resource_object": self.resource},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("justification", response.json())

    def test_the_workflow_transition_runs_and_is_not_just_a_save(self):
        """
        `request` is an `ObjectFlowView`, not an `ObjectEditView`.

        Saving its form produces a row that looks right -- `Allocation.status` already defaults to
        "requested" -- while `allocation_status_change` never fires and no plugin callback runs.
        Nothing about the saved record would show it, which is why this watches the signal.
        """
        allocation_status_change.connect(record_transition, weak=False)
        self.addCleanup(allocation_status_change.disconnect, record_transition)
        TRANSITIONS.clear()

        response = self.client.post(
            "/api/ras/allocations/form-submit/?view=request",
            {
                "project": self.project.pk,
                "resource_object": self.resource,
                "justification": "Because the science needs it",
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(TRANSITIONS, [("requested", "requested")])

    def test_a_transition_the_object_cannot_make_is_refused_before_anything_is_written(self):
        """`activate` runs from "approved"; a newly requested allocation is not there yet."""
        cluster = SlurmCluster.objects.get(name="Request cluster")
        allocation = Allocation.objects.create(
            justification="new",
            project=self.project,
            owner=self.admin,
            resource_object_type=ContentType.objects.get_for_model(SlurmCluster),
            resource_object_id=cluster.pk,
        )

        response = self.client.put(
            f"/api/ras/allocations/{allocation.pk}/form-submit/?view=activate",
            {},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("__all__", response.json())
        allocation.refresh_from_db()
        self.assertEqual(allocation.status, "requested")

    def test_a_view_that_is_not_a_flow_view_is_unaffected(self):
        """Most registered views just save, and must not acquire a transition they never had."""
        response = self.client.post(
            "/api/ras/projects/form-submit/",
            {"name": "Ordinary", "slug": "ordinary"},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201, response.content)

    def test_the_field_names_are_the_ones_the_schema_gave(self):
        """
        A payload the SPA can build from the description alone, with no prefix to decode. The
        `source` on each field says what it writes; the name is posted back verbatim.
        """
        described = {field["name"] for field in self.schema(resource_object=self.resource)["fields"]}

        self.assertIn("ext_slurmassociation_max_wall_duration_per_job", described)


class FormSubmitPermissionTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.viewer = User.objects.create_user(username="viewer")
        permission = ObjectPermission.objects.create(name="project-view", actions=["view"])
        permission.object_types.add(ContentType.objects.get_for_model(Project))
        permission.users.add(cls.viewer)

    def test_creating_needs_the_add_permission(self):
        """The action is a POST, so `TokenPermissions` asks for `add_project` as it would anywhere."""
        self.client.force_login(self.viewer)

        response = self.client.post(CREATE_URL, {"name": "Nope", "slug": "nope"}, content_type="application/json")

        self.assertEqual(response.status_code, 403)

    def test_editing_needs_the_change_permission(self):
        """
        PUT rather than POST on the detail route, so the viewset restricts for `change` and the
        permission class asks for `change_project`. A POST would have asked for `add`.
        """
        self.client.force_login(self.viewer)
        project = Project.objects.create(name="Read only", owner=self.viewer)

        response = self.client.put(
            f"/api/ras/projects/{project.pk}/form-submit/",
            {"name": "Renamed", "slug": project.slug},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 403)
