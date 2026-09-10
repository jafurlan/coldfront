// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { getBootstrap } from './bootstrap.js';

/** The methods Django's CSRF middleware checks. */
export const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Read the CSRF cookie rather than the token inlined into the page.
 *
 * The inlined one is correct when the shell renders, but a login in another tab rotates the
 * cookie; reading it per request keeps a long-lived tab working.
 */
export function csrfToken(): string {
  const match = /(?:^|;\s*)csrftoken=([^;]*)/.exec(document.cookie);
  return match !== null ? decodeURIComponent(match[1]) : getBootstrap().csrfToken;
}

/** Send the browser to the login page, preserving where the user was going. */
export function redirectToLogin(): void {
  const { basePath } = getBootstrap();
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.assign(`${basePath}login?next=${next}`);
}
