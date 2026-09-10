// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { claimReactIdentity } from '@coldfront/plugin-sdk';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './index.css';
import { configureApiClient } from './api/client.js';
import { registerAllocationCells } from './features/allocations/columns.js';
import { registerAllocationTabs } from './features/allocations/tabs.js';
import { registerProjectCells } from './features/projects/columns.js';
import { registerProjectTabs } from './features/projects/tabs.js';
import { registerStorageTabs } from './features/storage/quota-tab.js';
import { loadPlugins } from './plugins/loader.js';
import { createAppRouter } from './router.js';

// Record the host's React before anything else runs, so a plugin bundling its own copy is caught
// at registration with a named error instead of an "Invalid hook call" from React's internals.
claimReactIdentity();

// The generated client is a module-level singleton; point it at this deployment before any
// component can issue a request.
configureApiClient();

// Core detail tabs register through the same call plugins will use, so the two are
// indistinguishable by the time the router renders one. Cell renderers register the same way, so
// a model's table reads identically on its own list page and as a child table elsewhere.
registerAllocationCells();
registerProjectCells();
registerAllocationTabs();
registerProjectTabs();
registerStorageTabs();

const container = document.getElementById('root');
if (container === null) {
  throw new Error('SPA mount point #root is missing from the shell template.');
}

// Boot blocks here on purpose. Plugin routes are part of the tree createAppRouter builds, so
// they have to be registered first; and the shell has already emitted a modulepreload for each
// bundle, so they are in the module map by now and this costs a tick rather than a round trip.
// Nothing here can reject -- the loader turns every plugin failure into a diagnostic.
await loadPlugins();

const { router, queryClient } = createAppRouter();

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
