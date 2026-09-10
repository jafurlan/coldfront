// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * Plugins that crashed on their last load, remembered for the rest of the session.
 *
 * Without this a plugin that throws in `register` *and* breaks a route makes the app
 * unrecoverable by refresh: every reload re-runs the same crash. Quarantine is per-tab and
 * deliberately not persistent -- a plugin fixed on the server should come back on a new session,
 * not need a user to clear site data.
 *
 * Keyed on the bundle URL as well as the plugin id. A deployment with hashed static files gets a
 * new URL when the bundle changes, so a fixed plugin comes back on the next reload instead of
 * staying skipped until the tab is closed. Where the URL is stable -- development, or unhashed
 * storage -- the diagnostics banner's Retry button is the way back.
 */

const KEY = 'coldfront.plugins.quarantine';

interface Entry {
  id: string;
  module: string;
}

function read(): Entry[] {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (raw === null) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Entry[]) : [];
  } catch {
    // Private windows and blocked storage throw on access rather than returning null, and a
    // half-written value would throw in JSON.parse. Losing quarantine is survivable; failing boot
    // over it is not.
    return [];
  }
}

export function isQuarantined(id: string, module: string): boolean {
  return read().some((entry) => entry.id === id && entry.module === module);
}

export function quarantine(id: string, module: string): void {
  try {
    const current = read().filter((entry) => entry.id !== id);
    window.sessionStorage.setItem(KEY, JSON.stringify([...current, { id, module }]));
  } catch {
    // See above.
  }
}

export function clearQuarantine(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // See above.
  }
}
