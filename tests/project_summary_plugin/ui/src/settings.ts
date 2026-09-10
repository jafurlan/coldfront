// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * The plugin's one setting: how soon an allocation counts as expiring.
 *
 * Two layers. The deployment's default comes from `PLUGINS_CONFIG` and reaches the browser through
 * the `ui_settings` allowlist, arriving as `host.config`. On top of that sits this user's own
 * override, saved by the settings page.
 *
 * The override is per browser. ColdFront has a per-user preference store -- `UserConfig` -- but
 * `UserConfigViewSet.patch` is not routed as a DRF action, so it is absent from the OpenAPI schema
 * and from the generated client; fixing that is Stage 0A work. When it lands, `readOverride` and
 * `writeOverride` are the only two functions here that change.
 */

import { useSyncExternalStore } from 'react';
import type { PluginHost } from '@coldfront/plugin-sdk';

const STORAGE_KEY = 'coldfront.plugin.project_summary.expiringWithinDays';
const FALLBACK_DAYS = 30;

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readOverride(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // A private window, or a browser set to block site data, throws on access rather than
    // returning null. Having no saved value is a perfectly good answer.
    return null;
  }
}

export function writeOverride(days: number | null): void {
  try {
    if (days === null) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, String(days));
    }
  } catch {
    // Nothing to do about it. The subscribers below still fire, so the page reflects the change
    // for as long as it is open.
  }
  for (const listener of listeners) {
    listener();
  }
}

/** What this deployment configured, or a sane default if it configured nothing usable. */
export function deploymentDefault(host: PluginHost): number {
  const configured = Number(host.config.expiring_within_days);
  return Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : FALLBACK_DAYS;
}

/**
 * This user's override, or null.
 *
 * Subscribed rather than read, so saving on the settings page repaints a summary card on a project
 * page behind it -- `localStorage` fires no event in the tab that wrote it.
 */
export function useOverride(): string | null {
  return useSyncExternalStore(subscribe, readOverride, () => null);
}

/** The window in force: this user's override, else the deployment default. */
export function useExpiringWithinDays(host: PluginHost): number {
  const parsed = Number(useOverride());
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : deploymentDefault(host);
}
