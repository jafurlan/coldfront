// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { usePage } from '@inertiajs/react';
import { Card, Badge } from '../ui/Card';
import type { SharedProps } from '../types';

/** Phase 1 smoke page: proves the shell, shared props and plugin bundle loading all work. */
export default function Hello({ message }: { message: string }) {
  const { auth, site, plugins } = usePage<SharedProps>().props;
  return (
    <Card header="Inertia is running">
      <p className="lead">{message}</p>
      <dl className="row mb-0">
        <dt className="col-sm-3">Signed in as</dt>
        <dd className="col-sm-9">
          {auth.user ? auth.user.display : 'Anonymous'}
        </dd>
        <dt className="col-sm-3">ColdFront version</dt>
        <dd className="col-sm-9">{site.version}</dd>
        <dt className="col-sm-3">Plugin bundles</dt>
        <dd className="col-sm-9">
          {plugins.bundles.length ? (
            plugins.bundles.map((b) => (
              <Badge key={b.name} value={b.name} color="info" />
            ))
          ) : (
            <span className="text-secondary">none</span>
          )}
        </dd>
      </dl>
    </Card>
  );
}
