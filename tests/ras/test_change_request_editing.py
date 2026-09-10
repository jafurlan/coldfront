# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
An applied change request is a record of what was done, so it stops being editable.

The rule existed only in `AllocationChangeRequestEditView.post`, which meant the HTML form refused
and `PATCH /api/ras/change-requests/{pk}/` happily rewrote an applied request's proposed changes --
including the snapshots taken while applying them. Same shape as the group-sync bug: a rule that
lived in a view, so only one of the two front doors enforced it.
"""

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase

from coldfront.ras.choices import AllocationChangeRequestStatusChoices
from coldfront.ras.models import Allocation, AllocationChangeRequest, Project
from coldfront.slurm.models import SlurmCluster
from coldfront.users.models import User


class AppliedChangeRequestTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="cr-admin")
        cls.project = Project.objects.create(name="CR project", owner=cls.admin)
        cluster = SlurmCluster.objects.create(name="CR cluster")
        cls.allocation = Allocation.objects.create(
            justification="need it",
            project=cls.project,
            owner=cls.admin,
            resource_object_type=ContentType.objects.get_for_model(SlurmCluster),
            resource_object_id=cluster.pk,
        )

    def setUp(self):
        self.client.force_login(self.admin)
        self.change_request = AllocationChangeRequest.objects.create(
            allocation=self.allocation,
            requested_by=self.admin,
            slug="cr-editable",
            extension_days=30,
        )

    @property
    def api_url(self):
        return f"/api/ras/change-requests/{self.change_request.pk}/"

    def apply_it(self):
        """Put it in the applied state without going through the transition machinery."""
        AllocationChangeRequest.objects.filter(pk=self.change_request.pk).update(
            status=AllocationChangeRequestStatusChoices.STATUS_APPLIED
        )

    def patch(self, payload):
        return self.client.patch(self.api_url, payload, content_type="application/json")

    def test_an_unapplied_request_is_still_editable(self):
        response = self.patch({"extension_days": 60})

        self.assertEqual(response.status_code, 200, response.content)
        self.change_request.refresh_from_db()
        self.assertEqual(self.change_request.extension_days, 60)

    def test_an_applied_request_cannot_be_edited_through_the_api(self):
        """The bug: this used to be a 200 and a rewritten record."""
        self.apply_it()

        response = self.patch({"extension_days": 9999})

        self.assertEqual(response.status_code, 400, response.content)
        self.change_request.refresh_from_db()
        self.assertEqual(self.change_request.extension_days, 30)

    def test_the_refusal_says_why(self):
        self.apply_it()

        response = self.patch({"justification": "rewritten"})

        self.assertIn("already been applied", str(response.content))

    def test_moving_the_status_away_in_the_same_request_does_not_get_round_it(self):
        """
        The serializer copies the payload onto the instance before validating, so a rule that read
        `self.status` would let a request that also reset the status edit itself freely.
        """
        self.apply_it()

        response = self.patch(
            {
                "status": AllocationChangeRequestStatusChoices.STATUS_REQUESTED,
                "extension_days": 9999,
            }
        )

        self.assertEqual(response.status_code, 400, response.content)
        self.change_request.refresh_from_db()
        self.assertEqual(self.change_request.status, AllocationChangeRequestStatusChoices.STATUS_APPLIED)
        self.assertEqual(self.change_request.extension_days, 30)

    def test_the_html_edit_view_still_refuses(self):
        """It refuses earlier and more bluntly than the model does, and should go on doing so."""
        self.apply_it()

        response = self.client.post(
            f"/ras/change-requests/{self.change_request.pk}/edit/",
            {"allocation": self.allocation.pk, "extension_days": 9999},
        )

        self.assertEqual(response.status_code, 403)

    def test_creating_a_request_is_unaffected(self):
        response = self.client.post(
            "/api/ras/change-requests/",
            {
                "allocation": self.allocation.pk,
                "requested_by": self.admin.pk,
                "extension_days": 10,
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201, response.content)
