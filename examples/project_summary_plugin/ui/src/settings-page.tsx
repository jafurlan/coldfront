// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Button, Card, CardContent, CardHeader, CardTitle } from '@coldfront/ui';
import type { PluginHost } from '@coldfront/plugin-sdk';

import { deploymentDefault, useExpiringWithinDays, useOverride, writeOverride } from './settings.js';

/**
 * The plugin's own page, at `/app/plugins/project-summary/settings`.
 *
 * A real route in the router, reached from the shared Plugins menu in the sidebar -- not a modal
 * bolted onto the card. Plugin pages are confined to the plugin's own anchor, mirroring the
 * confinement `plugins/urls.py` puts on Django-side plugin URLs.
 */
export function SettingsPage({ host }: { host: PluginHost }) {
  const withinDays = useExpiringWithinDays(host);
  const fallback = deploymentDefault(host);
  const overridden = useOverride() !== null;

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Project allocation summary</h1>
        <p className="text-sm text-muted-foreground">
          Settings for the summary card on project pages.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Expiry warning</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const value = Number(new FormData(event.currentTarget).get('days'));
              if (Number.isFinite(value) && value > 0) {
                writeOverride(Math.floor(value));
              }
            }}
          >
            <label className="flex flex-col gap-1" htmlFor="project-summary-days">
              <span className="text-sm font-medium">Warn about allocations ending within</span>
              <span className="flex items-center gap-2">
                <input
                  id="project-summary-days"
                  name="days"
                  type="number"
                  min={1}
                  max={365}
                  // Keyed on the value in force, so resetting repaints the field the user is
                  // looking at rather than leaving the old number in an uncontrolled input.
                  key={withinDays}
                  defaultValue={withinDays}
                  className="h-9 w-24 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <span className="text-sm text-muted-foreground">days</span>
              </span>
            </label>

            <div className="flex items-center gap-2">
              <Button type="submit" size="sm">
                Save
              </Button>
              {overridden && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    writeOverride(null);
                  }}
                >
                  Reset to {fallback} days
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        {overridden
          ? `Saved in this browser. This deployment's default is ${fallback} days.`
          : `Using this deployment's default of ${fallback} days, set in PLUGINS_CONFIG.`}
      </p>
    </div>
  );
}
