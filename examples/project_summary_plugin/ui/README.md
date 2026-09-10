<!--
SPDX-FileCopyrightText: (C) University at Buffalo

SPDX-License-Identifier: Apache-2.0
-->

# Project allocation summary — plugin UI

The React half of `examples.project_summary_plugin`, and the worked example of how a ColdFront
plugin ships a user interface.

```sh
npm install
npm run build      # writes ../static/project_summary/ui/index.js
npm run dev        # the same, rebuilding on change
npm run typecheck
```

## What makes this a plugin rather than part of the host

This directory is a standalone npm project. It is **not** a workspace of `frontend/`, nothing in
`frontend/` mentions it, and building it never touches the host bundle. Installing the plugin into
a deployment is `pip install`, `collectstatic`, restart — the built `index.js` travels inside the
Python distribution, and `AppDirectoriesFinder` collects it like any other static file.

Everything the bundle imports is **external**: React, the TanStack packages and `@coldfront/ui` are
not compiled in. The host's shell emits an import map that points those bare specifiers at its own
chunks, so the plugin links against the running app's React and its query cache — one React, one
cache, one set of components. `@coldfront/vite-preset` is what enforces that; the externals list is
the SDK's ABI and lives there rather than being copied into each plugin, so an SDK release that
shares a new module does not silently double-bundle it everywhere.

## Dependencies

`@coldfront/plugin-sdk`, `@coldfront/ui` and `@coldfront/vite-preset` are resolved here through
`file:` links into this checkout, because they are not published to npm yet. A real plugin depends
on the published versions:

```json
"dependencies": {
  "@coldfront/plugin-sdk": "^1.1.0",
  "@coldfront/ui": "^1.1.0"
},
"devDependencies": {
  "@coldfront/vite-preset": "^1.1.0"
}
```

The `paths` entry in `tsconfig.json` is an artifact of those `file:` links and is not something a
real plugin needs; the comment there says why.

## Layout

| File | What it is |
|---|---|
| `src/index.tsx` | the `manifest` and the `register` function the host calls |
| `src/summary-card.tsx` | the card injected into the project detail page |
| `src/settings-page.tsx` | the plugin's own page, at `/app/plugins/project-summary/settings` |
| `src/settings.ts` | the expiry window: deployment default, plus this user's override |
| `src/api.ts` | what the card asks the API for, through `host.api` |
