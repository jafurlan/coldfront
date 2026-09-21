<!--
SPDX-FileCopyrightText: (C) University at Buffalo

SPDX-License-Identifier: Apache-2.0
-->

# Frontend approaches compared: Inertia.js vs. SPA

Two stripped PoC branches implement the same React frontend for ColdFront two different ways.
This document compares them so the choice can be made on evidence rather than taste.

| | `poised-eagle` | `vast-terrace` |
|---|---|---|
| Approach | **Inertia.js** — server-driven React | **SPA** at `/app/` on TanStack Router |
| Routing owner | Django URLconf | TanStack Router (client) |
| Page data | props serialized from the view's template context | REST API + TanStack Query |
| Forms | Django forms, server validation, errors in props | TanStack Form against the API |
| Extra Python dep | `inertia-django` | none (but an OpenAPI codegen pipeline) |
| Frontend layout | one app: `src/coldfront/static/src/inertia/` | npm workspace: `app` + 3 published packages |
| API coupling | in-process (DRF serializers called directly) | over HTTP, through a generated typed client |
| Auth | existing per-view Django mixins | `LoginRequiredMixin` on the shell + DRF perms |
| Architecture doc | `ARCHITECTURE.md` on that branch | `ARCHITECTURE.md` beside this file |

Both branches independently converged on the same solution for one problem: plugin bundles mark
React and the UI kit `external`, and the page's import map points those bare specifiers at the
host's own chunks. One React, and **no host rebuild when a plugin changes**, in both.

---

## 1. How Django and React meet

### poised-eagle — one context dict, two renderers

The entire integration is one method, `render_page()` in `src/coldfront/views/generic/base.py`:

```python
component = self.get_component()
if component is None:
    return render(request, template_name or self.get_template_name(), context)
return inertia_render(request, component, props=self.get_props(request, context))
```

A view renders its Django template until someone sets `inertia = True` or `component` on it, so
the two UIs coexist **view by view**. `coldfront/inertia/` turns the same context dict a template
would have consumed into typed props: objects (reusing the DRF serializer in-process), tables (a
django-tables2 table as typed cells), forms (Django form + crispy layout as JSON), slots, nav,
breadcrumbs, actions, tabs.

Validation never moves. `ObjectEditView.post()` binds and validates exactly as it did; on failure
the same component re-renders with errors in props. The two UIs cannot disagree about what is
valid, because there is only one implementation.

### vast-terrace — one shell, then the browser takes over

`SPAShellView` serves one template for every path under `/app/`, carrying an import map built from
the Vite manifest and a bootstrap payload (user, CSRF, `apiRoot`, SDK version, plugin list). After
that the browser owns routing and composition, and all data comes over the REST API through a
client generated from the committed OpenAPI schema, with CI failing on drift.

Django keeps one small table of client paths (`spa/routes.py::SPA_ROUTES`) purely so
`get_absolute_url()` and email links can name one.

### The consequence

In `poised-eagle` the server decides what a page *is*. In `vast-terrace` the server describes what
*exists* (`/meta/`, the viewsets) and the client decides what a page is.

---

## 2. The same plugin, written twice

Both branches ship essentially the same worked example — a project-allocation summary card plus a
configurable expiry window — which makes this a near-controlled comparison.

- `poised-eagle`: `tests/allocation_summary_plugin/`
- `vast-terrace`: `examples/project_summary_plugin/`

### Contribution 1 — a card on the project detail page

**poised-eagle.** Python computes the data and names a component. The card is presentational and
receives everything in props; it makes no requests and needs no API types.

```python
# component_content.py
class ProjectSummaryExtension(PluginComponentExtension):
    models = ["ras.project"]

    def right_page(self):
        return self.component("ProjectAllocationSummary", {**self.summary, ...})

    def alerts(self):
        ...

component_extensions = (ProjectSummaryExtension,)
```

