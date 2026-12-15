<!--
SPDX-FileCopyrightText: (C) University at Buffalo

SPDX-License-Identifier: Apache-2.0
-->

# ColdFront on Laravel for Go: proof of concept

This branch rebuilds a small part of ColdFront with [Laravel for Go](https://laravel.com/go/docs), React, Inertia and shadcn/ui. It exists to answer two questions: can plugins extend the database, and can they extend the interface?

One path works from end to end. A researcher requests storage, and the form includes fields that an administrator and a plugin added. An administrator approves the request, a background workflow sets up the storage, and plugins show the result.

[ARCHITECTURE.md](ARCHITECTURE.md) explains how it works, how to write a plugin, and what the framework did and didn't cover.

## Run it

You need Go 1.27, Node 24 and Docker.

```bash
docker compose up -d --wait

cd app
cp .env.example .env
npm install
npm run build
go run . key:generate
go run . migrate --seed
go run . serve          # http://localhost:8000
go run . queue:work     # in a second terminal: approved allocations wait for this
go run . reverb:start   # in a third: open pages update by themselves
```

After pulling new code, run `go run . migrate`.

To start over with fresh demo data, run `go run . migrate:fresh --seed`. It deletes everything in the database.

To work on the code, see [Development](#development).

## The demo data

The seeder (`app/database/seeders/demo.go`) tells the story of a few research groups over the last 200 days. Log in with a username or an email address. Every account has the password `password`:

| Username | Email | Role |
|---|---|---|
| `ada` | `admin@example.com` | Ada, the administrator |
| `pat` | `pi@example.com` | Pat, who owns "Protein folding at scale" |
| `sam` | `student@example.com` | Sam, a member of Pat's project |
| `morgan` | `climate@example.com` | Morgan, who owns "Arctic ice models" |
| `dana` | `dean@example.com` | Dana, who manages the tenant "Arts and Sciences" and sees the projects in it |
| `quinn` | `engineer@example.com` | Quinn, who has two new projects and no allocations |
| `robin` | `outsider@example.com` | Robin, who was removed from Pat's project and sees none |
| `lee` | `alum@example.com` | Lee, whose account is deactivated, so logging in fails |

| To see | Look at |
|---|---|
| Custom fields of every type | The details of "Protein folding at scale" |
| An allocation that ends soon, and the alert about it | Pat's `gpu` allocation and project page |
| An expired allocation | Morgan's `teaching` allocation |
| An allocation that closes tonight | Sam's `teaching` allocation |
| Use over time, and a warning that it runs out | Pat's `gpu` allocation |
| An allowance that a change request raised | The chart on Pat's `Research storage` allocation |
| Everything that needs attention | The dashboard |
| Monthly charges by cost center | **Invoices**, as Ada, Pat or Morgan. Morgan has an overdue one |
| Drafts that wait for a review | **Invoices**, as Ada |
| Prices, free use and discounts | **Rates** and **Allowances and discounts**, as Ada |
| Projects grouped by department | **Tenants**, as Ada, and **Projects**, as Dana |
| A resource that one department may request | The `moraine` cluster in **Resources** |
| Comments on a request | Pat's waiting request for `Scratch` |
| Tags | **Projects**, which can filter by them, and **Tags**, as Ada |
| Papers and grants | **Publications** and **Funding** |
| Statistics on allocations, projects, CPU hours, charges, papers and grants | The bottom of the dashboard |
| An invitation that waits for an answer | The members of Pat's project |
| Denied and revoked allocations, with the reason | Pat's two `Scratch` allocations that aren't waiting |
| Resources that administrators defined, with their own questions | **Catalog**, as Ada, and Pat's `Statistics license` allocation |
| A group that gets its people from a project | `icelab` in **Groups**, as Ada |
| What is left when a plugin is removed | Morgan's "Unavailable resource" |
| Applied, denied and waiting change requests | **Change requests** |
| Who changed what | **Change log**, as Ada |

## Try it

Keep `queue:work` and `reverb:start` running, because approvals finish in the background and then update open pages.

1. Open Sam's request for the `general` partition in two browsers, as Ada and as Sam. Approve it as Ada, and watch Sam's page change.
2. Approve Pat's request for 10 TB of `Scratch`. The storage plugin refuses, because only 5 TB exist. Deny it with a comment instead, and `queue:work` logs the email to Pat.
3. Approve Morgan's waiting change request. The CPU hours and the end date change together.
4. As Pat, add `outsider@example.com` to the project. `queue:work` logs the updated Slurm account.
5. As Ada, add a custom field, then open the request form.
6. Run `go run . allocations:end` in `app/`, which the scheduler does every night. Sam's `teaching` allocation closes, and `queue:work` logs the emails to Pat and Sam.
7. As Pat, renew the `gpu` allocation from the dashboard.
8. Search for `gpu`.
9. As Ada, open a draft in **Invoices**. Add a discount, recalculate the draft, send it and record the payment. Then print it.
10. As Pat, add `someone@example.com` to the project. Open the link that `queue:work` logs in a private window, and create the account.
11. As Pat, add a paper by its DOI, such as `10.1038/s41586-021-03819-2`. This asks api.crossref.org, and funding asks api.nsf.gov.
12. As Ada, add a resource to the **Catalog**, give it a field and open it for requests. Then request it as Pat.
13. As Ada, add a partition in **Clusters**, or try to lower the capacity of `Research storage` below what is promised.
14. As Ada, deactivate Sam in **Users**. Sam is logged out, and `queue:work` logs the Slurm account without them.
15. Remove `storage.New(...)` and its import from `app/bootstrap/plugins.go`, then restart. The storage allocations are still listed.

## Development

Set up the project as in [Run it](#run-it). Then, instead of `serve`, `queue:work` and `reverb:start`, run:

```bash
cd app
npm run dev    # http://localhost:8000
```

This starts the server, the queue worker, the scheduler, Reverb and Vite together. They stop together too, so it fails if `.env` has no `REVERB_` settings. Copy those from `.env.example`. What happens after a change depends on what you edit:

| You edit | What happens |
|---|---|
| Go code in `app/`, `core/` or `plugins/` | The server, the worker and the scheduler rebuild and restart. Refresh the page |
| The host's frontend, `app/resources/js/` | The browser updates by itself |
| A plugin's frontend, `plugins/*/frontend/` | Nothing, until you build it as below |
| A migration | Nothing, until you run `go run . migrate` in `app/` |

### Work on a plugin's frontend

Each plugin has its own build. Leave this running next to `npm run dev`, then refresh the page after each change:

```bash
cd plugins/slurm/frontend
npm install
npx vite build --watch
```

Before you commit, run `npm run build`, which also checks the types. It needs the packages in `app/node_modules`. Commit the plugin's `dist/` folder too, because Go embeds it in the binary.

### Add a plugin

`plugins/storage` is a good one to copy. [ARCHITECTURE.md](ARCHITECTURE.md#writing-a-plugin) explains the parts. To install it:

1. Add its folder to `go.work`.
2. Add it to `app/go.mod`, with both a `require` and a `replace` line.
3. Add it to the list in `app/bootstrap/plugins.go`.
4. If it has a frontend, add that folder to `exclude_dir` in `app/.air.toml`.

### Check your changes

The tests need the database from `docker compose` and a built frontend (`npm run build` in `app/`). They use databases of their own, so your data is safe. From the top folder:

```bash
go vet ./app/... ./core/... ./plugins/storage/... ./plugins/slurm/... ./plugins/catalog/... ./plugins/allocationsummary/... ./plugins/billing/... ./plugins/research/...
go test ./app/... ./core/... ./plugins/storage/... ./plugins/slurm/... ./plugins/catalog/... ./plugins/allocationsummary/... ./plugins/billing/... ./plugins/research/...
npm --prefix app run check        # format, lint and types
npm --prefix app run check:fix    # fixes what it can
```

### Useful commands

| Command | What it does |
|---|---|
| `go run . route:list` in `app/` | Lists every route, including the plugins' |
| `go run . migrate:status` in `app/` | Shows which migrations have run |
| `go run . schedule:list` in `app/` | Shows what runs every night, and when |
| `go run . usage:record` in `app/` | Records today's use of every allocation |
| `go run . billing:draft --month 2026-11` in `app/` | Drafts the invoices for a month |
| `go run . list` in `app/` | Lists every command |
| `docker compose exec db psql -U postgres coldfront` | Opens the database |

[AGENTS.md](AGENTS.md) lists the project's coding rules, for people as well as agents.

## License

Apache 2.0. The application skeleton in `app/` comes from Laravel and is under the [MIT license](app/LICENSE.md). The components in `app/resources/js/ui/shadcn/` come from shadcn/ui, also MIT.
