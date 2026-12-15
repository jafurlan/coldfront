<!--
SPDX-FileCopyrightText: (C) University at Buffalo

SPDX-License-Identifier: Apache-2.0
-->

# ColdFront on Laravel for Go

A proof of concept. Read [ARCHITECTURE.md](ARCHITECTURE.md) first, and [README.md](README.md) for how to run and test it.

- `app/` is the site: its options, its plugin list, the React host and the feature tests. `app/AGENTS.md` has the framework's conventions.
- `core/` holds the models, handlers and plugin contract.
- `plugins/*/` are separate Go modules. They import `core`, never `app`.

## Rules

- Use a framework feature when there is one. The docs for the pinned version are in the `go.laravel.com` module; `app/.agents/skills/` says how to find them.
- Give every model in a plugin's `Resources` a `MorphName` that never changes. It is stored in the database.
- Name migrations with a timestamp later than the tables they refer to. All modules' migrations run together in name order.
- Change audited models (those passed to `audit.Listeners`) through `model.Create`, `model.Update` and `model.Delete`, inside `db.Transaction`. A query's `Update` skips the audit log.
- Refuse a user's action with `plugin.Reject(reason)`. `web.Fail` shows the reason.
- Share data between plugins through a contract in `core`, such as `plugin.Meter`. Plugins never import each other.
- Wrap the props of a page that shows allocations in `live.Props`.
- Use a shadcn/ui component from `app/resources/js/ui/shadcn/` before writing one. Plugins get them from `@coldfront/ui`.
- Build forms with Inertia's `Form` and `ui/field.tsx`, which fills in errors and ids.
- Commit `plugins/*/dist` after you change a plugin's frontend. Go embeds it.
- Start each new source file with the SPDX header that the others have.