```js
// the bundle is a map of name -> lazy importer
export default {
  'plugins/allocation_summary_plugin/ProjectAllocationSummary': () => import('./ProjectAllocationSummary'),
};
```

`self.context["object"]` is the **live Django instance**, so the extension queries the ORM
directly. `PluginComponentExtension` has the same eight method names and the same `models` filter
as the existing `PluginTemplateExtension` — an author moving from the template UI learns no new
vocabulary.

**vast-terrace.** TypeScript registers the component; the component fetches its own data.

```tsx
export default function register(host: PluginHost): void {
  host.slots.add('object.detail.right', {
    id: 'allocation-summary',
    models: ['ras.project'],
    component: withHost(SummaryCard, host, 'ProjectAllocationSummary'),
  });
}
```

```ts
// three parallel requests, limit=1 count tricks, hand-written row types
host.api.get<Page<AllocationRow>>('ras/allocations/', { project_id, status, limit: 1 })
```

There is **no Python view, URL or template in the plugin at all**. In exchange the author writes
the query composition, the row types, the loading skeleton and the error state by hand.

### Contribution 2 — the settings page

This is where the branches diverge most sharply.

**poised-eagle: zero frontend code.** A singleton model, a detail view and an edit view. The
component name `<app_label>/<model_name>/<Kind>` finds nothing, so the client falls back to
`Generic/Detail` and `Generic/Edit` and renders from the serialized props. The half of the plugin
an operator interacts with most has no JavaScript in it.

**vast-terrace: a React route.** `host.routes.add({ path: 'settings', component })` plus a page
that reads `host.config` (the `ui_settings`-allowlisted slice of `PLUGINS_CONFIG`) and stores a
per-user override — currently in `localStorage`, because `UserConfigViewSet.patch` is not routed as
a DRF action and so is missing from the generated client.

### Contribution 3 — pages and tabs on core models

| | poised-eagle | vast-terrace |
|---|---|---|
| Mechanism | `@register_model_view` + `component = "plugins/…"` | `host.routes.add` / `host.objectTabs.add` |
| URL owner | Django | client registry |
| Collisions | impossible — Django arbitrates | avoided by confinement to `/app/plugins/<base_url>/` and by namespacing column ids |
| Deep links | real URLs for free | tabs are a static `$tab` child, not routes, to keep match stability |

A shape unique to poised-eagle: a tab on a core model whose content is one of the plugin's *own*
records needs no component either. Return `record` and `model` from `get_extra_context()`, set
`component_model`, and the generic detail page renders it while the core object keeps the header
and tab strip.

### Effort, summarised

| Task | poised-eagle | vast-terrace |
|---|---|---|
| List/detail/edit for a plugin model | model + table + filterset + form. **No JS.** | a React route per page |
| Card on a core page | Python slot method + one presentational component | `register()` + component + its own data fetching |
| Settings screen | a model and two views. **No JS.** | a React route + state handling |
| Skills needed | Django | Django + TypeScript + Vite + the SDK + the shared-module ABI |
| Toolchain to install | none beyond the bundle build, if a bundle is needed at all | npm project per plugin, built against published packages |
| Deployment | `pip install` + `collectstatic` + restart | `pip install` + `collectstatic` + restart |

---

## 3. Fault isolation

This is `vast-terrace`'s clearest lead and it is not close.

| Layer | poised-eagle | vast-terrace |
|---|---|---|
| SDK version negotiation | none | semver range checked **on the server**; an incompatible bundle is never named to the browser — zero bytes fetched. Implemented twice (Python + TS) with a test asserting agreement |
| Concurrent load | `Promise.all` + `try/catch` per bundle | `Promise.allSettled` |
| Timeouts | none | separate import and register timeouts, configured from Django settings |
| Partial registration | n/a (no register step) | staging registry committed **atomically** — a plugin throwing mid-`register` contributes nothing |
| Repeated crash | reload repeats it | session quarantine keyed on id + bundle URL, with a Retry affordance |
| Render failure | `Suspense fallback={null}` | `ErrorBoundary` at every slot, tab and plugin route |
| Wrong React bundled | "Invalid hook call" from React internals | `claimReactIdentity()` → named error at registration |
| Diagnostics | `console.error` | a diagnostics registry surfaced in a debug panel and asserted in tests |

