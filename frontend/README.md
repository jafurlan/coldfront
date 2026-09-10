<!--
SPDX-FileCopyrightText: (C) University at Buffalo

SPDX-License-Identifier: Apache-2.0
-->

# ColdFront frontend

The React interface served at `/app/`, plus the two packages plugin authors build against.

```
frontend/
├── app/                   the host SPA -- Vite, React 19, TanStack Router/Query/Table/Form
├── packages/plugin-sdk/   @coldfront/plugin-sdk -- the plugin contract
└── packages/ui/           @coldfront/ui -- shadcn-style components shared with plugins
```

This is a separate workspace from `src/coldfront/static/`, which keeps serving the Django UI for
the length of the migration and is untouched by anything here.

## Working on it

```console
$ npm install                # from frontend/
$ npm run build              # writes src/coldfront/spa/static/spa/
$ npm run check              # typecheck + eslint + prettier
```

Django serves the built bundle through `AppDirectoriesFinder`, so a rebuild is visible on the next
request. For a faster loop, run the dev server and point Django at it:

```console
$ npm run dev                                        # in frontend/
$ SPA_DEV_SERVER_URL=http://localhost:5273 uv run coldfront runserver
```

Module resolution differs between the dev server and a production build -- Vite rewrites bare
specifiers itself in dev, where production relies on the import map -- so **anything touching
shared modules or plugin loading must be re-checked against `npm run build`** before it is
believed.

## The typed API client

`app/src/api/generated/` is written by `@hey-api/openapi-ts` from `app/schema/openapi.json`, and
both are committed so a checkout builds without a running server. Regenerate both after any API
change:

```console
$ COLDFRONT_ENV=.env.schema uv run coldfront migrate --no-input
$ COLDFRONT_ENV=.env.schema uv run coldfront spectacular --format openapi-json \
    --file frontend/app/schema/openapi.json
$ npm --prefix frontend run api
```

CI runs exactly this and fails if the result differs from what is committed.

Two things about that command are load-bearing:

- **The database must be migrated.** Serializers query `core_objecttype` while being built, so an
  unmigrated database produces a schema with every model silently missing -- zero errors, and a
  generated client with no types.
- **`.env.schema` enables no plugins**, so the committed schema describes core ColdFront and does
  not change with whichever plugins a developer has configured.

`/meta/` and `/navigation/` assemble their responses in Python from the registries rather than from
a serializer, so drf-spectacular types them as bare objects. `app/src/api/types.ts` gives them real
types by hand; that is the alternative to writing serializers whose only purpose is to describe a
response.

## The build output is not committed

`src/coldfront/spa/static/spa/` is gitignored, unlike `src/coldfront/static/bundles/`. Rebuilding
on every frontend edit would otherwise dominate the diff of every review for the length of the
migration. CI builds it and runs the checks in `tests/spa/test_build.py` against the result; those
tests skip on a checkout that has not been built.

Before 2.0 ships, this has to be revisited: a `pip install coldfront` must arrive with a built
bundle, so either the output starts being committed the way `bundles/` is, or the sdist gains a
build step.

## Shared modules are the SDK's ABI

A plugin bundle does not carry React, the router, or `@coldfront/ui` -- it imports them by bare
specifier and the page's import map resolves each to a chunk of the host's own build. The
mechanism is `frontend/app/src/shared/*.ts`: each file is a rollup entry point that re-exports one
dependency, so Rollup hoists the dependency into a chunk that both the app and the shim import.
There is exactly one React.

Three lists must agree, and CI fails if they drift:

| List                    | Where                                               |
| ----------------------- | --------------------------------------------------- |
| The shims               | `frontend/app/src/shared/`                          |
| The rollup entry points | `sharedEntries` in `frontend/app/vite.config.ts`    |
| The bare specifiers     | `SHARED_MODULES` in `src/coldfront/spa/manifest.py` |

Adding a specifier is a minor SDK version; removing one is a major.

### Do not write `export *` in a shim

React ships CommonJS. `export * from 'react'` across that boundary compiles to a module with a
lone `default` export -- the build succeeds, the import map is correct, the module loads, and
every `import { useState } from 'react'` in a plugin silently resolves to `undefined`. The React
shims therefore list their exports by name, and `tests/spa/test_build.py` asserts the emitted
bundles still carry them.
