// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import '../css/app.css';
import { createInertiaApp, type ResolvedComponent } from '@inertiajs/react';
import { echo } from '@inertiajs/react/echo';
import { configureEcho } from '@laravel/echo-react';
import type { ReactNode } from 'react';
import { live } from '@/lib/live';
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

if (live) {
    configureEcho({ broadcaster: 'reverb', namespace: false });
}

void createInertiaApp({
    live: live ? echo() : undefined,
    serverHead: true,
    progress: { color: 'var(--primary)' },
    resolve: async (name, page) => {
        await loadPlugins((page?.props as SharedProps | undefined)?.plugins ?? []);
        const component = await findPage(name);
        component.layout ??= (children: ReactNode) => <AppShell>{children}</AppShell>;

        return component;
    },
});
