---
icon: lucide/atom
---

# React Frontend

!!! warning "Preview"

    The React frontend is a proof of concept. The APIs on this page are
    expected to change before merge. The Django template UI is unaffected:
    a view renders React only if it opts in.

ColdFront's React frontend uses [Inertia.js](https://inertiajs.com). A view
returns a **component name and props** instead of rendering a template.
Routing, permissions, querysets and form validation all stay in Django, so
writing a plugin page is the same work it has always been.

A view opts in with one attribute:

```python
class WidgetListView(generic.ObjectListView):
    inertia = True
    queryset = Widget.objects.all()
    table = tables.WidgetTable
```

## Most plugins need no JavaScript

The component name a view asks for is `<app_label>/<model_name>/<Kind>`,
where `Kind` is `List`, `Detail` or `Edit`. If no such component exists,
the client falls back to the **generic screen** for that kind, which
renders entirely from the serialized props.

So a plugin that declares a model, a table, a filterset and a form —
nothing that is React-specific — gets working list, detail and edit pages
with no frontend code at all. Write a component only when the generic
screen is not good enough.

## Shipping components

When you do need custom UI, ship a prebuilt ES module and point at it from
your `PluginConfig`:

```python
class MyPluginConfig(PluginConfig):
    name = "myplugin"
    inertia_bundle = "myplugin/plugin.js"  # relative to a static files directory
```

The bundle default-exports a map of component name to a lazy importer:

```js
// myplugin/frontend/src/index.tsx
export default {
  'plugins/myplugin/UsageCard': () => import('./UsageCard'),
};
```

### Build it against the host runtime

Your build **must** mark ColdFront's shared runtime as `external`. Those
stay as bare `import` specifiers and the browser resolves them through the
import map ColdFront emits on every page:

```js
// myplugin/frontend/vite.config.js
export default defineConfig({
  plugins: [react()],
  build: {
    lib: { entry: 'src/index.tsx', formats: ['es'], fileName: () => 'plugin.js' },
    outDir: '../static/myplugin',
    rollupOptions: {
      external: [
        'react', 'react-dom', 'react-dom/client', 'react/jsx-runtime',
        '@inertiajs/react', '@coldfront/ui',
      ],
    },
  },
});
```

!!! danger "Never bundle your own React"

    Two React copies break hooks at runtime with no build error. Keeping
    the modules above external is what guarantees your plugin shares
    ColdFront's single instance.

### Editor and type checking

`external` only stops Rollup bundling a module; it does not make it
resolvable for TypeScript. Install the shared runtime as **dev**
dependencies so your editor can type it — `react`, `react-dom`,
`@types/react`, `@types/react-dom`, `@inertiajs/react`. They are never
bundled, because they stay external.

`@coldfront/ui` is supplied at runtime by the import map, so it is not an
installed package. Point TypeScript at ColdFront's own source instead:

```json
// tsconfig.json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "types": ["vite/client"],
    "paths": {
      "@coldfront/ui": ["<coldfront>/static/src/inertia/ui/index.ts"],
      // ColdFront's components import through "@/", so that has to resolve too.
      "@/*": ["<coldfront>/static/src/*"],
      // Pin React to one copy. Without this TypeScript loads both yours and
      // ColdFront's @types/react and reports "Two different types with this
      // name exist" on every component.
      "react": ["./node_modules/@types/react"],
      "react/jsx-runtime": ["./node_modules/@types/react/jsx-runtime"],
      "react-dom": ["./node_modules/@types/react-dom"]
    }
  }
}
```

!!! warning "Known limitation"

    Type-checking against ColdFront's source only works for a plugin
    developed **inside the ColdFront repository**. `@coldfront/ui` pulls in
    `radix-ui`, `class-variance-authority`, `cmdk` and `lucide-react`, and
    those resolve from ColdFront's `node_modules`, which an installed
    ColdFront does not ship. Out of tree, the imports still work at runtime
    — the import map does not care about types — but the editor cannot type
    them. Publishing `@coldfront/ui` as a typed npm package is the fix, and
    it has not been done yet.

