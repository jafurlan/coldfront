# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
``GenericObjectField`` -- the representation every GenericForeignKey renders through.

A generic relation can point at any model, so there is no serializer to nest and the API returns
an identity instead. These tests pin the shape, because the SPA renders it and the generated
client is typed from it.
"""

from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext

from coldfront.ras.choices import AllocationStatusChoices
from coldfront.ras.models import Allocation, Project, Resource, ResourceType
from coldfront.users.models import ObjectPermission, User

LIST_URL = "/api/ras/allocations/"

#: Every key a client may rely on. Removing one is a breaking change to the generated client.
GENERIC_OBJECT_KEYS = {"id", "type", "display", "url"}


class GenericObjectFieldTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user(username="pi")
        cls.project = Project.objects.create(name="Project 1", owner=cls.user)
        resource_type = ResourceType.objects.create(name="Cluster")
        cls.resource = Resource.objects.create(name="Resource 1", slug="r-1", resource_type=resource_type)
        cls.resource_ct = ContentType.objects.get_for_model(Resource)
        cls.allocation = cls.make_allocation("charlie")

        view = ObjectPermission.objects.create(name="view allocations", actions=["view"])
        view.object_types.add(ContentType.objects.get_for_model(Allocation))
        view.users.add(cls.user)

    @classmethod
    def make_allocation(cls, description, resource=None):
        resource = resource or cls.resource
        return Allocation.objects.create(
            justification="Need resources",
            description=description,
            project=cls.project,
            owner=cls.user,
            status=AllocationStatusChoices.STATUS_ACTIVE,
            resource_object_type=ContentType.objects.get_for_model(resource),
            resource_object_id=resource.pk,
        )

    def setUp(self):
        self.client.force_login(self.user)

    def detail(self):
        response = self.client.get(f"{LIST_URL}{self.allocation.pk}/")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_renders_the_referenced_object(self):
        resource_object = self.detail()["resource_object"]

        self.assertEqual(set(resource_object), GENERIC_OBJECT_KEYS)
        self.assertEqual(resource_object["id"], self.resource.pk)
        self.assertEqual(resource_object["type"], "ras.resource")
        self.assertEqual(resource_object["display"], str(self.resource))

    def test_url_is_the_referenced_object_s_own_page(self):
        """
        The django-tables2 column linkifies this object, so the API has to say where it points or
        the SPA cell is a regression against the page it replaces.
        """
        self.assertEqual(self.detail()["resource_object"]["url"], self.resource.get_absolute_url())

    def test_is_null_when_the_reference_dangles(self):
        """
        The columns are non-nullable, but nothing enforces that the id resolves -- deleting the
        target leaves a row whose GenericForeignKey is None.
        """
        self.allocation.resource_object_id = self.resource.pk + 1000
        self.allocation.save()

        self.assertIsNone(self.detail()["resource_object"])

    def test_type_survives_a_reference_to_another_model(self):
        allocation = self.make_allocation("delta", resource=self.project)

        response = self.client.get(f"{LIST_URL}{allocation.pk}/")

        self.assertEqual(response.json()["resource_object"]["type"], "ras.project")

    def test_costs_no_query_per_row(self):
        """
        The field it replaced was a SerializerMethodField, which sources from '*' and so was
        invisible to get_prefetches_for_serializer() -- every row fetched its own resource.
        """
        with CaptureQueriesContext(connection) as one_row:
            self.assertEqual(self.client.get(f"{LIST_URL}?limit=50").json()["count"], 1)

        for description in ("alpha", "bravo", "delta", "echo"):
            self.make_allocation(description)

        with CaptureQueriesContext(connection) as five_rows:
            self.assertEqual(self.client.get(f"{LIST_URL}?limit=50").json()["count"], 5)

        self.assertEqual(len(five_rows), len(one_row))

    def test_is_the_same_shape_in_another_app(self):
        """One field, not five copies: billing's generic relations render identically."""
        from coldfront.billing.api.serializers.invoices import InvoiceLineItemSerializer
        from coldfront.billing.api.serializers.rates import RateSerializer

        for serializer_class, field_name in (
            (RateSerializer, "scope_object"),
            (InvoiceLineItemSerializer, "source_object"),
        ):
            with self.subTest(serializer=serializer_class.__name__):
                field = serializer_class().fields[field_name]
                self.assertEqual(type(field).__name__, "GenericObjectField")
