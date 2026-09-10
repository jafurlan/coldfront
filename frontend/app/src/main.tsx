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
import { registerAllocationTabs } from './features/allocations/tabs.js';
import { createAppRouter } from './router.js';

// Record the host's React before anything else runs, so a plugin bundling its own copy is caught
// at registration with a named error instead of an "Invalid hook call" from React's internals.
claimReactIdentity();

// The generated client is a module-level singleton; point it at this deployment before any
// component can issue a request.
configureApiClient();

// Core detail tabs register through the same call plugins will use, so the two are
// indistinguishable by the time the router renders one.
registerAllocationTabs();

const container = document.getElementById('root');
if (container === null) {
  throw new Error('SPA mount point #root is missing from the shell template.');
}

const { router, queryClient } = createAppRouter();

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
