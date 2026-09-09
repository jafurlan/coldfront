<!--
SPDX-FileCopyrightText: (C) University at Buffalo

SPDX-License-Identifier: Apache-2.0
-->

# Shared module shims

Each file here is a **rollup entry point** of the host build whose only job is to re-export a
dependency under a stable bare specifier. Django reads the build manifest and maps that specifier
to the emitted chunk in the page's import map, so a plugin's `import { Button } from
'@coldfront/ui'` resolves to the very chunk the host is already running.

The sharing comes from these being entry points, not from the import map: because they live in the
host's module graph, Rollup hoists the dependency into a chunk that both `main.js` and the shim
import. There is exactly one React, one router, one query client class.

Adding a file here is an addition to the SDK's ABI. It must be matched by an entry in
`SHARED_MODULES` in `src/coldfront/spa/manifest.py` and by the `external` list in the plugin build
preset, and the three must stay in lockstep.
