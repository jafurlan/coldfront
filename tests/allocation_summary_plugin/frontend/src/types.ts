// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/** The shape `summary.py` emits. Mirrored here because props cross a process boundary. */

export type StatusCount = {
  value: string;
  label: string;
  /** A ColdFront colour name (`success`, `warning`, ...), resolved by `statusColor()`. */
  color: string | null;
  count: number;
  url: string;
};

export type Expiring = {
  count: number;
  days: number;
  /** ISO date, the last day counted. */
  deadline: string;
  url: string;
};

/**
 * Format an ISO date for reading.
 *
 * Parsed into local parts rather than handed to `new Date(iso)`, which reads a bare date as UTC
 * midnight and so renders the day before across the Americas.
 */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
