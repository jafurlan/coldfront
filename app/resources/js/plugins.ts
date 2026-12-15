// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ComponentType } from 'react';
import type { PluginScript } from '@/types';
import Notice from '@/ui/notice';

type Components = Record<string, ComponentType<Record<string, unknown>>>;

const components: Components = {
    'ui/Notice': Notice as unknown as ComponentType<Record<string, unknown>>,
};
const loading = new Map<string, Promise<void>>();

async function load({ plugin, url }: PluginScript): Promise<void> {
    try {
        const script = (await import(/* @vite-ignore */ new URL(url, window.location.origin).href)) as {
            default: Components;
        };
        for (const [name, component] of Object.entries(script.default)) {
            components[`plugins/${plugin}/${name}`] = component;
        }
    } catch (error) {
        console.error(`The script of the ${plugin} plugin failed to load.`, error);
    }
}

/** Never rejects: a plugin whose script fails just has no components. */
export async function loadPlugins(scripts: PluginScript[]): Promise<void> {
    await Promise.all(
        scripts.map((script) => {
            const started = loading.get(script.plugin) ?? load(script);
            loading.set(script.plugin, started);

            return started;
        }),
    );
}

export function findComponent(name: string): ComponentType<Record<string, unknown>> | undefined {
    return components[name];
}
