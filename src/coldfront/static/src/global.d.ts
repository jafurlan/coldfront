// SPDX-FileCopyrightText: (C) DigitalOcean, LLC
// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/* eslint-disable @typescript-eslint/no-unnecessary-type-constraint */
type Dict<T extends unknown = unknown> = Record<string, T>;

type Nullable<T> = T | null;

interface ErrorBase extends Record<string, unknown> {
  error: string;
}

interface APIError extends Record<string, unknown> {
  error: string;
  exception: string;
}

type APIResponse<T extends Dict> = T | APIError | ErrorBase;

type APIUserConfig = Dict & {
  data: Dict;
};

// Cotton UI kit runtime reads the global Alpine instance.
interface Window {
  Alpine: unknown;
}

// The vendored kit runtime ships as plain ESM without types.
declare module './vendor/cotton-ui.esm.js';

// Alpine v3 + plugins ship without bundled type declarations.
declare module 'alpinejs' {
  const Alpine: {
    plugin: (plugin: unknown) => void;
    start: () => void;
    data: (name: string, callback: unknown) => void;
  };
  export default Alpine;
}
declare module '@alpinejs/collapse';
declare module '@alpinejs/focus';
