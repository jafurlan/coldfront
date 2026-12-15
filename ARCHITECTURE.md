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
| `plugins/slurm/` | Adds two resource types, form choices from its own tables, provisioning, a page and a card |
| `plugins/catalog/` | Adds resources that administrators define in the browser, each with its own questions |
| `plugins/allocationsummary/` | Adds a card and an alert to project pages, and a settings page with no JavaScript |
| `plugins/billing/` | Adds rates, discounts, monthly invoices and a card, for whatever the other plugins measure |
| `plugins/research/` | Adds publications and funding to projects, found through Crossref and NSF. It has no resource type |

`core` is separate from `app` because plugins have to import it, and an application module isn't meant to be imported.

## Extending the database

There are three ways, depending on who does it and how much it has to do.

**Administrators add custom fields.** A definition is a row in `custom_fields`. Values go in a JSONB `custom_fields` column on projects and allocations. Adding a field needs no migration, and the allocation list can filter on one.

**Plugins add tables.** A plugin ships its own migrations and points its tables at core ones. The storage plugin keeps one `storage_quotas` row for each allocation, with a unique foreign key. Core tables never change, so removing a plugin can't break them.

An allocation points at any resource through a polymorphic relationship, `resource_type` and `resource_id`. A plugin makes its model allocatable by listing it in its manifest:

```go
Resources: []plugin.ResourceType{{
	Model:     Resource{},
	Label:     "Storage",
	Offers:    offers,                // what users may request
	Extension: extension{s.client},   // extra fields, storage and provisioning
	Meter:     &plugin.Meter{...},    // how to read its use
}},
```

**Administrators define whole resources.** The catalog plugin has one resource type, and each of its rows stores its own list of fields as JSONB. That suits things nobody automates, such as licenses and lab equipment. An approval makes such an allocation active without setting anything up.

All of these fields use the same `fields.Field` type. It validates with the framework's rules, and the request form shows every error at once, whoever added the field.

When a plugin is removed, its allocations stay. Core loads resources only for types that are installed and shows the rest as unavailable.

## Writing a plugin

A plugin is a Laravel package with a `Manifest` method:

```go
type Plugin interface {
	laravel.Package          // Register(app *laravel.Registrar) error
	Manifest() Manifest
}
```

`Register` uses the framework for everything it already supports: routes, migrations, listeners, commands and jobs. `Manifest` holds only what is specific to ColdFront:

