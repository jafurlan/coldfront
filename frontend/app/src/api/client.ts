// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { getBootstrap } from '../lib/bootstrap.js';
import { client } from './generated/client.gen.js';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Read the CSRF cookie rather than the bootstrap value where possible: the inlined token is
 * correct when the page renders, but a login in another tab rotates the cookie, and reading it
 * per request keeps a long-lived tab working.
 */
function csrfToken(): string {
  const match = /(?:^|;\s*)csrftoken=([^;]*)/.exec(document.cookie);
  return match !== null ? decodeURIComponent(match[1]) : getBootstrap().csrfToken;
}

/** Send the browser to the login page, preserving where the user was going. */
export function redirectToLogin(): void {
  const { basePath } = getBootstrap();
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.assign(`${basePath}login?next=${next}`);
}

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
