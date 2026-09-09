// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import * as ReactDOMClient from 'react-dom/client';

// Named explicitly for the reason given in ./react.ts. `version` is available at runtime here
// but is not in @types/react-dom/client, and the types are the contract plugins compile against;
// it is re-exported from ./react-dom.ts instead.
export const { createRoot, hydrateRoot } = ReactDOMClient;
