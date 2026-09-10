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

from coldfront.ras.models import Project
from coldfront.users.models import ObjectPermission, User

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
