// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * The reference plugin UI bundle: every extension point the SDK offers, exercised once.
 *
 * Nothing here is a feature. It exists so that each extension point has at least one caller that
 * is not the host itself -- if a point is not used here, nothing proves a plugin can use it. For
 * what a plugin actually looks like, see `frontend/plugins/project-summary`.
 *
 * Built by `@coldfront/vite-preset`, exactly as an out-of-tree plugin would be, so the fixture
 * proves the build path as well as the runtime one.
 */

import { Badge, Button } from '@coldfront/ui';
import type { ObjectTabContext, PluginHost, PluginManifest } from '@coldfront/plugin-sdk';

export const manifest: PluginManifest = {
  id: 'dummy_plugin',
  version: '0.0',
  sdk: '^1.0',
};

function DummyPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Dummy plugin page</h1>
      <p data-testid="dummy-page">PLUGIN ROUTE</p>
    </div>
  );
}

function DummyNestedPage() {
  return <p data-testid="dummy-nested">PLUGIN NESTED ROUTE</p>;
}

function DummyTab({ object }: ObjectTabContext<{ id: number }>) {
  return <div data-testid="dummy-tab">PLUGIN TAB for {object.id}</div>;
}

function NavbarItem() {
  return (
    <Button variant="ghost" size="sm">
      PLUGIN NAVBAR
    </Button>
  );
}

function DetailAlert() {
  return <div data-testid="dummy-alert">PLUGIN ALERT</div>;
}

function CostCell({ row }: { row: { id: number } }) {
  return <Badge variant="outline">#{row.id}</Badge>;
}

/** Registration that throws, to prove the staging registry rolls back. Off unless asked for. */
function shouldFail(host: PluginHost): boolean {
  return host.config.fail_registration === true;
}

export default function register(host: PluginHost): void {
  host.log.debug('registering');

  host.routes.add({
    path: 'reports',
    component: DummyPage,
    children: [{ path: 'detail', component: DummyNestedPage }],
  });

  host.objectTabs.add({
    id: 'dummy',
    model: 'ras.allocation',
    label: 'Dummy',
    component: DummyTab,
    weight: 5000,
  });

  host.slots.add('app.navbar.items', { id: 'navbar', component: NavbarItem });
  host.slots.add('object.detail.alerts', {
    id: 'alert',
    models: ['ras.allocation'],
    component: DetailAlert,
  });

  host.tables.addColumn('ras.allocation', { id: 'cost', header: 'Cost', cell: CostCell });

  host.nav.addMenu({
    label: 'Dummy Plugin UI',
    groups: [{ label: 'Reports', items: [{ label: 'Reports', path: 'reports' }] }],
  });

  host.nav.addItem('Dummy plugin', { label: 'Dummy settings', path: 'reports' });

  if (shouldFail(host)) {
    throw new Error('Deliberate registration failure');
  }
}
