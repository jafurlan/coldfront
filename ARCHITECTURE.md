<!--
SPDX-FileCopyrightText: (C) University at Buffalo

SPDX-License-Identifier: Apache-2.0
-->

# Architecture

## Verdict

Laravel for Go can carry ColdFront's two hardest requirements. Plugins written as separate Go modules add tables, allocatable resource types, form fields, approval rules, provisioning, pages and interface components, without changing a core table or rebuilding the host's frontend.

Three costs come with it:

- **Adding a plugin means rebuilding the site's binary.** Go compiles plugins in. A site edits one file and runs `go build`.
- **The framework is a beta.** This branch pins v0.3.0, and releases before 1.0 can break APIs.
- **Some ColdFront features have no framework support**, mainly LDAP, SAML and a generated API schema. See [What is missing](#what-is-missing).

## Layout

| Path | What it is |
|---|---|
| `core/` | Importable module: models, handlers, migrations, plugin contract, runtime fields |
| `app/` | One site: options, plugin list, React host, feature tests |
| `plugins/storage/` | Adds a resource type, per-allocation data, an approval rule, provisioning, a page and a card |
| `plugins/allocationsummary/` | Adds a card and an alert to project pages, and a settings page with no JavaScript |

`core` is separate from `app` because plugins have to import it, and an application module isn't meant to be imported.

## Extending the database

There are two ways, for two kinds of people.

**Administrators add custom fields.** A definition is a row in `custom_fields`. Values go in a JSONB `custom_fields` column on projects and allocations. Adding a field needs no migration, and the allocation list can filter on one.

**Plugins add tables.** A plugin ships its own migrations and points its tables at core ones. The storage plugin keeps one `storage_quotas` row for each allocation, with a unique foreign key. Core tables never change, so removing a plugin can't break them.

An allocation points at any resource through a polymorphic relationship, `resource_type` and `resource_id`. A plugin makes its model allocatable by listing it in its manifest:

```go
Resources: []plugin.ResourceType{{
	Model:     Resource{},
	Label:     "Storage",
	Options:   options,               // what the request form offers
	Extension: extension{s.client},   // extra fields, storage and provisioning
}},
```

Both kinds of field use the same `fields.Field` type. It validates with the framework's rules, and the request form shows every error at once, whoever added the field.

When a plugin is removed, its allocations stay. Core loads resources only for types that are installed and shows the rest as unavailable.

## Writing a plugin

A plugin is a Laravel package with a `Manifest` method:

```go
type Plugin interface {
	laravel.Package          // Register(app *laravel.Registrar) error
	Manifest() Manifest
}
```

`Register` uses the framework for everything it already supports: routes, migrations, listeners, commands, jobs and embedded assets. `Manifest` holds only what is specific to ColdFront:

| Field | Adds |
|---|---|
| `Resources` | Allocatable models, with optional fields and provisioning |
| `Guards` | Rules that can refuse a status change, such as "not enough space" |
| `Nav` | Sidebar links |
| `Slots` | Components on project and allocation pages |
| `Script`, `Stylesheet` | The plugin's built frontend |

To install one, add it to `app/bootstrap/plugins.go` and to `app/go.mod`, then rebuild.

### Interface

A slot function runs on the server and returns a component's name and props:

```go
plugin.OnAllocation(plugin.Aside, func(ctx context.Context, a *models.Allocation) (*plugin.Component, error) {
	return &plugin.Component{Name: "plugins/storage/UsageCard", Props: ...}, nil
})
```

A plugin can go as far as it needs:

1. **No JavaScript.** Name a host component such as `ui/Notice`, or return a `plugin.Form` to get a whole settings page.
2. **Its own components.** Export them from a script built with Vite. `plugins/storage/frontend` is an example.
3. **Its own pages.** Render `plugins/<name>/<Component>` with `inertia.Render` from any route.

Plugin scripts import `react`, `@inertiajs/react` and `@coldfront/ui` without bundling them. The page's import map points those names at the host's files, so there is one copy of React. This works both with the Vite development server and in a production build.

Each plugin that writes Tailwind classes compiles its own stylesheet, because the host's contains only the classes the host uses. Importing `theme.css` gives it the host's colors, including dark mode.

### When a plugin breaks

| Failure | Result |
|---|---|
| A slot function returns an error or panics | It is reported to the log, and the page leaves that slot out |
| The script doesn't load | A short message replaces its components |
| A component throws while rendering | A short message replaces that component |
| Provisioning fails | The workflow tries again. If it gives up, the allocation stays approved and an administrator can retry |
| A guard or `Extension.Create` fails | The transaction rolls back |

Plugins run inside the site's process with full access to it. They are trusted code, not a sandbox.

## Approval

`requested → approved → active → revoked`, or `requested → denied`.

`core/allocations` changes the status in one transaction: lock the row, check the transition, run the plugins' guards, save, write the audit entry, and start the workflow. The workflow starts only if the transaction commits. The storage guard also locks the storage system's row, so two approvals can't both claim the last space.

Provisioning steps can run twice after a crash, so a plugin's `Provision` must be safe to repeat.

## What the framework covered

Login, sessions, CSRF protection, login throttling, policies, models, relationships, migrations, seeders, factories, validation, pagination, model events, transactions, queues, durable workflows, Inertia, embedded assets, packages and testing.

## What needed custom code

| Custom code | Why |
|---|---|
| `core/plugin` | `laravel.Registrar` has no way to register morph types, and the framework has no concept of slots or guards |
| `core/fields` | Validation works on struct fields known when the code is compiled |
| `core/allocations` | There is no state machine |
| `core/frontend.go`, `app/resources/js/plugins.ts` | The framework serves a package's assets but doesn't share React with them |

## Framework gaps we ran into

- **`auth.User` panics outside a request.** There is no way to ask first, so the audit log recovers from the panic to record changes made by jobs.
- **Inertia's default asset version ignores packages.** It hashes only the host's build, so `coldfront.Version` adds the plugins' files. Otherwise open pages would keep old plugin code.
- **`AssertInertia` looks for pages only in the host.** Tests of a plugin's page have to check its props instead.
- **`RefreshDatabase` migrates once per test binary.** Tests with a different set of plugins need their own package, as in `app/tests/withoutstorage`.

## What is missing

| Not in this PoC | How it would fit |
|---|---|
| Slurm, billing, change requests, renewals | More plugins, or more core models in the same pattern |
| REST API and tokens | The framework has API routes and tokens, but we found no OpenAPI generation |
| LDAP and SAML | We found no framework support. They need a Go library behind `auth` |
| Permissions that administrators edit | Policies are code here. Editable rules need their own tables and query scopes |
| Tenancy | A core model and scope |
| Types for `@coldfront/ui` | Plugins read them from `app/` by relative path. A plugin in another repository needs a published npm package |
| Moving data from Django | A separate import command |

## Compared with the other PoCs

The earlier branches kept Django and replaced only the frontend. This one replaces the backend too.

| | `inertia-poc` | `spa-only-poc` | This branch |
|---|---|---|---|
| Backend | Django | Django | Laravel for Go |
| Frontend | Inertia and React | React on the REST API | Inertia and React |
| Existing features | All kept | All kept | All must be rewritten |
| Who adds a plugin's card | Python names a component | The plugin's script registers it | Go names a component |
| Settings page without JavaScript | Yes | No | Yes |
| Host frontend rebuild for a plugin | No | No | No |
| Installing a plugin | `pip install` and restart | `pip install` and restart | Rebuild the binary |
| What you deploy | Python environment and static files | Python environment and static files | One binary |

The plugin design barely depends on the backend: this branch and `inertia-poc` ended up with the same one. So the choice between them is about the cost of rewriting everything else, and whether a single binary and compile-time checks are worth that.
