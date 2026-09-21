<!--
SPDX-FileCopyrightText: (C) University at Buffalo

SPDX-License-Identifier: Apache-2.0
-->

# Architecture — the SPA implementation

This branch renders ColdFront's UI as a React single-page application served at `/app/`, talking
to the existing DRF API. The defining property is the mirror image of an Inertia approach:
**Django keeps the data and the rules, and gives up the page.** Models, querysets, permissions,
forms, validation and workflows all stay; URLs, templates, tables, navigation and rendering move to
the client.

The server has no page for a signed-in user to visit. It serves one shell, an API, and a login
form. The client owns its URL space and decides what every route means.

This is a proof of concept for comparison, not a release. Everything outside the dependency
closure of the screens that exist has been deleted — see *What this build does not carry*.

> `COMPARISON.md` weighs this approach against the Inertia.js one side by side. This file describes
> the machinery underneath this branch.

## Map of the code

| Area | Path |
|---|---|
| Shell view and route map | `src/coldfront/spa/` |
| API base classes | `src/coldfront/api/viewsets/`, `src/coldfront/api/serializers/` |
| Metadata endpoints | `src/coldfront/api/meta.py`, `filters.py`, `forms.py` |
| Form registry | `src/coldfront/spa/forms.py` |
| Navigation | `src/coldfront/navigation/`, `src/coldfront/api/navigation.py` |
| React app | `frontend/app/src/` |
| Generated API client | `frontend/app/src/api/generated/` (do not edit) |
| Shared component library | `frontend/packages/ui/` |
| Plugin SDK and build preset | `frontend/packages/plugin-sdk/`, `frontend/packages/vite-preset/` |
| Worked example plugin | `examples/project_summary_plugin/` |

## The request path

```
first load
  browser ──► /app/... ──► SPAShellView ──► HTML shell
                                             ├── <script type="importmap">   shared modules
                                             ├── <link rel=modulepreload>    plugin bundles
                                             └── window.__COLDFRONT__        bootstrap payload
                                                        │
                                             main.tsx ──┼─► loadPlugins()    (blocking, isolated)
                                                        └─► createAppRouter()

every navigation after that
  <Link> ──► TanStack Router ──► route component ──► useQuery(generated client) ──► /api/...
```

Nothing after the first load is a page request. The shell is rendered once; the router resolves
matches in the browser; data arrives as JSON.

---

## The Django side

### Models

Models are unchanged from mainline ColdFront. The inheritance chain is what gives every model its
optional behaviour, and the API reads it back rather than being told about it per model:

```
BaseModel                 RestrictedQuerySet manager, GenericForeignKey validation
└── ColdFrontModel        + ColdFrontFeatureSet: change logging, tags, custom fields, cloning
    ├── PrimaryModel      the ordinary case (Allocation, StorageQuota)
    ├── OrganizationalModel   adds name/description (Project)
    └── NestedGroupModel      adds MPTT (TenantGroup)
```

Each mixin registers itself in `registry["model_features"]` at import, so `"changelog"`,
`"comments"`, `"tags"` and `"custom_fields"` become facts the API can report about any model —
including a plugin's. That registry is the only reason `meta` can describe a model it has never
heard of.

Object-level permissions live on the queryset: `RestrictedQuerySet.restrict(user, action)` returns
the subset a user may act on. It is a filter, not a per-row check, which is what makes it cheap
enough to apply to every request.

### Serializers

`BaseModelSerializer` gives every model the same envelope — `id`, `url`, `display` — and appends
`permitted_actions` to non-nested serializers so a client never has to ask separately what it may
do with a row.

Two mechanisms matter to the client:

- **`brief_fields`.** A serializer declares the handful of fields that identify an object.
  `?brief=1` returns them, an embedded reference renders them, and the SPA uses them as a table's
  default columns. One declaration, three consumers.
- **Per-instance representation.** `ProjectSerializer(nested=True)` renders `brief_fields`; the
  same class at the top level renders everything. drf-spectacular names components per *class*, so
  `ColdFrontAutoSchema` (`src/coldfront/api/schema.py`) gives the embedded form its own
  `ProjectBrief` component. Without that the generated TypeScript claimed a project retrieve
  returned six fields when it returns eighteen.

`ValidatedModelSerializer.validate()` calls `instance.full_clean()`, which DRF does not do by
itself. That is what puts every model's `clean()` on the API path — the same rules the forms enforce.

### Viewsets

`ColdFrontModelViewSet` composes DRF's five model mixins with ColdFront's bulk and validation ones.
`BaseViewSet.initial()` is where object permissions bite:

```python
if action := HTTP_ACTIONS[request.method]:
    self.queryset = self.queryset.restrict(request.user, action)
```

One line, every endpoint, before any handler runs. Read and write are the same rule.

Three query options shape responses: `?fields=` / `?omit=` (sparse fieldsets, which also drive
prefetch and annotation selection), `?brief=1`, and `?include=` for optional per-object data.
`include` is deliberately restricted — `permitted_actions` costs one query per action per page, and
`transitions` invokes plugin permission callbacks per object, so it is refused when the page limit
exceeds 100.

