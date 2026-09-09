// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import * as React from 'react';

const IDENTITY = Symbol.for('coldfront.plugin-sdk.react');

interface IdentityCarrier {
  [IDENTITY]?: typeof React;
}

/**
 * Record the host's React on a global symbol, so a plugin bundle can prove it is using the same
 * copy the host is.
 *
 * A plugin that bundles its own React fails at render time with "Invalid hook call", whose stack
 * points at React internals and not at the plugin -- one of the least obvious failure modes in
 * this architecture. Checking identity at registration turns it into a named error against a
 * named plugin.
 */
export function claimReactIdentity(): void {
  (globalThis as IdentityCarrier)[IDENTITY] = React;
}

/** Return true if this module graph shares the host's React instance. */
export function hasHostReact(): boolean {
  const host = (globalThis as IdentityCarrier)[IDENTITY];
  return host === undefined || host === React;
}

/**
 * Throw unless this module graph shares the host's React. Called by the host for each plugin
 * before `register` runs.
 */
export function assertReactIdentity(pluginId: string): void {
  if (!hasHostReact()) {
    throw new Error(
      `Plugin "${pluginId}" bundled its own copy of React. React must resolve through the ` +
        `host's import map: mark "react", "react-dom" and "react/jsx-runtime" as external in ` +
        `the plugin's build (the @coldfront/vite-preset does this for you).`,
    );
  }
}
