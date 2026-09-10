// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * What the loader decided about each plugin, shown rather than logged.
 *
 * A plugin that fails to load contributes nothing, by design -- which means the page looks exactly
 * as it would if the plugin were not installed at all. The loader has always recorded why, but
 * only to `console`, so the difference between "not installed", "incompatible", "bundle 404" and
 * "quarantined after an earlier failure" was invisible unless you thought to open devtools and
 * knew what to look for.
 *
 * Shown only when the server says `debug`. On a production deployment a broken plugin should
 * degrade quietly for users; the same information belongs on an admin page, which is where this
 * goes next.
 */

import { Alert, AlertDescription, AlertTitle, Button } from '@coldfront/ui';
import { useState } from 'react';

import { getBootstrap } from '../lib/bootstrap.js';
import { getPluginDiagnostics } from './loader.js';
import { clearQuarantine } from './quarantine.js';

export function PluginDiagnostics() {
  const [dismissed, setDismissed] = useState(false);
  const diagnostics = getPluginDiagnostics();

  if (dismissed || !getBootstrap().debug || diagnostics.length === 0) {
    return null;
  }

  const failed = diagnostics.some((diagnostic) => diagnostic.level === 'error');

  return (
    <Alert variant={failed ? 'destructive' : 'warning'} className="mb-6">
      <AlertTitle>
        {diagnostics.length === 1
          ? 'A plugin did not load'
          : `${diagnostics.length} plugins did not load`}
      </AlertTitle>
      <AlertDescription>
        <ul className="mt-2 flex flex-col gap-1">
          {diagnostics.map((diagnostic) => (
            <li key={`${diagnostic.id}:${diagnostic.message}`} className="text-sm">
              <code className="font-medium">{diagnostic.id}</code> — {diagnostic.message}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex gap-2">
          {/* Quarantine lasts for the tab, so a plugin fixed since the failure stays skipped
              until the session ends. Without a way back, the fix looks like it did nothing. */}
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              clearQuarantine();
              window.location.reload();
            }}
          >
            Retry
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setDismissed(true)}>
            Dismiss
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}
