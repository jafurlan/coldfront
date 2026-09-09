// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { claimReactIdentity } from '@coldfront/plugin-sdk';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './index.css';
import { createAppRouter } from './router.js';

// Record the host's React before anything else runs, so a plugin bundling its own copy is caught
// at registration with a named error instead of an "Invalid hook call" from React's internals.
claimReactIdentity();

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
