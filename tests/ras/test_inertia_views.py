# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Protocol- and props-level tests for the views opted into the React frontend.

These use ColdFront's own ``TestCase`` rather than ``inertia.test.InertiaTestCase`` because the
latter builds its own unauthenticated clients, and everything here depends on the object-level
permission setup ``TestCase.setUp()`` provides. The assertions are the same ones
``assertComponentUsed``/``assertIncludesProps`` would make, read off the JSON response.
"""

import json

from django.conf import settings
from django.contrib.contenttypes.models import ContentType
from django.urls import reverse

from coldfront.ras.choices import AllocationStatusChoices
from coldfront.ras.models import Allocation, Project, Resource, ResourceType
from coldfront.users.models import User
from coldfront.utils.testing import TestCase

INERTIA_HEADERS = {"HTTP_X_INERTIA": "true"}


class AllocationInertiaTestCase(TestCase):
    """
    The allocation slice: list, detail and edit rendered as React pages.
    """

    user_permissions = (
        "ras.view_allocation",
        "ras.add_allocation",
        "ras.change_allocation",
        "ras.delete_allocation",
        "ras.view_project",
        "ras.view_resource",
        "ras.approve_allocation",
        "core.view_objectchange",
        "users.view_user",
    )

    @classmethod
    def setUpTestData(cls):
        user = User.objects.create(username="AllocationOwner")
        project = Project.objects.create(name="Project 1", owner=user)
        resource_type = ResourceType.objects.create(name="Cluster")
        resource = Resource.objects.create(name="Resource 1", slug="r-1", resource_type=resource_type)
        resource_ct = ContentType.objects.get_for_model(Resource)

        for index in range(1, 4):
            Allocation.objects.create(
                justification=f"Need resources {index}",
                project=project,
                owner=user,
                resource_object_type=resource_ct,
                resource_object_id=resource.pk,
            )

    def setUp(self):
        super().setUp()
        self.allocation = Allocation.objects.first()

    #
    # Helpers
    #

    def inertia_get(self, url, **extra):
        """
        Perform an Inertia XHR and return the decoded page object.
        """
        response = self.client.get(
            url,
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
            **{**INERTIA_HEADERS, **extra},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["Content-Type"], "application/json")
        return json.loads(response.content)

    #
    # List
    #

    def test_list_uses_the_generic_list_component(self):
        page = self.inertia_get(reverse("ras:allocation_list"))

        # The name is derived from the model. No component of this name exists on the client, so
        # it falls back to Generic/List -- which is what gives a plugin a page with no JavaScript.
        self.assertEqual(page["component"], "ras/allocation/List")
        self.assertEqual(page["props"]["model"]["label"], "ras.allocation")

    def test_list_props_include_table_actions_and_filters(self):
        props = self.inertia_get(reverse("ras:allocation_list"))["props"]

        self.assertIn("table", props)
        self.assertIn("filter_form", props)
        self.assertEqual(
            {action["name"] for action in props["actions"]},
            {"add", "bulk_import", "bulk_edit", "bulk_delete"},
        )

    def test_table_rows_carry_typed_cells(self):
        table = self.inertia_get(reverse("ras:allocation_list"))["props"]["table"]
        row = table["rows"][0]

        # A linkified column becomes a link, not markup the client has to parse.
        self.assertEqual(row["cells"]["slug"]["type"], "link")
        self.assertEqual(row["cells"]["slug"]["url"], f"/ras/allocations/{row['pk']}/")

        # A ChoiceFieldColumn becomes a badge with its colour resolved server-side.
        status = row["cells"]["status"]
        self.assertEqual(status["type"], "badge")
        self.assertEqual(status["value"], "Requested")
        self.assertTrue(status["color"])

        # A DateColumn with no value is still typed, so the client need not sniff it.
        self.assertEqual(row["cells"]["start_date"], {"type": "date", "value": None})

    def test_table_rows_carry_row_actions(self):
        table = self.inertia_get(reverse("ras:allocation_list"))["props"]["table"]
        actions = {action["name"]: action["url"] for action in table["rows"][0]["actions"]}

        pk = table["rows"][0]["pk"]
        self.assertEqual(actions["edit"], f"/ras/allocations/{pk}/edit/")
        self.assertEqual(actions["delete"], f"/ras/allocations/{pk}/delete/")

    def test_table_pagination_is_serialized(self):
        pagination = self.inertia_get(reverse("ras:allocation_list"))["props"]["table"]["pagination"]

        self.assertEqual(pagination["count"], 3)
        self.assertEqual(pagination["page"], 1)
        self.assertFalse(pagination["has_previous"])

    def test_sorting_is_applied_and_reflected_in_the_columns(self):
        table = self.inertia_get(f"{reverse('ras:allocation_list')}?sort=-slug")["props"]["table"]

        self.assertEqual(table["ordering"], ["-slug"])
        slug = next(column for column in table["columns"] if column["name"] == "slug")
        self.assertTrue(slug["is_ordered"])
        self.assertEqual(slug["direction"], "desc")
        # The header links to the opposite direction next.
        self.assertEqual(slug["order_by"], "slug")

        slugs = [row["cells"]["slug"]["value"] for row in table["rows"]]
        self.assertEqual(slugs, sorted(slugs, reverse=True))

    def test_filtering_narrows_the_table(self):
        self.allocation.status = AllocationStatusChoices.STATUS_ACTIVE
        self.allocation.save()

        table = self.inertia_get(f"{reverse('ras:allocation_list')}?status=active")["props"]["table"]

        self.assertEqual(table["pagination"]["count"], 1)
        self.assertEqual(table["rows"][0]["pk"], self.allocation.pk)

    def test_partial_reload_returns_only_the_requested_prop(self):
        page = self.inertia_get(
            reverse("ras:allocation_list"),
            HTTP_X_INERTIA_PARTIAL_DATA="table",
            HTTP_X_INERTIA_PARTIAL_COMPONENT="ras/allocation/List",
        )

        # Table sorting and paging use this instead of a full page load.
        self.assertEqual(list(page["props"].keys()), ["table"])

    #
    # Detail
    #

    def test_detail_props(self):
        page = self.inertia_get(self.allocation.get_absolute_url())
        props = page["props"]

        self.assertEqual(page["component"], "ras/allocation/Detail")
        # The object comes from the model's REST API serializer, so there is only one definition
        # of its JSON shape.
        self.assertEqual(props["object"]["id"], self.allocation.pk)
        self.assertEqual(props["object"]["display"], str(self.allocation))
        self.assertEqual(
            props["breadcrumbs"][-1],
            {"label": str(self.allocation), "url": None},
        )

    def test_detail_tabs_come_from_registered_views(self):
        props = self.inertia_get(self.allocation.get_absolute_url())["props"]

        # Tabs are @register_model_view registrations, which is also how a plugin adds one.
        self.assertIn("changelog", {tab["name"] for tab in props["tabs"]})
        for tab in props["tabs"]:
            self.assertTrue(tab["url"].startswith(self.allocation.get_absolute_url()))

    def test_the_strip_leads_with_the_objects_own_page(self):
        props = self.inertia_get(self.allocation.get_absolute_url())["props"]
        detail = props["tabs"][0]

        self.assertEqual(detail["name"], "__detail__")
        self.assertEqual(detail["url"], self.allocation.get_absolute_url())
        # Only the object's own page leaves context["tab"] unset, so it is the active one here.
        self.assertTrue(detail["is_active"])

    def test_tabs_declare_whether_their_target_is_a_react_page(self):
        """
        The flag that decides between a client-side visit and a full page load.

        A template-rendered tab must be marked False: Inertia's client rejects an HTML response,
        so visiting one with `<Link>` would break the page rather than merely reload it.
        """
        by_name = {tab["name"]: tab for tab in self.inertia_get(self.allocation.get_absolute_url())["props"]["tabs"]}

        # ObjectChangeLogView is a plain Django View -- not opted in, and not opt-in-able as-is.
        self.assertFalse(by_name["changelog"]["inertia"])
        # The object's own page is opted in, so returning to it costs no reload.
        self.assertTrue(by_name["__detail__"]["inertia"])

    def test_detail_serializes_workflow_transitions_as_actions(self):
        props = self.inertia_get(self.allocation.get_absolute_url())["props"]

        # ObjectAction subclasses in extra context become {name, label, url}, not repr strings.
        transitions = {action["name"]: action["url"] for action in props["transitions"]}
        self.assertEqual(transitions["approve"], f"/ras/allocations/{self.allocation.pk}/approve/")

    #
    # Edit
    #

    def test_edit_props_describe_the_form(self):
        page = self.inertia_get(f"/ras/allocations/{self.allocation.pk}/edit/")
        form = page["props"]["form"]

        self.assertEqual(page["component"], "ras/allocation/Edit")
        legends = [fieldset["legend"] for fieldset in form["fieldsets"]]
        self.assertIn("Allocation", legends)
        self.assertEqual(form["fields"]["slug"]["value"], self.allocation.slug)

    def test_edit_form_layout_includes_permission_dependent_fieldsets(self):
        """
        The layout must come from form.helper.layout, not form.fieldsets.

        ColdFrontModelForm.get_layout() appends Tenant and Tags fieldsets based on the user's
        permissions; reading `fieldsets` directly would silently drop them.
        """
        form = self.inertia_get(f"/ras/allocations/{self.allocation.pk}/edit/")["props"]["form"]
        self.assertNotIn("Tags", [fieldset["legend"] for fieldset in form["fieldsets"]])

        self.add_permissions("core.view_tag", "tenancy.view_tenant")
        form = self.inertia_get(f"/ras/allocations/{self.allocation.pk}/edit/")["props"]["form"]
        legends = [fieldset["legend"] for fieldset in form["fieldsets"]]
        self.assertIn("Tags", legends)
        self.assertIn("Tenant", legends)

    def test_edit_form_exposes_the_api_endpoint_for_dynamic_selects(self):
        form = self.inertia_get(f"/ras/allocations/{self.allocation.pk}/edit/")["props"]["form"]
        project = form["fields"]["project"]

        # APISelectWidget already publishes data-url; the React async select reuses that endpoint
        # rather than needing a parallel API.
        self.assertEqual(project["type"], "api-select")
        self.assertTrue(project["api_url"].startswith("/api/"))

    def test_add_view_serializes_an_unsaved_object(self):
        page = self.inertia_get(reverse("ras:allocation_add"))

        self.assertEqual(page["component"], "ras/allocation/Edit")
        self.assertIsNone(page["props"]["object"]["id"])

    def test_fields_outside_the_layout_are_still_sent(self):
        form = self.inertia_get(f"/ras/allocations/{self.allocation.pk}/edit/")["props"]["form"]

        # _init_time backs CheckLastUpdatedMixin's concurrent-edit detection; dropping it would
        # silently disable that protection.
        self.assertIn("_init_time", form["unlisted_fields"])
        self.assertIn("_init_time", form["fields"])

    def test_invalid_post_rerenders_the_component_with_errors(self):
        resource_object = f"{self.allocation.resource_object_type_id}:{self.allocation.resource_object_id}"
        response = self.client.post(
            f"/ras/allocations/{self.allocation.pk}/edit/",
            data={"slug": "", "status": "nonsense", "resource_object": resource_object},
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
            **INERTIA_HEADERS,
        )

        self.assertEqual(response.status_code, 200)
        page = json.loads(response.content)
        self.assertEqual(page["component"], "ras/allocation/Edit")

        # Validation stays entirely in Django; the errors arrive in the shape useForm() expects.
        errors = page["props"]["form"]["errors"]
        self.assertIn("status", errors)
        self.assertEqual(page["props"]["form"]["fields"]["status"]["errors"], errors["status"])

    def test_valid_post_redirects(self):
        response = self.client.post(
            f"/ras/allocations/{self.allocation.pk}/edit/",
            data={
                "slug": self.allocation.slug,
                "status": self.allocation.status,
                "project": self.allocation.project_id,
                "owner": self.allocation.owner_id,
                "justification": "Updated justification",
                "resource_object": (f"{self.allocation.resource_object_type_id}:{self.allocation.resource_object_id}"),
                "_update": "1",
            },
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
            **INERTIA_HEADERS,
        )

        self.assertIn(response.status_code, (302, 303))
        self.assertEqual(response.headers["Location"], self.allocation.get_absolute_url())
        self.allocation.refresh_from_db()
        self.assertEqual(self.allocation.justification, "Updated justification")


class InertiaProtocolTestCase(TestCase):
    """
    Protocol-level behaviour that the whole frontend depends on.
    """

    user_permissions = ("ras.view_allocation", "ras.view_project", "ras.view_projectuser")

    def test_shared_props_are_present_on_every_page(self):
        response = self.client.get(
            reverse("ras:allocation_list"),
            HTTP_X_INERTIA="true",
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
        )
        props = json.loads(response.content)["props"]

        self.assertEqual(props["auth"]["user"]["username"], self.user.username)
        for key in ("nav", "site", "plugins"):
            self.assertIn(key, props)

    def test_stale_asset_version_forces_a_reload(self):
        response = self.client.get(
            reverse("ras:allocation_list"),
            HTTP_X_INERTIA="true",
            HTTP_X_INERTIA_VERSION="stale",
        )

        self.assertEqual(response.status_code, 409)
        self.assertTrue(response.headers["X-Inertia-Location"].endswith(reverse("ras:allocation_list")))

    def test_vary_header_is_not_clobbered_by_coldfront_middleware(self):
        """
        ColdFrontMiddleware used to assign Vary rather than patch it, which destroyed Inertia's
        own Vary: X-Inertia and would have let a proxy serve JSON to a browser expecting HTML.
        """
        response = self.client.get(reverse("ras:allocation_list"))
        vary = response.headers["Vary"]

        self.assertIn("X-Inertia", vary)
        self.assertIn("HX-Request", vary)

    def test_views_not_opted_in_still_render_django_templates(self):
        """
        The coexistence guarantee: a view without ``inertia = True`` is untouched by any of this.

        Uses ProjectUser, which has not been migrated. When it is, point this at another
        template-rendered view rather than deleting the test -- proving the two UIs still run
        side by side is the whole reason the migration can be incremental.
        """
        response = self.client.get(
            reverse("ras:projectuser_list"),
            HTTP_X_INERTIA="true",
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.headers["Content-Type"].startswith("text/html"))
        self.assertNotIn("X-Inertia", response.headers)


class ProjectInertiaTestCase(TestCase):
    """
    The project slice: list, detail, edit, and the child-object tabs.

    The tabs are the reason this slice matters. A project page is mostly *other* records --
    its users, its allocations, its publications -- so ``Generic/Children`` is what makes
    "the projects pages" a React experience rather than a record page with Bootstrap tabs
    hanging off it.
    """

    user_permissions = (
        "ras.view_project",
        "ras.add_project",
        "ras.change_project",
        "ras.view_projectuser",
        "ras.add_projectuser",
        "ras.view_allocation",
        "ras.view_projectinvite",
        "users.view_user",
    )

    @classmethod
    def setUpTestData(cls):
        owner = User.objects.create(username="ProjectOwner")
        for index in range(1, 3):
            Project.objects.create(name=f"Project {index}", owner=owner)

    def setUp(self):
        super().setUp()
        self.project = Project.objects.first()

    def inertia_get(self, url, **extra):
        response = self.client.get(
            url,
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
            **{**INERTIA_HEADERS, **extra},
        )
        self.assertEqual(response.status_code, 200)
        return json.loads(response.content)

    def test_list_detail_and_edit_are_react_pages(self):
        for url, component in (
            (reverse("ras:project_list"), "ras/project/List"),
            (self.project.get_absolute_url(), "ras/project/Detail"),
            (f"{self.project.get_absolute_url()}edit/", "ras/project/Edit"),
        ):
            with self.subTest(url=url):
                self.assertEqual(self.inertia_get(url)["component"], component)

    def test_child_tab_carries_the_parent_the_child_table_and_the_active_tab(self):
        page = self.inertia_get(reverse("ras:project_users", kwargs={"pk": self.project.pk}))
        props = page["props"]

        self.assertEqual(page["component"], "ras/project/Children")
        # The parent object heads the page; the table and model describe the children.
        self.assertEqual(props["object"]["display"], self.project.name)
        self.assertEqual(props["child_model"]["label"], "ras.projectuser")
        self.assertIn("table", props)
        # The server marks the current tab, so the strip does not guess from the URL.
        self.assertEqual([tab["name"] for tab in props["tabs"] if tab["is_active"]], ["users"])
        # Every project tab is a React page, so moving between them is a client-side visit.
        self.assertTrue(all(tab["inertia"] for tab in props["tabs"]), props["tabs"])

    def test_child_tab_breadcrumbs_lead_back_to_the_project(self):
        props = self.inertia_get(reverse("ras:project_allocations", kwargs={"pk": self.project.pk}))["props"]

        self.assertEqual(
            [crumb["label"] for crumb in props["breadcrumbs"]],
            ["projects", self.project.name],
        )

    def test_template_only_header_buttons_survive_as_props(self):
        """
        ``extra_controls`` is a template block, which an Inertia page never renders.

        Every project page carries the buttons ``ras/project.html`` contributes, and each tab
        adds its own on top. Without ``extra_actions`` these would simply disappear from the
        React pages -- silently, since nothing else references them.
        """
        props = self.inertia_get(reverse("ras:project_users", kwargs={"pk": self.project.pk}))["props"]
        names = [action["name"] for action in props["extra_actions"]]

        self.assertIn("add_user", names)
        self.assertIn("import_users", names)
        # The add form needs to know which project it is adding to, and where to return.
        add_user = next(action for action in props["extra_actions"] if action["name"] == "add_user")
        self.assertIn(f"project={self.project.pk}", add_user["url"])
        self.assertIn("return_url=", add_user["url"])

    def test_tab_buttons_respect_permissions(self):
        """A user without add_projectuser gets no Add User button, as the template `if` ensures."""
        self.remove_permissions("ras.add_projectuser")
        props = self.inertia_get(reverse("ras:project_users", kwargs={"pk": self.project.pk}))["props"]

        self.assertEqual([action["name"] for action in props["extra_actions"]], [])


class AllocationTabInertiaTestCase(TestCase):
    """
    The allocation page's tabs.

    An allocation detail page is a strip of tabs, and until now only the first one was React --
    clicking any other dropped the reader back into the Bootstrap UI mid-record. Three of them
    move here, and they are three different shapes:

    * **Change Requests** is a table of child records, so it is ``Generic/Children`` -- the same
      component the five project tabs use.
    * **Storage Quota** and **Slurm Association** are the shape that had no answer yet: a tab
      whose *content* is a different record from the object the page is about. They are
      ``Generic/Detail`` reading ``record`` instead of ``object``.

    The remaining two, changelog and comments, are plain Django ``View`` subclasses and stay on
    templates; the tab strip already marks them so the client navigates to them with a full page
    load rather than an Inertia visit.
    """

    user_permissions = (
        "ras.view_allocation",
        "ras.view_allocationchangerequest",
        "ras.add_allocationchangerequest",
        "ras.view_project",
        "ras.view_resource",
        "storage.view_storagequota",
        "storage.change_storagequota",
        "slurm.view_slurmassociation",
        "slurm.change_slurmassociation",
        "core.view_objectchange",
        "core.view_commententry",
        "users.view_user",
    )

    @classmethod
    def setUpTestData(cls):
        from coldfront.slurm.models import SlurmAccount, SlurmAssociation, SlurmCluster
        from coldfront.storage.models import StorageCluster, StorageQuota, StorageResource

        user = User.objects.create(username="TabOwner")
        project = Project.objects.create(name="Tab Project", owner=user)
        resource_type = ResourceType.objects.create(name="Cluster")
        resource = Resource.objects.create(name="Resource 1", slug="r-1", resource_type=resource_type)
        resource_ct = ContentType.objects.get_for_model(Resource)

        # Two allocations: one carrying both related records, one carrying neither. The empty
        # one is what proves a tab reached with nothing behind it still renders.
        allocations = [
            Allocation.objects.create(
                justification=f"Tabs {index}",
                project=project,
                owner=user,
                resource_object_type=resource_ct,
                resource_object_id=resource.pk,
            )
            for index in range(2)
        ]

        storage_cluster = StorageCluster.objects.create(name="Storage Cluster")
        storage_resource = StorageResource.objects.create(name="Storage Resource")
        storage_resource.clusters.add(storage_cluster)
        StorageQuota.objects.create(
            allocation=allocations[0],
            storage=storage_resource,
            path="/quota/path",
            owning_user=user,
        )

        slurm_cluster = SlurmCluster.objects.create(name="Slurm Cluster")
        slurm_account = SlurmAccount.objects.create(name="Slurm Account", cluster=slurm_cluster)
        SlurmAssociation.objects.create(allocation=allocations[0], slurm_account=slurm_account)

    def setUp(self):
        super().setUp()
        self.allocation = Allocation.objects.order_by("pk").first()
        self.bare_allocation = Allocation.objects.order_by("pk").last()
        self.quota = self.allocation.storage_storagequota_extensions.first()
        self.association = self.allocation.slurm_slurmassociation_extensions.first()

    def inertia_get(self, url, **extra):
        response = self.client.get(
            url,
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
            **{**INERTIA_HEADERS, **extra},
        )
        self.assertEqual(response.status_code, 200)
        return json.loads(response.content)

    def tab_url(self, name, allocation=None):
        return reverse(f"ras:allocation_{name}", kwargs={"pk": (allocation or self.allocation).pk})

    #
    # The strip
    #

    def test_the_tabs_that_moved_are_now_client_side_visits(self):
        """
        ``tab.inertia`` is what ``ObjectHeader`` reads to pick ``<Link>`` over ``<a>``.

        Asserting it per tab rather than in aggregate is deliberate: the two that stay False are
        the plain Django views, and if one of those ever flipped True the client would ask
        Inertia to swallow an HTML response and the tab would break rather than merely reload.
        """
        props = self.inertia_get(self.allocation.get_absolute_url())["props"]
        by_name = {tab["name"]: tab["inertia"] for tab in props["tabs"]}

        for name in ("__detail__", "change_requests", "storage-quota", "slurm-association"):
            with self.subTest(tab=name):
                self.assertIs(by_name[name], True)
        for name in ("changelog", "comments"):
            with self.subTest(tab=name):
                self.assertIs(by_name[name], False)

    #
    # Change Requests: a table of child records
    #

    def test_change_requests_tab_is_the_generic_children_page(self):
        page = self.inertia_get(self.tab_url("change_requests"))
        props = page["props"]

        self.assertEqual(page["component"], "ras/allocation/Children")
        self.assertEqual(props["object"]["id"], self.allocation.pk)
        self.assertEqual(props["child_model"]["label"], "ras.allocationchangerequest")
        self.assertEqual([tab["name"] for tab in props["tabs"] if tab["is_active"]], ["change_requests"])

    def test_change_requests_tab_keeps_its_request_change_button(self):
        """
        ``ras/allocation/change_requests.html`` declares this button in an ``extra_controls``
        block, which an Inertia page never renders. Without ``extra_actions`` it would vanish.
        """
        props = self.inertia_get(self.tab_url("change_requests"))["props"]
        button = next(action for action in props["extra_actions"] if action["name"] == "request_change")

        self.assertEqual(button["url"].split("?")[0], reverse("ras:allocationchangerequest_add"))
        # The add form needs to know which allocation it is changing, and where to return.
        self.assertIn(f"allocation={self.allocation.pk}", button["url"])
        self.assertIn("return_url=", button["url"])

    def test_request_change_button_respects_permission(self):
        self.remove_permissions("ras.add_allocationchangerequest")
        props = self.inertia_get(self.tab_url("change_requests"))["props"]

        self.assertEqual(props.get("extra_actions", []), [])

    #
    # Storage Quota and Slurm Association: a tab about a related record
    #

    def test_related_record_tab_renders_the_record_not_the_page_object(self):
        page = self.inertia_get(self.tab_url("storage-quota"))
        props = page["props"]

        # The component derives from the *record's* model, not the allocation's -- otherwise
        # this tab and the allocation's own page would ask for the same one.
        self.assertEqual(page["component"], "storage/storagequota/Detail")
        # The header still belongs to the allocation.
        self.assertEqual(props["object"]["id"], self.allocation.pk)
        self.assertEqual([tab["name"] for tab in props["tabs"] if tab["is_active"]], ["storage-quota"])
        # The card does not.
        self.assertEqual(props["record"]["id"], self.quota.pk)
        self.assertEqual(props["record"]["path"], "/quota/path")
        self.assertEqual(props["model"]["label"], "storage.storagequota")

    def test_related_record_tab_buttons_act_on_the_record(self):
        """
        The Django template passes the quota to ``action_buttons``, not the page's object. Get
        this wrong and Edit silently opens the *allocation's* form from the quota's tab.
        """
        props = self.inertia_get(self.tab_url("storage-quota"))["props"]
        edit = next(action for action in props["actions"] if action["name"] == "edit")

        self.assertEqual(edit["url"], reverse("storage:storagequota_edit", kwargs={"pk": self.quota.pk}))

    def test_related_record_tab_offers_nothing_to_act_on_when_there_is_no_record(self):
        """
        An allocation need not have a quota. The tab is then hidden but still reachable by URL,
        and it must answer with an empty state rather than the allocation's own fields -- which
        is why the client distinguishes a null ``record`` from an absent one.
        """
        props = self.inertia_get(self.tab_url("storage-quota", self.bare_allocation))["props"]

        self.assertIsNone(props["record"])
        # Nothing to edit, so no button: the data form of the template's `{% if %}` guard.
        self.assertEqual(props["actions"], [])
        # The model survives, because it is the only thing left that can name what is missing.
        self.assertEqual(props["model"]["verbose_name"], "storage quota")

    def test_slurm_association_tab_uses_the_same_mechanism(self):
        page = self.inertia_get(self.tab_url("slurm-association"))
        props = page["props"]

        self.assertEqual(page["component"], "slurm/slurmassociation/Detail")
        self.assertEqual(props["object"]["id"], self.allocation.pk)
        self.assertEqual(props["record"]["id"], self.association.pk)
        self.assertEqual(props["model"]["label"], "slurm.slurmassociation")

    def test_an_ordinary_detail_page_sends_no_record(self):
        """
        The distinction the client relies on: absent means "this is a normal detail page",
        null means "this tab has nothing to show". A page that sent neither would be ambiguous.
        """
        props = self.inertia_get(self.allocation.get_absolute_url())["props"]

        self.assertNotIn("record", props)
