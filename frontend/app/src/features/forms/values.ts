// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * Turning a descriptor's value into what a control can show, and back.
 *
 * A value arrives as whatever JSON the server produced: a string, a number for `_init_time`, a
 * primary key, a list of them, or null. An object is the one case with no text form -- stringify
 * it and every control reads `[object Object]` -- so it is treated as no value at all rather than
 * rendered as nonsense.
 */

export function asString(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return value.toString();
  }
  return '';
}

export function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => asString(item)) : [];
}

/** Whether a value has a text form at all, which decides if it can go in a query string. */
export function isScalar(value: unknown): boolean {
  return (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  );
}
