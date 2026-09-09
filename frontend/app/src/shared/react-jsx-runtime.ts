// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import * as jsxRuntime from 'react/jsx-runtime';

/*
 * The most load-bearing shim of the set: every plugin's compiled JSX calls `jsx`/`jsxs` from
 * here. `export *` across React's CJS boundary emitted a single mangled binding, which would
 * have broken every plugin component while leaving the host working.
 */
export const { Fragment, jsx, jsxs } = jsxRuntime;
