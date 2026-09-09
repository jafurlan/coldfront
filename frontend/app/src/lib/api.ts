// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { getBootstrap } from './bootstrap.js';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

/**
 * Read the CSRF cookie rather than the bootstrap value where possible.
 *
 * The inlined token is correct when the page is rendered, but a login in another tab rotates the
 * cookie; reading it at request time keeps long-lived tabs working.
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

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  /** Query parameters; `undefined` and `null` values are dropped. */
  params?: Record<string, string | number | boolean | undefined | null>;
}

/**
 * Issue a same-origin API request as the logged-in user.
 *
 * Authentication is the session cookie, so there is no token to manage; writes carry
 * `X-CSRFToken`. A 401 means the session expired underneath us, which is a full-page concern
 * rather than something an individual caller can handle, so it redirects.
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { apiRoot } = getBootstrap();
  const { body, params, headers, ...rest } = options;
  const method = (rest.method ?? 'GET').toUpperCase();

  const url = new URL(`${apiRoot}${path.replace(/^\//, '')}`, window.location.origin);
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  }

  const requestHeaders = new Headers(headers);
  requestHeaders.set('Accept', 'application/json');
  if (body !== undefined) {
    requestHeaders.set('Content-Type', 'application/json');
  }
  if (UNSAFE_METHODS.has(method)) {
    requestHeaders.set('X-CSRFToken', csrfToken());
  }

  const response = await fetch(url, {
    ...rest,
    method,
    credentials: 'same-origin',
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (response.status === 401) {
    redirectToLogin();
    throw new ApiError(401, null, 'Not authenticated');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const payload: unknown = response.headers.get('Content-Type')?.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    throw new ApiError(response.status, payload, `${method} ${path} failed (${response.status})`);
  }

  return payload as T;
}
