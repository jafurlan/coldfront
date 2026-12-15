// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [tailwindcss()],
    build: {
        outDir: '../dist',
        emptyOutDir: true,
        lib: { entry: 'src/index.tsx', formats: ['es'], fileName: () => 'plugin.js', cssFileName: 'plugin' },
        rolldownOptions: {
            // The host's import map supplies these, so the page has one copy of React.
            external: ['react', 'react/jsx-runtime', 'react-dom', '@inertiajs/react', '@coldfront/ui'],
        },
    },
});
