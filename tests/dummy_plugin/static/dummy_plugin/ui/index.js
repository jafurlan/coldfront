// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * The reference plugin UI bundle: every extension point the SDK offers, exercised once.
 *
 * Deliberately hand-written ESM rather than a Vite build. A fixture that needs a build step can
 * only prove the contract when the toolchain is working, and the toolchain is what Phase 6 adds;
 * this proves the runtime contract on its own. It is also the clearest statement of what the host
 * actually requires of a bundle: bare specifiers resolved through the host's import map, a
 * `manifest` export, and a default `register`.
 *
 * `createElement` rather than JSX for the same reason -- no build step, no transform.
 */

import { createElement as h } from 'react';
import { Badge, Button } from '@coldfront/ui';

export const manifest = {
  id: 'dummy_plugin',
  version: '0.0',
  sdk: '^1.0',
};

function DummyPage() {
  return h(
    'div',
    { className: 'flex flex-col gap-4' },
    h('h1', { className: 'text-2xl font-semibold' }, 'Dummy plugin page'),
    h('p', { 'data-testid': 'dummy-page' }, 'PLUGIN ROUTE'),
  );
}

function DummyNestedPage() {
  return h('p', { 'data-testid': 'dummy-nested' }, 'PLUGIN NESTED ROUTE');
}

function DummyTab({ object }) {
  return h('div', { 'data-testid': 'dummy-tab' }, `PLUGIN TAB for ${String(object?.id)}`);
}

function NavbarItem() {
  return h(Button, { variant: 'ghost', size: 'sm' }, 'PLUGIN NAVBAR');
}

function DetailAlert() {
  return h('div', { 'data-testid': 'dummy-alert' }, 'PLUGIN ALERT');
}

function CostCell({ row }) {
  return h(Badge, { variant: 'outline' }, `#${String(row?.id)}`);
}

/** Registration that throws, to prove the staging registry rolls back. Off unless asked for. */
function shouldFail(host) {
  return host.config.fail_registration === true;
}

export default function register(host) {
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

  if (shouldFail(host)) {
    throw new Error('Deliberate registration failure');
  }
}