`poised-eagle`'s handling is a single `try/catch` in `main.tsx` that logs and skips. Its one
isolation feature the SPA lacks is asset versioning: `inertia/version.py` folds installed-plugin
asset state into the hash, so installing or upgrading a plugin sends stale clients a 409 and a hard
reload.

Note that most of these layers are **not inherent to either architecture**. Timeouts, quarantine,
atomic registration and SDK negotiation could be built onto the Inertia branch; that work simply
has not been done there.

---

## 4. Cost of ownership

**poised-eagle carries:**

- `inertia-django` as a runtime dependency
- a broad props contract whose table serializer still has an HTML passthrough
  (`{"type": "html"}`), explicitly flagged in `tables.py` as debt: it cannot be sorted
  client-side, restyled by a theme, or consumed by anything but a browser
- a full server round trip per interaction, returning a whole prop payload
- plugin props computed server-side and JSON-serializable, so a plugin wanting live or highly
  interactive data works against the grain
- template-rendered tabs (Changelog, Comments) that raise `TemplateDoesNotExist` on plugin models,
  because ColdFront has no `app_directories` template loader

**vast-terrace carries:**

- an npm workspace with three published packages, each versioned against the SDK
- an OpenAPI codegen step gated in CI, with two documented footguns (the database must be migrated
  or the schema silently omits every model; `.env.schema` must enable no plugins)
- three lists that must stay in sync — `shared/*.ts`, `sharedEntries`, `SHARED_MODULES` — plus the
  `export *` hazard, where a wrong shim builds and loads cleanly and then resolves every named
  React import to `undefined`
- two implementations of semver that may not be improved independently
- dev-server/production divergence in module resolution, so plugin-loading changes must be
  re-verified against a production build
- an unbuilt bundle in the sdist today; before 2.0 either the output gets committed or the sdist
  gains a build step
- routes declared per model, so a plugin model gets no page without frontend code

---

## 5. Choosing

The architectural question is a proxy for a staffing question: **who writes ColdFront plugins?**

**Choose `poised-eagle` (Inertia) if** plugin authors are HPC center staff who know Django and do
not want a frontend toolchain. "Most plugins need no JavaScript" is close to decisive on its own —
in the worked example, the entire operator-facing settings screen is a model and two views. Django
keeping URL ownership removes a class of plugin-collision problems outright, and the migration is
incrementally adoptable one view at a time with no risk to the rest. The smaller surface (one
`inertia/` package, one React app, no monorepo, no codegen, no SDK versioning) is real and ongoing.

**Choose `vast-terrace` (SPA) if** plugins are shipped by developers building rich interactive
features, and sites need a bad plugin to be structurally incapable of taking down the portal. The
typed contract runs end to end — OpenAPI → generated client → SDK types — and the plugin system is
built like something you would hand to third parties: versioned, quarantined, fault-isolated, and
buildable entirely out of tree against published packages.

**What would change the answer:**

- If the table serializer's HTML fallback cannot be paid down, poised-eagle's generic screens are
  weaker than they look, and the "no JavaScript" claim weakens with them.
- If you expect third-party plugins from outside your organisation, SDK version negotiation and
  quarantine stop being nice-to-haves.
- If plugin authorship stays in-house and Django-shaped, vast-terrace's per-plugin npm project is a
  recurring tax on every contribution.

**A hybrid is available and worth pricing.** Inertia does not preclude client-side data fetching,
and the isolation layers in `plugins/loader.ts` are not SPA-specific. The cheapest strong option may
be poised-eagle's integration model plus vast-terrace's SDK versioning, timeouts, atomic
registration, quarantine and per-slot error boundaries.