### The four metadata endpoints

The API is complete for *data*. These four answer what the Django UI used to compute in Python, and
every one of them is generic over models:

| Endpoint | Answers | Read from |
|---|---|---|
| `GET …/meta/` | names, permissions, bulk actions, tabs, columns, features | the serializer's fields, the viewset's capabilities, `registry["model_features"]` |
| `GET …/filters/` | every filter the list endpoint accepts | an *instantiated* filterset |
| `GET …/form-schema/` | the fields of a real Django form | an instantiated form, walked field by field |
| `POST …/form-submit/` | runs that form and saves | the same form |

`filters` instantiates rather than introspects because a ColdFront filterset is built per instance:
`ColdFrontModelFilterSet.__init__` adds a `cf_<name>` filter for every custom field on the model —
deployment data, not code — and `AttributeFilterSetMixin` accepts open-ended `attr_<lookup>`
parameters that cannot be enumerated at all. Neither is in the OpenAPI schema, by construction.

`form-schema` describes the real form for the same reason. `AllocationBaseForm` builds its fields
from the selected resource's JSON Schema plus each extension's `requestable_fields`, gates
properties behind `requiredAction` permissions, and disables a related field when its FK target is
unset. A field marked `reloads: true` tells the client that changing it changes which fields
exist — the HTMX round trip, as JSON.

A full model's endpoint set:

```
/api/ras/allocations/                    GET POST PUT PATCH DELETE   (list + bulk write)
/api/ras/allocations/{id}/               GET PUT PATCH DELETE
/api/ras/allocations/{id}/approve/       POST                        (one per FSM transition)
/api/ras/allocations/meta/               GET
/api/ras/allocations/filters/            GET
/api/ras/allocations/form-schema/        GET      /{id}/form-schema/ GET
/api/ras/allocations/form-submit/        POST     /{id}/form-submit/ PUT
```

### Forms and workflows

`coldfront/spa/forms.py` is what replaced `register_model_view` for the SPA's purposes. The
server-rendered UI registered eight view classes per model because each rendered a page; this
registers a `FormSpec` — the form class, what to fill in before binding, and, for the views that
were workflow transitions rather than plain saves, which transition to run afterwards:

```python
register_form(Allocation, FormSpec(
    name="request",
    form=ras_forms.AllocationRequestForm,
    prepare=_own,                          # ProjectForm has no owner field
    flow=flows.AllocationStatusFlow,
    transition="request",
))
```

The transition half is not decoration. `Allocation.status` already defaults to `"requested"`, so
saving the request form without running the transition produces a record that looks correct while
`allocation_status_change` never fires and no plugin callback runs.

---

## The React side

### Composition

```
main.tsx
  ├── configureApiClient()      base URL, CSRF, 401 redirect, error shape
  ├── await loadPlugins()       import, register, commit — isolated (see below)
  └── createAppRouter()         route tree assembled ONCE, including plugin routes
```

The route tree is built once and never mutated. Adding routes after `createRouter` would break
match stability and 404 deep links for as long as the window lasted, so plugin routes are merged in
before creation — which is why plugin loading blocks boot, and why the shell emits a
`modulepreload` for each bundle so they download in parallel with the app's own chunks.

### The data layer

`npm run api` generates a typed client from the vendored `schema/openapi.json`. Nothing calls
`fetch` directly.

`api/queries.ts` holds the registries that map a model to its generated functions:

```ts
const META_ENDPOINTS = { 'ras.allocation': rasAllocationsMetaRetrieve, ... };
const FORM_ENDPOINTS = { 'ras.project': { schema, objectSchema, submit, objectSubmit }, ... };
```

These exist because hey-api generates one function per *path*, and the path is only knowable from
the model. Adding a model to these tables is the data-side cost of porting it.

### The generic pages

There is no per-model screen. Three components cover every model:

**`ObjectListPage`** takes a model and a query result. Columns, labels, which are sortable, what
the model is called and what the user may do with it all come from `meta`. Sorting, filtering and
paging are server-side: the table registers `rowSortingFeature` for its column and header API but
sets `manualSorting`, and the sorted, filtered and paginated row models are never registered at
all — sorting one page locally would silently disagree with the row count printed beside it.

**The detail route** declares exactly one static `$tab` child, resolved from a tab registry at
render time. A tab is not a page: it belongs to an object whose route already exists. The child is
a child and not a sibling so the detail route stays in the active match on a tab URL — otherwise
`useParams()` throws and every tab switch remounts the page.

**`ObjectForm`** renders whatever `form-schema` describes and posts it back to `form-submit`. It is
`noValidate` on purpose: the server validates the same payload regardless, so letting the browser
refuse first would mean two sets of rules with one of them incomplete. Errors come back as
`{field: [message]}` and go against their controls, with Django's `__all__` as a form-level alert.

### The four registries

Everything model-specific is a registration, and core and plugins use the same calls:

