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
 */

const KEY = 'coldfront.plugins.quarantine';

function read(): string[] {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw === null ? [] : (JSON.parse(raw) as string[]);
  } catch {
    // Private windows and blocked storage throw on access rather than returning null. Losing
    // quarantine is survivable; failing boot over it is not.
    return [];
  }
}

export function isQuarantined(id: string): boolean {
  return read().includes(id);
}

export function quarantine(id: string): void {
  try {
    const current = read();
    if (!current.includes(id)) {
      window.sessionStorage.setItem(KEY, JSON.stringify([...current, id]));
    }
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
