// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { coldfrontPlugin } from '@coldfront/vite-preset';

/**
 * The whole build configuration for a ColdFront plugin.
 *
 * Everything that matters -- the externals that keep React single, the single-file output that
 * survives hashed static storage, the ES target -- comes from the preset, which is versioned in
 * lockstep with the SDK. A plugin spelling these out itself would drift from the host on the next
 * SDK release with nothing failing loudly.
 *
 * `outDir` points at this plugin package's own `static/` directory. That is what ships inside the
 * distribution and what `AppDirectoriesFinder` collects, so installing the plugin is
 * `pip install` and `collectstatic` -- the host is never rebuilt.
 */
export default coldfrontPlugin({
  id: 'project_summary_plugin',
  outDir: '../static/project_summary/ui',
  // This plugin writes its own Tailwind classes, so it needs its own Tailwind build; see
  // `src/index.css` for why the host's stylesheet cannot be relied on for them.
  css: true,
});
