// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { defineConfig } from '@hey-api/openapi-ts';

/**
 * Generates the typed API client from ColdFront's OpenAPI schema.
 *
 * The input is the vendored `schema/openapi.json` rather than a running server, so a checkout
 * builds without one. Regenerate it with `npm run schema` (which needs a migrated database --
 * serializers query core_objecttype while being built, so an unmigrated one yields an empty
 * schema rather than an error).
 *
 * JSON rather than YAML on purpose: it keeps hey-api's YAML parser out of the build entirely.
 */
export default defineConfig({
  input: './schema/openapi.json',
  output: {
    path: './src/api/generated',
    postProcess: ['prettier'],
  },
  plugins: ['@hey-api/client-fetch', '@hey-api/typescript', '@hey-api/sdk'],
});
