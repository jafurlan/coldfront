// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Badge, Card, CardContent } from '@coldfront/ui';

import type { Allocation } from '../../api/generated/types.gen.js';
import { registerObjectTab, type ObjectTabContext } from '../object-tabs.js';

/**
 * A first React detail tab, registered through the same call a plugin will use.
 *
 * Attributes are a JSON blob whose shape comes from the resource's schema, so there is nothing
 * model-specific to generate: the tab renders whatever keys the object carries.
 */
/** Attribute values come from a resource's JSON Schema, so their types are only known at runtime. */
function AttributeValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'boolean') {
    return <Badge variant={value ? 'success' : 'secondary'}>{value ? 'Yes' : 'No'}</Badge>;
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'bigint') {
    return value.toString();
  }
  return (
    <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function AttributesTab({ object }: ObjectTabContext<Allocation>) {
  const attributes = (object.attributes ?? {}) as Record<string, unknown>;
  const entries = Object.entries(attributes);

  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">This allocation has no attributes.</p>;
  }

  return (
    <Card>
      <CardContent className="pt-6">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          {entries.map(([key, value]) => (
            <div key={key} className="flex flex-col gap-1">
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {key}
              </dt>
              <dd className="text-sm">
                <AttributeValue value={value} />
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

export function registerAllocationTabs(): void {
  registerObjectTab<Allocation>({
    id: 'attributes',
    model: 'ras.allocation',
    label: 'Attributes',
    weight: 100,
    component: AttributesTab,
  });
}
