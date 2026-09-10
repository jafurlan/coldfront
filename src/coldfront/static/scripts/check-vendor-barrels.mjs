// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * Guards the shared-runtime contract that plugin bundles depend on.
 *
 * Two ways this silently breaks:
 *  1. React is CommonJS, so `export * from 'react'` compiles to a default-only module and every
 *     `import { useState } from 'react'` in a plugin becomes undefined.
 *  2. If the vendor entries stop sharing one React chunk, hooks throw at runtime.
 *
 * Both produce a working build and a broken page, so check the built output directly.
 *
 *   node scripts/check-vendor-barrels.mjs
 */
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const bundles = path.resolve(import.meta.dirname, '..', 'bundles');
const load = (f) => import(pathToFileURL(path.join(bundles, f)).href);

const failures = [];
const check = (label, cond) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'}  ${label}`);
  if (!cond) failures.push(label);
};

const [react, jsx, client, inertia] = await Promise.all([
  load('vendor.react.js'),
  load('vendor.jsx-runtime.js'),
  load('vendor.react-dom-client.js'),
  load('vendor.inertia.js'),
]);

for (const name of [
  'useState',
  'useEffect',
  'useMemo',
  'useRef',
  'createElement',
  'createContext',
]) {
  check(`react re-exports ${name}`, typeof react[name] === 'function');
}
check('react has a default export', react.default != null);
check(
  'jsx-runtime re-exports jsx/jsxs/Fragment',
  typeof jsx.jsx === 'function' &&
    typeof jsx.jsxs === 'function' &&
    jsx.Fragment != null
);
check(
  'react-dom/client re-exports createRoot',
  typeof client.createRoot === 'function'
);
check(
  '@inertiajs/react re-exports createInertiaApp/usePage/Link',
  typeof inertia.createInertiaApp === 'function' &&
    typeof inertia.usePage === 'function' &&
    inertia.Link != null
);

// The identity test: every entry must reach ONE React implementation chunk. Two copies of React
// build and load fine, then throw \"invalid hook call\" the moment a component uses state.
const ENTRIES = [
  'vendor.react.js',
  'vendor.react-dom-client.js',
  'vendor.inertia.js',
];
const importsOf = (file) => {
  const src = readFileSync(path.join(bundles, file), 'utf8');
  // Matches `from"./chunk.js"` and Rollup's bare form `import"./chunk.js"`.
  return [...src.matchAll(/(?:from|import)\s*"(\.\/[^"]+)"/g)].map((m) =>
    m[1].replace(/^\.\//, '')
  );
};
const closureOf = (entry) => {
  const seen = new Set();
  const stack = [entry];
  while (stack.length) {
    const cur = stack.pop();
    if (seen.has(cur)) continue;
    seen.add(cur);
    stack.push(...importsOf(cur));
  }
  seen.delete(entry);
  return seen;
};
// A chunk that *implements* React, as opposed to a barrel that re-exports its names or react-dom
// which merely references hook names. This marker appears only in React core.
const implementsReact = (file) =>
  readFileSync(path.join(bundles, file), 'utf8').includes(
    'unstable_useCacheRefresh'
  );

// Union, not intersection: a duplicate React reachable from only one entry still breaks hooks.
// Entry barrels are excluded because they list the marker as an export name.
const union = new Set(ENTRIES.flatMap((e) => [...closureOf(e)]));
for (const entry of ENTRIES) union.delete(entry);
const reactCores = [...union].filter(implementsReact).sort();
check(
  `exactly one React implementation across all entries (found ${reactCores.length}: ${reactCores.join(', ') || 'none'})`,
  reactCores.length === 1
);

console.log();
if (failures.length) {
  console.error(`${failures.length} vendor barrel check(s) failed.`);
  console.error(
    'If React was upgraded, re-run: node scripts/gen-vendor-barrels.cjs && npm run build'
  );
  process.exit(1);
}
console.log('Vendor barrels OK: shared runtime intact.');
