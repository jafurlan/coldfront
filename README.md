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

For development, `npm run dev` replaces the last two commands and reloads on changes.

Every account has the password `password`:

| Email | Role |
|---|---|
| `admin@example.com` | Administrator |
| `pi@example.com` | Owns the sample project |
| `outsider@example.com` | Belongs to no project |

## Try it

1. As the administrator, add a custom field under **Custom fields**.
2. As the project owner, request `10 TB` of research storage.
3. As the administrator, approve it. The page updates once the storage is set up.
4. Request more than 5 TB of scratch storage and try to approve it. The storage plugin refuses.
5. As the project owner, open the active allocation and request a change. Approve it as the administrator.
6. Request time on a Slurm partition from **Resources**, then add a member to the project. `queue:work` logs the new account.
7. As the administrator, see who changed what in the **Change log**.
8. Remove `storage.New(...)` and its import from `app/bootstrap/plugins.go`, then restart. The old allocations are still listed.

## Test it

The tests need the database from `docker compose` and a built frontend.

```bash
go vet ./app/... ./core/... ./plugins/storage/... ./plugins/slurm/... ./plugins/allocationsummary/...
go test ./app/... ./core/... ./plugins/storage/... ./plugins/slurm/... ./plugins/allocationsummary/...
npm --prefix app run check
```

## License

Apache 2.0. The application skeleton in `app/` comes from Laravel and is under the [MIT license](app/LICENSE.md). The components in `app/resources/js/ui/shadcn/` come from shadcn/ui, also MIT.
