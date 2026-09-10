// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Card } from '@coldfront/ui';
import type { ObjectProps } from '@coldfront/ui';

/**
 * A full page, reached through the "Demo Usage" tab on an allocation.
 *
 * The tab exists because of `@register_model_view(Allocation, "demo_usage")` in views.py. Django
 * still owns routing, so this page has a real URL and needs no client-side route registration.
 */
export default function AllocationUsagePage({
  object,
  usage,
}: {
  object: ObjectProps;
  usage: { allocation: string; percent_used: number; note: string };
}) {
  return (
    <>
      <h1 className="h3 mb-4">Demo usage for {object.display}</h1>
      <Card header="Usage">
        <div className="progress mb-3" style={{ height: '1.5rem' }}>
          <div
            className="progress-bar"
            role="progressbar"
            style={{ width: `${usage.percent_used}%` }}
            aria-valuenow={usage.percent_used}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            {usage.percent_used}%
          </div>
        </div>
        <p className="text-secondary mb-0">{usage.note}</p>
      </Card>
    </>
  );
}
