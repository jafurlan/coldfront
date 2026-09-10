# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The plugin frontend contract, exercised through ``tests.demo_react_plugin``.

The claim under test is the one the whole design rests on: a plugin can extend the React UI the
way it extends the Django UI, and the parts that need no custom UI need no JavaScript at all.
"""

import json
import re
from pathlib import Path

from django.conf import settings
from django.contrib.contenttypes.models import ContentType
from django.urls import reverse

from coldfront.core.templatetags.inertia import SHARED_MODULES, inertia_importmap
from coldfront.inertia.slots import SLOT_NAMES, serialize_slots, slots_for_kind
from coldfront.inertia.version import compute_asset_version
from coldfront.plugins.templates import PluginTemplateExtension
from coldfront.ras.models import Allocation, Project, Resource, ResourceType
from coldfront.registry import registry
from coldfront.users.models import User
from coldfront.utils.testing import TestCase
from tests.demo_react_plugin.component_content import AllocationSidebarExtension
from tests.demo_react_plugin.models import Widget

INERTIA_HEADERS = {"HTTP_X_INERTIA": "true"}


class PluginRegistrationTestCase(TestCase):
    """
    What the plugin puts into the registry at startup.
    """

    def test_bundle_is_registered_under_the_plugin_label(self):
        self.assertEqual(
            registry["plugins"]["inertia_bundles"]["demo_react_plugin"],
            "demo_react_plugin/plugin.js",
        )

    def test_component_extension_is_registered_for_its_model(self):
        extensions = registry["plugins"]["component_extensions"]["ras.allocation"]
        self.assertTrue(any(e.__name__ == "AllocationSidebarExtension" for e in extensions))

    def test_component_extension_mirrors_the_template_extension_api(self):
        """
        The React extension must not be a second vocabulary to learn: same slot names.
        """
        template_methods = {
            name
            for name in dir(PluginTemplateExtension)
            if not name.startswith("_") and name != "render" and callable(getattr(PluginTemplateExtension, name))
        }
        self.assertEqual(set(SLOT_NAMES), template_methods)

    def test_bundle_file_exists_and_keeps_shared_deps_external(self):
        """
        The bundle must import react and @coldfront/ui as bare specifiers so the page's import map
        resolves them to the host's copies. Bundling its own React would break hooks silently.
        """
        bundle_dir = Path(__file__).resolve().parents[1] / "demo_react_plugin" / "static" / "demo_react_plugin"
        self.assertTrue((bundle_dir / "plugin.js").is_file())

        chunks = list(bundle_dir.glob("AllocationUsageCard-*.js"))
        self.assertEqual(len(chunks), 1, "expected exactly one built card chunk")
        source = chunks[0].read_text()
        self.assertIn('from "react"', source)
        self.assertIn('from "@coldfront/ui"', source)
        # A bundled React would show up as the implementation, not an import.
        self.assertNotIn("react.production", source)

    def test_stylesheet_is_registered_under_the_plugin_label(self):
        self.assertEqual(
            registry["plugins"]["inertia_stylesheets"]["demo_react_plugin"],
            "demo_react_plugin/plugin.css",
        )

    def test_plugin_stylesheet_carries_utilities_the_host_does_not(self):
        """
        The point of a per-plugin stylesheet.

        Tailwind emits only the utility classes it can see at build time, and the host build never
        scans plugin source. So a utility written in the plugin exists solely because the plugin
        compiled it -- if plugin stylesheets were dropped, these classes would match nothing.

        The witnesses have to be utilities the *host* never uses, which makes them a maintenance
        point: `font-mono` and `grid-cols-2` were witnesses until the host design started using
        both. When that happens the fix is to pick another plugin-only utility, never to drop the
        assertion -- the contract it guards is the whole reason plugin stylesheets exist.
        """
        plugin_css = (
            Path(__file__).resolve().parents[1] / "demo_react_plugin" / "static" / "demo_react_plugin" / "plugin.css"
        ).read_text()
        # STATICFILES_DIRS[0] is the Vite output directory.
        host_css = (Path(settings.STATICFILES_DIRS[0]) / "inertia.css").read_text()

        for utility in (".border-dashed", ".border-2", ".gap-y-1"):
            with self.subTest(utility=utility):
                self.assertIn(utility, plugin_css)
                self.assertNotIn(utility, host_css)

    def test_plugin_stylesheet_defers_coldfront_tokens_to_the_host(self):
        """
        A plugin must not ship its own copy of ColdFront's design token *values*.

        static/src/inertia/theme.css declares them with `@theme inline`, which substitutes
        `var(--primary)` into the generated utility rather than re-declaring the token. So the
        plugin's `bg-primary` resolves against whatever the host currently says -- including dark
        mode, and including a change the host makes later without the plugin being rebuilt.
        """
        plugin_css = (
            Path(__file__).resolve().parents[1] / "demo_react_plugin" / "static" / "demo_react_plugin" / "plugin.css"
        ).read_text()

        self.assertIn("var(--primary)", plugin_css)
        for token in ("--primary:", "--muted-foreground:", "--background:"):
            with self.subTest(token=token):
                self.assertNotIn(token, plugin_css)

    def test_stylesheet_url_is_advertised_to_the_client(self):
        from coldfront.inertia.plugins import get_plugin_styles

        names = [sheet["name"] for sheet in get_plugin_styles()]
        self.assertIn("demo_react_plugin", names)


class PluginNoJavaScriptTestCase(TestCase):
    """
    A plugin model gets working React pages with no frontend code of its own.
    """

    user_permissions = (
        "demo_react_plugin.view_widget",
        "demo_react_plugin.add_widget",
        "demo_react_plugin.change_widget",
    )

    @classmethod
    def setUpTestData(cls):
        Widget.objects.create(name="Widget A", size=3)
        Widget.objects.create(name="Widget B", size=5, enabled=False)

    def inertia_get(self, url):
        response = self.client.get(
            url,
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
            **INERTIA_HEADERS,
        )
        self.assertEqual(response.status_code, 200)
        return json.loads(response.content)

    def test_list_page_falls_back_to_the_generic_component(self):
        page = self.inertia_get(reverse("plugins:demo_react_plugin:widget_list"))

        # No component of this name is shipped by anyone; the client resolves Generic/List.
        self.assertEqual(page["component"], "demo_react_plugin/widget/List")
        self.assertEqual(page["props"]["model"]["label"], "demo_react_plugin.widget")
        self.assertEqual(page["props"]["table"]["pagination"]["count"], 2)

    def test_list_cells_are_typed_for_a_plugin_table(self):
        table = self.inertia_get(reverse("plugins:demo_react_plugin:widget_list"))["props"]["table"]
        by_name = {row["cells"]["name"]["value"]: row for row in table["rows"]}

        self.assertEqual(by_name["Widget A"]["cells"]["enabled"], {"type": "boolean", "value": True})
        self.assertEqual(by_name["Widget B"]["cells"]["enabled"], {"type": "boolean", "value": False})
        self.assertEqual(by_name["Widget A"]["cells"]["name"]["type"], "link")

    def test_detail_page_works_without_a_rest_api_serializer(self):
        widget = Widget.objects.get(name="Widget A")
        page = self.inertia_get(widget.get_absolute_url())

        # The plugin ships no DRF serializer, so serialize_object() uses its fallback.
        self.assertEqual(page["component"], "demo_react_plugin/widget/Detail")
        self.assertEqual(page["props"]["object"]["display"], "Widget A")
        self.assertEqual(page["props"]["object"]["display_url"], widget.get_absolute_url())

    def test_detail_props_carry_the_model_fields_without_a_serializer(self):
        """
        The fallback must serialize the object's own fields, not just its identity.

        Every plugin model reaches this path -- ``get_serializer_for_model()`` looks under
        ``coldfront.<app_label>``, which an out-of-tree plugin cannot occupy. ``Generic/Detail``
        treats id/url/display/display_url as header content and lists everything else, so a
        fallback returning only those four keys renders an empty Record card. That is exactly
        the regression this guards.
        """
        widget = Widget.objects.get(name="Widget A")
        props = self.inertia_get(widget.get_absolute_url())["props"]["object"]

        self.assertEqual(props["name"], "Widget A")
        self.assertEqual(props["size"], widget.size)
        self.assertEqual(props["enabled"], widget.enabled)

        # Anything the detail page can actually list: the identity keys are the header.
        listed = set(props) - {"id", "url", "display", "display_url"}
        self.assertTrue(listed, "detail page would render an empty Record card")

        # Plumbing stays out. Custom field values are their own rows in the Django UI, and the
        # raw JSON blob is not something a reader can use.
        self.assertNotIn("custom_field_data", props)

    def test_nested_objects_keep_the_brief_fallback_shape(self):
        """
        A model referenced from another page is rendered as one link, so its fields are noise.
        """
        from coldfront.inertia.props import serialize_object

        widget = Widget.objects.get(name="Widget A")
        nested = serialize_object(widget, nested=True)

        self.assertEqual(set(nested), {"id", "display", "display_url"})

    def test_edit_page_describes_the_plugin_form(self):
        widget = Widget.objects.get(name="Widget A")
        page = self.inertia_get(f"{widget.get_absolute_url()}edit/")
        form = page["props"]["form"]

        self.assertEqual(page["component"], "demo_react_plugin/widget/Edit")
        self.assertEqual(
            [fieldset["fields"] for fieldset in form["fieldsets"] if fieldset["legend"] == "Widget"],
            [["name", "size", "enabled", "description"]],
        )
        self.assertEqual(form["fields"]["enabled"]["type"], "checkbox")

    def test_nav_item_reaches_the_react_shell(self):
        nav = self.inertia_get(reverse("plugins:demo_react_plugin:widget_list"))["props"]["nav"]
        menu = next((m for m in nav if m["label"] == "Demo React"), None)

        self.assertIsNotNone(menu, "plugin menu missing from the React shell's nav prop")
        item = menu["groups"][0]["items"][0]
        self.assertEqual(item["url"], reverse("plugins:demo_react_plugin:widget_list"))
        self.assertTrue(item["buttons"])

    def test_bundle_url_is_advertised_to_the_client(self):
        bundles = self.inertia_get(reverse("plugins:demo_react_plugin:widget_list"))["props"]["plugins"]["bundles"]

        # main.tsx reads this from the initial page JSON and imports each bundle before mounting.
        self.assertIn(
            {"name": "demo_react_plugin", "url": "/static/demo_react_plugin/plugin.js"},
            bundles,
        )


class PluginSlotsTestCase(TestCase):
    """
    Plugin components injected into core pages.
    """

    user_permissions = ("ras.view_allocation",)

    @classmethod
    def setUpTestData(cls):
        user = User.objects.create(username="SlotOwner")
        project = Project.objects.create(name="Project 1", owner=user)
        resource_type = ResourceType.objects.create(name="Cluster")
        resource = Resource.objects.create(name="Resource 1", slug="r-1", resource_type=resource_type)
        Allocation.objects.create(
            justification="Need resources",
            project=project,
            owner=user,
            resource_object_type=ContentType.objects.get_for_model(Resource),
            resource_object_id=resource.pk,
        )
        Widget.objects.create(name="Widget A")

    def test_right_page_slot_is_populated_on_the_target_model(self):
        allocation = Allocation.objects.first()
        response = self.client.get(
            allocation.get_absolute_url(),
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
            **INERTIA_HEADERS,
        )
        slots = json.loads(response.content)["props"]["slots"]

        self.assertEqual(len(slots["right_page"]), 1)
        entry = slots["right_page"][0]
        self.assertEqual(entry["component"], "plugins/demo_react_plugin/AllocationUsageCard")
        self.assertEqual(entry["props"]["allocation"], str(allocation))
        self.assertEqual(entry["props"]["widget_count"], 1)

    def test_slots_are_empty_for_models_the_extension_does_not_target(self):
        widget = Widget.objects.first()
        self.add_permissions("demo_react_plugin.view_widget")
        response = self.client.get(
            widget.get_absolute_url(),
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
            **INERTIA_HEADERS,
        )

        # models = ["ras.allocation"] must actually filter.
        self.assertEqual(json.loads(response.content)["props"]["slots"], {})

    def test_serialize_slots_skips_methods_the_extension_did_not_override(self):
        allocation = Allocation.objects.first()
        request = self.client.get(allocation.get_absolute_url()).wsgi_request
        slots = serialize_slots(allocation, request, kind="Detail")

        # The extension implements only right_page, so nothing else may appear.
        self.assertEqual(set(slots), {"right_page"})

    def test_component_helper_namespaces_by_plugin(self):
        # Namespacing means two plugins can each ship a component of the same name.
        reference = AllocationSidebarExtension({}).component("Thing", {"a": 1})

        self.assertEqual(reference["component"], "plugins/demo_react_plugin/Thing")
        self.assertEqual(reference["props"], {"a": 1})

    def test_component_helper_rejects_non_dict_props(self):
        with self.assertRaises(TypeError):
            AllocationSidebarExtension({}).component("Thing", ["not", "a", "dict"])

    def test_plugin_tab_is_added_to_a_core_model(self):
        allocation = Allocation.objects.first()
        response = self.client.get(
            allocation.get_absolute_url(),
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
            **INERTIA_HEADERS,
        )
        tabs = {tab["name"]: tab["url"] for tab in json.loads(response.content)["props"]["tabs"]}

        # Django still owns routing, so the tab has a real URL and no client-side registration.
        self.assertEqual(tabs["demo_usage"], f"{allocation.get_absolute_url()}demo-usage/")

    def test_plugin_tab_page_names_a_component_from_the_bundle(self):
        allocation = Allocation.objects.first()
        response = self.client.get(
            f"{allocation.get_absolute_url()}demo-usage/",
            HTTP_X_INERTIA_VERSION=settings.INERTIA_VERSION,
            **INERTIA_HEADERS,
        )
        page = json.loads(response.content)

        self.assertEqual(page["component"], "plugins/demo_react_plugin/AllocationUsagePage")
        self.assertEqual(page["props"]["usage"]["allocation"], str(allocation))


class ImportMapTestCase(TestCase):
    """
    The import map is what lets a prebuilt plugin bundle share the host's React.

    It has to work in Vite dev mode too. It previously did not: the tag returned nothing, so a
    plugin's bare `import ... from "react"` had nothing to resolve against, and the bundle failed
    to load with the symptom surfacing much later as "No Inertia component for plugins/...".
    """

    def test_production_map_points_at_the_built_vendor_files(self):
        with self.settings(DJANGO_VITE={"default": {"dev_mode": False, "dev_server_port": 5173}}):
            imports = self._imports()

        self.assertEqual(set(imports), set(SHARED_MODULES))
        for url in imports.values():
            self.assertTrue(url.startswith(settings.STATIC_URL), url)

    def test_dev_map_points_at_the_running_vite_server(self):
        with self.settings(DJANGO_VITE={"default": {"dev_mode": True, "dev_server_port": 5173}}):
            imports = self._imports()

        # Same specifiers in both modes, or a plugin would work in one and not the other.
        self.assertEqual(set(imports), set(SHARED_MODULES))
        for url in imports.values():
            self.assertTrue(url.startswith("http://localhost:5173/"), url)

        # Must be the modules Vite is serving, not the built ones: loading the built vendor files
        # here would put a second React on the page and break hooks.
        self.assertTrue(imports["@coldfront/ui"].endswith("/inertia/ui/index.ts"))
        self.assertTrue(imports["react"].endswith("/inertia/vendor/react.js"))

    @staticmethod
    def _imports():
        rendered = str(inertia_importmap())
        return json.loads(re.search(r">(.*)</script>", rendered, re.S).group(1))["imports"]


class AssetVersionTestCase(TestCase):
    """
    Installing or rebuilding a plugin must invalidate stale clients.
    """

    def test_version_changes_when_a_plugin_bundle_changes(self):
        bundle_dir = Path(settings.PROJECT_ROOT) / "coldfront" / "static" / "bundles"
        plugins = ["tests.demo_react_plugin"]

        before = compute_asset_version("2.0.0", bundle_dir, plugins)
        bundle = (
            Path(__file__).resolve().parents[1] / "demo_react_plugin" / "static" / "demo_react_plugin" / "plugin.js"
        )
        original = bundle.read_bytes()
        try:
            bundle.write_bytes(original + b"\n// touched\n")
            after = compute_asset_version("2.0.0", bundle_dir, plugins)
        finally:
            bundle.write_bytes(original)

        # Otherwise a client would keep the old resolver after a plugin upgrade.
        self.assertNotEqual(before, after)

    def test_version_changes_when_only_a_plugin_stylesheet_changes(self):
        """
        A plugin can change the page without touching a byte of JavaScript, so the asset version
        has to cover its stylesheets or stale clients keep the old CSS.
        """
        bundle_dir = Path(settings.STATICFILES_DIRS[0])
        plugins = ["tests.demo_react_plugin"]
        css = Path(__file__).resolve().parents[1] / "demo_react_plugin" / "static" / "demo_react_plugin" / "plugin.css"

        before = compute_asset_version("2.0", bundle_dir, plugins)
        original = css.read_bytes()
        try:
            css.write_bytes(original + b"\n/* touched */\n")
            after = compute_asset_version("2.0", bundle_dir, plugins)
        finally:
            css.write_bytes(original)

        self.assertNotEqual(before, after)

    def test_version_changes_when_the_plugin_set_changes(self):
        bundle_dir = Path(settings.PROJECT_ROOT) / "coldfront" / "static" / "bundles"

        self.assertNotEqual(
            compute_asset_version("2.0.0", bundle_dir, []),
            compute_asset_version("2.0.0", bundle_dir, ["tests.demo_react_plugin"]),
        )


class SlotKindTestCase(TestCase):
    """
    Which slots a page renders depends on its kind.
    """

    def test_list_and_detail_slots_do_not_overlap(self):
        """
        A detail-only method must never run on a list page.

        `right_page()` and friends receive `context["object"]`, which is a model *class* on a list
        page. Calling them there hands an extension something it cannot use -- and, in the demo
        plugin's case, raises.
        """
        list_slots = set(slots_for_kind("List"))
        detail_slots = set(slots_for_kind("Detail"))

        self.assertIn("list_buttons", list_slots)
        self.assertNotIn("right_page", list_slots)
        self.assertIn("right_page", detail_slots)
        self.assertNotIn("list_buttons", detail_slots)

    def test_global_slots_render_everywhere(self):
        for kind in ("List", "Detail", "Edit", "Children", None):
            with self.subTest(kind=kind):
                self.assertLessEqual({"head", "navbar"}, set(slots_for_kind(kind)))

    def test_edit_pages_get_only_global_slots(self):
        # generic/object_edit.html includes no plugin content; React matches it.
        self.assertEqual(set(slots_for_kind("Edit")), {"head", "navbar"})
