# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
0B.4: the filters a list endpoint accepts, which the OpenAPI schema cannot fully describe.

A ColdFront filterset is built per instance. `ColdFrontModelFilterSet.__init__` adds a `cf_<name>`
filter for every custom field defined on the model -- deployment data, not code -- and
`AttributeFilterSetMixin` accepts open-ended `attr_<lookup>` parameters turned into JSON queries.
drf-spectacular introspects the class, so it sees neither, and the generated client's typed query
parameters are complete for the static filters and silently missing the rest.
"""

from django.contrib.contenttypes.models import ContentType
from django.test import TestCase

from coldfront.core.models import CustomField
from coldfront.ras.models import Allocation, Project
from coldfront.users.models import User

FILTERS_URL = "/api/ras/allocations/filters/"


def by_name(payload):
    return {entry["name"]: entry for entry in payload["filters"]}


class FilterDescriptorTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="filters-admin")

    def setUp(self):
        self.client.force_login(self.admin)

    def get(self, url=FILTERS_URL):
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def test_it_requires_authentication(self):
        self.client.logout()

        self.assertIn(self.client.get(FILTERS_URL).status_code, (401, 403))

    def test_it_names_the_model(self):
        self.assertEqual(self.get()["model"], "ras.allocation")

    def test_a_static_filter_says_what_it_does_to_the_queryset(self):
        """`created` and `created__gte` are different controls, and the name alone does not say."""
        descriptor = by_name(self.get())["start_date"]

        self.assertEqual(descriptor["field"], "start_date")
        self.assertEqual(descriptor["lookup"], "gte")
        self.assertEqual(descriptor["type"], "date")

    def test_choices_are_inlined_when_they_are_a_fixed_list(self):
        values = {choice["value"] for choice in by_name(self.get())["status"]["choices"]}

        self.assertIn("active", values)
        self.assertIn("requested", values)

    def test_a_filter_that_points_at_a_model_is_a_reference(self):
        """Enumerating every project in a deployment would cost a query and be stale on arrival."""
        descriptor = by_name(self.get())["project_id"]

        self.assertNotIn("choices", descriptor)
        self.assertEqual(descriptor["type"], "reference")
        self.assertEqual(descriptor["reference"]["model"], "ras.project")
        self.assertEqual(descriptor["reference"]["api"], "/api/ras/projects/")

    def test_a_reference_says_which_field_its_values_are(self):
        """`TagFilter` matches on slug, so a client sending ids would silently match nothing."""
        descriptor = by_name(self.get())["tag"]

        self.assertEqual(descriptor["reference"]["model"], "core.tag")
        self.assertEqual(descriptor["reference"]["value_field"], "slug")

    def test_a_repeatable_filter_says_whether_repeats_narrow_or_widen(self):
        """Two tags means "has both"; two projects means "either". Same syntax, opposite meaning."""
        descriptors = by_name(self.get())

        self.assertTrue(descriptors["tag"]["multiple"])
        self.assertTrue(descriptors["tag"]["conjoined"])
        self.assertTrue(descriptors["project_id"]["multiple"])
        self.assertFalse(descriptors["project_id"]["conjoined"])

    #
    # The half the schema cannot see
    #

    def test_a_custom_field_gets_a_filter_the_schema_knows_nothing_about(self):
        field = CustomField.objects.create(name="grant_code", label="Grant code", type="text")
        field.object_types.add(ContentType.objects.get_for_model(Allocation))

        descriptor = by_name(self.get())["cf_grant_code"]

        self.assertTrue(descriptor["custom_field"])
        self.assertEqual(descriptor["label"], "Grant code")
        self.assertEqual(descriptor["field"], "custom_field_data__grant_code")

    def test_a_custom_field_filter_is_labelled_by_the_field_not_the_parameter(self):
        """Without a label django-filter derives one from the parameter name: "Cf grant code"."""
        field = CustomField.objects.create(name="grant_code", type="text")
        field.object_types.add(ContentType.objects.get_for_model(Allocation))

        self.assertEqual(by_name(self.get())["cf_grant_code"]["label"], "Grant code")

    def test_a_custom_field_on_another_model_does_not_appear(self):
        field = CustomField.objects.create(name="only_projects", type="text")
        field.object_types.add(ContentType.objects.get_for_model(Project))

        self.assertNotIn("cf_only_projects", by_name(self.get()))

    def test_the_open_ended_attribute_lookups_are_described_as_a_shape(self):
        """
        There is no list to give. Any `attr_<lookup>` is accepted and applied as a JSON query, and
        the keys come from whichever resource schema an allocation happens to use.
        """
        described = self.get()["attribute_filters"]

        self.assertEqual(described["prefix"], "attr_")
        self.assertEqual(described["field"], "attribute_data")

    def test_a_model_without_attribute_filtering_says_so_rather_than_inventing_a_prefix(self):
        self.assertIsNone(self.get("/api/ras/projects/filters/")["attribute_filters"])

    def test_available_on_every_model(self):
        for url in ("/api/ras/projects/filters/", "/api/users/users/filters/", "/api/core/tags/filters/"):
            with self.subTest(url=url):
                payload = self.get(url)
                self.assertTrue(payload["filters"])

    def test_the_described_filters_are_the_ones_the_endpoint_honours(self):
        """
        The point of instantiating the filterset rather than introspecting the class: what is
        described has to be what a request would actually be filtered by.
        """
        field = CustomField.objects.create(name="grant_code", label="Grant code", type="text")
        field.object_types.add(ContentType.objects.get_for_model(Allocation))

        from coldfront.ras.filtersets import AllocationFilterSet

        described = set(by_name(self.get()))
        actual = set(AllocationFilterSet(data=None, queryset=Allocation.objects.none()).filters)

        self.assertEqual(described, actual)
