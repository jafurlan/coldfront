// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * The SDK version this build implements. A plugin declares the range it works against, in its
 * Python `PluginUIEntry(sdk=...)` and again in its JS `manifest.sdk`; the host checks both.
 *
 * This constant is kept in lockstep with `coldfront.plugins.ui.SDK_VERSION` on the Python side.
 */
export const SDK_VERSION = '1.0.0';

interface Version {
  major: number;
  minor: number;
  patch: number;
}

function parse(version: string): Version | null {
  const match = /^(\d+)\.(\d+)(?:\.(\d+))?/.exec(version.trim());
  if (match === null) {
    return null;
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3] ?? 0),
  };
}

function compare(a: Version, b: Version): number {
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

/**
 * Return true if `version` satisfies `range`.
 *
 * This deliberately implements only the subset of the semver grammar the SDK contract uses --
 * `^1.2.3`, `~1.2.3`, `>=1.2`, `1.x`, `*` and exact versions -- rather than pulling in the full
 * `semver` package, which is CommonJS and around 20 KB. A range the parser does not recognise is
 * rejected rather than silently accepted, so a typo in a plugin's manifest surfaces as an
 * incompatibility instead of loading an unsupported plugin.
 *
 * Comma- or space-separated clauses are ANDed: `">=1.2 <2"`.
 */
export function satisfies(version: string, range: string): boolean {
  const parsed = parse(version);
  if (parsed === null) {
    return false;
  }

  const clauses = range
    .split(/[\s,]+/)
    .map((clause) => clause.trim())
    .filter((clause) => clause.length > 0);

  if (clauses.length === 0) {
    return false;
  }

  return clauses.every((clause) => satisfiesClause(parsed, clause));
}

function satisfiesClause(version: Version, clause: string): boolean {
  if (clause === '*' || clause === 'x' || clause === 'latest') {
    return true;
  }

  const operatorMatch = /^(>=|<=|>|<|=|\^|~)?\s*(.*)$/.exec(clause);
  if (operatorMatch === null) {
    return false;
  }
  const operator = operatorMatch[1] ?? '=';
  const rest = operatorMatch[2];

  // `1.x` / `1.2.x` are wildcards over the trailing components.
  const wildcard = /^(\d+)(?:\.(\d+))?\.(?:x|\*)$/.exec(rest);
  if (wildcard !== null) {
    if (operator !== '=') {
      return false;
    }
    if (Number(wildcard[1]) !== version.major) {
      return false;
    }
    return wildcard[2] === undefined || Number(wildcard[2]) === version.minor;
  }

  const target = parse(rest);
  if (target === null) {
    return false;
  }

  switch (operator) {
    case '=':
      return compare(version, target) === 0;
    case '>':
      return compare(version, target) > 0;
    case '>=':
      return compare(version, target) >= 0;
    case '<':
      return compare(version, target) < 0;
    case '<=':
      return compare(version, target) <= 0;
    case '^':
      // Compatible within the leftmost non-zero component, per semver.
      if (compare(version, target) < 0) {
        return false;
      }
      if (target.major > 0) {
        return version.major === target.major;
      }
      if (target.minor > 0) {
        return version.major === 0 && version.minor === target.minor;
      }
      return version.major === 0 && version.minor === 0 && version.patch === target.patch;
    case '~':
      // Allows patch-level changes when a minor version is given.
      if (compare(version, target) < 0) {
        return false;
      }
      return version.major === target.major && version.minor === target.minor;
    default:
      return false;
  }
}

/** Return true if this SDK build satisfies the range a plugin declares. */
export function sdkSatisfies(range: string): boolean {
  return satisfies(SDK_VERSION, range);
}
