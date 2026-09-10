// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { getBootstrap } from '../lib/bootstrap.js';
import { UNSAFE_METHODS, csrfToken, redirectToLogin } from '../lib/session.js';
import { client } from './generated/client.gen.js';

/**
 * Point the generated client at this deployment and make it authenticate the way the rest of
 * ColdFront does.
 *
 * The generated operations carry absolute paths beginning `/api/`, so the base URL is the
 * deployment prefix -- empty in the common case, and whatever `BASE_PATH` sets otherwise.
 */
export function configureApiClient(): void {
  const { basePath } = getBootstrap();

  client.setConfig({
    baseUrl: basePath.replace(/\/$/, ''),
    credentials: 'same-origin',
    throwOnError: true,
  });

  client.interceptors.request.use((request) => {
    if (UNSAFE_METHODS.has(request.method)) {
      request.headers.set('X-CSRFToken', csrfToken());
    }
    return request;
  });

  client.interceptors.response.use((response) => {
    // An expired session is a whole-page concern, not something an individual caller can retry
    // its way out of.
    if (response.status === 401) {
      redirectToLogin();
    }
    return response;
  });
}
