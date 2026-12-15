// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import '../css/app.css';
import { createInertiaApp, type ResolvedComponent } from '@inertiajs/react';
import type { ReactNode } from 'react';
import PluginUnavailable from '@/pages/PluginUnavailable';
import { findComponent, loadPlugins } from '@/plugins';
import type { SharedProps } from '@/types';
import AppShell from '@/ui/app-shell';

const pages = import.meta.glob<{ default: ResolvedComponent }>('./pages/**/*.tsx');

async function findPage(name: string): Promise<ResolvedComponent> {
    if (name.startsWith('plugins/')) {
        return findComponent(name) ?? PluginUnavailable;
    }

    const page = pages[`./pages/${name}.tsx`];
    if (!page) {
        throw new Error(`There is no page named ${name}.`);
    }

    return (await page()).default;
}

void createInertiaApp({
    serverHead: true,
    progress: { color: 'var(--primary)' },
    resolve: async (name, page) => {
        await loadPlugins((page?.props as SharedProps | undefined)?.plugins ?? []);
        const component = await findPage(name);
        component.layout ??= (children: ReactNode) => <AppShell>{children}</AppShell>;

        return component;
    },
});
