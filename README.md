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
```

After pulling new code, run `go run . migrate`.

To start over with fresh demo data, run `go run . migrate:fresh --seed`. It deletes everything in the database.

For development, `npm run dev` replaces the last two commands and reloads on changes.

## The demo data

The seeder (`app/database/seeders/demo.go`) tells the story of two research groups over the last 200 days. Every account has the password `password`:

| Email | Role |
|---|---|
| `admin@example.com` | Ada, the administrator |
| `pi@example.com` | Pat, who owns "Protein folding at scale" |
| `student@example.com` | Sam, a member of Pat's project |
| `climate@example.com` | Morgan, who owns "Arctic ice models" |
| `outsider@example.com` | Robin, who was removed from Pat's project and sees none |

| To see | Look at |
|---|---|
| Custom fields of every type | The details of either project |
| An allocation that ends soon, and the alert about it | Pat's `gpu` allocation and project page |
| An allocation past its end date | Morgan's `teaching` allocation |
| Denied and revoked allocations | Pat's two `Scratch` allocations that aren't waiting |
| What is left when a plugin is removed | Morgan's "Unavailable resource" |
| Applied, denied and waiting change requests | **Change requests** |
| Who changed what | **Change log**, as Ada |

## Try it

Keep `queue:work` running, because approvals finish in the background.

1. As Ada, approve Sam's request for the `general` partition. The page updates once the account is set up.
2. Approve Pat's request for 10 TB of `Scratch`. The storage plugin refuses, because only 5 TB exist.
3. Approve Morgan's waiting change request. The CPU hours and the end date change together.
4. As Pat, add `outsider@example.com` to the project. `queue:work` logs the updated Slurm account.
5. As Ada, add a custom field, then open the request form.
6. Remove `storage.New(...)` and its import from `app/bootstrap/plugins.go`, then restart. The storage allocations are still listed.

## Test it

The tests need the database from `docker compose` and a built frontend.

```bash
go vet ./app/... ./core/... ./plugins/storage/... ./plugins/slurm/... ./plugins/allocationsummary/...
go test ./app/... ./core/... ./plugins/storage/... ./plugins/slurm/... ./plugins/allocationsummary/...
npm --prefix app run check
```

## License

Apache 2.0. The application skeleton in `app/` comes from Laravel and is under the [MIT license](app/LICENSE.md). The components in `app/resources/js/ui/shadcn/` come from shadcn/ui, also MIT.
