// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { Entry } from '@/types';

export default function Entries({ entries }: { entries: Entry[] }) {
    return (
        <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-[11rem_1fr]">
            {entries.map((entry) => (
                <div key={entry.label} className="contents">
                    <dt className="text-muted-foreground">{entry.label}</dt>
                    <dd className="mb-1 max-w-prose min-w-0 break-words sm:mb-0">{entry.value || 'Not set'}</dd>
                </div>
            ))}
        </dl>
    );
}
