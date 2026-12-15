// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { ArrowRight } from 'lucide-react';
import type { Change } from '@/types';

/** Old and new values side by side, so a reviewer sees what a decision does. */
export default function Changes({ changes }: { changes: Change[] }) {
    return (
        <dl className="grid gap-2">
            {changes.map((change) => (
                <div key={change.label} className="flex flex-wrap items-baseline gap-x-3">
                    <dt className="text-muted-foreground w-24 shrink-0">{change.label}</dt>
                    <dd className="flex min-w-0 flex-wrap items-center gap-2 tabular-nums">
                        <span className="text-muted-foreground line-through">{change.from || 'Not set'}</span>
                        <ArrowRight aria-label="changes to" className="text-muted-foreground size-3.5" />
                        <span className="font-medium">{change.to || 'Not set'}</span>
                    </dd>
                </div>
            ))}
        </dl>
    );
}
