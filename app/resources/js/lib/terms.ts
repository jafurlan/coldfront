// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { daysUntil } from '@/lib/dates';

/** A stretch of days around today, which is day 0. */
export interface Axis {
    from: number;
    to: number;
}

interface Dated {
    starts_on: string | null;
    ends_on: string | null;
}

const YEAR = 365;

/** Fits every term, but shows at most a year each way so that a single long one can't flatten the rest. */
export function axisFor(rows: Dated[]): Axis {
    const starts = rows.flatMap((row) => (row.starts_on ? daysUntil(row.starts_on) : []));
    const ends = rows.flatMap((row) => (row.ends_on ? daysUntil(row.ends_on) : []));

    return { from: Math.max(-YEAR, Math.min(-45, ...starts)), to: Math.min(YEAR, Math.max(120, ...ends) + 10) };
}

/** Where a day is on the axis, as a percentage from the left. */
export function place(day: number, { from, to }: Axis): number {
    return Math.min(1, Math.max(0, (day - from) / (to - from))) * 100;
}

/** The first days of some months, few enough to leave room for their names. */
export function months(axis: Axis): { label: string; at: number }[] {
    const now = new Date();
    const step = Math.max(1, Math.ceil((axis.to - axis.from) / 30 / 5));
    const marks = [];
    for (let offset = -12; offset <= 12; offset += 1) {
        const first = new Date(Date.UTC(now.getFullYear(), now.getMonth() + offset, 1));
        const day = daysUntil(first.toISOString());
        const at = place(day, axis);
        // Names need room to their right, and near today they would cover its label.
        if (offset % step === 0 && day >= axis.from && at < 92 && Math.abs(at - place(0, axis)) > 9) {
            marks.push({ label: first.toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' }), at });
        }
    }

    return marks;
}