`@coldfront/ui` is the supported component surface: ColdFront's own `Card`,
`Badge`, `DataTable`, `FormRenderer`, `Slot`, the `cn()` class-merging
helper, `statusColor()` for resolving a server-supplied colour name to the
theme token that paints it, the [shadcn/ui](https://ui.shadcn.com)
primitives listed in `static/src/inertia/ui/index.ts`, and the prop types.

### Styling

ColdFront's React pages use Tailwind. Tailwind is a compiler, not a
stylesheet: it emits only the utility classes it can actually see in source
files at build time, and **ColdFront's build never scans your plugin**.

That gives two cases:

- **You only use `@coldfront/ui` components.** Nothing to do. Their classes
  are already in ColdFront's stylesheet.
- **You write your own utility classes** (`className="flex gap-2"`). You
  must compile and ship a stylesheet, or those classes will match nothing.

To ship one, add `@tailwindcss/vite` to your build and create a stylesheet:

```css
/* src/styles.css */

/* Preflight is deliberately omitted: the host page already applies it, and a
   second copy would re-reset everything ColdFront had styled. */
@layer theme, base, components, utilities;
@import 'tailwindcss/theme.css' layer(theme);
@import 'tailwindcss/utilities.css' layer(utilities) source(none);

/* ColdFront's design tokens. Names only -- `@theme inline` substitutes
   `var(--primary)` into your utilities rather than redeclaring it, so
   `bg-primary` resolves against whatever the host currently says, including
   dark mode, and keeps working if the host changes its theme later. */
@import '<coldfront>/static/src/inertia/theme.css';

/* Scan only this plugin. */
@source './';
```

Import it from your entry module and declare the output to Django:

```python
class MyPluginConfig(PluginConfig):
    inertia_bundle = "myplugin/plugin.js"
    inertia_styles = "myplugin/plugin.css"
```

ColdFront links it from the page `<head>`, so your components never paint
unstyled. Stylesheets are folded into the asset version too, so a CSS-only
change still forces stale browsers to reload.

!!! note "Colours that come from data"

    Tailwind cannot generate a class it never sees, so
    ``className={`bg-[#${color}]`}`` produces nothing. Use an inline
    `style` for per-row or per-record colours.

Because the host bundle never has to be rebuilt, you rebuild only your own
plugin — JavaScript and CSS. ColdFront folds installed-plugin state into its
asset version, so browsers pick up your new build automatically.

## Injecting components into core pages

`PluginComponentExtension` is the React counterpart of
[`PluginTemplateExtension`](development.md#template-content). It has the
**same eight method names** and the same `models` filter; it returns a
component reference instead of an HTML string.

```python
# myplugin/component_content.py
from coldfront.plugins import PluginComponentExtension


class AllocationSidebar(PluginComponentExtension):
    models = ["ras.allocation"]

    def right_page(self):
        allocation = self.context["object"]
        return self.component("UsageCard", {"pk": allocation.pk})


component_extensions = (AllocationSidebar,)
```

`self.context` provides `object` (the instance on a detail page, the model
class on a list page), `request`, `settings` and `config`. Component props
must be JSON-serializable.

Which slots run depends on the page:

| Page | Slots |
|---|---|
| Every page | `head`, `navbar` |
| List | `list_buttons` |
| Detail | `buttons`, `alerts`, `left_page`, `right_page`, `full_width_page` |

## Adding a page or tab to a core model

Use the existing `register_model_view` decorator and name a component from
your bundle:

```python
@register_model_view(Allocation, "usage")
class AllocationUsageView(generic.ObjectView):
    queryset = Allocation.objects.all()
    tab = ViewTab(label=_("Usage"))
    component = "plugins/myplugin/UsagePage"

    def get_extra_context(self, request, instance):
        return {"usage": {"percent": 42}}
```

Django still owns routing, so the tab has a real URL, there is no
client-side route registry, and two plugins cannot collide.

### A tab whose content is a related record

A common shape needs no component at all: a tab hanging off a core model
whose content is one of *your* records — the way an allocation's Storage
Quota and Slurm Association tabs work. Return the related object as
`record` and its model as `model`, and the generic detail page renders it:

```python
@register_model_view(Allocation, "widget")
class AllocationWidgetView(generic.ObjectView):
    inertia = True
    component_model = Widget
    queryset = Allocation.objects.all()
    tab = ViewTab(label=_("Widget"))

    def get_permitted_actions(self, user, model=None, actions=None):
        # The buttons act on the widget, not the allocation.
        return super().get_permitted_actions(user, model=Widget, actions=(EditObject,))

    def get_extra_context(self, request, instance):
        return {"record": instance.widgets.first(), "model": Widget}
```

The allocation keeps the header — its title, breadcrumbs and tab strip —
while the card and the buttons belong to the record. Returning `None` for
`record` is meaningful: the page renders an empty state naming what is
missing, and offers no buttons. `component_model` is what stops the tab
asking for the same component name as the allocation's own detail page.

## A tab or page that is still a Django template

Not every view registered against a model renders React. The Changelog and
Comments tabs are plain Django views, and they render into
`"<app_label>/<model_name>.html"`.

ColdFront loads templates only from its own directories — there is no
`app_directories` loader — so **a plugin cannot supply that file**, and
those tabs raise `TemplateDoesNotExist` on a plugin model. Until that is
fixed in core, a plugin model that inherits `ChangeLoggingMixin` (which
`ColdFrontModel` does) should not offer the tab: register its views with
`detail=False` where that suits the model, or accept that the tab is
broken. `tests/allocation_summary_plugin` takes the first route and says so.

## Examples

Two working plugins live in `tests/`:

- **`demo_react_plugin`** touches every extension point once: a list page
  with no frontend code, a navigation item, a card in the allocation
  sidebar, and a tab on a core model.
- **`allocation_summary_plugin`** is shaped like a plugin somebody would
  actually write. It summarises a project's allocations in the `right_page`
  slot, raises a banner through `alerts` when allocations are about to
  lapse, and gives an operator a configuration page to tune the window —
  that page being a singleton model behind the generic screens, so the half
  of the plugin people use most has no frontend code at all.
