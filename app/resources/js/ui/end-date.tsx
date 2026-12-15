// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { ENDING_SOON, daysUntil, describeDays, formatDate } from '@/lib/dates';

export default function EndDate({ date, status }: { date: string | null; status: string }) {
    if (!date) {
        return <span className="text-muted-foreground">No end date</span>;
    }

    const days = daysUntil(date);

    return (
        <span className="inline-flex items-center gap-2">
            {formatDate(date)}
            {status === 'active' && days <= ENDING_SOON && (
                <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden className="bg-warning size-2 rounded-full" />
                    {describeDays(days)}
                </span>
            )}
        </span>
    );
}
