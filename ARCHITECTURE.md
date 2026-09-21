<!--
SPDX-FileCopyrightText: (C) University at Buffalo

SPDX-License-Identifier: Apache-2.0
-->

# Architecture — the Inertia.js implementation

This branch renders ColdFront's React UI through [Inertia.js](https://inertiajs.com/). The
defining property is that **Django keeps everything it already owned**: URLs, views, querysets,
permissions, forms, validation, tables and navigation. React replaces the template layer and
nothing above it.

There is no client-side router, no REST client in the page, and no second definition of what a
page contains. A view builds one context dict and that dict is either rendered by a Django
template or serialized into Inertia page props.

> The companion document is `docs/react-frontend.md`, which is the plugin-facing contract. This
> file describes the machinery underneath it.

## Map of the code

| Area | Path |
|---|---|
| View hook | `src/coldfront/views/generic/base.py` |
| Props contract | `src/coldfront/inertia/` |
| React app | `src/coldfront/static/src/inertia/` |
| Plugin component API | `src/coldfront/plugins/components.py` |
| Plugin frontend contract | `docs/react-frontend.md` |
| Worked examples | `tests/demo_react_plugin/`, `tests/allocation_summary_plugin/` |

## The request path

```
browser ──► Django URLconf ──► generic view ──► context dict
                                                   │
                            ┌──────────────────────┴───────────────────────┐
                            ▼                                              ▼
                    render(template)                       serialize_context() ──► props
                    (unported views)                                       │
                                                            inertia.render(component, props)
                                                                           │
                                          full load: HTML shell + <script data-page="app">
                                          visit:     JSON  { component, props, url, version }
                                                                           │
                                                                           ▼
                                                    resolve(name) ──► React page component
```

### 1. The view decides, and only the view

`BaseView` (`src/coldfront/views/generic/base.py`) carries the entire opt-in:

```python
class BaseView(View):
    inertia = False          # opt in to React
    component = None         # explicit component name, overriding the derived one
    component_kind = None    # "List" | "Detail" | "Edit" | "Children"; set by each generic subclass
    component_model = None   # when the page is about a *related* record
```

Generic views call `render_page(request, context)` instead of `render()`. That method is the whole
migration surface:

```python
component = self.get_component()
if component is None:
    return render(request, template_name or self.get_template_name(), context)
return inertia_render(request, component, props=self.get_props(request, context))
```

Because nothing else changes, a view renders its Django template until someone sets `inertia`
or `component` on it. The two UIs coexist view by view for the length of the migration.

`renders_react()` is a **classmethod** deliberately: the tab strip has to decide, per target view,
between an Inertia visit and a full page load, and it only holds a class reference.

### 2. Component naming and the generic fallback

`component_for(model, kind)` returns `"<app_label>/<model_name>/<Kind>"`. The client tries that
name, then falls back to `"Generic/<Kind>"`.

This fallback is the single most consequential design decision in the branch. It means the props
have to be *generic* — describing the model, its table, its form and its permitted actions, rather
than being hand-shaped per page — and in exchange **a model with a table, a filterset and a form
gets working list, detail and edit pages with no JavaScript at all.**

`component_model` exists for one case: a tab showing a related record (an allocation's Storage
Quota). Without it that tab would ask for the allocation's own component name and silently render
the wrong bespoke page.

### 3. Serializing the context

`coldfront/inertia/context.py` is the bridge. Well-known keys produced by the generic views are
serialized by type; anything a subclass added via `get_extra_context()` goes through
`serialize_extra()`, which handles instances, querysets, containers and primitives and falls back
to `force_str` so an unexpected object degrades to a readable string instead of a 500.

| Module | Responsibility |
|---|---|
| `props.py` | model meta, objects, actions, breadcrumbs, tabs, `component_for()` |
| `tables.py` | a django-tables2 table as typed cells |
| `forms.py` | a Django form + crispy layout as JSON |
| `slots.py` | which plugin components render where |
| `nav.py` | the sidebar, ported from the navigation template tag |
| `share.py` | props shared with every page |
| `encoder.py` | `Money`, sets, on top of `InertiaJsonEncoder` |
| `version.py` | asset version, including plugin assets |

**Objects reuse the DRF serializer** (`get_serializer_for_model`) in-process — not over HTTP — so
there is exactly one definition of "what an Allocation looks like as JSON". Models with no
serializer (every plugin model, since the lookup path lives under `coldfront.<app_label>`) fall
back to a representation built from the model's own fields.

**Tables** dispatch by column class through `functools.singledispatch`. Every ColdFront column
already implements `value()` for CSV export, so a typed cell is mostly that value paired with the
column's kind. Anything unregistered falls back to `{"type": "html", ...}` and React renders the
server's markup verbatim. That is explicitly flagged in the module as debt: HTML in props cannot
be sorted client-side, restyled by a theme, or consumed by anything but a browser. A plugin can
extend the dispatch with `@serialize_cell.register`.

**Forms** keep validation entirely on the server. `ObjectEditView.post()` binds and validates
exactly as before; on failure the same component re-renders with errors in props, which is the
shape `useForm()` already expects. Two subtleties are load-bearing: the layout comes from
`form.helper.layout` (never `form.fieldsets`, which drops permission-dependent Tenant and Tags
fieldsets), and fields are read as `form[name]` so `get_bound_field()` runs and
`DynamicModelChoiceMixin` can populate the widget's `data-url`.

### 4. Shared props

`share.py` registers through the existing `@register_request_processor` hook rather than new
middleware. Every value is a **callable**, and the adapter only resolves callables when it actually
builds an Inertia response — so Django-template pages, HTMX partials and REST API calls pay
nothing. Shared props are `auth`, `nav`, `site` and `plugins` (bundle and stylesheet URLs).

