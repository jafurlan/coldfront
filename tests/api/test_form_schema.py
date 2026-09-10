# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
0B.5: describing a Django form so a React client can render it.

The derivation these forms perform is intricate -- resource JSON Schema, per-extension
`requestable_fields`, `requiredAction` permission gates, related-object markers that disable
themselves when their FK target is unset -- and reimplementing it in a serializer would drift from
the HTMX path for the whole strangler window. So this describes the real form, and these pin the
things a reimplementation would get wrong.
"""

from django import forms
from django.contrib.contenttypes.models import ContentType
from django.test import TestCase

from coldfront.api.forms import UnknownFormError, _describe, _field_type, _field_widget, get_form_schema
from coldfront.ras.models import Allocation, AllocationChangeRequest, Project
from coldfront.slurm.models import SlurmAssociation, SlurmCluster
from coldfront.users.models import User
from coldfront.utils.jsonschema import JSONSchemaProperty

LIST_URL = "/api/ras/allocations/form-schema/"


def by_name(payload):
    return {field["name"]: field for field in payload["fields"]}


class FieldTypeTest(TestCase):
    """The conversion table, which is the lossy half and so the half worth pinning."""

    def test_decimal_and_float_are_numbers_not_integers(self):
        """
        Django's `FloatField` and `DecimalField` both subclass `IntegerField`, so a table checked
        in the wrong order reports every decimal as an integer and a number input rejects "1.5".
        """
        self.assertEqual(_field_type(forms.DecimalField()), "number")
        self.assertEqual(_field_type(forms.FloatField()), "number")
        self.assertEqual(_field_type(forms.IntegerField()), "integer")

    def test_a_multiple_choice_field_is_an_array(self):
        self.assertEqual(_field_type(forms.MultipleChoiceField()), "array")

    def test_an_unknown_field_degrades_to_a_text_box(self):
        """A plugin's own field class must render as something, not raise."""

        class PluginField(forms.Field):
            pass

        self.assertEqual(_field_type(PluginField()), "string")
        self.assertEqual(_field_widget(PluginField()), "text")

    def test_a_field_can_override_its_own_control(self):
        """`ui_schema` is the hook for a field the table cannot classify."""

        class WeirdField(forms.CharField):
            ui_schema = {"widget": "colour-picker"}

        form = forms.Form()
        form.fields["shade"] = WeirdField(label="Shade")

        descriptor = _describe(form, "shade", form.fields["shade"], {})

        self.assertEqual(descriptor["widget"], "colour-picker")


class AllocationFormSchemaTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="form-admin")
        cls.project = Project.objects.create(name="Form project", owner=cls.admin)
        cls.cluster = SlurmCluster.objects.create(name="Form cluster")
        cls.resource_value = f"{ContentType.objects.get_for_model(SlurmCluster).pk}:{cls.cluster.pk}"

    def setUp(self):
        self.client.force_login(self.admin)

    def get(self, params=None):
        response = self.client.get(LIST_URL, params or {})
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def test_it_requires_authentication(self):
        self.client.logout()

        self.assertIn(self.client.get(LIST_URL).status_code, (401, 403))

    def test_it_describes_the_add_form_by_default(self):
        payload = self.get()

        self.assertEqual(payload["model"], "ras.allocation")
        self.assertEqual(payload["view"], "add")
        self.assertIsNone(payload["object_id"])

    def test_a_field_carries_what_a_control_needs(self):
        field = by_name(self.get())["slug"]

        self.assertEqual(field["label"], "Slug")
        self.assertFalse(field["required"])
        self.assertEqual(field["type"], "string")
        self.assertEqual(field["constraints"]["max_length"], 50)

    def test_choices_are_inlined_when_they_are_enumerable(self):
        values = {choice["value"] for choice in by_name(self.get())["status"]["choices"]}

        self.assertIn("requested", values)
        self.assertIn("active", values)

    def test_a_pointer_to_another_model_is_a_reference_rather_than_inlined_choices(self):
        """
        `DynamicModelChoiceField` exists to avoid the query that rendering its options costs, so
        inlining every project in a deployment here would undo the point of it.
        """
        field = by_name(self.get())["project"]

        self.assertNotIn("choices", field)
        self.assertEqual(field["reference"]["model"], "ras.project")
        self.assertEqual(field["reference"]["api"], "/api/ras/projects/")
        self.assertFalse(field["reference"]["multiple"])

    def test_a_reference_carries_the_filtering_the_django_widget_applies(self):
        """Otherwise the SPA offers choices the server-rendered form would have excluded."""
        field = by_name(self.get())["tenant"]

        self.assertEqual(field["reference"]["params"], {"group_id": "$tenant_group"})

    def test_a_many_valued_reference_says_so(self):
        field = by_name(self.get())["tags"]

        self.assertEqual(field["type"], "array")
        self.assertTrue(field["reference"]["multiple"])

    #
    # The dynamic half: the HTMX round trip, as JSON
    #

    def test_the_field_that_rebuilds_the_form_is_flagged(self):
        self.assertTrue(by_name(self.get())["resource_object"]["reloads"])
        self.assertFalse(by_name(self.get())["slug"]["reloads"])

    def test_choosing_a_resource_adds_that_resources_extension_fields(self):
        """
        The same round trip HTMX makes, returning JSON. Not resolvable in the browser: which
        extensions apply depends on the resource, which the server knows and the client does not.
        """
        before = by_name(self.get({"view": "request"}))
        after = by_name(self.get({"view": "request", "resource_object": self.resource_value}))

        self.assertNotIn("ext_slurmassociation_fairshare", before)
        self.assertIn("ext_slurmassociation_fairshare", after)

    def test_an_extension_field_says_what_it_writes(self):
        """
        The `ext_` prefix is not a contract a client should be parsing: an extension model whose
        name contains an underscore would break it, and the server already knows the answer.
        """
        field = by_name(self.get({"view": "request", "resource_object": self.resource_value}))[
            "ext_slurmassociation_fairshare"
        ]

        self.assertEqual(
            field["source"],
            {"kind": "extension", "model": "slurm.slurmassociation", "field": "fairshare"},
        )

    def test_field_names_match_the_ones_the_html_form_posts(self):
        """
        The whole reason to describe the real form: the submit payload has the same shape for both
        frontends, so one validation path serves both for the length of the migration.
        """
        from coldfront.ras.forms import AllocationRequestForm

        described = set(by_name(self.get({"view": "request", "resource_object": self.resource_value})))
        rendered = set(AllocationRequestForm(data={"resource_object": self.resource_value}, user=self.admin).fields)

        self.assertEqual(described, rendered)

    #
    # Naming a view
    #

    def test_another_registered_view_can_be_named(self):
        payload = self.get({"view": "request"})

        self.assertEqual(payload["view"], "request")

    def test_an_unknown_view_is_a_400_naming_the_problem(self):
        response = self.client.get(LIST_URL, {"view": "no-such-view"})

        self.assertEqual(response.status_code, 400)
        self.assertIn("no view named", str(response.content))

    def test_a_view_without_a_form_is_refused(self):
        response = self.client.get(LIST_URL, {"view": "list"})

        self.assertEqual(response.status_code, 400)
        self.assertIn("has no form", str(response.content))

    def test_every_model_that_has_an_add_form_can_describe_it(self):
        """One endpoint, every model, the same bargain `meta` makes."""
        for url in ("/api/ras/projects/form-schema/", "/api/core/tags/form-schema/"):
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, 200, response.content)
                self.assertTrue(response.json()["fields"])


class EditFormSchemaTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="edit-form-admin")
        cls.project = Project.objects.create(name="Edit project", owner=cls.admin)
        cluster = SlurmCluster.objects.create(name="Edit cluster")
        cls.allocation = Allocation.objects.create(
            justification="because",
            project=cls.project,
            owner=cls.admin,
            resource_object_type=ContentType.objects.get_for_model(SlurmCluster),
            resource_object_id=cluster.pk,
        )

    def setUp(self):
        self.client.force_login(self.admin)

    def test_the_detail_route_describes_the_edit_form_bound_to_the_object(self):
        response = self.client.get(f"/api/ras/allocations/{self.allocation.pk}/form-schema/")

        self.assertEqual(response.status_code, 200, response.content)
        payload = response.json()
        self.assertEqual(payload["view"], "edit")
        self.assertEqual(payload["object_id"], self.allocation.pk)
        self.assertEqual(by_name(payload)["justification"]["initial"], "because")


class ChangeRequestFormSchemaTest(TestCase):
    """
    `$related:<fk>.<field>` markers, which only the change-request form builds.

    `AllocationExtensionFormMixin` builds requestable fields in its default "request" mode and adds
    changeable ones -- including the related-object markers -- only in "change" mode.
    """

    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(username="cr-form-admin")
        project = Project.objects.create(name="CR form project", owner=cls.admin)
        cluster = SlurmCluster.objects.create(name="CR form cluster")
        cls.allocation = Allocation.objects.create(
            justification="because",
            project=project,
            owner=cls.admin,
            resource_object_type=ContentType.objects.get_for_model(SlurmCluster),
            resource_object_id=cluster.pk,
        )

    def related_fields(self):
        change_request = AllocationChangeRequest.objects.create(
            allocation=self.allocation,
            requested_by=self.admin,
            slug="cr-form",
            extension_days=1,
        )
        payload = get_form_schema(AllocationChangeRequest, self.admin, "edit", instance=change_request)
        return [f for f in payload["fields"] if f.get("source", {}).get("kind") == "related"]

    def test_a_related_marker_is_reported_as_structured_data(self):
        """
        The point of describing the real form: `$related:slurm_account.service_units` never
        reaches a client as a magic string it would have to parse.
        """
        SlurmAssociation.objects.create(allocation=self.allocation)

        related = self.related_fields()

        self.assertTrue(related, "expected a $related: field on the change request form")
        field = related[0]
        self.assertEqual(field["source"]["kind"], "related")
        self.assertEqual(field["source"]["model"], "slurm.slurmassociation")
        self.assertEqual(field["source"]["fk"], "slurm_account")
        self.assertEqual(field["source"]["target_model"], "slurm.slurmaccount")

    def test_a_related_field_with_no_target_is_disabled_and_says_why(self):
        """
        The form disables the field and explains when nothing is linked yet. A client reading only
        `required` would render an editable control whose value could never be saved.
        """
        SlurmAssociation.objects.create(allocation=self.allocation)

        for field in self.related_fields():
            with self.subTest(field=field["name"]):
                self.assertTrue(field["disabled"])
                self.assertIn("linked to this allocation", field["help_text"])


class UnknownFormTest(TestCase):
    def test_naming_a_view_that_does_not_exist(self):
        with self.assertRaises(UnknownFormError):
            get_form_schema(Project, User.objects.create_superuser(username="u"), "nope")


class JSONSchemaPropertyTest(TestCase):
    def test_a_property_round_trips_to_json_schema(self):
        prop = JSONSchemaProperty(type="integer", title="Size", minimum=1, multipleOf=2)

        self.assertEqual(
            prop.to_json_schema(),
            {"type": "integer", "title": "Size", "minimum": 1, "multipleOf": 2},
        )

    def test_the_permission_gate_is_not_part_of_the_schema(self):
        """
        `requiredAction` says who may set a value, which is ColdFront's, not JSON Schema's -- and a
        property the user may not set is left out of the form rather than described to them.
        """
        prop = JSONSchemaProperty(type="string", requiredAction="change")

        self.assertNotIn("requiredAction", prop.to_json_schema())
