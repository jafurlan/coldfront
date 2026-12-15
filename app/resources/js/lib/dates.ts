// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

const DAY = 24 * 60 * 60 * 1000;

/** Allocations that end within this many days are marked as running out. */
export const ENDING_SOON = 30;

// A date without a time parses as midnight UTC, which is the day before in the Americas, so both sides stay in UTC.
export function formatDate(date: string): string {
    return new Date(date.slice(0, 10)).toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
}

export function formatDay(timestamp: string): string {
    return new Date(timestamp).toLocaleDateString(undefined, { dateStyle: 'medium' });
}

export function daysUntil(date: string): number {
    const now = new Date();

    return Math.round(
        (Date.parse(date.slice(0, 10)) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY,
    );
}

export function describeDays(days: number): string {
    return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(days, 'day');
}