| Field | Adds |
|---|---|
| `Resources` | Allocatable models, with optional fields and provisioning |
| `Guards` | Rules that can refuse a status change, such as "not enough space". They return `plugin.Reject(reason)`, and the user sees the reason |
| `Nav` | Sidebar links. Those marked `AdminOnly` go under Administration |
| `Slots` | Components on the dashboard and on project and allocation pages |
| `Charts` | Charts among the dashboard's statistics. A plugin returns the numbers and a `plugin.ChartKind`, such as `Area` or `Ring`, and the host draws them |
| `Subjects` | Models that people can comment on and tag. See [Comments and tags](#comments-and-tags) |
| `Frontend` | The plugin's embedded `dist/plugin.js` and `dist/plugin.css` |

An `Extension` carries a resource type's own data:

| Method | When it runs |
|---|---|
| `Fields` | Whenever a form or page needs the plugin's fields. It gets a context and the resource's ID, so fields and choices can come from the plugin's tables and differ between resources |
| `Create` | In the transaction that creates the allocation |
| `Update` | In the transaction that approves a change. It can refuse with `plugin.Reject` |
| `Provision` | After an approval, after each approved change, and when the project's members change |
| `Deprovision` | After a revocation |

To install one, add it to `app/bootstrap/plugins.go` and to `app/go.mod`, then rebuild.

### Sharing data between plugins

Plugins don't import each other. When one needs another's data, the data goes through a contract in core.

Use is the example. A resource type can have a `Meter`, which reads how much of an allocation is used. Core reads every meter once a night and keeps the results in `usage_records`. The charts and forecasts come from those records, and so do the billing plugin's charges. Billing has never heard of storage or Slurm, so a new plugin with a meter can be billed without a change to either, as long as it measures in a unit that core and billing know.

### Comments and tags

Projects and allocations have comments and tags, and a plugin's model can too. It implements `models.Subject`, which says who may see and tag a record, and is listed in the manifest's `Subjects`. The page passes `discussions.Of(ctx, &record)` to the `Comments` and `Tags` components of `@coldfront/ui`. Core has the tables and the routes. The billing plugin does this for its invoices.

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

`@coldfront/ui` (`app/resources/js/shared/ui.ts`) has the host's shadcn/ui parts and the pieces built from them. The main ones are:

| Component | Use |
|---|---|
| `PageHeader` | Title, breadcrumbs, status and the page's actions |
| `Columns` | Main content with a side column |
| `Panel` | A titled section. It becomes a card in the side column, so a plugin's component suits either slot |
| `FormDialog` | A button that opens a form, and closes it once the server accepts |
| `ConfirmButton` | A button that asks first |
| `Nothing` | What an empty list shows |

Each plugin that writes Tailwind classes compiles its own stylesheet, because the host's contains only the classes the host uses. Importing `theme.css` gives it the host's colors, including dark mode.

### When a plugin breaks

| Failure | Result |
|---|---|
| A slot function returns an error or panics | It is reported to the log, and the page leaves that slot out |
| The script doesn't load | A short message replaces its components |
| A component throws while rendering | A short message replaces that component |
| Provisioning fails | The workflow tries again. If it gives up, the status stays as it is, and sending the same status again starts a new run |
| A guard or `Extension.Create` fails | The transaction rolls back |

Plugins run inside the site's process with full access to it. They are trusted code, not a sandbox.

## Approval

`requested → approved → active → revoked` or `expired`, or `requested → denied`.

`core/allocations` changes the status in one transaction: lock the row, check the transition, run the plugins' guards, save, write the audit entry, and start the workflow. The workflow starts only if the transaction commits. The storage guard also locks the storage system's row, so two approvals can't both claim the last space.

`Provision` makes the backing system match the saved values, so it has to be safe to repeat. One method then covers the first setup, changed limits, new members and retries after a crash. It runs while the allocation's row is locked, so a revocation waits for it and always cleans up last.

An administrator can add a comment to a decision. It is saved with the allocation's other comments, marked with the decision, and goes in the email to the project's owner and the requester. Administrators get an email about each new request. Emails are sent only if the status really changed, and never to the person who decided.

`core/plugin` has helpers for a plugin's own management pages. A resource can't be deleted once an allocation refers to it, and a storage path or a Slurm name can't change while open allocations use it.

## Change requests

A member asks for other values or another end date on an active allocation. `requested → approved → applied`, or `requested → denied`. An allocation has one open request at a time.

The request stores the old and new values as text, so it stays readable after its plugin changes or is removed. Approving it calls the extension's `Update`, saves the end date, and starts a workflow that provisions the allocation again.

## Expiry and renewals

Every night, `allocations:end` closes the active allocations whose last day has passed. It also emails the project's owner and the requester 30 days, 7 days and 1 day before the end. Each reminder is a row in `end_reminders`, so running the command twice sends nothing twice, and a missed night is caught up by the next one.

A renewal is a change request with a later end date. An allocation with an open request doesn't expire until someone decides, so a slow administrator can't cut off a project.

## Users and groups

A username is a person's login name on clusters and storage systems, so it follows Unix rules and plugins get it instead of an email address. Changing one provisions the person's allocations again.

Users are deactivated, not deleted, because allocations and the change log refer to them. A deactivated user can't log in, gets no email about allocations and is left out of provisioning. Invoices still go to a project's owner, even a deactivated one.

A group contains the people whom administrators add, and everyone in the projects that belong to it. Nothing sends groups to another system yet.

## Tenants

Tenants are the parts of an organization, such as a college and its departments. They form a tree. A project belongs to at most one tenant, which administrators choose. A tenant's managers can see, but not change, every project in it and below it.

A resource can be reserved for one tenant. Then only projects in that tenant, or below it, can request it. The reservation is a core table that points at any resource type, so plugins don't have to know about tenants. Reserving a resource doesn't end the allocations that already exist.

## Invitations

Adding a member by email works for people with and without an account. Those without one get an email with a signed link that lasts 14 days and works once. The account it creates always has the invited address, so a forwarded link can't join someone under another one.

## Invoices

`draft → sent → paid`. A draft or a sent invoice can also become `void`.

On the first day of each month, `billing:draft` makes one draft for each project with charges in the last month. An administrator reviews it, and only then does the owner see it. A draft can be recalculated after a change to the rates. A sent invoice never changes, because its lines hold copies of names, prices and cost centers. To correct one, void it and draft the month again.

For each allocation, the free allowance comes off first. Then one discount applies to the rest: the most specific one, never a combination. Both are lines of their own, so the invoice shows how the total came about.

There is no PDF library. The invoice page has a print layout, and the browser saves it as a PDF.

## Live updates

When an allocation or a change request changes, core broadcasts an event without data. The pages that show it listen through Inertia's live props and load their props again, so each user still gets only what the policies allow. Comments on projects and allocations arrive the same way. Without Reverb's settings in the build, a page that waits for an approval asks the server every two seconds instead, and the others don't refresh.

## What the framework covered

Login, sessions, CSRF protection, login throttling, policies, models, relationships, migrations, seeders, factories, validation, pagination, model events, transactions, queues, durable workflows, scheduling, notifications, broadcasting, search, Inertia, embedded assets, packages and testing.

## What needed custom code

| Custom code | Why |
|---|---|
| `core/plugin` | `laravel.Registrar` has no way to register morph types, and the framework has no concept of slots or guards |
| `core/fields` | Validation works on struct fields known when the code is compiled |
| `core/allocations` | There is no state machine |
| `core/usage` | The framework has nothing that keeps measurements over time |
| `core/handlers/forms` | Reports the errors of struct fields and runtime fields together |
| `core/frontend.go`, `app/resources/js/plugins.ts` | The framework serves a package's assets but doesn't share React with them |

## Framework gaps we ran into

- **`auth.User` panics outside a request.** There is no way to ask first, so the audit log recovers from the panic to record changes made by jobs.
- **Inertia's default asset version ignores packages.** It hashes only the host's build, so `coldfront.Version` adds the plugins' files. Otherwise open pages would keep old plugin code.
- **`AssertInertia` looks for pages only in the host.** Tests of a plugin's page have to check its props instead.
- **Packages can't register searchable models.** `laravel.Registrar` has no method for them, so `coldfront.Install` sets the option, as it does for morph types.
- **`RefreshDatabase` migrates once per test binary.** Tests with a different set of plugins need their own package, as in `app/tests/withoutstorage`.

- **`rule.Regex` ignores `transform`.** It checks the value as it was sent, so a field with `transform:"lowercase"` still fails a lowercase pattern. The pattern in `core/accounts` ignores case for that reason.
- **A nil slice reaches a page as `[]`.** A prop that can be missing has to be a pointer to the slice.

## Design choices that cost more than we'd like

These work, but each needs more code or care than it looks like it should. They are worth another look before building on this.

- **Audited writes need `db.Transaction` around them.** The audit listener runs inside the write's transaction only if there is one. Forgetting it can save a change without its audit entry, and nothing checks. Database triggers would close that gap.
- **Runtime fields repeat part of the framework's validation.** `core/fields` is the largest custom piece. It pays off only because custom fields and plugin fields share it.
- **The import map has two lists to keep in step**, in `core/frontend.go` and `app/vite.config.ts`, plus a hand-written list of React's exports. It is the price of plugins that don't rebuild the host. If every site builds its own frontend anyway, importing plugins in the host's build would remove all of it.
- **Provisioning holds a row lock during a call to another system.** It prevents a revoked allocation from coming back, but a slow backend makes a revocation wait.
- **A failed cleanup isn't visible.** When `Deprovision` gives up, the page shows only "Revoked" or "Expired". Sending the status again retries a revocation, but there is no button, and nothing retries an expiry.
- **Live pages reload for changes that don't concern them.** Every list listens on one channel, so each change makes every open list load again, at most once a second. A large site would need narrower channels.
- **A missed night is missing from the records.** Space is charged by the day, so a night without a reading isn't charged. CPU hours catch up at the next reading.
- **Resources load through a wrapper.** The framework treats an uninstalled plugin's resource type as an error, so every list has to call `LoadResources` instead of eager loading.

## What is missing

| Not in this PoC | How it would fit |
|---|---|
| Partial payments, credit notes and other currencies | More of the billing plugin. A payment covers the whole invoice, in US dollars |
| Publications from an ORCID profile | Another `research.Source`. ORCID's API needs credentials |
| REST API and tokens | The framework has API routes and tokens, but we found no OpenAPI generation |
| A real Slurm connection | The plugin's client only logs. It needs one for `sacctmgr` or the Slurm REST API, and a job that imports clusters and partitions |
| Groups in LDAP or on a storage system | A plugin that listens for changes to groups and projects |
| LDAP and SAML | We found no framework support. They need a Go library behind `auth` |
| Permissions that administrators edit | Policies are code here. Editable rules need their own tables and query scopes |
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
