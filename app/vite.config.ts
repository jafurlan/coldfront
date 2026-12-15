// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import inertia from '@inertiajs/vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import { defineConfig, lazyPlugins } from 'vite-plus';

// The modules that plugin scripts import. core/frontend.go lists the same files in the page's import map.
const shared = ['react', 'jsx-runtime', 'react-dom', 'inertia', 'ui'].map((name) => `resources/js/shared/${name}.ts`);

export default defineConfig({
    lint: {
        ignorePatterns: ['public/**', 'bootstrap/ssr/**', 'storage/**'],
        options: { denyWarnings: true, typeAware: true, typeCheck: true },
    },
    fmt: {
        printWidth: 120,
        tabWidth: 4,
        singleQuote: true,
        ignorePatterns: ['**/*.md', 'resources/views/**'],
    },
    plugins: lazyPlugins(() => [
        laravel({
            input: ['resources/js/app.tsx', ...shared],
            refresh: false,
            detectTls: false,
        }),
        inertia(),
        react(),
        tailwindcss(),
    ]),
    build: {
        // Without this the build drops the shared modules' exports, because nothing in the host imports them.
        rolldownOptions: { preserveEntrySignatures: 'exports-only' },
    },
    server: {
        host: 'localhost',
        watch: { ignored: ['**/storage/**'] },
    },
});