| Registry | Call | Used for |
|---|---|---|
| Cells | `registerCells(model, {...})` | how one column renders |
| Tabs | `registerObjectTab({...})` | a detail-page tab |
| Slots | `<Slot name="object.detail.right" …>` | injected content |
| Routes | `ROUTES` in `features/navigation/routes.ts` | which paths exist |

`ROUTES` is the one place intent becomes a path. The server sends `{kind: "model", app, model,
action}`; the client maps it. A model absent from that table has no pages, and the things that link
to objects consult it rather than assuming — a reference to a model with no page renders as text,
not as a link to nowhere.

### What porting a model costs

1. `META_ENDPOINTS` and, if it has forms, `FORM_ENDPOINTS`
2. a route file and entries in `ROUTES`
3. cell renderers for any column that is not a scalar

Everything else — columns, labels, permissions, bulk actions, tabs, filters, form fields — arrives
from the server.

### Plugin isolation

Five layers, all load-bearing: `Promise.allSettled` so one rejection never blocks boot; timeouts on
both import and register; a staging registry committed atomically so a plugin that throws halfway
contributes nothing; `sessionStorage` quarantine so a crash is recoverable by refresh; and error
boundaries at every injection point. This mirrors the server's own `_dispatch_target_callbacks`,
which wraps every plugin callback rather than failing the core operation.

---

## What it costs and what it saves

| | Both interfaces | SPA only | |
|---|---:|---:|---|
| `src/coldfront` Python | 63,145 lines | 28,315 | −55% |
| `src/coldfront` Python files | 462 | 268 | −42% |
| Django apps | 10 | 6 | −40% |
| Django templates | 189 files | 11 | −94% |
| Legacy static bundle | 56 files | 0 | gone |
| Client source | — | 7,256 lines | new |
| Generated API client | — | 24,734 lines | generated, not written |

The eleven templates are the SPA shell, the login page, four error pages, two notification emails,
`robots.txt` and the DRF browsable-API page. None is a page a signed-in person navigates to.

Nine dependencies go: `crispy-forms`, `crispy-bootstrap5`, `django-cotton`, `django-tables2`,
`django-htmx`, plus `django-money`, `fpdf2`, `doi2bib` and `formencode` with the apps that used
them. `django-filter` stays — it backs API filtering, not the UI.

## The thing worth understanding before comparing

The hard part is not deleting templates. In the two-interface build, **the client reads the
server's presentation layer for its own metadata**:

- `meta.columns` came from the django-tables2 class for the model, resolved by naming convention
- `meta.actions` came from the list view class's `actions` tuple
- `meta.views` came from `registry["views"]` and `ViewTab`

Delete the view layer and the client loses its columns, its bulk-action bar and its tabs. That is
the real bill for the strangler pattern, and it is why this branch had to *replace* those three
sources rather than drop them. Here they come from the serializer, the viewset and the model's
declared features — the direction of dependency reverses, and there is no second declaration for
the two to drift apart.

## The plugin contract

The Django-side extension surface is gone: `PluginTemplateExtension`, `register_table_column`,
`PluginMenu`, and a plugin's own `urls.py`/`views.py`. What remains is `PluginUIEntry` — a built
ESM bundle the browser loads — with six extension points: routes, object tabs, slots, table
columns, nav menus and nav items.

Shared modules (React, the router, query, table, form, `@coldfront/ui`, the SDK) are served through
the page's import map and marked external by `@coldfront/vite-preset`, so a plugin gets the host's
instances rather than its own copy of React. `pip install` plus a restart is the whole deployment
story, and now the only one: a plugin cannot contribute a server-rendered page because there are
none.

`examples/project_summary_plugin/` is the worked example — a card in a detail-page slot, a settings
page on its own route, and a line in the shared Plugins menu.

## What this build does not carry

- **Whole product areas.** Billing, publications and funding, API tokens and the user profile, and
  Slurm are deleted outright, not merely screenless. On a shipping branch that would be wrong; for
  a comparison it is the honest floor.
- **Models.** Of what remains, only Project and Allocation have list, detail and form pages.
- **Features.** Delete, bulk edit/import/delete, changelog and comments tab *contents*, the filter
  UI, saved filters and table column config. The APIs for the last three exist; the screens do not.
- **Invite acceptance.** The email links to `/app/invites/accept/<code>`, a route that does not
  exist — the one place this branch knowingly points at a missing page rather than breaking the
  flow that sends it.
- **Transition buttons.** `POST …/{id}/form-submit/?view=approve` performs them; nothing calls it.
- **The test suite**, deleted with the rest of the scaffolding.

## Running it

```bash
uv sync
npm --prefix frontend install
npm --prefix frontend run build          # writes src/coldfront/spa/static/spa/
uv run coldfront migrate
uv run coldfront runserver               # / redirects to /app/
```

Regenerating the API client after a server change:

```bash
uv run coldfront spectacular --format openapi-json --file frontend/app/schema/openapi.json
npm --prefix frontend run api
```

Building the example plugin:

```bash
npm --prefix examples/project_summary_plugin/ui install
npm --prefix examples/project_summary_plugin/ui run build
```
