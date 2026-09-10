// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { ApiError } from '../lib/api.js';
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

  // The generated client throws the parsed error *body* -- a DRF `{"detail": ...}` object, which
  // has no `message`, so every `error.message` in the UI rendered as blank, and no status, so a
  // caller could not tell "you may not see this" from "the server is down". Both matter: a 403 on
  // a detail-page tab is an empty state, not a failure.
  client.interceptors.error.use((error, response) => {
    if (response === undefined) {
      return error;
    }
    return new ApiError(response.status, error, describe(error, response));
  });
}

function describe(body: unknown, response: Response): string {
  if (typeof body === 'string' && body !== '') {
    return body;
  }
  if (typeof body === 'object' && body !== null) {
    const detail = (body as { detail?: unknown }).detail;
    if (typeof detail === 'string') {
      return detail;
    }
  }
  return `The request failed (${response.status}).`;
}
