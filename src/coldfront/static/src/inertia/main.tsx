// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import './styles.css';
import { createInertiaApp } from '@inertiajs/react';
import { createRoot } from 'react-dom/client';
import { resolve, registerPluginPages } from './resolve';
import type { PluginBundle, PluginPageMap } from './types';

/**
 * Read the server-rendered page JSON before Inertia boots.
 *
 * Plugin bundle URLs travel in the page props, so no extra round trip is needed to discover them.
 */
function initialPageProps(): { plugins?: { bundles?: PluginBundle[] } } {
  const el = document.querySelector('script[data-page="app"]');
  if (!el?.textContent) return {};
  try {
    return JSON.parse(el.textContent).props ?? {};
  } catch {
    return {};
  }
}

/**
 * Load prebuilt plugin bundles. Each default-exports a map of component name -> lazy importer.
 * These resolve react/@coldfront/ui through the page's import map, so they share the host's copy
 * and never need the host bundle rebuilt.
 *
 * A broken plugin must not take down the whole UI, so failures are logged and skipped.
 */
async function loadPluginBundles(bundles: PluginBundle[]): Promise<void> {
  await Promise.all(
    bundles.map(async (bundle) => {
      // Resolve against the page, not against this module. Under `vite dev` this module is served
      // from the Vite dev server, so a root-relative "/static/..." would resolve to the dev
      // server's origin -- which does not serve Django's static files -- and 404.
      const url = new URL(bundle.url, window.location.origin).href;
      try {
        const mod = (await import(/* @vite-ignore */ url)) as {
          default?: PluginPageMap;
        };
        if (mod.default) registerPluginPages(mod.default);
      } catch (err) {
        // A broken plugin must not take down the whole UI, so this is logged and skipped. Say
        // plainly what the consequence is: the failure otherwise resurfaces later, and much
        // further from its cause, as "No Inertia component for plugins/<plugin>/<Name>".
        console.error(
          `ColdFront: failed to load plugin bundle "${bundle.name}" from ${url}. ` +
            `Its pages and slot components will not render.`,
          err
        );
      }
    })
  );
}

async function boot(): Promise<void> {
  await loadPluginBundles(initialPageProps().plugins?.bundles ?? []);

  await createInertiaApp({
    // Django's CSRF names differ from Inertia's Laravel-flavoured defaults.
    http: { xsrfCookieName: 'csrftoken', xsrfHeaderName: 'X-CSRFToken' },
    resolve,
    setup({ el, App, props }) {
      createRoot(el).render(<App {...props} />);
    },
  });
}

void boot();
