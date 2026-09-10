// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * Regenerates src/inertia/vendor/*.js.
 *
 * React ships CommonJS only, so `export * from 'react'` re-exports nothing statically: a plugin
 * doing `import { useState } from 'react'` would silently get undefined. These barrels list the
 * named exports explicitly so the import map can hand host and plugin bundles the same working
 * module. Re-run after a React upgrade.
 *
 *   node scripts/gen-vendor-barrels.cjs
 */
const fs = require('fs');
const path = require('path');

const HEADER =
  '// SPDX-FileCopyrightText: (C) University at Buffalo\n//\n// SPDX-License-Identifier: Apache-2.0\n\n';

const TARGETS = [
  { spec: 'react', file: 'react.js', withDefault: true },
  { spec: 'react-dom', file: 'react-dom.js', withDefault: true },
  { spec: 'react-dom/client', file: 'react-dom-client.js', withDefault: false },
  { spec: 'react/jsx-runtime', file: 'jsx-runtime.js', withDefault: false },
];

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

for (const { spec, file, withDefault } of TARGETS) {
  const names = Object.keys(require(spec))
    .filter((n) => IDENTIFIER.test(n))
    .sort();
  const out =
    HEADER +
    `// Generated barrel for "${spec}". Do not edit by hand; see scripts/gen-vendor-barrels.cjs\n\n` +
    'export {\n' +
    names.map((n) => `  ${n}`).join(',\n') +
    `,\n} from '${spec}';\n` +
    (withDefault ? `export { default } from '${spec}';\n` : '');
  fs.writeFileSync(path.join(__dirname, '..', 'src/inertia/vendor', file), out);
  console.log(`${file}: ${names.length} named exports`);
}