### 5. Asset versioning

Inertia compares `X-Inertia-Version`; a mismatch returns 409 and the client hard-reloads. The
usual recipe hashes the bundler manifest, which is **not sufficient here** — a plugin ships its own
prebuilt JavaScript, so installing or upgrading a plugin changes the frontend without changing the
host bundle. `version.py` folds installed-plugin asset state (size and mtime, not contents) into
the hash. Stylesheets count as much as scripts.

## The client

`src/coldfront/static/src/inertia/` is a single Vite app: Tailwind v4, shadcn/ui, TanStack Table
and Form.

`main.tsx` does two things in order:

1. Reads the server-rendered page JSON out of `<script data-page="app">` and imports every plugin
   bundle named in `props.plugins.bundles` — no extra round trip to discover them. A bundle that
   fails to import is logged and skipped; a broken plugin must not take down the UI.
2. Calls `createInertiaApp`, with Django's CSRF names substituted for Inertia's Laravel-flavoured
   defaults (`csrftoken` / `X-CSRFToken`).

`resolve.tsx` maps a server-supplied component name to a component, in this order:

1. a page registered by a plugin bundle
2. a first-party page under `./pages` (`import.meta.glob`)
3. `Generic/<Kind>`

and gives pages a **persistent layout** (`AppShell`), so the sidebar is not torn down and rebuilt
on each navigation. Slot components resolve through the same `loadComponent()` but *without* the
layout — wrapping one would nest a second sidebar inside the page.

`components/Slot.tsx` renders plugin contributions with `lazy()` + `Suspense`. `useHasSlot(name)`
lets a page lay itself out around content that may not exist — the detail page only gives its
second column real width when something will occupy it.

`vendor/` holds the shims that re-export React, `react-dom`, the JSX runtime and the Inertia
adapter, which is what the page's import map points plugin bundles at.

## Plugins

Three tiers, in increasing order of effort.

### Tier 1 — no JavaScript

Declare a model, a table, a filterset and a form. Register views with `register_model_view`. The
generic screens render from the props. This is the default path, not the exception.

### Tier 2 — components injected into core pages

`PluginComponentExtension` (`src/coldfront/plugins/components.py`) is a deliberate mirror of the
existing `PluginTemplateExtension`: **the same eight method names** (`head`, `navbar`,
`list_buttons`, `buttons`, `alerts`, `left_page`, `right_page`, `full_width_page`) and the same
`models` filter. It returns a component reference instead of an HTML string.

```python
class AllocationSidebar(PluginComponentExtension):
    models = ["ras.allocation"]

    def right_page(self):
        return self.component("UsageCard", {"pk": self.context["object"].pk})

component_extensions = (AllocationSidebar,)
```

`self.context` gives `object` (the instance on a detail page, the model class on a list page),
`request`, `settings` and `config`. **`object` is the live Django instance**, so an extension reads
the ORM directly; what it puts in props must be JSON-serializable. Component names are namespaced
`plugins/<app_label>/<Name>`, so two plugins may both ship a `UsageCard`.

`slots.py` filters exactly as `_get_registered_content` does, including skipping methods a
subclass never overrode, and gates detail-only slots so `right_page()` is never called with a
model class where an instance is expected.

### Tier 3 — a bundle

```python
class MyPluginConfig(PluginConfig):
    inertia_bundle = "myplugin/plugin.js"
    inertia_styles = "myplugin/plugin.css"
```

The bundle default-exports a map of component name to lazy importer:

```js
export default {
  'plugins/myplugin/UsageCard': () => import('./UsageCard'),
};
```

It is built by the plugin's **own** Vite project, with `react`, `react-dom`, `react-dom/client`,
`react/jsx-runtime`, `@inertiajs/react` and `@coldfront/ui` marked `external`. Those stay bare
specifiers that the page's import map resolves to the host's already-loaded copies: one React, and
**no host rebuild when a plugin changes**. Deployment is `pip install` + `collectstatic` +
restart.

CSS works the same way. Tailwind only emits utilities it can see, and the host build never scans
plugin source, so a plugin writing its own utility classes ships its own compiled stylesheet.
Components imported from `@coldfront/ui` need nothing — their classes are already in the host
sheet. Stylesheets are linked from `<head>` by the server rather than injected by the client, so a
plugin's card never paints unstyled for a frame.

### Pages and tabs

Plugin pages and tabs use the existing `register_model_view` decorator and name a component from
the bundle. **Django still owns routing**, so a tab has a real URL, there is no client-side route
registry, and two plugins cannot collide.

A common shape needs no component at all: a tab on a core model whose content is one of the
plugin's own records. Return `record` and `model` from `get_extra_context()` and set
`component_model`; the generic detail page renders it, the core object keeps the header and tab
strip, and the buttons act on the record.

## Known gaps

- The `{"type": "html"}` table fallback must be paid down before production.
- ColdFront loads templates only from its own directories, so template-rendered tabs (Changelog,
  Comments) raise `TemplateDoesNotExist` on a plugin model. Plugin models should register those
  views with `detail=False` until core is fixed.
- `/login` is still a Django template — it runs before there is a session, so making it React
  would put the bundle in front of signing in. It is written against `inertia.css`, not Bootstrap.
- Plugin bundle failures are a `try/catch` that logs and skips. There is no SDK version
  negotiation, no load timeout, no quarantine, and no per-slot error boundary.

## Running it

```bash
uv sync --group dev
npm --prefix src/coldfront/static install && npm --prefix src/coldfront/static run build
COLDFRONT_ENV=.env.testing uv run -m pytest
DEBUG=True SESSION_COOKIE_SECURE=False uv run coldfront runserver
```
